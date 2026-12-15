import { Op, Sequelize } from "sequelize";

import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";

import Department from "../models/TCSDeptTableModel.js";
import RiceMill from "../models/TCSRiceMillTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";
import MlsPoint from "../models/TCSMLSTableModel.js";
import FPS from "../models/TCSFPSTableModel.js";
import TagBox from "../models/TagBoxTable.js";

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