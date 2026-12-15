import { Op, Sequelize } from "sequelize";

import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";

import Department from "../models/TCSDeptTableModel.js";
import RiceMill from "../models/TCSRiceMillTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";
import MlsPoint from "../models/TCSMLSTableModel.js";
import FPS from "../models/TCSFPSTableModel.js";
import TagBox from "../models/TagBoxTable.js";
import CycleClose from "../models/CycleCloseTable.js";
import CycleCloseTagsHistory from "../models/CycleCloseTagsHistoryTable.js";
import TagsDatasTable from "../models/TagsDataTableModel.js";
// -----------------------------------------------------------------
// Map each "For" radio value to its master table + id/name columns.
// Swap the model import above if the "live" table for any party is
// actually the other one you have (e.g. RiceMillTableModel instead
// of TCSRiceMillTableModel) -- everything else stays the same.
// -----------------------------------------------------------------
const PARTY_CONFIG = {
    DEPT:   { model: Department, idField: "DeptID",  nameField: "DeptName" },
    RM:     { model: RiceMill,   idField: "pcc_code", nameField: "pcc_name" },
    GD:     { model: Godown,     idField: "pcc_code", nameField: "pcc_name" },
    ML:     { model: MlsPoint,   idField: "pcc_code", nameField: "pcc_name" },
    FPS:    { model: FPS,        idField: "pcc_code", nameField: "pcc_name" },
    TAGBOX: { model: TagBox,     idField: "TagBoxCode", nameField: "TagBoxCode" }
};

// =====================================================
// GET /tagCycleReportRoutes/getPartyOptions/:type
// Returns [{ value, label }] for the searchable Select
// (type = DEPT | RICEMILL | GODOWN | MLS | FPS | TAGBOX)
// =====================================================
export const getPartyOptions = async (req, res) => {
    try {
        const { type } = req.params;
        const cfg = PARTY_CONFIG[type];

        if (!cfg) {
            return res.status(400).json({
                success: false,
                message: `Invalid party type: ${type}`
            });
        }

        const rows = await cfg.model.findAll({
            attributes: [cfg.idField, cfg.nameField],
            order: [[cfg.idField, "ASC"]]
        });

        const options = [{ value: "All", label: "All" }, ...rows.map((r) => {
            const id = r[cfg.idField];
            const name = r[cfg.nameField];
            return {
                value: id,
                label: cfg.idField === cfg.nameField ? id : `${id} - ${name || ""}`
            };
        })];

        return res.status(200).json({ success: true, data: options });

    } catch (error) {
        console.error("getPartyOptions error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load party options",
            error: error.message
        });
    }
};

// =====================================================
// POST /tagCycleReportRoutes/getPaginatedTagCycleHistory
//
// Body (sent by the jQuery DataTable "ajax.data" function):
//   start, length, draw, search -> standard DataTables paging
//   For      -> 'DEPT' | 'RM' | 'GD' | 'ML' | 'FPS' | 'TAGBOX'
//   Code     -> selected party ID (ignored when For = 'TAGBOX')
//   TagBoxID -> selected Tag Box ID (used when For = 'TAGBOX')
//   Mode     -> 'Load' | 'Unload'   (which tab is active)
//   Type     -> 'Only' | 'Date' | 'Dates' | 'Monthly' | 'Yearly'
//   FromDate, ToDate, Month, Year -> depending on Type
//   Season   -> 'Kharif' | 'Rabi' | 'Mixed' | ''   (optional filter)
// =====================================================
export const getPaginatedTagCycleHistory = async (req, res) => {
    try {
        const {
            start = 0,
            length = 10,
            draw = 0,
            search = {},
            For,
            Code,
            TagBoxID,
            Mode,
            Type,
            FromDate,
            ToDate,
            Month,
            Year,
            Season
        } = req.body;

        // Mode: only 'Load' or 'Unload' allowed
        if (!["Load", "Unload"].includes(Mode)) {
            return res.status(400).json({ message: "Mode must be 'Load' or 'Unload'" });
        }

        const offset = parseInt(start, 10) || 0;
        const limit = parseInt(length, 10) || 10;
        const searchValue = (search?.value || "").trim();

        const isUnload = Mode === "Unload";

        // Load tab -> LoadDateTime / FROM side, Unload tab -> UnLoadDateTime / TO side
        const dateCol = isUnload ? "UnLoadDateTime" : "LoadDateTime";
        const partyTypeCol = isUnload ? "ToPartyType" : "FromPartyType";
        const partyCodeCol = isUnload ? "ToCode" : "FromCode";

        // "2026-10-08" or ISO string -> "2026-10-08"
        const toYmd = (d) => new Date(d).toISOString().split("T")[0];

        const andConditions = [];

        // ---- Mode filter + only rows that have a date for the active tab ----
        andConditions.push({ LoadType: Mode });
        andConditions.push({ [dateCol]: { [Op.ne]: null } });

        // ---- Party / TagBox filter ----
        if (For === "TAGBOX") {
            if (TagBoxID && TagBoxID !== "All") {
                andConditions.push({ TagBoxID });
            }
        } else if (For) {
            andConditions.push({ [partyTypeCol]: For });
            if (Code && Code !== "All") {
                andConditions.push({ [partyCodeCol]: Code });
            }
        }

        // ---- Date-type filter (range-based so indexes can be used) ----
        if (Type === "Only") {
            const today = toYmd(new Date());
            andConditions.push({
                [dateCol]: { [Op.between]: [`${today} 00:00:00`, `${today} 23:59:59`] }
            });
        } else if (Type === "Date" && FromDate) {
            const d = toYmd(FromDate);
            andConditions.push({
                [dateCol]: { [Op.between]: [`${d} 00:00:00`, `${d} 23:59:59`] }
            });
        } else if (Type === "Dates" && FromDate && ToDate) {
            andConditions.push({
                [dateCol]: {
                    [Op.between]: [`${toYmd(FromDate)} 00:00:00`, `${toYmd(ToDate)} 23:59:59`]
                }
            });
        } else if (Type === "Monthly" && Month) {
            andConditions.push(
                Sequelize.where(Sequelize.fn("MONTH", Sequelize.col(dateCol)), Number(Month))
            );
            if (Year) {
                andConditions.push(
                    Sequelize.where(Sequelize.fn("YEAR", Sequelize.col(dateCol)), Number(Year))
                );
            }
        } else if (Type === "Yearly" && Year) {
            andConditions.push({
                [dateCol]: {
                    [Op.between]: [`${Year}-01-01 00:00:00`, `${Year}-12-31 23:59:59`]
                }
            });
        }

        // ---- Season filter (optional; 'Mixed' or blank = both seasons) ----
        if (Season && Season !== "Mixed") {
            andConditions.push({ Season });
        }

        // ---- Global search box ----
        if (searchValue) {
            const like = { [Op.like]: `%${searchValue}%` };
            andConditions.push({
                [Op.or]: [
                    { TagBoxID: like },
                    { FromCode: like },
                    { ToCode: like },
                    { InternalID1: like },
                    { cmr_transaction_id: like }
                ]
            });
        }

        const whereClause = { [Op.and]: andConditions };

        // Total for the active tab (before filters/search)
        const recordsTotal = await TagsAssignedHistory.count({
            where: { LoadType: Mode, [dateCol]: { [Op.ne]: null } }
        });

        const { count: recordsFiltered, rows } = await TagsAssignedHistory.findAndCountAll({
            where: whereClause,
            offset,
            limit,
            order: [["SlNo", "DESC"]]
        });

        return res.json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered,
            data: rows
        });

    } catch (error) {
        console.error("getPaginatedTagCycleHistory error:", error);
        return res.status(500).json({
            message: "Internal Server Error",
            error: error.message
        });
    }
};


// dates exactly as stored ("YYYY-MM-DD HH:mm:ss"), no timezone shift
const CC_DATE = (col, as) => [Sequelize.fn("DATE_FORMAT", Sequelize.col(col), "%Y-%m-%d %H:%i:%s"), as || col];
const ccPage = (q) => {
    const page = Math.max(parseInt(q.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(q.limit, 10) || 10, 1), 5000);
    return { page, limit, offset: (page - 1) * limit };
};
const ccDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null);

// ---------------------------------------------------------------------
// GET /tagCycleReportRoutes/getCycleCloses?page=1&limit=10&search=&from=YYYY-MM-DD&to=YYYY-MM-DD&mls=
// every cycle close (app and web), newest first, with the MLS Point name
// ---------------------------------------------------------------------
export const getCycleCloses = async (req, res) => {
    try {
        const { page, limit, offset } = ccPage(req.query);
        const search = String(req.query.search || "").trim().slice(0, 50);
        const from = ccDay(req.query.from);
        const to = ccDay(req.query.to);
        const mls = String(req.query.mls || "").trim().slice(0, 20);

        const and = [];
        if (search) {
            const like = { [Op.like]: `%${search}%` };
            and.push({ [Op.or]: [{ CycleCloseID: like }, { RestorePointID: like }, { AddedBy: like }] });
        }
        if (mls) and.push({ RestorePointID: mls });
        if (from) and.push(Sequelize.where(Sequelize.fn("DATE", Sequelize.col("CycleCloseDate")), { [Op.gte]: from }));
        if (to) and.push(Sequelize.where(Sequelize.fn("DATE", Sequelize.col("CycleCloseDate")), { [Op.lte]: to }));

        const { count, rows } = await CycleClose.findAndCountAll({
            attributes: ["CycleCloseID", "RestorePointID", "TagsCount", "Latitude", "Longitude", "AddedBy", CC_DATE("CycleCloseDate")],
            where: and.length ? { [Op.and]: and } : {},
            order: [[Sequelize.col("CycleCloseDate"), "DESC"], ["CycleCloseID", "DESC"]],
            limit,
            offset,
            raw: true,
        });

        // MLS Point names for the codes on this page
        const codes = [...new Set(rows.map((r) => r.RestorePointID).filter(Boolean))];
        const names = {};
        if (codes.length) {
            const pts = await MlsPoint.findAll({ attributes: ["pcc_code", "pcc_name"], where: { pcc_code: { [Op.in]: codes } }, raw: true });
            pts.forEach((p) => { names[String(p.pcc_code)] = p.pcc_name; });
        }

        return res.status(200).json({
            success: true,
            data: rows.map((r) => ({ ...r, MLSPointName: names[String(r.RestorePointID)] || null })),
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) },
        });
    } catch (error) {
        console.error("getCycleCloses Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get cycle closes", error: error.message });
    }
};

// ---------------------------------------------------------------------
// GET /tagCycleReportRoutes/getCycleCloseTags/:CycleCloseID?page=1&limit=10&search=
// the tags closed in one cycle close
// ---------------------------------------------------------------------
export const getCycleCloseTags = async (req, res) => {
    try {
        const id = String(req.params.CycleCloseID || "").trim().slice(0, 20);
        if (!id) return res.status(400).json({ success: false, message: "CycleCloseID is required" });
        const { page, limit, offset } = ccPage(req.query);
        const search = String(req.query.search || "").trim().slice(0, 100);

        const and = [{ CycleCloseID: id }];
        if (search) {
            const like = { [Op.like]: `%${search}%` };
            and.push({ [Op.or]: [{ UniqueSerialNo: like }, { InternalID1: like }, { LastTagBoxCode: like }] });
        }

        const { count, rows } = await CycleCloseTagsHistory.findAndCountAll({
            attributes: ["UniqueSerialNo", "InternalID1", "LastTagBoxCode", "LastCycleNo", "CycleCloseID", CC_DATE("CloseDate")],
            where: { [Op.and]: and },
            order: [["UniqueSerialNo", "ASC"]],
            limit,
            offset,
            raw: true,
        });

        return res.status(200).json({
            success: true,
            data: rows,
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) },
        });
    } catch (error) {
        console.error("getCycleCloseTags Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get cycle close tags", error: error.message });
    }
};

// ---------------------------------------------------------------------
// POST /tagCycleReportRoutes/checkCycleTags   body: { codes: ["APRFID-00000001", "E2004...", ...] }
// Check only, nothing is changed. Same rules as tagsDatasRoutes/closeRFIDTags:
//   ready    = Rice Mill, Godown, MLS Point and Fair Price Shop are all set -> can be closed
//   closed   = none of them set (cycle already closed, or the tag has not left the store)
//   notReady = some set, some missing (the tag has not reached the Fair Price Shop yet)
//   notFound = no tag with this QR / serial no or RFID
// ---------------------------------------------------------------------
export const checkCycleTags = async (req, res) => {
    try {
        const raw = Array.isArray(req.body && req.body.codes) ? req.body.codes : [];
        const codes = [...new Set(raw.map((c) => String(c === undefined || c === null ? "" : c).trim().slice(0, 100)).filter(Boolean))];
        if (!codes.length) return res.status(400).json({ success: false, message: "No tags received" });
        if (codes.length > 500) return res.status(400).json({ success: false, message: "At most 500 tags at a time" });

        const tags = await TagsDatasTable.findAll({
            attributes: ["UniqueSerialNo", "InternalID1", "TagBoxCode", "CycleNo", "RiceMillID", "FCIID", "MSID", "RationShopID"],
            where: { [Op.or]: [{ UniqueSerialNo: { [Op.in]: codes } }, { InternalID1: { [Op.in]: codes } }] },
            raw: true,
        });
        const byCode = {};
        tags.forEach((t) => {
            if (t.UniqueSerialNo) byCode[String(t.UniqueSerialNo)] = t;
            if (t.InternalID1) byCode[String(t.InternalID1)] = t;
        });
        const empty = (v) => v === null || v === undefined || String(v).trim() === "";

        const seen = new Set();
        const results = codes.map((code) => {
            const t = byCode[code];
            if (!t) return { code, state: "notFound" };
            const base = {
                code,
                UniqueSerialNo: t.UniqueSerialNo,
                InternalID1: t.InternalID1,
                TagBoxCode: t.TagBoxCode,
                CycleNo: t.CycleNo,
                RiceMillID: t.RiceMillID,
                FCIID: t.FCIID,
                MSID: t.MSID,
                RationShopID: t.RationShopID,
            };
            // the same tag typed twice (serial no and RFID): count it once
            if (seen.has(t.InternalID1)) return { ...base, state: "duplicate" };
            seen.add(t.InternalID1);
            const parts = { "Rice Mill": t.RiceMillID, "Buffer Godown": t.FCIID, "MLS Point": t.MSID, "Fair Price Shop": t.RationShopID };
            const missing = Object.keys(parts).filter((k) => empty(parts[k]));
            if (missing.length === 0) return { ...base, state: "ready" };
            if (missing.length === 4) return { ...base, state: "closed" };
            return { ...base, state: "notReady", missing };
        });

        const count = (s) => results.filter((r) => r.state === s).length;
        return res.status(200).json({
            success: true,
            data: results,
            summary: {
                total: results.length,
                ready: count("ready"),
                closed: count("closed"),
                notReady: count("notReady"),
                notFound: count("notFound"),
                duplicate: count("duplicate"),
            },
        });
    } catch (error) {
        console.error("checkCycleTags Error:", error);
        return res.status(500).json({ success: false, message: "Failed to check the tags", error: error.message });
    }
};