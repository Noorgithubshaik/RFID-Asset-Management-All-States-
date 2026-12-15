// RFID Tracking and RFID Lifecycle (ported from "rfid-tracking-system new", rebuilt on this
// app's tables: tagsdata, tagsassignedhistory, cycleclosetagshistory, cycleclose, mill_godown_details).
//
//   GET  /tagTrackingRoutes/search?q=&type=auto|epc|qr|box|cmr|uan|vehicle
//   GET  /tagTrackingRoutes/tag?id=<InternalID1>      journey, stages, cycles of one tag
//   GET  /tagTrackingRoutes/samples                   identifiers to try on the tracking page
//   GET  /tagTrackingRoutes/activeSummary             counts for Active Cycles
//   POST /tagTrackingRoutes/activeCycles              DataTables: tags in the chain now
//   GET  /tagTrackingRoutes/completedSummary          counts for Completed Cycles
//   POST /tagTrackingRoutes/completedCycles           DataTables: closed cycles (one row per tag and cycle)
//   GET  /tagTrackingRoutes/reusedTags                tags that already closed a cycle (Cycle History)
//
// Everything is limited to the request's state (stateSql). Dates are sent as
// "YYYY-MM-DD HH:MM:SS" IST clock time: tagsdata / cycleclose dates as stored,
// tagsassignedhistory dates (stored in UTC) converted to IST.
// Names are looked up separately (no SQL joins: the code columns use different collations).
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";
import { STAGES, CHAIN, ACTIVE_STAGE_KEYS, STAGE_LABELS, stageByKey, stageCase, locationCase, lastMoveSql, normParty, MOVING_FROM_SQL } from "../config/tagStage.js";
import { hasPushColumns } from "../config/tagPushColumns.js";

const q = (sql, replacements = {}) => db.query(sql, { replacements, type: QueryTypes.SELECT });
const num = (v) => Number(v) || 0;
const CLOCK = "%Y-%m-%d %H:%i:%s";
const clock = (col) => `DATE_FORMAT(${col}, '${CLOCK}')`;
const istClock = (col) => `DATE_FORMAT(CONVERT_TZ(${col}, '+00:00', '+05:30'), '${CLOCK}')`;
const MAX_LIST = 500;
// A tag is "in transit" when its latest load has no unload yet. An older open load is stale:
// the tag was loaded again later (the unload was never recorded), so it is not on that truck.
// Use on an unaliased `FROM tagsassignedhistory` (the subquery refers to the table by name).
// Index idx_tah_tag_load (scripts/add-history-tag-index.mjs) keeps the subquery fast.
export const OPEN_LOAD = `FromPartyType IN ${MOVING_FROM_SQL} AND LoadDateTime IS NOT NULL AND UnLoadDateTime IS NULL
    AND NOT EXISTS (SELECT 1 FROM tagsassignedhistory nx WHERE nx.InternalID1 = tagsassignedhistory.InternalID1
        AND nx.TenantState = tagsassignedhistory.TenantState AND nx.LoadDateTime > tagsassignedhistory.LoadDateTime)`;

export const PARTY_LABELS = { DEPT: "Department", RM: "Rice Mill", GD: "Buffer Godown", ML: "MLS Point", FPS: "Fair Price Shop" };
export const PARTY_TABLE = {
    RM: { table: "rice_mills", id: "pcc_code", name: "pcc_name" },
    GD: { table: "godown", id: "pcc_code", name: "pcc_name" },
    ML: { table: "mls_point", id: "pcc_code", name: "pcc_name" },
    FPS: { table: "fair_price_shops", id: "pcc_code", name: "pcc_name" },
};

// [{ party, code }] -> Map("RM:209251484" -> "Sri ... Rice Mill")
export const partyNames = async (pairs) => {
    const want = {};
    pairs.forEach(({ party: raw, code }) => {
        const party = normParty(raw);
        if (!party || code === null || code === undefined || code === "") return;
        (want[party] = want[party] || new Set()).add(String(code));
    });
    const names = new Map();
    await Promise.all(Object.entries(want).map(async ([party, set]) => {
        const list = [...set];
        if (party === "DEPT") {
            // tags store the department ID (newer rows) or its code (older rows)
            const rows = await q(`SELECT DeptID, DeptCode, DeptName FROM department WHERE (DeptID IN (:list) OR DeptCode IN (:list)) AND ${stateSql()}`, { list });
            rows.forEach((r) => {
                if (r.DeptID) names.set(`DEPT:${r.DeptID}`, r.DeptName);
                if (r.DeptCode) names.set(`DEPT:${r.DeptCode}`, r.DeptName);
            });
            return;
        }
        const t = PARTY_TABLE[party];
        if (!t) return;
        const rows = await q(`SELECT ${t.id} id, ${t.name} name FROM ${t.table} WHERE ${t.id} IN (:list) AND ${stateSql()}`, { list });
        rows.forEach((r) => names.set(`${party}:${r.id}`, r.name));
    }));
    return names;
};
export const nameOf = (names, party, code) => (code ? names.get(`${normParty(party)}:${code}`) || "" : "");

// columns for one row of a tag list
export const TAG_COLS = `SLNo, InternalID1, UniqueSerialNo, TagBoxCode, CycleNo, Status,
    ${stageCase()} stage, ${locationCase()} loc, ${clock(lastMoveSql())} lastMove`;

// adds stage label, location name, cycle number and "in transit" to tag rows
export const decorateTags = async (rows) => {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.InternalID1).filter(Boolean);
    const [names, open] = await Promise.all([
        partyNames(rows.map((r) => ({ party: stageByKey[r.stage]?.party, code: r.loc }))),
        ids.length
            ? q(`SELECT DISTINCT InternalID1 FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD} AND InternalID1 IN (:ids)`, { ids })
            : [],
    ]);
    const inTransit = new Set(open.map((o) => o.InternalID1));
    return rows.map((r) => {
        const st = stageByKey[r.stage];
        // an open load in the history wins over the stage flags (older rows have loads but no flags)
        const transit = inTransit.has(r.InternalID1) && r.stage !== "inactive";
        return {
            epc: r.InternalID1,
            qr: r.UniqueSerialNo,
            box: r.TagBoxCode,
            cycle: num(r.CycleNo) + 1,
            stage: r.stage,
            stageLabel: STAGE_LABELS[r.stage] || r.stage,
            partyType: st ? st.party : null,
            locationCode: r.loc || "",
            locationName: st ? nameOf(names, st.party, r.loc) : "",
            lastMove: r.lastMove,
            inTransit: transit,
            status: transit ? "In Transit" : r.stage === "fps" ? "At Fair Price Shop (awaiting closure)" : STAGE_LABELS[r.stage],
        };
    });
};

/* ------------------------------------------------------------------ search */

const TYPES = ["auto", "epc", "qr", "box", "cmr", "uan", "vehicle"];
const tagsWhere = (where, params) =>
    q(`SELECT ${TAG_COLS} FROM tagsdata WHERE ${stateSql()} AND (${where}) ORDER BY SLNo LIMIT ${MAX_LIST + 1}`, params);
const tagsByIds = (ids) => (ids.length ? tagsWhere("InternalID1 IN (:ids)", { ids }) : Promise.resolve([]));
const historyTagIds = async (cmrIds) => {
    if (!cmrIds.length) return [];
    const rows = await q(`SELECT DISTINCT InternalID1 FROM tagsassignedhistory WHERE ${stateSql()} AND cmr_transaction_id IN (:cmrIds) AND InternalID1 IS NOT NULL LIMIT ${MAX_LIST + 1}`, { cmrIds });
    return rows.map((r) => r.InternalID1);
};

// our own dispatches (DispatchController): tags loaded on the trucks that match
let dispatchTables = { ok: null, at: 0 };
const hasDispatchTables = async () => {
    if (dispatchTables.ok !== null && Date.now() - dispatchTables.at < 60000) return dispatchTables.ok;
    const [r] = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('dispatches', 'dispatch_tags')");
    dispatchTables = { ok: num(r.n) === 2, at: Date.now() };
    return dispatchTables.ok;
};
const dispatchTagIds = async (where, params) => {
    if (!(await hasDispatchTables())) return { ids: [], trucks: [] };
    const trucks = await q(`SELECT DispatchID, DispatchNo FROM dispatches WHERE ${stateSql()} AND Status <> 'Cancelled' AND (${where}) LIMIT 200`, params);
    if (!trucks.length) return { ids: [], trucks };
    const rows = await q(`SELECT DISTINCT InternalID1 FROM dispatch_tags WHERE DispatchID IN (:dids) LIMIT ${MAX_LIST + 1}`, { dids: trucks.map((t) => t.DispatchID) });
    return { ids: rows.map((r) => r.InternalID1), trucks };
};
const merge = (...lists) => [...new Set(lists.flat().filter(Boolean))];

const searchBy = {
    epc: async (v) => ({ rows: await tagsWhere("InternalID1 = :v OR EPC = :v", { v }), label: "tag" }),
    qr: async (v) => ({ rows: await tagsWhere("UniqueSerialNo = :v", { v }), label: "tag" }),
    box: async (v) => {
        // tags in the box now, plus tags that left it at a cycle close
        const past = await q(`SELECT DISTINCT InternalID1 FROM cycleclosetagshistory WHERE ${stateSql()} AND LastTagBoxCode = :v LIMIT ${MAX_LIST + 1}`, { v });
        const rows = await tagsWhere(`TagBoxCode = :v${past.length ? " OR InternalID1 IN (:past)" : ""}`, { v, past: past.map((p) => p.InternalID1) });
        return { rows, label: `tags in box ${v}` };
    },
    cmr: async (v) => {
        const own = await dispatchTagIds("DispatchNo = :v", { v });
        return { rows: await tagsByIds(merge(await historyTagIds([v]), own.ids)), label: `tags on ${own.trucks.length ? "dispatch" : "CMR"} ${v}` };
    },
    uan: async (v) => {
        const cmr = await q(`SELECT DISTINCT cmr_transaction_id c FROM mill_godown_details WHERE ${stateSql()} AND uan_number = :v AND cmr_transaction_id IS NOT NULL`, { v });
        const own = await dispatchTagIds("UanNo = :v", { v });
        const fromCmr = merge(await historyTagIds(cmr.map((c) => c.c)), own.ids);
        const rows = await tagsWhere(`RMFCIUan = :v OR FCIMSUan = :v${fromCmr.length ? " OR InternalID1 IN (:fromCmr)" : ""}`, { v, fromCmr });
        return { rows, label: `tags on UAN ${v}` };
    },
    vehicle: async (v) => {
        const plate = v.toUpperCase().replace(/\s+/g, "");
        const cmr = await q(`SELECT DISTINCT cmr_transaction_id c FROM mill_godown_details WHERE ${stateSql()} AND REPLACE(UPPER(vehicle_no), ' ', '') = :plate AND cmr_transaction_id IS NOT NULL`, { plate });
        const own = await dispatchTagIds("REPLACE(UPPER(VehicleNo), ' ', '') = :plate", { plate });
        const docs = merge(cmr.map((c) => c.c), own.trucks.map((t) => t.DispatchNo));
        const trips = `${docs.length} trip${docs.length === 1 ? "" : "s"}`;
        return {
            rows: await tagsByIds(merge(await historyTagIds(cmr.map((c) => c.c)), own.ids)),
            label: `tags carried by vehicle ${v} (${trips})`,
            note: docs.length ? `Vehicle ${v} made ${trips} (${docs.slice(0, 3).join(", ")}${docs.length > 3 ? ", …" : ""}), but no tag movements were recorded on them.` : "",
        };
    },
};

// a tag that is no longer in tagsdata, but still has closures or movements
const formerTag = async (id) => {
    const [closed] = await q(`SELECT InternalID1, MAX(UniqueSerialNo) qr, MAX(LastCycleNo) lastCycle FROM cycleclosetagshistory WHERE ${stateSql()} AND (InternalID1 = :id OR UniqueSerialNo = :id) GROUP BY InternalID1 LIMIT 1`, { id });
    if (closed) return { InternalID1: closed.InternalID1, UniqueSerialNo: closed.qr, CycleNo: num(closed.lastCycle) + 1 };
    const [moved] = await q(`SELECT InternalID1 FROM tagsassignedhistory WHERE ${stateSql()} AND InternalID1 = :id LIMIT 1`, { id });
    return moved ? { InternalID1: moved.InternalID1, UniqueSerialNo: null, CycleNo: 0 } : null;
};
const FORMER_STATUS = "Not in Tags Data";

export const searchTags = async (req, res) => {
    try {
        const value = String(req.query.q || "").trim().slice(0, 100);
        const type = TYPES.includes(req.query.type) ? req.query.type : "auto";
        if (!value) return res.status(400).json({ success: false, message: "Enter an EPC, QR code, box ID, CMR, UAN or vehicle number." });

        const order = type === "auto" ? ["epc", "qr", "box", "cmr", "uan", "vehicle"] : [type];
        let note = "";
        for (const t of order) {
            const { rows, label, note: why } = await searchBy[t](value);
            if (why && !note) note = why;
            if (!rows.length) continue;
            const truncated = rows.length > MAX_LIST;
            const tags = await decorateTags(rows.slice(0, MAX_LIST));
            if ((t === "epc" || t === "qr") && tags.length === 1) {
                return res.json({ success: true, kind: "tag", matchedBy: t, tag: tags[0] });
            }
            return res.json({
                success: true, kind: "list", matchedBy: t, truncated,
                label: `${tags.length.toLocaleString("en-IN")}${truncated ? "+" : ""} ${label}`, tags,
            });
        }
        // EPC / QR of a tag that left tagsdata but still has a history
        if (order.includes("epc") || order.includes("qr")) {
            const former = await formerTag(value);
            if (former) {
                return res.json({
                    success: true, kind: "tag", matchedBy: "history",
                    tag: { epc: former.InternalID1, qr: former.UniqueSerialNo, box: null, cycle: former.CycleNo + 1, stage: "former", stageLabel: FORMER_STATUS, locationCode: "", locationName: "", lastMove: null, inTransit: false, status: FORMER_STATUS },
                });
            }
        }
        return res.json({ success: true, kind: "none", label: value, note });
    } catch (error) {
        console.error("searchTags error:", error);
        return res.status(500).json({ success: false, message: "Unable to search tags" });
    }
};

/* ------------------------------------------------------------- one tag */

export const getTagJourney = async (req, res) => {
    try {
        const id = String(req.query.id || "").trim().slice(0, 100);
        if (!id) return res.status(400).json({ success: false, message: "Tag ID is required" });

        const stageCols = STAGES.map((s) => `${s.code}, ${s.flag}, ${clock(s.date)} ${s.date}`).join(", ");
        let [tagRow] = await q(
            `SELECT SLNo, InternalID1, UniqueSerialNo, TagBoxCode, CycleNo, Status, RMFCIUan, FCIMSUan, TagAddedBy,
                    ${clock("CreatedDate")} CreatedDate, ${stageCase()} stage, ${locationCase()} loc, ${stageCols}
             FROM tagsdata WHERE ${stateSql()} AND (InternalID1 = :id OR EPC = :id OR UniqueSerialNo = :id) LIMIT 1`,
            { id }
        );
        // removed from tagsdata, but its closures / movements are still there
        let former = false;
        if (!tagRow) {
            const f = await formerTag(id);
            if (f) {
                former = true;
                tagRow = { SLNo: null, ...f, TagBoxCode: null, Status: null, stage: "former", loc: null, CreatedDate: null };
            }
        }
        if (!tagRow) return res.status(404).json({ success: false, message: `No tag found for "${id}" in this state` });
        const epc = tagRow.InternalID1;

        const [closures, history, pushInfo] = await Promise.all([
            q(`SELECT LastTagBoxCode, LastCycleNo, CycleCloseID, ${clock("CloseDate")} CloseDate
               FROM cycleclosetagshistory WHERE ${stateSql()} AND InternalID1 = :epc ORDER BY CloseDate, CycleCloseTagID`, { epc }),
            q(`SELECT SlNo, TagBoxID, cmr_transaction_id, LoadType, FromPartyType, FromCode, ToPartyType, ToCode, Season, CycleNo,
                      ${istClock("LoadDateTime")} LoadDateTime, ${istClock("UnLoadDateTime")} UnLoadDateTime
               FROM tagsassignedhistory WHERE ${stateSql()} AND InternalID1 = :epc
               ORDER BY LoadDateTime, SlNo LIMIT 2000`, { epc }),
            (async () => (!former && (await hasPushColumns())
                ? (await q(`SELECT push_status, ${clock("push_date")} push_date, push_message FROM tagsdata WHERE SLNo = :sl`, { sl: tagRow.SLNo }))[0]
                : null))(),
        ]);

        const cmrIds = [...new Set(history.map((h) => h.cmr_transaction_id).filter(Boolean))];
        const cmrRows = cmrIds.length
            ? await q(`SELECT cmr_transaction_id, vehicle_no, uan_number, no_of_bags, season FROM mill_godown_details WHERE ${stateSql()} AND cmr_transaction_id IN (:cmrIds)`, { cmrIds })
            : [];
        const cmrInfo = new Map(cmrRows.map((c) => [c.cmr_transaction_id, c]));
        // our own dispatches carry the vehicle and UAN of the document number
        if (cmrIds.length && (await hasDispatchTables())) {
            const own = await q(`SELECT DispatchNo, VehicleNo, UanNo, Season, ExpectedBags FROM dispatches WHERE ${stateSql()} AND DispatchNo IN (:cmrIds)`, { cmrIds });
            own.forEach((d) => cmrInfo.set(d.DispatchNo, { vehicle_no: d.VehicleNo, uan_number: d.UanNo, season: d.Season, no_of_bags: d.ExpectedBags }));
        }

        const names = await partyNames([
            ...STAGES.map((s) => ({ party: s.party, code: tagRow[s.code] })),
            ...history.flatMap((h) => [{ party: h.FromPartyType, code: h.FromCode }, { party: h.ToPartyType, code: h.ToCode }]),
        ]);
        const place = (raw, code) => {
            const party = normParty(raw);
            const name = nameOf(names, party, code);
            return { party, partyLabel: PARTY_LABELS[party] || party || "", code: code || "", name };
        };

        // which cycle an event belongs to: closures before it + 1
        const closeDates = closures.map((c) => c.CloseDate).filter(Boolean);
        const cycleAt = (date) => (date ? closeDates.filter((d) => d < date).length + 1 : num(tagRow.CycleNo) + 1);

        const events = [];
        if (tagRow.CreatedDate) {
            events.push({ date: tagRow.CreatedDate, kind: "registered", title: "Tag registered", detail: tagRow.TagAddedBy ? `Added by ${tagRow.TagAddedBy}` : "" });
        }
        // assignments recorded in the history (LoadType 'Assign') replace the tagsdata dates of
        // that stage: the history keeps every cycle, tagsdata only the latest
        const assignedInHistory = new Set(history.filter((h) => h.LoadType === "Assign").map((h) => normParty(h.ToPartyType)));
        CHAIN.forEach((s) => {
            if (!tagRow[s.date] || assignedInHistory.has(s.party)) return;
            const p = place(s.party, tagRow[s.code]);
            events.push({ date: tagRow[s.date], kind: "assigned", stage: s.key, title: `Assigned to ${s.label}`, ...p });
        });
        history.forEach((h) => {
            const from = place(h.FromPartyType, h.FromCode);
            const to = place(h.ToPartyType, h.ToCode);
            const c = cmrInfo.get(h.cmr_transaction_id) || {};
            const common = { box: h.TagBoxID, cmr: h.cmr_transaction_id || "", vehicle: c.vehicle_no || "", uan: c.uan_number || "", season: h.Season || c.season || "", historyId: h.SlNo };
            if (h.LoadType === "Assign") {
                // a tag box assigned to a department / rice mill: one step, not a load + unload
                const stage = CHAIN.find((s) => s.party === normParty(h.ToPartyType));
                events.push({
                    date: h.UnLoadDateTime || h.LoadDateTime, kind: "assigned", stage: stage?.key,
                    title: `Assigned to ${to.partyLabel || "–"}`, detail: from.code ? `From ${from.partyLabel} ${from.name || from.code}` : "",
                    ...to, ...common,
                });
                return;
            }
            if (h.LoadDateTime) {
                events.push({
                    date: h.LoadDateTime, kind: "load",
                    title: `Loaded at ${from.partyLabel || "–"}${to.party ? ` for ${to.partyLabel}` : ""}`,
                    from, to, ...common,
                });
            }
            if (h.UnLoadDateTime) {
                events.push({ date: h.UnLoadDateTime, kind: "unload", title: `Unloaded at ${to.partyLabel || "–"}`, from, to, ...common });
            }
        });
        closures.forEach((c) => {
            events.push({
                date: c.CloseDate, kind: "closed", title: `Cycle ${num(c.LastCycleNo) + 1} closed`,
                detail: `Close ID ${c.CycleCloseID}${c.LastTagBoxCode ? ` · box ${c.LastTagBoxCode}` : ""}`, closeId: c.CycleCloseID,
            });
        });
        events.sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")) || (a.kind === "closed") - (b.kind === "closed"));
        events.forEach((e) => {
            // a close belongs to the cycle it closes
            e.cycle = e.kind === "closed" ? closeDates.filter((d) => d < e.date).length + 1 : cycleAt(e.date);
        });

        // cycles: closed ones, then the current one
        const cycles = closures.map((c, i) => {
            const n = i + 1;
            const inCycle = events.filter((e) => e.cycle === n);
            const start = (inCycle.find((e) => e.date) || {}).date || (i > 0 ? closures[i - 1].CloseDate : tagRow.CreatedDate) || null;
            const codes = new Set(inCycle.flatMap((e) => [e.code, e.to?.code, e.from?.code]).filter(Boolean));
            return {
                cycle: num(c.LastCycleNo) + 1, start, end: c.CloseDate, status: "Closed", box: c.LastTagBoxCode,
                closeId: c.CycleCloseID, events: inCycle.length, locations: codes.size, durationDays: days(start, c.CloseDate),
            };
        });
        const currentNo = num(tagRow.CycleNo) + 1;
        const current = events.filter((e) => e.cycle === closures.length + 1);
        const tag = former
            ? { epc, qr: tagRow.UniqueSerialNo, box: null, cycle: num(tagRow.CycleNo) + 1, stage: "former", stageLabel: FORMER_STATUS, partyType: null, locationCode: "", locationName: "", inTransit: false, status: FORMER_STATUS }
            : (await decorateTags([{ ...tagRow, lastMove: null }]))[0];
        // a removed tag has no current cycle, only its closed ones (unless it never closed one)
        if (!former || !cycles.length) cycles.push({
            cycle: currentNo,
            start: (current.find((e) => e.date) || {}).date || (closures.length ? closures[closures.length - 1].CloseDate : tagRow.CreatedDate) || null,
            end: null, status: tag.status, current: true, box: tagRow.TagBoxCode,
            events: current.length, locations: new Set(current.flatMap((e) => [e.code, e.to?.code]).filter(Boolean)).size,
        });

        // stage strip for the current cycle
        const reachedIdx = CHAIN.findIndex((s) => s.key === tagRow.stage);
        const steps = [
            { key: "registered", label: "Registered", reached: true, date: tagRow.CreatedDate },
            ...CHAIN.map((s, i) => {
                const reached = reachedIdx >= 0 && i <= reachedIdx;
                const p = reached ? place(s.party, tagRow[s.code]) : {};
                return { key: s.key, label: s.label, reached, current: i === reachedIdx, date: reached ? tagRow[s.date] : null, code: p.code || "", name: p.name || "" };
            }),
        ];

        return res.json({
            success: true,
            tag: {
                ...tag,
                status: tag.status,
                former,
                active: String(tagRow.Status) === "1",
                createdDate: tagRow.CreatedDate,
                addedBy: tagRow.TagAddedBy || "",
                uanRmToGodown: tagRow.RMFCIUan || "",
                uanGodownToMls: tagRow.FCIMSUan || "",
                push: pushInfo && pushInfo.push_status !== null && pushInfo.push_status !== undefined
                    ? { ok: String(pushInfo.push_status) === "1", date: pushInfo.push_date, message: pushInfo.push_message } : null,
                lastMove: [...events].reverse().find((e) => e.kind !== "closed" && e.date)?.date || null,
            },
            steps,
            cycles,
            events,
        });
    } catch (error) {
        console.error("getTagJourney error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the tag journey" });
    }
};

const days = (from, to) => {
    if (!from || !to) return null;
    const a = new Date(String(from).replace(" ", "T"));
    const b = new Date(String(to).replace(" ", "T"));
    if (isNaN(a) || isNaN(b)) return null;
    return Math.max(0, Math.round((b - a) / 86400000));
};

/* ------------------------------------------------------------- samples */

export const getTrackingSamples = async (req, res) => {
    try {
        const one = async (sql, params = {}) => (await q(sql, params))[0];
        const [atFps, transit, closed, box, cmr, vehicle] = await Promise.all([
            one(`SELECT InternalID1 v FROM tagsdata WHERE ${stateSql()} AND ${stageCase()} = 'fps' LIMIT 1`),
            one(`SELECT InternalID1 v FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD} ORDER BY SlNo DESC LIMIT 1`),
            one(`SELECT InternalID1 v FROM cycleclosetagshistory WHERE ${stateSql()} ORDER BY CloseDate DESC LIMIT 1`),
            one(`SELECT TagBoxCode v FROM tagsdata WHERE ${stateSql()} AND TagBoxCode IS NOT NULL AND TagBoxCode <> '' ORDER BY SLNo DESC LIMIT 1`),
            one(`SELECT cmr_transaction_id v FROM tagsassignedhistory WHERE ${stateSql()} AND cmr_transaction_id IS NOT NULL AND cmr_transaction_id <> '' ORDER BY SlNo DESC LIMIT 1`),
            // a vehicle whose trip has tag movements
            (async () => {
                const cmrIds = (await q(`SELECT DISTINCT cmr_transaction_id c FROM tagsassignedhistory WHERE ${stateSql()} AND cmr_transaction_id IS NOT NULL AND cmr_transaction_id <> '' LIMIT 500`)).map((x) => x.c);
                return cmrIds.length
                    ? one(`SELECT vehicle_no v FROM mill_godown_details WHERE ${stateSql()} AND cmr_transaction_id IN (:cmrIds) AND vehicle_no IS NOT NULL AND vehicle_no <> '' LIMIT 1`, { cmrIds })
                    : null;
            })(),
        ]);
        const samples = [
            atFps && { label: "Tag at a fair price shop", value: atFps.v, type: "epc" },
            transit && { label: "Tag in transit", value: transit.v, type: "epc" },
            closed && { label: "Tag with a closed cycle", value: closed.v, type: "epc" },
            box && { label: "Tag box", value: box.v, type: "box" },
            cmr && { label: "CMR transaction", value: cmr.v, type: "cmr" },
            vehicle && { label: "Vehicle", value: vehicle.v, type: "vehicle" },
        ].filter(Boolean);
        return res.json({ success: true, samples });
    } catch (error) {
        console.error("getTrackingSamples error:", error);
        return res.status(500).json({ success: false, message: "Unable to load samples" });
    }
};

/* ------------------------------------------------------- active cycles */

const ACTIVE_BASE = () => `SELECT SLNo, InternalID1, UniqueSerialNo, TagBoxCode, CycleNo, Status,
        ${stageCase()} stage, ${locationCase()} loc, ${clock(lastMoveSql())} lastMove,
        ${clock("NULLIF(LEAST(COALESCE(DateAssignedDEPT, '9999-12-31'), COALESCE(DateAssignedRM, '9999-12-31'), COALESCE(CreatedDate, '9999-12-31')), '9999-12-31')")} firstDate
    FROM tagsdata WHERE ${stateSql()}`;

export const getActiveSummary = async (req, res) => {
    try {
        const [byStage, transit, reused] = await Promise.all([
            q(`SELECT ${stageCase()} stage, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD}`),
            q(`SELECT COUNT(*) n FROM (${ACTIVE_BASE()}) t WHERE stage IN (:keys) AND CycleNo > 0`, { keys: ACTIVE_STAGE_KEYS }),
        ]);
        const s = Object.fromEntries(byStage.map((x) => [x.stage, num(x.n)]));
        return res.json({
            success: true,
            active: ACTIVE_STAGE_KEYS.reduce((t, k) => t + (s[k] || 0), 0),
            inTransit: num(transit[0]?.n),
            reused: num(reused[0]?.n),
            inactive: s.inactive || 0,
            notIssued: s.notissued || 0,
            byStage: CHAIN.map((st) => ({ stage: st.key, label: st.label, tags: s[st.key] || 0 })),
        });
    } catch (error) {
        console.error("getActiveSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the active cycle summary" });
    }
};

export const dtParams = (body) => {
    const start = Math.max(parseInt(body.start, 10) || 0, 0);
    let length = parseInt(body.length, 10) || 10;
    if (length < 1 || length > 1000) length = 1000;
    return { start, length, draw: parseInt(body.draw, 10) || 0, search: String(body.search?.value || "").trim().slice(0, 100) };
};

export const getActiveCycles = async (req, res) => {
    try {
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const where = ["stage IN (:keys)"];
        const params = { keys: ACTIVE_STAGE_KEYS };
        if (ACTIVE_STAGE_KEYS.includes(b.Stage)) { where.push("stage = :stage"); params.stage = b.Stage; }
        if (b.Cycle === "1") where.push("COALESCE(CycleNo, 0) = 0");
        else if (b.Cycle === "2") where.push("CycleNo = 1");
        else if (b.Cycle === "3+") where.push("CycleNo >= 2");
        if (search) {
            where.push("(InternalID1 LIKE :s OR UniqueSerialNo LIKE :s OR TagBoxCode LIKE :s OR loc LIKE :s)");
            params.s = `%${search}%`;
        }
        if (b.InTransit === "1" || b.InTransit === "0") {
            const open = await q(`SELECT DISTINCT InternalID1 FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD}`);
            const ids = open.map((o) => o.InternalID1);
            if (b.InTransit === "1") {
                if (!ids.length) return res.json({ draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
                where.push("InternalID1 IN (:openIds)");
            } else if (ids.length) {
                where.push("InternalID1 NOT IN (:openIds)");
            }
            params.openIds = ids;
        }

        const base = ACTIVE_BASE();
        const [[total], [filtered], rows] = await Promise.all([
            q(`SELECT COUNT(*) n FROM (${base}) t WHERE stage IN (:keys)`, { keys: ACTIVE_STAGE_KEYS }),
            q(`SELECT COUNT(*) n FROM (${base}) t WHERE ${where.join(" AND ")}`, params),
            q(`SELECT * FROM (${base}) t WHERE ${where.join(" AND ")} ORDER BY lastMove DESC, SLNo DESC LIMIT ${length} OFFSET ${start}`, params),
        ]);

        // cycle start = last close for re-used tags, else the first assignment
        const reusedIds = rows.filter((r) => num(r.CycleNo) > 0).map((r) => r.InternalID1);
        const lastClose = reusedIds.length
            ? new Map((await q(`SELECT InternalID1, ${clock("MAX(CloseDate)")} d FROM cycleclosetagshistory WHERE ${stateSql()} AND InternalID1 IN (:reusedIds) GROUP BY InternalID1`, { reusedIds })).map((x) => [x.InternalID1, x.d]))
            : new Map();
        const tags = await decorateTags(rows);
        const data = tags.map((t, i) => ({ ...t, cycleStart: lastClose.get(rows[i].InternalID1) || rows[i].firstDate || null }));
        return res.json({ draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n), data });
    } catch (error) {
        console.error("getActiveCycles error:", error);
        return res.status(500).json({ message: "Unable to load active cycles", error: error.message });
    }
};

/* ---------------------------------------------------- completed cycles */

// start date, locations visited and duration of each closed cycle in `rows`
const enrichClosed = async (rows) => {
    const ids = [...new Set(rows.map((r) => r.InternalID1).filter(Boolean))];
    if (!ids.length) return rows;
    const [allClose, hist] = await Promise.all([
        q(`SELECT InternalID1, ${clock("CloseDate")} d FROM cycleclosetagshistory WHERE ${stateSql()} AND InternalID1 IN (:ids) ORDER BY CloseDate`, { ids }),
        q(`SELECT InternalID1, ToCode, FromCode, ${istClock("LoadDateTime")} l FROM tagsassignedhistory WHERE ${stateSql()} AND InternalID1 IN (:ids) AND LoadDateTime IS NOT NULL ORDER BY LoadDateTime`, { ids }),
    ]);
    const closesOf = new Map();
    allClose.forEach((c) => closesOf.set(c.InternalID1, [...(closesOf.get(c.InternalID1) || []), c.d]));
    const histOf = new Map();
    hist.forEach((h) => histOf.set(h.InternalID1, [...(histOf.get(h.InternalID1) || []), h]));
    return rows.map((r) => {
        const prev = (closesOf.get(r.InternalID1) || []).filter((d) => d < r.closeDate).pop() || "";
        const moves = (histOf.get(r.InternalID1) || []).filter((h) => h.l > prev && h.l <= r.closeDate);
        const startDate = moves.length ? moves[0].l : prev || null;
        const visited = new Set(moves.flatMap((h) => [h.FromCode, h.ToCode]).filter(Boolean)).size;
        return { ...r, startDate, visited, durationDays: days(startDate, r.closeDate) };
    });
};

const closedRow = (r) => ({
    id: r.CycleCloseTagID, epc: r.InternalID1, qr: r.UniqueSerialNo, box: r.LastTagBoxCode,
    cycle: num(r.LastCycleNo) + 1, closeId: r.CycleCloseID, closeDate: r.closeDate, InternalID1: r.InternalID1,
});

export const getCompletedSummary = async (req, res) => {
    try {
        const [[counts], [closings], [repeat], latest] = await Promise.all([
            q(`SELECT COUNT(*) n, COUNT(DISTINCT InternalID1) tags FROM cycleclosetagshistory WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM cycleclose WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM (SELECT InternalID1 FROM cycleclosetagshistory WHERE ${stateSql()} GROUP BY InternalID1 HAVING COUNT(*) > 1) x`),
            q(`SELECT CycleCloseTagID, InternalID1, ${clock("CloseDate")} closeDate FROM cycleclosetagshistory WHERE ${stateSql()} ORDER BY CloseDate DESC LIMIT 1000`),
        ]);
        const enriched = await enrichClosed(latest);
        const durations = enriched.map((r) => r.durationDays).filter((d) => d !== null);
        return res.json({
            success: true,
            completed: num(counts.n),
            tags: num(counts.tags),
            closings: num(closings.n),
            reusedTags: num(repeat.n),
            avgDurationDays: durations.length ? Math.round(durations.reduce((a, d) => a + d, 0) / durations.length) : null,
            avgBasedOn: durations.length,
        });
    } catch (error) {
        console.error("getCompletedSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the completed cycle summary" });
    }
};

const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const getCompletedCycles = async (req, res) => {
    try {
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const where = [stateSql()];
        const params = {};
        if (search) {
            where.push("(InternalID1 LIKE :s OR UniqueSerialNo LIKE :s OR LastTagBoxCode LIKE :s OR CycleCloseID LIKE :s)");
            params.s = `%${search}%`;
        }
        if (/^\d{1,4}$/.test(String(b.Cycle || ""))) { where.push("LastCycleNo = :cyc"); params.cyc = Number(b.Cycle) - 1; }
        if (isYmd(b.FromDate)) { where.push("DATE(CloseDate) >= :from"); params.from = b.FromDate; }
        if (isYmd(b.ToDate)) { where.push("DATE(CloseDate) <= :to"); params.to = b.ToDate; }

        const [[total], [filtered], rows] = await Promise.all([
            q(`SELECT COUNT(*) n FROM cycleclosetagshistory WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM cycleclosetagshistory WHERE ${where.join(" AND ")}`, params),
            q(`SELECT CycleCloseTagID, InternalID1, UniqueSerialNo, LastTagBoxCode, LastCycleNo, CycleCloseID, ${clock("CloseDate")} closeDate
               FROM cycleclosetagshistory WHERE ${where.join(" AND ")} ORDER BY CloseDate DESC, CycleCloseTagID DESC LIMIT ${length} OFFSET ${start}`, params),
        ]);
        const data = (await enrichClosed(rows.map((r) => ({ ...closedRow(r) })))).map(({ InternalID1, ...rest }) => rest);
        return res.json({ draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n), data });
    } catch (error) {
        console.error("getCompletedCycles error:", error);
        return res.status(500).json({ message: "Unable to load completed cycles", error: error.message });
    }
};

/* ---------------------------------------------------- re-used tags */

export const getReusedTags = async (req, res) => {
    try {
        const rows = await q(
            `SELECT InternalID1 epc, MAX(UniqueSerialNo) qr, COUNT(*) closed, ${clock("MAX(CloseDate)")} lastClose
             FROM cycleclosetagshistory WHERE ${stateSql()} AND InternalID1 IS NOT NULL
             GROUP BY InternalID1 ORDER BY closed DESC, lastClose DESC LIMIT 6`
        );
        return res.json({ success: true, tags: rows.map((r) => ({ ...r, closed: num(r.closed) })) });
    } catch (error) {
        console.error("getReusedTags error:", error);
        return res.status(500).json({ success: false, message: "Unable to load re-used tags" });
    }
};
