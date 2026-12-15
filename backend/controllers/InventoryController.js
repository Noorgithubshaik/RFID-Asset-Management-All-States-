// Inventory Management (ported from "rfid-tracking-system new", rebuilt on this app's tables):
//
//   GET  /inventoryRoutes/summary            locations / tags / boxes per stage
//   POST /inventoryRoutes/locationStock      DataTables: per location - tags & boxes held, received, dispatched, in transit
//   GET  /inventoryRoutes/rfidStockSummary   tags by stage, cycle and TCS push status
//   POST /inventoryRoutes/rfidStock          DataTables: tags with stage / cycle / push filters
//   GET  /inventoryRoutes/boxStockSummary    tag boxes by stage
//   POST /inventoryRoutes/boxStock           DataTables: tag boxes with their location and active tags
//   POST /inventoryRoutes/reconciliation     DataTables: CMR bags vs tags on the CMR, or mill UAN bags vs tags on the UAN
//
// One tag is one bag. "Held" = where the tag is now (config/tagStage.js). "Received" / "dispatched"
// count movements in tagsassignedhistory (assignments, loads and unloads). Everything is limited to
// the request's state; names are looked up separately (the code columns use different collations).
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";
import {
    CHAIN, STAGE_LABELS, stageCase, boxStageCase, boxLocationCase, boxLastMoveSql, PARTY_OF_STAGE, STAGE_OF_PARTY, PARTY_ALIASES,
} from "../config/tagStage.js";
import { hasPushColumns } from "../config/tagPushColumns.js";
import { partyNames, nameOf, decorateTags, TAG_COLS, dtParams, OPEN_LOAD, PARTY_LABELS, PARTY_TABLE } from "./TagTrackingController.js";

const q = (sql, replacements = {}) => db.query(sql, { replacements, type: QueryTypes.SELECT });
const num = (v) => Number(v) || 0;
const CLOCK = "%Y-%m-%d %H:%i:%s";
const clock = (col) => `DATE_FORMAT(${col}, '${CLOCK}')`;
const PARTIES = ["DEPT", "RM", "GD", "ML", "FPS"];
const isActiveStatus = (s) => String(s ?? "1") === "1";

// sort + page an array the way DataTables asks (sortBy must be whitelisted by the caller)
const pageRows = (rows, { start, length }, sortBy, sortDir) => {
    const sorted = sortBy
        ? [...rows].sort((a, b) => {
            const x = a[sortBy], y = b[sortBy];
            const r = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), "en", { numeric: true });
            return sortDir === "asc" ? r : -r;
        })
        : rows;
    return sorted.slice(start, start + length);
};
const sortDirOf = (b) => (String(b.SortDir || "").toLowerCase() === "asc" ? "asc" : "desc");

/* ----------------------------------------------------------- masters */

// all locations of one party type: [{ code, altCode, name, active }]
const locationsOf = async (party) => {
    if (party === "DEPT") {
        const rows = await q(`SELECT DeptID, DeptCode, DeptName, status FROM department WHERE ${stateSql()}`);
        return rows.map((r) => ({ code: r.DeptID || r.DeptCode, altCode: r.DeptID && r.DeptCode ? r.DeptCode : null, name: r.DeptName, active: isActiveStatus(r.status) }));
    }
    const t = PARTY_TABLE[party];
    const rows = await q(`SELECT ${t.id} code, ${t.name} name, user_id, status FROM ${t.table} WHERE ${stateSql()}`);
    return rows.map((r) => ({ code: r.code, altCode: null, name: r.name, userId: r.user_id, active: isActiveStatus(r.status) }));
};

// per code: tags / boxes held now, received, dispatched, in transit (to / from)
const stockByCode = async (party) => {
    const stageKey = STAGE_OF_PARTY[party];
    const st = CHAIN.find((s) => s.key === stageKey);
    const parties = PARTY_ALIASES[party] || [party]; // ML also matches the handheld's "MS", FPS its "FP"
    const [held, received, dispatched, transitIn, transitOut] = await Promise.all([
        q(`SELECT ${st.code} code, COUNT(*) tags, COUNT(DISTINCT TagBoxCode) boxes FROM tagsdata
           WHERE ${stateSql()} AND ${stageCase()} = :stageKey GROUP BY ${st.code}`, { stageKey }),
        q(`SELECT ToCode code, COUNT(*) n FROM tagsassignedhistory WHERE ${stateSql()} AND ToPartyType IN (:parties) AND UnLoadDateTime IS NOT NULL AND ToCode IS NOT NULL GROUP BY ToCode`, { parties }),
        q(`SELECT FromCode code, COUNT(*) n FROM tagsassignedhistory WHERE ${stateSql()} AND FromPartyType IN (:parties) AND LoadDateTime IS NOT NULL AND FromCode IS NOT NULL GROUP BY FromCode`, { parties }),
        q(`SELECT ToCode code, COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD} AND ToPartyType IN (:parties) AND ToCode IS NOT NULL GROUP BY ToCode`, { parties }),
        q(`SELECT FromCode code, COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD} AND FromPartyType IN (:parties) GROUP BY FromCode`, { parties }),
    ]);
    const map = (rows, f) => new Map(rows.map((r) => [String(r.code), f(r)]));
    return {
        held: map(held, (r) => ({ tags: num(r.tags), boxes: num(r.boxes) })),
        received: map(received, (r) => num(r.n)),
        dispatched: map(dispatched, (r) => num(r.n)),
        transitIn: map(transitIn, (r) => num(r.n)),
        transitOut: map(transitOut, (r) => num(r.n)),
    };
};

const stockRows = async (party) => {
    const [locs, s] = await Promise.all([locationsOf(party), stockByCode(party)]);
    const get = (m, l) => m.get(String(l.code)) ?? (l.altCode ? m.get(String(l.altCode)) : undefined);
    const rows = locs.map((l) => {
        const h = get(s.held, l) || { tags: 0, boxes: 0 };
        return {
            partyType: party, partyLabel: PARTY_LABELS[party], code: String(l.code), name: l.name || "", active: l.active,
            tagsHeld: h.tags, boxesHeld: h.boxes,
            received: get(s.received, l) || 0, dispatched: get(s.dispatched, l) || 0,
            inTransitIn: get(s.transitIn, l) || 0, inTransitOut: get(s.transitOut, l) || 0,
        };
    });
    // codes that hold tags but are not in the master list
    const known = new Set(locs.flatMap((l) => [String(l.code), l.altCode && String(l.altCode)]).filter(Boolean));
    for (const [code, h] of s.held) {
        if (known.has(code) || !code || code === "null") continue;
        rows.push({
            partyType: party, partyLabel: PARTY_LABELS[party], code, name: "", active: null, unknown: true,
            tagsHeld: h.tags, boxesHeld: h.boxes, received: s.received.get(code) || 0, dispatched: s.dispatched.get(code) || 0,
            inTransitIn: s.transitIn.get(code) || 0, inTransitOut: s.transitOut.get(code) || 0,
        });
    }
    return rows;
};

/* ----------------------------------------------------------- summary */

export const getInventorySummary = async (req, res) => {
    try {
        const [tagStages, boxStages, ...counts] = await Promise.all([
            q(`SELECT ${stageCase()} stage, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT ${boxStageCase()} stage, COUNT(*) n FROM tagboxs WHERE ${stateSql()} GROUP BY stage`),
            ...PARTIES.map((p) => locationsOf(p)),
        ]);
        const tags = Object.fromEntries(tagStages.map((r) => [r.stage, num(r.n)]));
        const boxes = Object.fromEntries(boxStages.map((r) => [r.stage, num(r.n)]));
        const locations = Object.fromEntries(PARTIES.map((p, i) => [p, { total: counts[i].length, active: counts[i].filter((l) => l.active).length }]));
        return res.json({
            success: true,
            stages: CHAIN.map((s) => ({
                stage: s.key, label: s.label, party: s.party,
                locations: locations[s.party].total, activeLocations: locations[s.party].active,
                tags: tags[s.key] || 0, boxes: boxes[s.key] || 0,
            })),
            tags: { total: Object.values(tags).reduce((a, b) => a + b, 0), notIssued: tags.notissued || 0, inactive: tags.inactive || 0 },
            boxes: { total: Object.values(boxes).reduce((a, b) => a + b, 0), unassigned: boxes.unassigned || 0 },
        });
    } catch (error) {
        console.error("getInventorySummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the inventory summary" });
    }
};

/* ---------------------------------------------------- location stock */

const LOCATION_SORT = ["name", "code", "tagsHeld", "boxesHeld", "received", "dispatched", "inTransitIn", "inTransitOut"];

export const getLocationStock = async (req, res) => {
    try {
        const b = req.body || {};
        const p = dtParams(b);
        const party = PARTIES.includes(b.Type) ? b.Type : "RM";
        const all = await stockRows(party);
        let rows = all;
        if (b.Holding === "1") rows = rows.filter((r) => r.tagsHeld > 0);
        if (b.Activity === "1") rows = rows.filter((r) => r.tagsHeld || r.received || r.dispatched || r.inTransitIn || r.inTransitOut);
        if (b.Status === "1") rows = rows.filter((r) => r.active === true);
        if (b.Status === "0") rows = rows.filter((r) => r.active === false);
        if (p.search) {
            const s = p.search.toLowerCase();
            rows = rows.filter((r) => r.code.toLowerCase().includes(s) || r.name.toLowerCase().includes(s));
        }
        // tags loaded towards this type whose destination location was not recorded:
        // they cannot be shown on a row, so they are reported separately
        const [noCode] = await q(
            `SELECT COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD}
             AND ToPartyType IN (:parties) AND (ToCode IS NULL OR ToCode = '')`, { parties: PARTY_ALIASES[party] || [party] });
        const sortBy = LOCATION_SORT.includes(b.SortBy) ? b.SortBy : "tagsHeld";
        const totals = rows.reduce((t, r) => {
            ["tagsHeld", "boxesHeld", "received", "dispatched", "inTransitIn", "inTransitOut"].forEach((k) => { t[k] += r[k]; });
            return t;
        }, { tagsHeld: 0, boxesHeld: 0, received: 0, dispatched: 0, inTransitIn: 0, inTransitOut: 0 });
        return res.json({
            draw: p.draw, recordsTotal: all.length, recordsFiltered: rows.length,
            data: pageRows(rows, p, sortBy, b.SortBy ? sortDirOf(b) : "desc"),
            totals, holding: all.filter((r) => r.tagsHeld > 0).length,
            transitInNoCode: num(noCode?.n),
        });
    } catch (error) {
        console.error("getLocationStock error:", error);
        return res.status(500).json({ message: "Unable to load location stock", error: error.message });
    }
};

/* -------------------------------------------------------- RFID stock */

export const getRfidStockSummary = async (req, res) => {
    try {
        const push = await hasPushColumns();
        const [stages, cycles, pushRows] = await Promise.all([
            q(`SELECT ${stageCase()} stage, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT LEAST(COALESCE(CycleNo, 0), 2) c, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY c`),
            push ? q(`SELECT COALESCE(push_status, 'none') p, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY p`) : [],
        ]);
        const s = Object.fromEntries(stages.map((r) => [r.stage, num(r.n)]));
        const c = Object.fromEntries(cycles.map((r) => [String(r.c), num(r.n)]));
        const pu = Object.fromEntries(pushRows.map((r) => [String(r.p), num(r.n)]));
        const total = Object.values(s).reduce((a, x) => a + x, 0);
        return res.json({
            success: true, total,
            active: total - (s.inactive || 0), inactive: s.inactive || 0, notIssued: s.notissued || 0,
            byStage: [
                { stage: "notissued", label: STAGE_LABELS.notissued, tags: s.notissued || 0 },
                ...CHAIN.map((st) => ({ stage: st.key, label: st.label, tags: s[st.key] || 0 })),
                { stage: "inactive", label: STAGE_LABELS.inactive, tags: s.inactive || 0 },
            ],
            byCycle: [
                { cycle: "1", label: "Cycle 1", tags: c["0"] || 0 },
                { cycle: "2", label: "Cycle 2", tags: c["1"] || 0 },
                { cycle: "3+", label: "Cycle 3 or later", tags: c["2"] || 0 },
            ],
            push: push ? { pushed: pu["1"] || 0, failed: pu["0"] || 0, never: pu.none || 0 } : null,
        });
    } catch (error) {
        console.error("getRfidStockSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the RFID stock summary" });
    }
};

const STOCK_STAGES = ["notissued", "dept", "ricemill", "godown", "mls", "fps", "inactive"];

export const getRfidStock = async (req, res) => {
    try {
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const push = await hasPushColumns();
        const base = `SELECT ${TAG_COLS}${push ? ", push_status, " + clock("push_date") + " push_date, push_message" : ""} FROM tagsdata WHERE ${stateSql()}`;
        const where = ["1=1"];
        const params = {};
        if (STOCK_STAGES.includes(b.Stage)) { where.push("stage = :stage"); params.stage = b.Stage; }
        if (b.Cycle === "1") where.push("COALESCE(CycleNo, 0) = 0");
        else if (b.Cycle === "2") where.push("CycleNo = 1");
        else if (b.Cycle === "3+") where.push("CycleNo >= 2");
        if (push && b.Push === "1") where.push("push_status = '1'");
        else if (push && b.Push === "0") where.push("push_status = '0'");
        else if (push && b.Push === "none") where.push("push_status IS NULL");
        if (search) {
            where.push("(InternalID1 LIKE :s OR UniqueSerialNo LIKE :s OR TagBoxCode LIKE :s OR loc LIKE :s)");
            params.s = `%${search}%`;
        }
        const [[total], [filtered], rows] = await Promise.all([
            q(`SELECT COUNT(*) n FROM tagsdata WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM (${base}) t WHERE ${where.join(" AND ")}`, params),
            q(`SELECT * FROM (${base}) t WHERE ${where.join(" AND ")} ORDER BY SLNo DESC LIMIT ${length} OFFSET ${start}`, params),
        ]);
        const tags = await decorateTags(rows);
        const data = tags.map((t, i) => ({
            ...t,
            push: push && rows[i].push_status !== null && rows[i].push_status !== undefined
                ? { ok: String(rows[i].push_status) === "1", date: rows[i].push_date, message: rows[i].push_message } : null,
        }));
        return res.json({ draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n), data });
    } catch (error) {
        console.error("getRfidStock error:", error);
        return res.status(500).json({ message: "Unable to load RFID stock", error: error.message });
    }
};

/* --------------------------------------------------------- box stock */

export const getBoxStockSummary = async (req, res) => {
    try {
        const [stages, [sizes], settings] = await Promise.all([
            q(`SELECT ${boxStageCase()} stage, COUNT(*) n, COALESCE(SUM(TagsCount), 0) tags FROM tagboxs WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT COUNT(*) boxes, COALESCE(SUM(TagsCount), 0) tags, COALESCE(SUM(COALESCE(TagsCount, 0) = 0), 0) empty FROM tagboxs WHERE ${stateSql()}`),
            q("SELECT MaxCount FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1"),
        ]);
        const s = Object.fromEntries(stages.map((r) => [r.stage, { boxes: num(r.n), tags: num(r.tags) }]));
        const maxPerBox = num(settings[0]?.MaxCount) || null;
        return res.json({
            success: true,
            boxes: num(sizes.boxes), tags: num(sizes.tags), empty: num(sizes.empty), maxPerBox,
            fillPct: maxPerBox && num(sizes.boxes) ? Math.round((num(sizes.tags) / (maxPerBox * num(sizes.boxes))) * 1000) / 10 : null,
            byStage: [
                { stage: "unassigned", label: STAGE_LABELS.unassigned, ...(s.unassigned || { boxes: 0, tags: 0 }) },
                ...CHAIN.map((st) => ({ stage: st.key, label: st.label, ...(s[st.key] || { boxes: 0, tags: 0 }) })),
            ],
        });
    } catch (error) {
        console.error("getBoxStockSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the box stock summary" });
    }
};

const BOX_STAGE_KEYS = ["unassigned", "dept", "ricemill", "godown", "mls", "fps"];

export const getBoxStock = async (req, res) => {
    try {
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const base = `SELECT TagBoxCode, TagsCount, ${clock("TagBoxedDate")} packed, ${boxStageCase()} stage, ${boxLocationCase()} loc,
                             ${clock(boxLastMoveSql())} lastMove
                      FROM tagboxs WHERE ${stateSql()}`;
        const where = ["1=1"];
        const params = {};
        if (BOX_STAGE_KEYS.includes(b.Stage)) { where.push("stage = :stage"); params.stage = b.Stage; }
        if (b.Fill === "empty") where.push("COALESCE(TagsCount, 0) = 0");
        if (search) { where.push("(TagBoxCode LIKE :s OR loc LIKE :s)"); params.s = `%${search}%`; }
        const [[total], [filtered], rows] = await Promise.all([
            q(`SELECT COUNT(*) n FROM tagboxs WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM (${base}) t WHERE ${where.join(" AND ")}`, params),
            q(`SELECT * FROM (${base}) t WHERE ${where.join(" AND ")} ORDER BY packed DESC, TagBoxCode DESC LIMIT ${length} OFFSET ${start}`, params),
        ]);
        const codes = rows.map((r) => r.TagBoxCode).filter(Boolean);
        const [tagCounts, names] = await Promise.all([
            codes.length
                ? q(`SELECT TagBoxCode, COUNT(*) n, COALESCE(SUM(Status = '1'), 0) active FROM tagsdata WHERE ${stateSql()} AND TagBoxCode IN (:codes) GROUP BY TagBoxCode`, { codes })
                : [],
            partyNames(rows.map((r) => ({ party: PARTY_OF_STAGE[r.stage], code: r.loc }))),
        ]);
        const tc = new Map(tagCounts.map((t) => [t.TagBoxCode, t]));
        const data = rows.map((r) => {
            const t = tc.get(r.TagBoxCode) || { n: 0, active: 0 };
            return {
                box: r.TagBoxCode, tagsCount: num(r.TagsCount), tagsInBox: num(t.n), activeTags: num(t.active),
                packed: r.packed, lastMove: r.lastMove, stage: r.stage, stageLabel: STAGE_LABELS[r.stage] || r.stage,
                locationCode: r.loc || "", locationName: nameOf(names, PARTY_OF_STAGE[r.stage], r.loc),
            };
        });
        return res.json({ draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n), data });
    } catch (error) {
        console.error("getBoxStock error:", error);
        return res.status(500).json({ message: "Unable to load box stock", error: error.message });
    }
};

/* ---------------------------------------------------- reconciliation */

const reconStatus = (bags, tags) => (tags === 0 ? "No tags" : tags === bags ? "Matched" : tags < bags ? "Short" : "Excess");
const RECON_SORT = ["date", "bags", "tags", "difference", "id"];

export const getReconciliation = async (req, res) => {
    try {
        const b = req.body || {};
        const p = dtParams(b);
        const kind = ["uan", "dispatch"].includes(b.Kind) ? b.Kind : "cmr";
        const season = String(b.Season || "").trim().slice(0, 20);
        let rows = [];

        if (kind === "dispatch") {
            // our own dispatches: bags on the document vs tags loaded, and (after the receipt) tags received
            const [tbl] = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dispatches'");
            const list = num(tbl.n)
                ? await q(`SELECT DispatchID, DispatchNo, UanNo, Leg, Season, FromPartyType, FromCode, ToPartyType, ToCode, VehicleNo, ExpectedBags,
                                  TagsLoaded, TagsReceived, Status, ${clock("COALESCE(DispatchedOn, CreatedOn)")} d
                           FROM dispatches WHERE ${stateSql()} AND Status <> 'Cancelled' ${season ? "AND Season = :season" : ""}`, { season })
                : [];
            const names = await partyNames(list.flatMap((r) => [{ party: r.FromPartyType, code: r.FromCode }, { party: r.ToPartyType, code: r.ToCode }]));
            rows = list.map((r) => {
                const bags = num(r.ExpectedBags);
                const arrived = r.Status === "Received" || r.Status === "Received Short";
                const t = arrived ? num(r.TagsReceived) : num(r.TagsLoaded);
                return {
                    id: r.DispatchNo, dispatchId: r.DispatchID, uan: r.UanNo, season: r.Season, date: r.d, leg: r.Leg,
                    from: { code: r.FromCode, name: nameOf(names, r.FromPartyType, r.FromCode), label: PARTY_LABELS[r.FromPartyType] },
                    to: { code: r.ToCode, name: nameOf(names, r.ToPartyType, r.ToCode), label: PARTY_LABELS[r.ToPartyType] },
                    vehicle: r.VehicleNo, bags, loaded: num(r.TagsLoaded), received: num(r.TagsReceived), tags: t,
                    missing: arrived ? num(r.TagsLoaded) - num(r.TagsReceived) : 0,
                    difference: t - bags, status: reconStatus(bags, t), uanStatus: r.Status,
                };
            });
        } else if (kind === "cmr") {
            // rice mill -> godown loads: bags on the CMR vs tags moved on it
            const cmr = await q(
                `SELECT id, cmr_transaction_id, uan_number, season, miller_id, godown_id, vehicle_no, no_of_bags, status, ${clock("modified_date")} d
                 FROM mill_godown_details WHERE ${stateSql()} ${season ? "AND season = :season" : ""}`, { season });
            const ids = [...new Set(cmr.map((r) => r.cmr_transaction_id).filter(Boolean))];
            const tagRows = ids.length
                ? await q(`SELECT cmr_transaction_id c, COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND cmr_transaction_id IN (:ids) GROUP BY cmr_transaction_id`, { ids })
                : [];
            const tags = new Map(tagRows.map((t) => [t.c, num(t.n)]));
            const names = await partyNames(cmr.flatMap((r) => [{ party: "RM", code: r.miller_id }, { party: "GD", code: r.godown_id }]));
            rows = cmr.map((r) => {
                const bags = num(r.no_of_bags);
                const t = tags.get(r.cmr_transaction_id) || 0;
                return {
                    id: r.cmr_transaction_id || String(r.id), uan: r.uan_number, season: r.season, date: r.d,
                    from: { code: String(r.miller_id ?? ""), name: nameOf(names, "RM", r.miller_id) },
                    to: { code: String(r.godown_id ?? ""), name: nameOf(names, "GD", r.godown_id) },
                    vehicle: r.vehicle_no, bags, tags: t, difference: t - bags, status: reconStatus(bags, t),
                    uanStatus: String(r.status) === "1" ? "Completed" : "Pending",
                };
            });
        } else {
            // UANs pulled for rice mills: bags on the UAN vs tags carrying that UAN (tagsdata.RMFCIUan)
            const uans = await q(
                `SELECT slno, uan_number, miller_id, season, total, status, ${clock("created_date")} d
                 FROM millpendinguanno WHERE ${stateSql()} ${season ? "AND season = :season" : ""}`, { season });
            const list = [...new Set(uans.map((u) => u.uan_number).filter(Boolean))];
            const tagRows = list.length
                ? await q(`SELECT RMFCIUan u, COUNT(*) n FROM tagsdata WHERE ${stateSql()} AND RMFCIUan IN (:list) GROUP BY RMFCIUan`, { list })
                : [];
            const tags = new Map(tagRows.map((t) => [String(t.u), num(t.n)]));
            const names = await partyNames(uans.map((u) => ({ party: "RM", code: u.miller_id })));
            rows = uans.map((u) => {
                const bags = num(u.total);
                const t = tags.get(String(u.uan_number)) || 0;
                return {
                    id: u.uan_number, uan: u.uan_number, season: u.season, date: u.d,
                    from: { code: String(u.miller_id ?? ""), name: nameOf(names, "RM", u.miller_id) }, to: null,
                    vehicle: "", bags, tags: t, difference: t - bags, status: reconStatus(bags, t),
                    uanStatus: String(u.status) === "1" ? "Completed" : "Pending",
                };
            });
        }

        const counts = rows.reduce((c, r) => { c[r.status] = (c[r.status] || 0) + 1; return c; }, {});
        const totals = { bags: rows.reduce((a, r) => a + r.bags, 0), tags: rows.reduce((a, r) => a + r.tags, 0) };
        let filtered = rows;
        if (["Matched", "Short", "Excess", "No tags"].includes(b.Status)) filtered = filtered.filter((r) => r.status === b.Status);
        if (p.search) {
            const s = p.search.toLowerCase();
            filtered = filtered.filter((r) => [r.id, r.uan, r.vehicle, r.from?.code, r.from?.name, r.to?.code, r.to?.name].some((v) => String(v || "").toLowerCase().includes(s)));
        }
        const sortBy = RECON_SORT.includes(b.SortBy) ? b.SortBy : "date";
        return res.json({
            draw: p.draw, recordsTotal: rows.length, recordsFiltered: filtered.length,
            data: pageRows(filtered, p, sortBy, b.SortBy ? sortDirOf(b) : "desc"),
            kind, counts, totals,
        });
    } catch (error) {
        console.error("getReconciliation error:", error);
        return res.status(500).json({ message: "Unable to load the reconciliation", error: error.message });
    }
};
