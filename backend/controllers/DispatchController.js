// Dispatch: our own CMR / UAN documents and truck tracking (no outside system).
//
// Legs                         document   tags must be at   on receipt the tags move to
//   RM_GD  rice mill -> godown   CMR-…      the rice mill     the godown (FCIID, RMFCIUan = UAN)
//   GD_ML  godown -> MLS point   GDO-…      the godown        the MLS point (MSID, FCIMSUan = UAN)
//   ML_FPS MLS point -> FPS      MLO-…      the MLS point     the fair price shop (RationShopID)
//
// Life of a dispatch: Created (load tags) -> In Transit (dispatched: a Load row per tag in
// tagsassignedhistory with the document number) -> Received / Received Short (an Unload on every
// received tag; tags that did not arrive are "Missing" and stay in transit). A Created dispatch can
// be cancelled.
//
//   GET  /dispatchRoutes/options             legs, enabled seasons, current season
//   GET  /dispatchRoutes/locations?type=&q=  location search for the form
//   GET  /dispatchRoutes/summary?season=     counts per status and leg
//   POST /dispatchRoutes/list                DataTables
//   GET  /dispatchRoutes/get/:id             the dispatch, its tags and a check of the counts
//   POST /dispatchRoutes/create              (Dispatch add)
//   POST /dispatchRoutes/update/:id          (Dispatch edit)   only while Created
//   POST /dispatchRoutes/addTags/:id         (Dispatch edit)   { codes: [EPC | QR], boxes: [box ID] }
//   POST /dispatchRoutes/removeTags/:id      (Dispatch edit)   { epcs: [...] }, only while Created
//   POST /dispatchRoutes/dispatch/:id        (Dispatch edit)   truck leaves
//   POST /dispatchRoutes/receive/:id         (Dispatch edit)   { all: true } or { codes: [...] }, finish: true closes it
//   POST /dispatchRoutes/cancel/:id          (Dispatch delete) only while Created
//   POST /dispatchRoutes/acknowledge/:id     (Dispatch edit)   truck sheet acknowledgement: moisture / FAQ readings, once per dispatch
//   GET  /dispatchRoutes/cmrSummary?season=&leg=   delivered totals per starting location (Milling CMR view)
// The list also takes Ack ("Pending" | "Acknowledged"), AckDue, FromDate, ToDate (YYYY-MM-DD).
// Delivery details (way bill, driver licence, grade, bag type, broken %, last consignment, fine rice, net weight)
// and the acknowledgement columns come from: node scripts/add-dispatch-details.mjs
//
// tagsdata dates are IST clock time (NOW()), tagsassignedhistory dates UTC (UTC_TIMESTAMP()),
// the same as the rest of the app.
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql, currentState, DEFAULT_STATE } from "../config/stateContext.js";
import { requireOffice } from "../config/officeAuth.js";
import { stageCase, locationCase, STAGE_LABELS } from "../config/tagStage.js";
import { partyNames, nameOf, decorateTags, dtParams, PARTY_LABELS, PARTY_TABLE } from "./TagTrackingController.js";

const num = (v) => Number(v) || 0;
const numOrNull = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const CLOCK = "%Y-%m-%d %H:%i:%s";
const clock = (col) => `DATE_FORMAT(${col}, '${CLOCK}')`;
const stateNow = () => currentState() || DEFAULT_STATE;
const q = (sql, replacements = {}, transaction) => db.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
const run = (sql, replacements = {}, transaction) => db.query(sql, { replacements, transaction });

export const LEGS = {
    RM_GD: { key: "RM_GD", prefix: "CMR", label: "Rice mill → Buffer godown (CMR)", from: "RM", to: "GD", fromStage: "ricemill", toStage: "godown" },
    GD_ML: { key: "GD_ML", prefix: "GDO", label: "Buffer godown → MLS point", from: "GD", to: "ML", fromStage: "godown", toStage: "mls" },
    ML_FPS: { key: "ML_FPS", prefix: "MLO", label: "MLS point → Fair price shop", from: "ML", to: "FPS", fromStage: "mls", toStage: "fps" },
};
// what a received tag / box gets at its destination
const ARRIVE = {
    godown: { tag: "FCIID = :to, FCIAssignedStatus = '1', DateAssignedFCI = NOW(), RMFCIUan = :uan", box: "FCIID = :to, FCIAssignedStatus = '1', DateAssignedFCI = NOW()" },
    mls: { tag: "MSID = :to, MLSAssignedStatus = '1', DateAssignedMLS = NOW(), FCIMSUan = :uan", box: "MSID = :to, MLSAssignedStatus = '1', DateAssignedMLS = NOW()" },
    fps: { tag: "RationShopID = :to, RSAssignedStatus = '1', DateAssignedRS = NOW()", box: "RationShopID = :to, RSAssignedStatus = '1', DateAssignedRS = NOW()" },
};
const OPEN = ["Created", "In Transit"];
const MAX_TAGS = 5000;

const tablesReady = async () => {
    const rows = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('dispatches', 'dispatch_tags', 'doc_counters')");
    if (num(rows[0]?.n) !== 3) return false;
    // the delivery / acknowledgement columns (node scripts/add-dispatch-details.mjs)
    const cols = await q("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dispatches' AND COLUMN_NAME IN ('WayBillNo', 'AckStatus')");
    return num(cols[0]?.n) === 2;
};
const notReady = (res) => res.status(503).json({ success: false, message: "The dispatch tables are missing or old. Run: node scripts/add-dispatch-tables.mjs and then node scripts/add-dispatch-details.mjs" });

// Fair Average Quality limits used to flag a truck acknowledgement (a flag only, nothing is blocked).
// Adjust to the department's current FAQ specification.
export const FAQ_LIMITS = { moisture: 14, brokenPercent: 25, foreignMatter: 1, damaged: 5 };
const ACK_STATUSES = ["Pending", "Acknowledged"];

// next running number for (state, docType, period), safe for two users at once
const nextNo = async (t, docType, period) => {
    const state = stateNow();
    await run("INSERT IGNORE INTO doc_counters (TenantState, DocType, Period, LastNo) VALUES (:state, :docType, :period, 0)", { state, docType, period }, t);
    const [row] = await q("SELECT LastNo FROM doc_counters WHERE TenantState = :state AND DocType = :docType AND Period = :period FOR UPDATE", { state, docType, period }, t);
    const next = num(row?.LastNo) + 1;
    await run("UPDATE doc_counters SET LastNo = :next WHERE TenantState = :state AND DocType = :docType AND Period = :period", { next, state, docType, period }, t);
    return next;
};

const location = async (party, code) => {
    const t = PARTY_TABLE[party];
    if (!t || !code) return null;
    const [row] = await q(`SELECT ${t.id} code, ${t.name} name, status FROM ${t.table} WHERE ${t.id} = :code AND ${stateSql()} LIMIT 1`, { code });
    return row || null;
};

const seasonOk = async (season) => {
    const [tbl] = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seasons'");
    if (!num(tbl.n)) return true; // no Season Master yet: any season code
    const [row] = await q(`SELECT Status FROM seasons WHERE SeasonCode = :season AND ${stateSql()} LIMIT 1`, { season });
    return row && row.Status === "1";
};

const getDispatchRow = async (id, t) => {
    const [row] = await q(`SELECT *, ${clock("CreatedOn")} CreatedOnS, ${clock("DispatchedOn")} DispatchedOnS, ${clock("ReceivedOn")} ReceivedOnS, ${clock("CancelledOn")} CancelledOnS,
        DATE_FORMAT(WayBillDate, '%Y-%m-%d') WayBillDateS, ${clock("AckOn")} AckOnS
        FROM dispatches WHERE DispatchID = :id AND ${stateSql()} LIMIT 1${t ? " FOR UPDATE" : ""}`, { id }, t);
    return row || null;
};
const idParam = (req) => {
    const n = Number(req.params.id);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const listOf = (v, max = MAX_TAGS) =>
    [...new Set((Array.isArray(v) ? v : String(v || "").split(/[\s,;]+/)).map((x) => String(x).trim()).filter(Boolean))].slice(0, max);

/* -------------------------------------------------------- options */

export const getDispatchOptions = async (req, res) => {
    try {
        const [tbl] = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seasons'");
        const seasons = num(tbl.n)
            ? await q(`SELECT SeasonCode, SeasonName, IsCurrent FROM seasons WHERE ${stateSql()} AND Status = '1' ORDER BY IsCurrent DESC, StartDate DESC, SeasonCode DESC`)
            : [];
        return res.json({
            success: true, ready: await tablesReady(),
            legs: Object.values(LEGS).map((l) => ({ ...l, fromLabel: PARTY_LABELS[l.from], toLabel: PARTY_LABELS[l.to] })),
            seasons, current: seasons.find((s) => s.IsCurrent === "1")?.SeasonCode || null,
            faqLimits: FAQ_LIMITS,
        });
    } catch (error) {
        console.error("getDispatchOptions error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the options" });
    }
};

export const searchLocations = async (req, res) => {
    try {
        const type = String(req.query.type || "");
        const t = PARTY_TABLE[type];
        if (!t) return res.status(400).json({ success: false, message: "Unknown location type" });
        const s = clip(req.query.q, 60);
        const rows = await q(
            `SELECT ${t.id} code, ${t.name} name FROM ${t.table}
             WHERE ${stateSql()} AND (status IS NULL OR status = '1') ${s ? `AND (${t.id} LIKE :s OR ${t.name} LIKE :s)` : ""}
             ORDER BY ${t.name} LIMIT 50`, { s: `%${s}%` });
        return res.json({ success: true, locations: rows });
    } catch (error) {
        console.error("searchLocations error:", error);
        return res.status(500).json({ success: false, message: "Unable to search locations" });
    }
};

/* -------------------------------------------------------- summary + list */

export const getDispatchSummary = async (req, res) => {
    try {
        if (!(await tablesReady())) return notReady(res);
        const season = clip(req.query.season, 20);
        const where = `${stateSql()}${season ? " AND Season = :season" : ""}`;
        const [byStatus, byLeg, [tags]] = await Promise.all([
            q(`SELECT Status s, COUNT(*) n, COALESCE(SUM(ExpectedBags), 0) bags FROM dispatches WHERE ${where} GROUP BY Status`, { season }),
            q(`SELECT Leg l, Status s, COUNT(*) n FROM dispatches WHERE ${where} GROUP BY Leg, Status`, { season }),
            q(`SELECT COALESCE(SUM(TagsLoaded), 0) loaded, COALESCE(SUM(TagsReceived), 0) received,
                      COALESCE(SUM(CASE WHEN Status = 'In Transit' THEN TagsLoaded - TagsReceived ELSE 0 END), 0) onRoad,
                      COALESCE(SUM(CASE WHEN Status = 'Received Short' THEN TagsLoaded - TagsReceived ELSE 0 END), 0) missing,
                      COALESCE(SUM(AckStatus = 'Pending' AND Status IN ('In Transit', 'Received', 'Received Short')), 0) ackDue
               FROM dispatches WHERE ${where}`, { season }),
        ]);
        const status = Object.fromEntries(byStatus.map((r) => [r.s, { count: num(r.n), bags: num(r.bags) }]));
        return res.json({
            success: true,
            status,
            legs: Object.values(LEGS).map((l) => {
                const rows = byLeg.filter((r) => r.l === l.key);
                return { leg: l.key, label: l.label, total: rows.reduce((a, r) => a + num(r.n), 0), open: rows.filter((r) => OPEN.includes(r.s)).reduce((a, r) => a + num(r.n), 0) };
            }),
            tags: { loaded: num(tags.loaded), received: num(tags.received), onRoad: num(tags.onRoad), missing: num(tags.missing) },
            ackDue: num(tags.ackDue),
        });
    } catch (error) {
        console.error("getDispatchSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the dispatch summary" });
    }
};

const STATUSES = ["Created", "In Transit", "Received", "Received Short", "Cancelled"];
const LIST_SORT = { DispatchNo: "DispatchNo", CreatedOn: "CreatedOn", DispatchedOn: "DispatchedOn", ExpectedBags: "ExpectedBags", TagsLoaded: "TagsLoaded", TagsReceived: "TagsReceived" };

export const listDispatches = async (req, res) => {
    try {
        if (!(await tablesReady())) return notReady(res);
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const where = [stateSql()];
        const params = {};
        if (LEGS[b.Leg]) { where.push("Leg = :leg"); params.leg = b.Leg; }
        if (b.Status === "open") where.push("Status IN ('Created', 'In Transit')");
        else if (b.Status === "sent") where.push("Status IN ('In Transit', 'Received', 'Received Short')");
        else if (STATUSES.includes(b.Status)) { where.push("Status = :status"); params.status = b.Status; }
        if (b.Season) { where.push("Season = :season"); params.season = clip(b.Season, 20); }
        if (ACK_STATUSES.includes(b.Ack)) { where.push("AckStatus = :ack"); params.ack = b.Ack; }
        // trucks that are waiting for the destination to acknowledge them
        if (b.AckDue === true || b.AckDue === "1") where.push("AckStatus = 'Pending' AND Status IN ('In Transit', 'Received', 'Received Short')");
        const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null);
        if (day(b.FromDate)) { where.push("DATE(COALESCE(DispatchedOn, CreatedOn)) >= :fromDate"); params.fromDate = day(b.FromDate); }
        if (day(b.ToDate)) { where.push("DATE(COALESCE(DispatchedOn, CreatedOn)) <= :toDate"); params.toDate = day(b.ToDate); }
        if (search) {
            where.push("(DispatchNo LIKE :s OR UanNo LIKE :s OR VehicleNo LIKE :s OR FromCode LIKE :s OR ToCode LIKE :s OR DriverName LIKE :s OR WayBillNo LIKE :s)");
            params.s = `%${search}%`;
        }
        const sortCol = LIST_SORT[b.SortBy] || "DispatchID";
        const dir = String(b.SortDir || "").toLowerCase() === "asc" ? "ASC" : "DESC";
        const [[total], [filtered], rows] = await Promise.all([
            q(`SELECT COUNT(*) n FROM dispatches WHERE ${stateSql()}`),
            q(`SELECT COUNT(*) n FROM dispatches WHERE ${where.join(" AND ")}`, params),
            q(`SELECT DispatchID, DispatchNo, UanNo, Leg, Season, FromPartyType, FromCode, ToPartyType, ToCode, VehicleNo, ExpectedBags,
                      TagsLoaded, TagsReceived, Status, DriverName, DriverMobile, DriverLicenseNo, WayBillNo, DATE_FORMAT(WayBillDate, '%Y-%m-%d') WayBillDate,
                      QuantityQuintals, NetWeightMT, AckStatus, AckMoisture, AckFaqOk, ${clock("AckOn")} AckOn, ${clock("CreatedOn")} CreatedOn, ${clock("DispatchedOn")} DispatchedOn, ${clock("ReceivedOn")} ReceivedOn
               FROM dispatches WHERE ${where.join(" AND ")} ORDER BY ${sortCol} ${dir}, DispatchID DESC LIMIT ${length} OFFSET ${start}`, params),
        ]);
        const names = await partyNames(rows.flatMap((r) => [{ party: r.FromPartyType, code: r.FromCode }, { party: r.ToPartyType, code: r.ToCode }]));
        return res.json({
            draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n),
            data: rows.map((r) => ({
                ...r,
                legLabel: LEGS[r.Leg]?.label || r.Leg,
                fromName: nameOf(names, r.FromPartyType, r.FromCode),
                toName: nameOf(names, r.ToPartyType, r.ToCode),
            })),
        });
    } catch (error) {
        console.error("listDispatches error:", error);
        return res.status(500).json({ message: "Unable to load dispatches", error: error.message });
    }
};

/* -------------------------------------------------------- one dispatch */

export const getDispatch = async (req, res) => {
    try {
        if (!(await tablesReady())) return notReady(res);
        const id = idParam(req);
        const d = id && (await getDispatchRow(id));
        if (!d) return res.status(404).json({ success: false, message: "Dispatch not found" });
        const tagRows = await q(`SELECT InternalID1, UniqueSerialNo, TagBoxCode, TagStatus, ${clock("AddedOn")} AddedOn, AddedBy, ${clock("ReceivedOn")} ReceivedOn
                                 FROM dispatch_tags WHERE DispatchID = :id ORDER BY TagBoxCode, UniqueSerialNo LIMIT ${MAX_TAGS}`, { id });
        // where each tag is now (it may have moved on after the receipt)
        const ids = tagRows.map((t) => t.InternalID1);
        const now = ids.length ? await q(`SELECT ${stageCase()} stage, ${locationCase()} loc, InternalID1 FROM tagsdata WHERE ${stateSql()} AND InternalID1 IN (:ids)`, { ids }) : [];
        const nowMap = new Map(now.map((n) => [n.InternalID1, n]));
        const names = await partyNames([{ party: d.FromPartyType, code: d.FromCode }, { party: d.ToPartyType, code: d.ToCode }]);
        const boxes = {};
        tagRows.forEach((t) => {
            const k = t.TagBoxCode || "(no box)";
            boxes[k] = boxes[k] || { box: k, tags: 0, received: 0, missing: 0 };
            boxes[k].tags += 1;
            if (t.TagStatus === "Received") boxes[k].received += 1;
            if (t.TagStatus === "Missing") boxes[k].missing += 1;
        });
        const loaded = tagRows.length;
        const warnings = [];
        if (d.Status !== "Cancelled" && loaded !== num(d.ExpectedBags)) {
            warnings.push(`${loaded} tag${loaded === 1 ? "" : "s"} loaded for ${num(d.ExpectedBags)} bag${num(d.ExpectedBags) === 1 ? "" : "s"} (${loaded > num(d.ExpectedBags) ? "more tags than bags" : "fewer tags than bags"}).`);
        }
        return res.json({
            success: true,
            dispatch: {
                id: d.DispatchID, no: d.DispatchNo, uan: d.UanNo, leg: d.Leg, legLabel: LEGS[d.Leg]?.label || d.Leg, season: d.Season,
                from: { party: d.FromPartyType, partyLabel: PARTY_LABELS[d.FromPartyType], code: d.FromCode, name: nameOf(names, d.FromPartyType, d.FromCode) },
                to: { party: d.ToPartyType, partyLabel: PARTY_LABELS[d.ToPartyType], code: d.ToCode, name: nameOf(names, d.ToPartyType, d.ToCode) },
                vehicle: d.VehicleNo, driverName: d.DriverName, driverMobile: d.DriverMobile, commodity: d.Commodity,
                expectedBags: num(d.ExpectedBags), quintals: d.QuantityQuintals === null ? null : Number(d.QuantityQuintals),
                tagsLoaded: num(d.TagsLoaded), tagsReceived: num(d.TagsReceived), status: d.Status, remarks: d.Remarks,
                createdOn: d.CreatedOnS, createdBy: d.CreatedBy, dispatchedOn: d.DispatchedOnS, dispatchedBy: d.DispatchedBy,
                receivedOn: d.ReceivedOnS, receivedBy: d.ReceivedBy, cancelledOn: d.CancelledOnS, cancelledBy: d.CancelledBy,
                licenceNo: d.DriverLicenseNo, wayBillNo: d.WayBillNo, wayBillDate: d.WayBillDateS, gradeCode: d.GradeCode, bagType: d.BagType,
                brokenPercent: numOrNull(d.BrokenPercent), lastConsignment: d.IsLastConsignment === "1", fineRice: d.IsFineRice === "1",
                netWeightMT: numOrNull(d.NetWeightMT),
                ack: {
                    status: d.AckStatus, on: d.AckOnS, by: d.AckBy, moisture: numOrNull(d.AckMoisture), brokenPercent: numOrNull(d.AckBrokenPercent),
                    foreignMatter: numOrNull(d.AckForeignMatter), damaged: numOrNull(d.AckDamaged), netWeightMT: numOrNull(d.AckNetWeightMT),
                    faqOk: d.AckFaqOk === null ? null : d.AckFaqOk === "1", remarks: d.AckRemarks,
                },
            },
            tags: tagRows.map((t) => {
                const n = nowMap.get(t.InternalID1);
                return {
                    epc: t.InternalID1, qr: t.UniqueSerialNo, box: t.TagBoxCode, status: t.TagStatus, addedOn: t.AddedOn, receivedOn: t.ReceivedOn,
                    nowStage: n ? STAGE_LABELS[n.stage] : "Not in Tags Data", nowLocation: n?.loc || "",
                };
            }),
            boxes: Object.values(boxes),
            warnings,
        });
    } catch (error) {
        console.error("getDispatch error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the dispatch" });
    }
};

/* -------------------------------------------------------- create / update */

const VEHICLE = /^[A-Z0-9 -]{4,20}$/;
const readHeader = async (body) => {
    const b = body || {};
    const errors = [];
    const leg = LEGS[b.Leg];
    if (!leg) errors.push("Choose the leg (rice mill → godown, godown → MLS point or MLS point → fair price shop).");
    const season = clip(b.Season, 20).toUpperCase();
    if (!season) errors.push("Season is required.");
    else if (!(await seasonOk(season))) errors.push(`Season ${season} is not an enabled season (Master Management > Season Master).`);
    const from = clip(b.FromCode, 20);
    const to = clip(b.ToCode, 20);
    if (leg) {
        const [f, t] = await Promise.all([location(leg.from, from), location(leg.to, to)]);
        if (!f) errors.push(`${PARTY_LABELS[leg.from]} ${from || "(empty)"} was not found in this state.`);
        else if (f.status !== null && String(f.status) !== "1") errors.push(`${PARTY_LABELS[leg.from]} ${from} is disabled.`);
        if (!t) errors.push(`${PARTY_LABELS[leg.to]} ${to || "(empty)"} was not found in this state.`);
        else if (t.status !== null && String(t.status) !== "1") errors.push(`${PARTY_LABELS[leg.to]} ${to} is disabled.`);
    }
    const vehicle = clip(b.VehicleNo, 20).toUpperCase();
    if (!vehicle) errors.push("Vehicle number is required.");
    else if (!VEHICLE.test(vehicle)) errors.push("Vehicle number may only have letters, digits, spaces and dashes (4-20).");
    const bags = Number(b.ExpectedBags);
    if (!Number.isInteger(bags) || bags < 1 || bags > 100000) errors.push("Bags must be a whole number from 1 to 100000.");
    let quintals = null;
    if (b.QuantityQuintals !== "" && b.QuantityQuintals !== null && b.QuantityQuintals !== undefined) {
        quintals = Number(b.QuantityQuintals);
        if (!Number.isFinite(quintals) || quintals < 0 || quintals > 99999999) errors.push("Quantity (quintals) is not valid.");
    }
    const mobile = clip(b.DriverMobile, 20);
    if (mobile && !/^[0-9+ -]{6,20}$/.test(mobile)) errors.push("Driver mobile is not valid.");
    const licence = clip(b.DriverLicenseNo, 30).toUpperCase();
    if (licence && !/^[A-Z0-9 /-]{5,30}$/.test(licence)) errors.push("Driver licence number is not valid.");
    const wayBillNo = clip(b.WayBillNo, 30).toUpperCase();
    if (wayBillNo && !/^[A-Z0-9 /-]{1,30}$/.test(wayBillNo)) errors.push("Way bill number may only have letters, digits, spaces, / and -.");
    let wayBillDate = null;
    if (b.WayBillDate) {
        wayBillDate = String(b.WayBillDate).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(wayBillDate) || Number.isNaN(Date.parse(wayBillDate))) errors.push("Way bill date is not valid.");
    }
    if (wayBillNo && !wayBillDate) errors.push("Enter the way bill date with the way bill number.");
    const optNum = (v, label, max, scale) => {
        if (v === "" || v === null || v === undefined) return null;
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > max) { errors.push(`${label} is not valid.`); return null; }
        return Number(n.toFixed(scale));
    };
    const brokenPercent = optNum(b.BrokenPercent, "Broken percentage", 100, 2);
    const netWeightMT = optNum(b.NetWeightMT, "Net weight (MT)", 9999999, 3);
    if (errors.length) return { errors };
    return {
        values: {
            leg: leg.key, season, from, to, fromType: leg.from, toType: leg.to, vehicle, bags, quintals,
            driver: clip(b.DriverName, 100) || null, mobile: mobile || null, commodity: clip(b.Commodity, 50) || null, remarks: clip(b.Remarks, 300) || null,
            licence: licence || null, wayBillNo: wayBillNo || null, wayBillDate, gradeCode: clip(b.GradeCode, 40) || null,
            bagType: clip(b.BagType, 20) || null, brokenPercent, netWeightMT,
            lastConsignment: b.IsLastConsignment === true || b.IsLastConsignment === "1" ? "1" : "0",
            fineRice: b.IsFineRice === true || b.IsFineRice === "1" ? "1" : "0",
        },
    };
};

// a way bill number is used once per state (cancelled dispatches free it)
const wayBillTaken = async (no, exceptId = 0) => {
    if (!no) return null;
    const [row] = await q(`SELECT DispatchNo FROM dispatches WHERE ${stateSql()} AND WayBillNo = :no AND Status <> 'Cancelled' AND DispatchID <> :exceptId LIMIT 1`, { no, exceptId });
    return row?.DispatchNo || null;
};

export const createDispatch = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "add");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const { values: v, errors } = await readHeader(req.body);
    if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
    const taken = await wayBillTaken(v.wayBillNo);
    if (taken) return res.status(409).json({ success: false, message: `Way bill ${v.wayBillNo} is already used on ${taken}.` });
    const t = await db.transaction();
    try {
        const state = stateNow();
        const compact = v.season.replace(/[^A-Z0-9]/g, "");
        const prefix = LEGS[v.leg].prefix;
        const n = await nextNo(t, prefix, compact);
        const yy = String(new Date().getFullYear()).slice(-2);
        const u = await nextNo(t, "UAN", yy);
        const no = `${prefix}-${state}-${compact}-${String(n).padStart(6, "0")}`;
        const uan = `UAN${state}${yy}${String(u).padStart(6, "0")}`;
        await run(
            `INSERT INTO dispatches (DispatchNo, UanNo, Leg, Season, FromPartyType, FromCode, ToPartyType, ToCode, VehicleNo, DriverName, DriverMobile,
                                     Commodity, ExpectedBags, QuantityQuintals, Status, Remarks, CreatedOn, CreatedBy, TenantState,
                                     DriverLicenseNo, WayBillNo, WayBillDate, GradeCode, BagType, BrokenPercent, IsLastConsignment, IsFineRice, NetWeightMT)
             VALUES (:no, :uan, :leg, :season, :fromType, :from, :toType, :to, :vehicle, :driver, :mobile, :commodity, :bags, :quintals, 'Created', :remarks, NOW(), :by, :state,
                     :licence, :wayBillNo, :wayBillDate, :gradeCode, :bagType, :brokenPercent, :lastConsignment, :fineRice, :netWeightMT)`,
            { ...v, no, uan, by: user.un, state }, t);
        const [created] = await q("SELECT DispatchID FROM dispatches WHERE TenantState = :state AND DispatchNo = :no", { state, no }, t);
        await t.commit();
        return res.json({ success: true, message: `Dispatch ${no} created (UAN ${uan})`, id: created?.DispatchID, no, uan });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("createDispatch error:", error);
        return res.status(500).json({ success: false, message: "Unable to create the dispatch" });
    }
};

export const updateDispatch = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const d = id && (await getDispatchRow(id));
    if (!d) return res.status(404).json({ success: false, message: "Dispatch not found" });
    if (d.Status !== "Created") return res.status(409).json({ success: false, message: `A dispatch that is ${d.Status} cannot be edited.` });
    const { values: v, errors } = await readHeader({ ...req.body, Leg: d.Leg, Season: req.body?.Season || d.Season });
    if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
    if (num(d.TagsLoaded) > 0 && v.from !== d.FromCode) {
        return res.status(409).json({ success: false, message: "Remove the loaded tags before changing where the truck starts." });
    }
    const taken = await wayBillTaken(v.wayBillNo, id);
    if (taken) return res.status(409).json({ success: false, message: `Way bill ${v.wayBillNo} is already used on ${taken}.` });
    await run(
        `UPDATE dispatches SET Season = :season, FromCode = :from, ToCode = :to, VehicleNo = :vehicle, DriverName = :driver, DriverMobile = :mobile,
                Commodity = :commodity, ExpectedBags = :bags, QuantityQuintals = :quintals, Remarks = :remarks,
                DriverLicenseNo = :licence, WayBillNo = :wayBillNo, WayBillDate = :wayBillDate, GradeCode = :gradeCode, BagType = :bagType,
                BrokenPercent = :brokenPercent, IsLastConsignment = :lastConsignment, IsFineRice = :fineRice, NetWeightMT = :netWeightMT
         WHERE DispatchID = :id AND ${stateSql()}`, { ...v, id });
    return res.json({ success: true, message: `Dispatch ${d.DispatchNo} updated` });
};

/* -------------------------------------------------------- load tags */

export const addDispatchTags = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const codes = listOf(req.body?.codes);
    const boxes = listOf(req.body?.boxes, 200);
    if (!codes.length && !boxes.length) return res.status(400).json({ success: false, message: "Enter tag EPC / QR codes or tag box IDs." });
    const t = await db.transaction();
    try {
        const d = id && (await getDispatchRow(id, t));
        if (!d) { await t.rollback(); return res.status(404).json({ success: false, message: "Dispatch not found" }); }
        if (d.Status !== "Created") { await t.rollback(); return res.status(409).json({ success: false, message: `Tags cannot be added: the dispatch is ${d.Status}.` }); }
        const leg = LEGS[d.Leg];
        const conds = [];
        if (codes.length) conds.push("InternalID1 IN (:codes) OR UniqueSerialNo IN (:codes) OR EPC IN (:codes)");
        if (boxes.length) conds.push("TagBoxCode IN (:boxes)");
        const found = await q(
            `SELECT InternalID1, UniqueSerialNo, EPC, TagBoxCode, Status, ${stageCase()} stage, ${locationCase()} loc
             FROM tagsdata WHERE ${stateSql()} AND (${conds.join(" OR ")}) LIMIT ${MAX_TAGS + 1}`, { codes, boxes }, t);

        const rejected = [];
        // codes / boxes that matched nothing
        const seen = new Set(found.flatMap((f) => [f.InternalID1, f.UniqueSerialNo, f.EPC, f.TagBoxCode]).filter(Boolean));
        codes.filter((c) => !seen.has(c)).forEach((c) => rejected.push({ code: c, reason: "Not found in this state" }));
        boxes.filter((bx) => !seen.has(bx)).forEach((bx) => rejected.push({ code: bx, reason: "Tag box not found (or empty) in this state" }));

        const ids = found.map((f) => f.InternalID1);
        const busy = ids.length
            ? await q(`SELECT dt.InternalID1, d.DispatchNo, d.DispatchID FROM dispatch_tags dt JOIN dispatches d ON d.DispatchID = dt.DispatchID
                       WHERE dt.TenantState = :state AND dt.TagStatus = 'Loaded' AND d.Status IN ('Created', 'In Transit') AND dt.InternalID1 IN (:ids)`,
            { state: stateNow(), ids }, t)
            : [];
        const busyMap = new Map(busy.map((b) => [b.InternalID1, b]));
        const fromLabel = PARTY_LABELS[leg.from];
        const accepted = [];
        found.forEach((f) => {
            const label = f.UniqueSerialNo || f.InternalID1;
            const other = busyMap.get(f.InternalID1);
            if (other && other.DispatchID === d.DispatchID) return; // already on this truck
            if (other) return rejected.push({ code: label, reason: `Already on dispatch ${other.DispatchNo}` });
            if (String(f.Status) !== "1") return rejected.push({ code: label, reason: "Tag is inactive / damaged" });
            if (f.stage !== leg.fromStage) return rejected.push({ code: label, reason: `Tag is at ${STAGE_LABELS[f.stage] || f.stage}${f.loc ? ` ${f.loc}` : ""}, not at a ${fromLabel.toLowerCase()}` });
            if (String(f.loc) !== String(d.FromCode)) return rejected.push({ code: label, reason: `Tag is at ${fromLabel} ${f.loc}, not at ${d.FromCode}` });
            accepted.push(f);
        });

        if (accepted.length) {
            const values = accepted.map((f) => [d.DispatchID, f.InternalID1, f.UniqueSerialNo, f.TagBoxCode, "Loaded", user.un, stateNow()]);
            await db.query(
                `INSERT IGNORE INTO dispatch_tags (DispatchID, InternalID1, UniqueSerialNo, TagBoxCode, TagStatus, AddedBy, TenantState, AddedOn)
                 VALUES ${values.map(() => "(?, ?, ?, ?, ?, ?, ?, NOW())").join(", ")}`,
                { replacements: values.flat(), transaction: t });
        }
        const [[cnt]] = [await q("SELECT COUNT(*) n FROM dispatch_tags WHERE DispatchID = :id", { id: d.DispatchID }, t)];
        await run("UPDATE dispatches SET TagsLoaded = :n WHERE DispatchID = :id", { n: num(cnt.n), id: d.DispatchID }, t);
        await t.commit();
        return res.json({
            success: true,
            message: `${accepted.length} tag${accepted.length === 1 ? "" : "s"} loaded${rejected.length ? `, ${rejected.length} rejected` : ""}`,
            added: accepted.length, rejected, tagsLoaded: num(cnt.n), expectedBags: num(d.ExpectedBags),
        });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("addDispatchTags error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the tags" });
    }
};

export const removeDispatchTags = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const epcs = listOf(req.body?.epcs);
    const d = id && (await getDispatchRow(id));
    if (!d) return res.status(404).json({ success: false, message: "Dispatch not found" });
    if (d.Status !== "Created") return res.status(409).json({ success: false, message: `Tags cannot be removed: the dispatch is ${d.Status}.` });
    if (!epcs.length) return res.status(400).json({ success: false, message: "Choose the tags to remove." });
    const result = await run("DELETE FROM dispatch_tags WHERE DispatchID = :id AND (InternalID1 IN (:epcs) OR UniqueSerialNo IN (:epcs) OR TagBoxCode IN (:epcs))", { id, epcs });
    const [cnt] = await q("SELECT COUNT(*) n FROM dispatch_tags WHERE DispatchID = :id", { id });
    await run("UPDATE dispatches SET TagsLoaded = :n WHERE DispatchID = :id", { n: num(cnt.n), id });
    const removed = Number((Array.isArray(result) ? result[0] : result)?.affectedRows || 0);
    return res.json({ success: true, message: `${removed} tag${removed === 1 ? "" : "s"} removed`, tagsLoaded: num(cnt.n) });
};

/* -------------------------------------------------------- dispatch (truck leaves) */

export const dispatchTruck = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const t = await db.transaction();
    try {
        const d = id && (await getDispatchRow(id, t));
        if (!d) { await t.rollback(); return res.status(404).json({ success: false, message: "Dispatch not found" }); }
        if (d.Status !== "Created") { await t.rollback(); return res.status(409).json({ success: false, message: `The dispatch is already ${d.Status}.` }); }
        const leg = LEGS[d.Leg];
        const tags = await q("SELECT InternalID1, TagBoxCode FROM dispatch_tags WHERE DispatchID = :id", { id }, t);
        if (!tags.length) { await t.rollback(); return res.status(400).json({ success: false, message: "Load at least one tag before dispatching." }); }

        // the tags must still be at the starting location
        const ids = tags.map((x) => x.InternalID1);
        const now = await q(`SELECT InternalID1, UniqueSerialNo, CycleNo, Status, ${stageCase()} stage, ${locationCase()} loc FROM tagsdata WHERE ${stateSql()} AND InternalID1 IN (:ids)`, { ids }, t);
        const nowMap = new Map(now.map((n) => [n.InternalID1, n]));
        const moved = tags.filter((x) => {
            const n = nowMap.get(x.InternalID1);
            return !n || String(n.Status) !== "1" || n.stage !== leg.fromStage || String(n.loc) !== String(d.FromCode);
        });
        if (moved.length) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                message: `${moved.length} loaded tag${moved.length === 1 ? " is" : "s are"} no longer at ${PARTY_LABELS[leg.from]} ${d.FromCode} (or inactive). Remove ${moved.length === 1 ? "it" : "them"} first.`,
                tags: moved.slice(0, 50).map((x) => nowMap.get(x.InternalID1)?.UniqueSerialNo || x.InternalID1),
            });
        }

        // one Load movement per tag, with the document number (open until the receipt)
        const rows = tags.map((x) => [x.TagBoxCode, d.DispatchNo, "Load", leg.from, d.FromCode, leg.to, d.ToCode, x.InternalID1, d.Season, String(num(nowMap.get(x.InternalID1)?.CycleNo)), stateNow()]);
        for (let i = 0; i < rows.length; i += 500) {
            const part = rows.slice(i, i + 500);
            await db.query(
                `INSERT INTO tagsassignedhistory (TagBoxID, cmr_transaction_id, LoadType, FromPartyType, FromCode, ToPartyType, ToCode, InternalID1, Season, CycleNo, TenantState, LoadDateTime)
                 VALUES ${part.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())").join(", ")}`,
                { replacements: part.flat(), transaction: t });
        }
        // remember which history row belongs to which tag (to close it at the receipt)
        await run(
            `UPDATE dispatch_tags dt JOIN tagsassignedhistory h
               ON h.cmr_transaction_id = :no AND h.TenantState = dt.TenantState AND h.UnLoadDateTime IS NULL
              AND h.InternalID1 COLLATE utf8mb4_general_ci = dt.InternalID1
             SET dt.HistorySlNo = h.SlNo
             WHERE dt.DispatchID = :id`, { no: d.DispatchNo, id }, t).catch(async () => {
            // collation mismatch on this database: match the rows one query at a time
            const hist = await q(`SELECT SlNo, InternalID1 FROM tagsassignedhistory WHERE ${stateSql()} AND cmr_transaction_id = :no AND UnLoadDateTime IS NULL`, { no: d.DispatchNo }, t);
            for (const h of hist) await run("UPDATE dispatch_tags SET HistorySlNo = :sl WHERE DispatchID = :id AND InternalID1 = :epc", { sl: h.SlNo, id, epc: h.InternalID1 }, t);
        });
        await run("UPDATE dispatches SET Status = 'In Transit', TagsLoaded = :n, DispatchedOn = NOW(), DispatchedBy = :by WHERE DispatchID = :id",
            { n: tags.length, by: user.un, id }, t);
        await t.commit();
        const diff = tags.length - num(d.ExpectedBags);
        return res.json({
            success: true,
            message: `${d.DispatchNo} dispatched with ${tags.length} tag${tags.length === 1 ? "" : "s"}`,
            warning: diff ? `${tags.length} tags for ${num(d.ExpectedBags)} bags (${diff > 0 ? "+" : ""}${diff}).` : "",
        });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("dispatchTruck error:", error);
        return res.status(500).json({ success: false, message: "Unable to dispatch" });
    }
};

/* -------------------------------------------------------- receive */

export const receiveTruck = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const all = req.body?.all === true;
    const finish = all || req.body?.finish === true;
    const codes = listOf(req.body?.codes);
    if (!all && !codes.length && !finish) return res.status(400).json({ success: false, message: "Enter the received tags, or receive all." });
    const t = await db.transaction();
    try {
        const d = id && (await getDispatchRow(id, t));
        if (!d) { await t.rollback(); return res.status(404).json({ success: false, message: "Dispatch not found" }); }
        if (d.Status !== "In Transit") { await t.rollback(); return res.status(409).json({ success: false, message: `Only a dispatch that is In Transit can be received (this one is ${d.Status}).` }); }
        const leg = LEGS[d.Leg];
        const loaded = await q("SELECT InternalID1, UniqueSerialNo, TagBoxCode, HistorySlNo FROM dispatch_tags WHERE DispatchID = :id AND TagStatus = 'Loaded'", { id }, t);
        let receive = loaded;
        const unknown = [];
        if (!all) {
            const want = new Set(codes);
            receive = loaded.filter((x) => want.has(x.InternalID1) || want.has(x.UniqueSerialNo));
            const matched = new Set(receive.flatMap((x) => [x.InternalID1, x.UniqueSerialNo]));
            codes.filter((c) => !matched.has(c)).forEach((c) => unknown.push(c));
        }

        if (receive.length) {
            const ids = receive.map((x) => x.InternalID1);
            const slnos = receive.map((x) => x.HistorySlNo).filter(Boolean);
            if (slnos.length) {
                await run(`UPDATE tagsassignedhistory SET UnLoadDateTime = UTC_TIMESTAMP() WHERE SlNo IN (:slnos) AND ${stateSql()}`, { slnos }, t);
            }
            // rows whose number was not remembered: close them by document number + tag
            const noSl = receive.filter((x) => !x.HistorySlNo).map((x) => x.InternalID1);
            if (noSl.length) {
                await run(`UPDATE tagsassignedhistory SET UnLoadDateTime = UTC_TIMESTAMP() WHERE cmr_transaction_id = :no AND UnLoadDateTime IS NULL AND InternalID1 IN (:noSl) AND ${stateSql()}`,
                    { no: d.DispatchNo, noSl }, t);
            }
            await run(`UPDATE tagsdata SET ${ARRIVE[leg.toStage].tag} WHERE ${stateSql()} AND InternalID1 IN (:ids)`, { to: d.ToCode, uan: d.UanNo, ids }, t);
            await run("UPDATE dispatch_tags SET TagStatus = 'Received', ReceivedOn = NOW() WHERE DispatchID = :id AND InternalID1 IN (:ids)", { id, ids }, t);
        }

        if (finish) {
            await run("UPDATE dispatch_tags SET TagStatus = 'Missing' WHERE DispatchID = :id AND TagStatus = 'Loaded'", { id }, t);
        }
        const [c] = await q(`SELECT COUNT(*) total, COALESCE(SUM(TagStatus = 'Received'), 0) received, COALESCE(SUM(TagStatus = 'Missing'), 0) missing,
                                    COALESCE(SUM(TagStatus = 'Loaded'), 0) waiting FROM dispatch_tags WHERE DispatchID = :id`, { id }, t);
        const received = num(c.received);
        const done = num(c.waiting) === 0;
        const status = done ? (received === num(c.total) && received >= num(d.ExpectedBags) ? "Received" : "Received Short") : "In Transit";
        await run(`UPDATE dispatches SET TagsReceived = :received, Status = :status${done ? ", ReceivedOn = NOW(), ReceivedBy = :by" : ""} WHERE DispatchID = :id`,
            { received, status, by: user.un, id }, t);

        // a tag box moves with the truck once every tag of it on this dispatch arrived
        if (done) {
            const boxes = await q(`SELECT TagBoxCode b FROM dispatch_tags WHERE DispatchID = :id AND TagBoxCode IS NOT NULL AND TagBoxCode <> ''
                                   GROUP BY TagBoxCode HAVING SUM(TagStatus <> 'Received') = 0`, { id }, t);
            if (boxes.length) {
                await run(`UPDATE tagboxs SET ${ARRIVE[leg.toStage].box} WHERE ${stateSql()} AND TagBoxCode IN (:boxes)`, { to: d.ToCode, boxes: boxes.map((x) => x.b) }, t);
            }
        }
        await t.commit();
        return res.json({
            success: true,
            message: `${receive.length} tag${receive.length === 1 ? "" : "s"} received at ${PARTY_LABELS[leg.to]} ${d.ToCode}${done ? ` · dispatch ${status}` : ` · ${num(c.waiting)} still on the way`}`,
            received: receive.length, unknown, status, missing: num(c.missing), waiting: num(c.waiting),
        });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("receiveTruck error:", error);
        return res.status(500).json({ success: false, message: "Unable to receive the dispatch" });
    }
};

/* -------------------------------------------------------- cancel */

export const cancelDispatch = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "delete");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const t = await db.transaction();
    try {
        const d = id && (await getDispatchRow(id, t));
        if (!d) { await t.rollback(); return res.status(404).json({ success: false, message: "Dispatch not found" }); }
        if (d.Status !== "Created") { await t.rollback(); return res.status(409).json({ success: false, message: `A dispatch that is ${d.Status} cannot be cancelled.` }); }
        await run("DELETE FROM dispatch_tags WHERE DispatchID = :id", { id }, t);
        await run("UPDATE dispatches SET Status = 'Cancelled', TagsLoaded = 0, CancelledOn = NOW(), CancelledBy = :by, Remarks = CONCAT_WS(' | ', Remarks, :why) WHERE DispatchID = :id",
            { by: user.un, why: clip(req.body?.reason, 200) || null, id }, t);
        await t.commit();
        return res.json({ success: true, message: `${d.DispatchNo} cancelled` });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("cancelDispatch error:", error);
        return res.status(500).json({ success: false, message: "Unable to cancel the dispatch" });
    }
};

/* -------------------------------------------------------- truck sheet acknowledgement */

// Done by the destination once the truck has arrived (or is on the way and the load is verified).
// body: Verified (must be true), Moisture (required), BrokenPercent, ForeignMatter, Damaged, NetWeightMT, Remarks
// A reading outside the FAQ limits is flagged and needs a remark. Nothing is blocked by the limits.
export const acknowledgeDispatch = async (req, res) => {
    const user = await requireOffice(req, res, "Dispatch", "edit");
    if (!user) return;
    if (!(await tablesReady())) return notReady(res);
    const id = idParam(req);
    const b = req.body || {};
    const errors = [];
    if (b.Verified !== true) errors.push("Tick the verification statement to acknowledge the truck.");
    const reading = (v, label, required) => {
        if (v === "" || v === null || v === undefined) {
            if (required) errors.push(`${label} is required.`);
            return null;
        }
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > 100) { errors.push(`${label} must be between 0 and 100.`); return null; }
        return Number(n.toFixed(2));
    };
    const moisture = reading(b.Moisture, "Moisture %", true);
    const brokenPercent = reading(b.BrokenPercent, "Broken %", false);
    const foreignMatter = reading(b.ForeignMatter, "Foreign matter %", false);
    const damaged = reading(b.Damaged, "Damaged / discoloured %", false);
    let netWeightMT = null;
    if (b.NetWeightMT !== "" && b.NetWeightMT !== null && b.NetWeightMT !== undefined) {
        netWeightMT = Number(b.NetWeightMT);
        if (!Number.isFinite(netWeightMT) || netWeightMT < 0 || netWeightMT > 9999999) errors.push("Net weight (MT) is not valid.");
        else netWeightMT = Number(netWeightMT.toFixed(3));
    }
    const remarks = clip(b.Remarks, 300);
    const over = [];
    if (moisture !== null && moisture > FAQ_LIMITS.moisture) over.push(`moisture ${moisture}% (limit ${FAQ_LIMITS.moisture}%)`);
    if (brokenPercent !== null && brokenPercent > FAQ_LIMITS.brokenPercent) over.push(`broken ${brokenPercent}% (limit ${FAQ_LIMITS.brokenPercent}%)`);
    if (foreignMatter !== null && foreignMatter > FAQ_LIMITS.foreignMatter) over.push(`foreign matter ${foreignMatter}% (limit ${FAQ_LIMITS.foreignMatter}%)`);
    if (damaged !== null && damaged > FAQ_LIMITS.damaged) over.push(`damaged / discoloured ${damaged}% (limit ${FAQ_LIMITS.damaged}%)`);
    if (over.length && !remarks) errors.push(`Outside the FAQ limits: ${over.join(", ")}. Enter a remark to acknowledge.`);
    if (errors.length) return res.status(400).json({ success: false, message: errors.join(" "), errors });

    const t = await db.transaction();
    try {
        const d = id && (await getDispatchRow(id, t));
        if (!d) { await t.rollback(); return res.status(404).json({ success: false, message: "Dispatch not found" }); }
        if (!["In Transit", "Received", "Received Short"].includes(d.Status)) {
            await t.rollback();
            return res.status(409).json({ success: false, message: `A dispatch that is ${d.Status} cannot be acknowledged.` });
        }
        if (d.AckStatus === "Acknowledged") {
            await t.rollback();
            return res.status(409).json({ success: false, message: `${d.DispatchNo} was already acknowledged by ${d.AckBy || "–"}.` });
        }
        await run(
            `UPDATE dispatches SET AckStatus = 'Acknowledged', AckOn = NOW(), AckBy = :by, AckMoisture = :moisture, AckBrokenPercent = :brokenPercent,
                    AckForeignMatter = :foreignMatter, AckDamaged = :damaged, AckNetWeightMT = :netWeightMT, AckFaqOk = :faqOk, AckRemarks = :remarks
             WHERE DispatchID = :id AND AckStatus = 'Pending' AND ${stateSql()}`,
            { by: user.un, moisture, brokenPercent, foreignMatter, damaged, netWeightMT, faqOk: over.length ? "0" : "1", remarks: remarks || null, id }, t);
        await t.commit();
        return res.json({
            success: true,
            message: `${d.DispatchNo} acknowledged${over.length ? " (outside FAQ limits, flagged)" : ""}`,
            warning: over.length ? `Outside FAQ limits: ${over.join(", ")}.` : "",
        });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("acknowledgeDispatch error:", error);
        return res.status(500).json({ success: false, message: "Unable to acknowledge the truck" });
    }
};

/* -------------------------------------------------------- CMR view (per season, per rice mill) */

// GET /dispatchRoutes/cmrSummary?season=&leg=RM_GD   one row per starting location with the delivered totals
export const getCmrSummary = async (req, res) => {
    try {
        if (!(await tablesReady())) return notReady(res);
        const leg = LEGS[req.query.leg] ? req.query.leg : "RM_GD";
        const season = clip(req.query.season, 20);
        const params = { leg, season };
        const rows = await q(
            `SELECT FromPartyType, FromCode, COUNT(*) trucks, COALESCE(SUM(ExpectedBags), 0) bags, COALESCE(SUM(QuantityQuintals), 0) quintals,
                    COALESCE(SUM(NetWeightMT), 0) netMT, COALESCE(SUM(TagsLoaded), 0) tagsLoaded, COALESCE(SUM(TagsReceived), 0) tagsReceived,
                    COALESCE(SUM(Status = 'Created'), 0) beingLoaded, COALESCE(SUM(Status = 'In Transit'), 0) inTransit,
                    COALESCE(SUM(Status IN ('Received', 'Received Short')), 0) delivered,
                    COALESCE(SUM(AckStatus = 'Pending' AND Status IN ('In Transit', 'Received', 'Received Short')), 0) ackDue,
                    COALESCE(SUM(AckStatus = 'Acknowledged'), 0) acknowledged, COALESCE(SUM(AckFaqOk = '0'), 0) faqFlagged,
                    COALESCE(SUM(IsLastConsignment = '1'), 0) lastConsignments
             FROM dispatches WHERE ${stateSql()} AND Leg = :leg AND Status <> 'Cancelled'${season ? " AND Season = :season" : ""}
             GROUP BY FromPartyType, FromCode ORDER BY FromCode`, params);
        const names = await partyNames(rows.map((r) => ({ party: r.FromPartyType, code: r.FromCode })));
        const data = rows.map((r) => ({
            code: r.FromCode, name: nameOf(names, r.FromPartyType, r.FromCode),
            trucks: num(r.trucks), bags: num(r.bags), quintals: num(r.quintals), netMT: num(r.netMT),
            tagsLoaded: num(r.tagsLoaded), tagsReceived: num(r.tagsReceived), beingLoaded: num(r.beingLoaded), inTransit: num(r.inTransit),
            delivered: num(r.delivered), ackDue: num(r.ackDue), acknowledged: num(r.acknowledged), faqFlagged: num(r.faqFlagged),
            lastConsignments: num(r.lastConsignments),
        }));
        const sum = (k) => data.reduce((a, r) => a + r[k], 0);
        return res.json({
            success: true, leg, legLabel: LEGS[leg].label, season,
            totals: { locations: data.length, trucks: sum("trucks"), bags: sum("bags"), quintals: sum("quintals"), netMT: sum("netMT"), ackDue: sum("ackDue"), faqFlagged: sum("faqFlagged") },
            data,
        });
    } catch (error) {
        console.error("getCmrSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the CMR summary" });
    }
};
