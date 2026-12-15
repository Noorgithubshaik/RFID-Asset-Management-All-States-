import { Op, Sequelize } from "sequelize";

import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";
import { requireOffice } from "../config/officeAuth.js";
import Department from "../models/TCSDeptTableModel.js";
import RiceMill from "../models/TCSRiceMillTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";
import MlsPoint from "../models/TCSMLSTableModel.js";
import FPS from "../models/TCSFPSTableModel.js";

// Party type stored in FromPartyType / ToPartyType -> table that holds its name
const PARTY_TABLES = {
    DEPT: { model: Department, idField: "DeptID", nameField: "DeptName" },
    RM: { model: RiceMill, idField: "pcc_code", nameField: "pcc_name" },
    GD: { model: Godown, idField: "pcc_code", nameField: "pcc_name" },
    ML: { model: MlsPoint, idField: "pcc_code", nameField: "pcc_name" },
    FPS: { model: FPS, idField: "pcc_code", nameField: "pcc_name" }
};
// the handheld app writes MLS points as "MS" and fair price shops as "FP"
PARTY_TABLES.MS = PARTY_TABLES.ML;
PARTY_TABLES.FP = PARTY_TABLES.FPS;
const PARTY_FILTER = { ML: ["ML", "MS"], FPS: ["FPS", "FP"] };

// Only these columns can be sorted on (the column name comes from the browser)
const SORTABLE_COLUMNS = [
    "SlNo", "TagBoxID", "InternalID1", "cmr_transaction_id", "LoadType",
    "FromPartyType", "FromCode", "ToPartyType", "ToCode",
    "LoadDateTime", "UnLoadDateTime", "Season", "CycleNo", "CycleCompletedDate"
];

// Columns the search box looks in
const SEARCH_COLUMNS = [
    "TagBoxID", "InternalID1", "cmr_transaction_id", "LoadType",
    "FromPartyType", "FromCode", "ToPartyType", "ToCode", "Season"
];

// Dates are saved as IST clock time; shift them back the same way the
// other controllers (TagBoxTable, UniqueSerialTable) do before sending.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shiftIST = (d) => (d ? new Date(new Date(d).getTime() - IST_OFFSET_MS) : d);

const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Adds FromName / ToName (e.g. the rice mill name) to each row
const attachPartyNames = async (rows) => {
    const wanted = {};
    const add = (type, code) => {
        if (!PARTY_TABLES[type] || !code) return;
        if (!wanted[type]) wanted[type] = new Set();
        wanted[type].add(code);
    };
    rows.forEach((r) => {
        add(r.FromPartyType, r.FromCode);
        add(r.ToPartyType, r.ToCode);
    });

    const names = {};
    await Promise.all(Object.keys(wanted).map(async (type) => {
        const cfg = PARTY_TABLES[type];
        const found = await cfg.model.findAll({
            attributes: [cfg.idField, cfg.nameField],
            where: { [cfg.idField]: { [Op.in]: [...wanted[type]] } },
            raw: true
        });
        names[type] = {};
        found.forEach((f) => {
            names[type][f[cfg.idField]] = f[cfg.nameField];
        });
    }));

    const nameOf = (type, code) => (names[type] && names[type][code]) || "";
    return rows.map((r) => ({
        ...r,
        FromName: nameOf(r.FromPartyType, r.FromCode),
        ToName: nameOf(r.ToPartyType, r.ToCode)
    }));
};

// =====================================================
// POST /tagsHistoryRoutes/getActivitySummary   body: { days: 7 | 14 | 30 }
// Dashboard "Tag movement" (from the new web's dashboard):
//   series : tag movements per IST day (by load date), oldest first, every day present
//   byParty: movements per destination type (ToPartyType) in the period
//   recent : the latest 8 movements, with party names
// Rows are limited to the request's state by the model hooks.
// =====================================================
const SUMMARY_DAYS = [7, 14, 30];
export const getActivitySummary = async (req, res) => {
    try {
        const asked = parseInt((req.body || {}).days, 10);
        const days = SUMMARY_DAYS.includes(asked) ? asked : 14;

        // first IST day of the period, as yyyy-mm-dd
        const nowIst = new Date(Date.now() + IST_OFFSET_MS);
        const fromIst = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() - (days - 1)));
        const fromYmd = fromIst.toISOString().slice(0, 10);

        const istDay = Sequelize.fn("DATE", Sequelize.fn("CONVERT_TZ", Sequelize.col("LoadDateTime"), "+00:00", "+05:30"));
        const inPeriod = Sequelize.where(istDay, { [Op.gte]: fromYmd });

        const [perDay, perParty, recentRows, perPlace] = await Promise.all([
            TagsAssignedHistory.findAll({
                attributes: [[istDay, "day"], [Sequelize.fn("COUNT", Sequelize.col("SlNo")), "count"]],
                where: inPeriod,
                group: [istDay],
                raw: true
            }),
            TagsAssignedHistory.findAll({
                attributes: ["ToPartyType", [Sequelize.fn("COUNT", Sequelize.col("SlNo")), "count"]],
                where: inPeriod,
                group: ["ToPartyType"],
                raw: true
            }),
            TagsAssignedHistory.findAll({ order: [["SlNo", "DESC"]], limit: 8, raw: true }),
            // busiest destinations (the history has no user column, so this stands in for "top users")
            TagsAssignedHistory.findAll({
                attributes: ["ToPartyType", "ToCode", [Sequelize.fn("COUNT", Sequelize.col("SlNo")), "count"]],
                where: { [Op.and]: [inPeriod, { ToCode: { [Op.ne]: null } }, { ToCode: { [Op.ne]: "" } }] },
                group: ["ToPartyType", "ToCode"],
                order: [[Sequelize.literal("`count`"), "DESC"]],
                limit: 5,
                raw: true
            })
        ]);
        const topPlaces = (await attachPartyNames(
            perPlace.map((r) => ({ FromPartyType: null, FromCode: null, ToPartyType: r.ToPartyType, ToCode: r.ToCode, count: Number(r.count) || 0 }))
        )).map((r) => ({ partyType: r.ToPartyType, code: r.ToCode, name: r.ToName, count: r.count }));

        const counts = new Map(perDay.map((r) => [String(r.day).slice(0, 10), Number(r.count) || 0]));
        const series = [];
        for (let i = 0; i < days; i++) {
            const d = new Date(fromIst.getTime() + i * 86400000).toISOString().slice(0, 10);
            series.push({ day: d, count: counts.get(d) || 0 });
        }

        return res.json({
            success: true,
            days,
            total: series.reduce((s, d) => s + d.count, 0),
            series,
            byParty: perParty
                .filter((r) => r.ToPartyType)
                .map((r) => ({ partyType: r.ToPartyType, count: Number(r.count) || 0 }))
                .sort((a, b) => b.count - a.count),
            recent: await attachPartyNames(recentRows),
            topPlaces
        });
    } catch (error) {
        console.error("getActivitySummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to read tag movements" });
    }
};

// =====================================================
// POST /tagsHistoryRoutes/getPaginatedTagsHistory
//
// Body (sent by the jQuery DataTable):
//   start, length, draw, search.value, order, columns -> standard DataTables
//   PartyType -> 'DEPT' | 'RM' | 'GD' | 'ML' | 'FPS'  (optional, From OR To side)
//   Season    -> season code as saved, e.g. 'KMS-26'  (optional)
//   FromDate, ToDate -> 'yyyy-mm-dd'                  (optional, both together;
//                       matches the Load OR Unload date)
// =====================================================
export const getPaginatedTagsHistory = async (req, res) => {
    try {
        const body = req.body || {};

        const start = Math.max(parseInt(body.start, 10) || 0, 0);
        let length = parseInt(body.length, 10) || 10;
        if (length < 1 || length > 1000) length = 1000; // "All" (-1) is capped at 1000
        const draw = parseInt(body.draw, 10) || 0;
        const searchValue = String((body.search && body.search.value) || "").trim();

        const andConditions = [];

        // ---- Party type (either side) ----
        const partyType = String(body.PartyType || "");
        if (PARTY_TABLES[partyType]) {
            const types = PARTY_FILTER[partyType] || [partyType];
            andConditions.push({
                [Op.or]: [{ FromPartyType: { [Op.in]: types } }, { ToPartyType: { [Op.in]: types } }]
            });
        }

        // ---- Season ----
        if (body.Season && body.Season !== "All") {
            andConditions.push({ Season: String(body.Season) });
        }

        // ---- Date range on the Load OR Unload date ----
        // dates are stored in UTC; compare on the IST calendar day the page shows
        const istDay = (column) =>
            Sequelize.fn("DATE", Sequelize.fn("CONVERT_TZ", Sequelize.col(column), "+00:00", "+05:30"));
        if (isYmd(body.FromDate) && isYmd(body.ToDate)) {
            const range = { [Op.between]: [body.FromDate, body.ToDate] };
            andConditions.push({
                [Op.or]: [
                    Sequelize.where(istDay("LoadDateTime"), range),
                    Sequelize.where(istDay("UnLoadDateTime"), range)
                ]
            });
        }

        // ---- Search box ----
        if (searchValue) {
            const like = { [Op.like]: `%${searchValue}%` };
            andConditions.push({
                [Op.or]: SEARCH_COLUMNS.map((c) => ({ [c]: like }))
            });
        }

        // ---- Sorting (whitelisted columns only) ----
        let order = [["SlNo", "DESC"]];
        const first = Array.isArray(body.order) ? body.order[0] : null;
        if (first && Array.isArray(body.columns)) {
            const colDef = body.columns[parseInt(first.column, 10)];
            const col = colDef && colDef.data;
            const dir = String(first.dir).toLowerCase() === "asc" ? "ASC" : "DESC";
            if (SORTABLE_COLUMNS.includes(col)) {
                order = col === "SlNo" ? [[col, dir]] : [[col, dir], ["SlNo", "DESC"]];
            }
        }

        const where = andConditions.length ? { [Op.and]: andConditions } : {};

        const recordsTotal = await TagsAssignedHistory.count();
        const { count: recordsFiltered, rows } = await TagsAssignedHistory.findAndCountAll({
            where,
            order,
            offset: start,
            limit: length,
            raw: true
        });

        // Dates are sent exactly as stored (no +/- 5:30 shift): the
        // tagsassignedhistory dates are saved in UTC, so the "Z" time is the
        // real moment and the browser shows it in IST by itself.
        const data = await attachPartyNames(rows);

        return res.json({ draw, recordsTotal, recordsFiltered, data });
    } catch (error) {
        console.error("getPaginatedTagsHistory error:", error);
        return res.status(500).json({
            message: "Internal Server Error",
            error: error.message
        });
    }
};

// =====================================================
// Add / edit / delete a history row (ported from the new web's History page)
//   POST /tagsHistoryRoutes/createHistory          body: fields below
//   POST /tagsHistoryRoutes/updateHistory/:slNo    body: fields below
//   POST /tagsHistoryRoutes/deleteHistory/:slNo
// Needs a signed-in office user with Tags History add / edit / delete
// (Roles & Permissions page). Rows are limited to the request's state by the model hooks.
// Dates are sent as ISO strings (UTC), the same way the rows are stored.
// =====================================================
// "Assign" = a tag box assigned to a department / rice mill (written by TagBoxTable.js)
const LOAD_TYPES = ["", "Load", "Unload", "Assign"];

const cleanText = (v, max) => {
    const s = v === null || v === undefined ? "" : String(v).trim();
    return s.length > max ? null : s; // null = too long
};

const parseDate = (v) => {
    if (v === null || v === undefined || v === "") return { value: null };
    const d = new Date(v);
    return isNaN(d.getTime()) ? { error: true } : { value: d };
};

// -> { values } or { errors: [...] }
const readHistoryBody = async (body) => {
    const b = body || {};
    const errors = [];
    const text = (key, label, max, required = false) => {
        const v = cleanText(b[key], max);
        if (v === null) errors.push(`${label} can be at most ${max} characters.`);
        else if (required && !v) errors.push(`${label} is required.`);
        return v || null;
    };

    const values = {
        TagBoxID: text("TagBoxID", "Tag box ID", 20),
        InternalID1: text("InternalID1", "Tag ID", 100, true),
        cmr_transaction_id: text("cmr_transaction_id", "CMR transaction ID", 50),
        Season: text("Season", "Season", 20),
        FromPartyType: text("FromPartyType", "From party type", 10),
        FromCode: text("FromCode", "From code", 20),
        ToPartyType: text("ToPartyType", "To party type", 10),
        ToCode: text("ToCode", "To code", 20),
    };

    const loadType = cleanText(b.LoadType, 10) || "";
    if (!LOAD_TYPES.includes(loadType)) errors.push("Load type must be Load, Unload, Assign or empty.");
    values.LoadType = loadType || null;

    for (const side of ["From", "To"]) {
        const type = values[`${side}PartyType`];
        const code = values[`${side}Code`];
        if (type && !PARTY_TABLES[type]) errors.push(`${side} party type is not valid.`);
        if (code && !type) errors.push(`Choose the ${side.toLowerCase()} party type for code ${code}.`);
    }
    if (!values.FromCode && !values.ToCode) errors.push("Enter at least a From or a To party.");

    const load = parseDate(b.LoadDateTime);
    const unload = parseDate(b.UnLoadDateTime);
    const cycleDone = parseDate(b.CycleCompletedDate);
    if (load.error || !load.value) errors.push("Load date and time is required.");
    if (unload.error) errors.push("Unload date and time is not valid.");
    if (cycleDone.error) errors.push("Cycle completed date is not valid.");
    if (load.value && unload.value && unload.value < load.value) errors.push("Unload time must be after the load time.");
    values.LoadDateTime = load.value || null;
    values.UnLoadDateTime = unload.value || null;
    values.CycleCompletedDate = cycleDone.value || null;

    if (b.CycleNo === null || b.CycleNo === undefined || b.CycleNo === "") {
        values.CycleNo = null;
    } else if (!/^\d{1,6}$/.test(String(b.CycleNo).trim())) {
        errors.push("Cycle no must be a whole number.");
    } else {
        values.CycleNo = String(Number(b.CycleNo));
    }

    // the codes must exist in this state's masters
    if (!errors.length) {
        for (const side of ["From", "To"]) {
            const type = values[`${side}PartyType`];
            const code = values[`${side}Code`];
            if (!type || !code) continue;
            const cfg = PARTY_TABLES[type];
            const found = await cfg.model.findOne({ attributes: [cfg.idField], where: { [cfg.idField]: code }, raw: true });
            if (!found) errors.push(`${side} code ${code} was not found among the ${type} records of this state.`);
        }
    }

    return errors.length ? { errors } : { values };
};

const slNoParam = (req) => {
    const n = Number(req.params.slNo);
    return Number.isInteger(n) && n > 0 ? n : null;
};

export const createHistory = async (req, res) => {
    try {
        if (!(await requireOffice(req, res, "TagsHistory", "add"))) return;
        const { values, errors } = await readHistoryBody(req.body);
        if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
        const row = await TagsAssignedHistory.create(values);
        return res.json({ success: true, message: "History record added", SlNo: row.SlNo });
    } catch (error) {
        console.error("createHistory error:", error);
        return res.status(500).json({ success: false, message: "Unable to add the history record" });
    }
};

export const updateHistory = async (req, res) => {
    try {
        if (!(await requireOffice(req, res, "TagsHistory", "edit"))) return;
        const slNo = slNoParam(req);
        if (!slNo) return res.status(400).json({ success: false, message: "Invalid record number" });
        const { values, errors } = await readHistoryBody(req.body);
        if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
        const [count] = await TagsAssignedHistory.update(values, { where: { SlNo: slNo } });
        if (!count) {
            // nothing changed, or the row is not in this state
            const exists = await TagsAssignedHistory.findOne({ attributes: ["SlNo"], where: { SlNo: slNo }, raw: true });
            if (!exists) return res.status(404).json({ success: false, message: "History record not found" });
        }
        return res.json({ success: true, message: "History record updated" });
    } catch (error) {
        console.error("updateHistory error:", error);
        return res.status(500).json({ success: false, message: "Unable to update the history record" });
    }
};

export const deleteHistory = async (req, res) => {
    try {
        if (!(await requireOffice(req, res, "TagsHistory", "delete"))) return;
        const slNo = slNoParam(req);
        if (!slNo) return res.status(400).json({ success: false, message: "Invalid record number" });
        const count = await TagsAssignedHistory.destroy({ where: { SlNo: slNo } });
        if (!count) return res.status(404).json({ success: false, message: "History record not found" });
        return res.json({ success: true, message: "History record deleted" });
    } catch (error) {
        console.error("deleteHistory error:", error);
        return res.status(500).json({ success: false, message: "Unable to delete the history record" });
    }
};