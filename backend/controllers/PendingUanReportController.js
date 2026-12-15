import { Op, Sequelize } from "sequelize";

import MillPendingUANno from "../models/TCSMillPendingUANno.js";
import GodownPendingUANno from "../models/TCSGodownPendingUANno.js";
import FPSPendingUANo from "../models/TCSFPSPendingUANno.js";
import RiceMill from "../models/TCSRiceMillTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";

// One entry per table. `locationField` is the mill / godown the UAN belongs to.
const TYPES = {
    MILL: {
        model: MillPendingUANno,
        locationField: "miller_id",
        dateField: "created_date",
        bagsField: "total",
        sortable: ["slno", "miller_id", "created_date", "serviceDateTime", "season", "uan_number", "total", "status"],
        search: ["miller_id", "season", "uan_number"]
    },
    GODOWN: {
        model: GodownPendingUANno,
        locationField: "godownId",
        dateField: "truck_gen_date",
        bagsField: "no_bags",
        sortable: ["slno", "godownId", "truck_gen_date", "serviceDateTime", "vehicle_no", "cmr_transid",
            "season", "uan_number", "no_bags", "miller_id", "status"],
        search: ["godownId", "vehicle_no", "cmr_transid", "season", "uan_number", "miller_id"]
    },
    FPS: {
        model: FPSPendingUANo,
        locationField: "godownId",
        dateField: "truck_gen_date",
        bagsField: "no_bags",
        sortable: ["slno", "godownId", "truck_gen_date", "serviceDateTime", "vehicle_no", "cmr_transid",
            "season", "uan_number", "no_bags", "miller_id", "status"],
        search: ["godownId", "vehicle_no", "cmr_transid", "season", "uan_number", "miller_id"]
    }
};

const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const toUtcString = (d) => d.toISOString().slice(0, 19).replace("T", " ");
const num = (v) => Number(v) || 0;

// code -> name for a list of codes (one query per table)
const nameMap = async (model, codes) => {
    const list = [...new Set(codes.filter(Boolean).map(String))];
    if (list.length === 0) return {};
    const rows = await model.findAll({
        attributes: ["pcc_code", "pcc_name"],
        where: { pcc_code: { [Op.in]: list } },
        raw: true
    });
    const map = {};
    rows.forEach((r) => { map[r.pcc_code] = r.pcc_name; });
    return map;
};

// Counts for one table. Returns null for the table if it fails, so one
// broken table does not blank the whole dashboard.
const summarizeType = async (cfg, season) => {
    const where = season ? { season } : {};
    const rows = await cfg.model.findAll({
        attributes: [
            "status",
            [Sequelize.fn("COUNT", Sequelize.col("slno")), "count"],
            [Sequelize.fn("COALESCE", Sequelize.fn("SUM", Sequelize.col(cfg.bagsField)), 0), "bags"],
            [Sequelize.fn("COUNT", Sequelize.fn("DISTINCT", Sequelize.col(cfg.locationField))), "locations"],
            [Sequelize.fn("MAX", Sequelize.col("serviceDateTime")), "lastSync"]
        ],
        where,
        group: ["status"],
        raw: true
    });

    const out = {
        total: 0, pending: 0, completed: 0, unknown: 0,
        pendingBags: 0, completedBags: 0, pendingLocations: 0, lastSync: null
    };
    rows.forEach((r) => {
        const c = num(r.count);
        out.total += c;
        if (String(r.status) === "0") {
            out.pending += c;
            out.pendingBags += num(r.bags);
            out.pendingLocations = num(r.locations);
        } else if (String(r.status) === "1") {
            out.completed += c;
            out.completedBags += num(r.bags);
        } else {
            out.unknown += c;
        }
        if (r.lastSync && (!out.lastSync || new Date(r.lastSync) > new Date(out.lastSync))) {
            out.lastSync = r.lastSync;
        }
    });
    return out;
};

// =====================================================
// GET /pendingUanReportRoutes/getPendingUanSummary?season=KMS-26
// =====================================================
export const getPendingUanSummary = async (req, res) => {
    try {
        const season = String(req.query.season || "").trim();
        const keys = Object.keys(TYPES);

        const results = await Promise.allSettled(keys.map((k) => summarizeType(TYPES[k], season)));

        const data = {};
        let partial = false;
        results.forEach((r, i) => {
            if (r.status === "fulfilled") {
                data[keys[i].toLowerCase()] = r.value;
            } else {
                partial = true;
                data[keys[i].toLowerCase()] = null;
                console.error(`getPendingUanSummary ${keys[i]} error:`, r.reason);
            }
        });

        // seasons present in any of the tables, newest first (for the filter list)
        const seasonLists = await Promise.allSettled(keys.map((k) => TYPES[k].model.findAll({
            attributes: [[Sequelize.fn("DISTINCT", Sequelize.col("season")), "season"]],
            raw: true
        })));
        const seasons = new Set();
        seasonLists.forEach((r) => {
            if (r.status === "fulfilled") r.value.forEach((s) => { if (s.season) seasons.add(s.season); });
        });

        return res.json({
            success: true,
            season: season || null,
            seasons: [...seasons].sort().reverse(),
            partial,
            asOf: new Date().toISOString(),
            data
        });
    } catch (error) {
        console.error("getPendingUanSummary error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};

// =====================================================
// POST /pendingUanReportRoutes/getPaginatedPendingUans
//
// Body (sent by the jQuery DataTable):
//   start, length, draw, search.value, order, columns -> standard DataTables
//   Type     -> 'MILL' | 'GODOWN' | 'FPS'                 (required)
//   Status   -> '0' (pending) | '1' (completed)           (optional)
//   Season   -> e.g. 'KMS-26'                             (optional)
//   FromDate, ToDate -> 'yyyy-mm-dd', IST calendar days   (optional, both)
//                       on created_date (mill) / truck_gen_date (godown, FPS)
// =====================================================
export const getPaginatedPendingUans = async (req, res) => {
    try {
        const body = req.body || {};
        const type = String(body.Type || "").toUpperCase();
        const cfg = TYPES[type];
        if (!cfg) {
            return res.status(400).json({ success: false, message: "Type must be MILL, GODOWN or FPS" });
        }

        const start = Math.max(parseInt(body.start, 10) || 0, 0);
        let length = parseInt(body.length, 10) || 10;
        if (length < 1 || length > 1000) length = 1000;
        const draw = parseInt(body.draw, 10) || 0;
        const searchValue = String((body.search && body.search.value) || "").trim();

        const and = [];
        if (body.Status === "0" || body.Status === "1") and.push({ status: body.Status });
        if (body.Season) and.push({ season: String(body.Season) });
        if (isYmd(body.FromDate) && isYmd(body.ToDate)) {
            // IST day -> UTC range on the plain column, so an index can be used
            and.push({
                [cfg.dateField]: {
                    [Op.between]: [
                        toUtcString(new Date(`${body.FromDate}T00:00:00+05:30`)),
                        toUtcString(new Date(`${body.ToDate}T23:59:59+05:30`))
                    ]
                }
            });
        }
        if (searchValue) {
            const like = { [Op.like]: `%${searchValue}%` };
            and.push({ [Op.or]: cfg.search.map((c) => ({ [c]: like })) });
        }
        const where = and.length ? { [Op.and]: and } : {};

        // sorting: whitelisted columns only (the column name comes from the browser)
        let order = [["slno", "DESC"]];
        const first = Array.isArray(body.order) ? body.order[0] : null;
        if (first && Array.isArray(body.columns)) {
            const colDef = body.columns[parseInt(first.column, 10)];
            const col = colDef && colDef.data;
            const dir = String(first.dir).toLowerCase() === "asc" ? "ASC" : "DESC";
            if (cfg.sortable.includes(col)) {
                order = col === "slno" ? [[col, dir]] : [[col, dir], ["slno", "DESC"]];
            }
        }

        const [recordsTotal, recordsFiltered, rows] = await Promise.all([
            cfg.model.count(),
            and.length ? cfg.model.count({ where }) : null,
            cfg.model.findAll({ where, order, offset: start, limit: length, raw: true })
        ]);

        // names: rice mill for miller_id, godown for godownId
        const [millNames, godownNames] = await Promise.all([
            nameMap(RiceMill, rows.map((r) => r.miller_id)),
            type === "MILL" ? {} : nameMap(Godown, rows.map((r) => r.godownId))
        ]);

        const data = rows.map((r) => ({
            ...r,
            bags: r[cfg.bagsField],
            date: r[cfg.dateField],
            millerName: millNames[r.miller_id] || "",
            godownName: r.godownId ? (godownNames[r.godownId] || "") : ""
        }));

        return res.json({
            draw,
            recordsTotal,
            recordsFiltered: and.length ? recordsFiltered : recordsTotal,
            data
        });
    } catch (error) {
        console.error("getPaginatedPendingUans error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};