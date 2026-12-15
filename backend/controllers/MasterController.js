// Master Management (ported from "rfid-tracking-system new"):
//
//   Season Master (table `seasons`, per state; created by scripts/add-seasons-table.mjs)
//     GET  /masterRoutes/seasons                    all seasons of the state, with how much data uses each
//     GET  /masterRoutes/seasons/active             enabled seasons, current first (for dropdowns)
//     POST /masterRoutes/seasons/create             { SeasonCode, SeasonName, SeasonType, StartDate, EndDate, Remarks }
//     POST /masterRoutes/seasons/update/:id         same fields (the code of a used season cannot change)
//     POST /masterRoutes/seasons/status/:id         { Status: '1' | '0' }
//     POST /masterRoutes/seasons/current/:id        make it the current season
//     POST /masterRoutes/seasons/delete/:id         only when no data uses it
//   Location Master (read-only, all five location types)
//     POST /masterRoutes/locations                  DataTables
//   State / District Master (read-only; states and cities are shared by all states)
//     GET  /masterRoutes/states
//     POST /masterRoutes/districts                  DataTables
//
// Changes need a signed-in office user with the Season Master permission (config/officeAuth.js).
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql, currentState, DEFAULT_STATE } from "../config/stateContext.js";
import { requireOffice } from "../config/officeAuth.js";
import { stageCase, CHAIN } from "../config/tagStage.js";
import { dtParams, PARTY_LABELS, PARTY_TABLE } from "./TagTrackingController.js";

const q = (sql, replacements = {}) => db.query(sql, { replacements, type: QueryTypes.SELECT });
const run = (sql, replacements = {}) => db.query(sql, { replacements });
const num = (v) => Number(v) || 0;
const affected = (result) => {
    const r = Array.isArray(result) ? result[0] : result;
    return Number((r && (r.affectedRows ?? r.changedRows)) || 0);
};
const stateNow = () => currentState() || DEFAULT_STATE;

const seasonTableExists = async () => {
    const rows = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seasons'");
    return num(rows[0]?.n) > 0;
};
const noTable = (res) => res.status(503).json({ success: false, message: "The seasons table is missing. Run: node scripts/add-seasons-table.mjs" });

/* ------------------------------------------------------------ seasons */

// how many rows use each season code in this state
const seasonUsage = async () => {
    const [cmr, hist, mill, gd, fps] = await Promise.all([
        q(`SELECT UPPER(season) c, COUNT(*) n FROM mill_godown_details WHERE ${stateSql()} GROUP BY UPPER(season)`),
        q(`SELECT UPPER(Season) c, COUNT(*) n FROM tagsassignedhistory WHERE ${stateSql()} GROUP BY UPPER(Season)`),
        q(`SELECT UPPER(season) c, COUNT(*) n FROM millpendinguanno WHERE ${stateSql()} GROUP BY UPPER(season)`),
        q(`SELECT UPPER(season) c, COUNT(*) n FROM godownpendinguanno WHERE ${stateSql()} GROUP BY UPPER(season)`),
        q(`SELECT UPPER(season) c, COUNT(*) n FROM fpspendinguanno WHERE ${stateSql()} GROUP BY UPPER(season)`),
    ]);
    const use = new Map();
    const add = (rows, key) => rows.forEach((r) => {
        if (!r.c) return;
        const u = use.get(r.c) || { cmr: 0, history: 0, uans: 0 };
        u[key] += num(r.n);
        use.set(r.c, u);
    });
    add(cmr, "cmr");
    add(hist, "history");
    add(mill, "uans"); add(gd, "uans"); add(fps, "uans");
    return use;
};

const SEASON_COLS = `SeasonID, SeasonCode, SeasonName, SeasonType, DATE_FORMAT(StartDate, '%Y-%m-%d') StartDate,
    DATE_FORMAT(EndDate, '%Y-%m-%d') EndDate, IsCurrent, Status, Remarks,
    DATE_FORMAT(Added_On, '%Y-%m-%d %H:%i:%s') Added_On, Added_By, DATE_FORMAT(Updated_On, '%Y-%m-%d %H:%i:%s') Updated_On, Updated_By`;

export const getSeasons = async (req, res) => {
    try {
        if (!(await seasonTableExists())) return noTable(res);
        const [rows, use] = await Promise.all([
            q(`SELECT ${SEASON_COLS} FROM seasons WHERE ${stateSql()} ORDER BY IsCurrent DESC, StartDate DESC, SeasonCode DESC`),
            seasonUsage(),
        ]);
        const known = new Set(rows.map((r) => r.SeasonCode.toUpperCase()));
        // season codes used in the data but missing from the master
        const missing = [...use.keys()].filter((c) => !known.has(c)).sort();
        return res.json({
            success: true,
            seasons: rows.map((r) => {
                const u = use.get(r.SeasonCode.toUpperCase()) || { cmr: 0, history: 0, uans: 0 };
                return { ...r, usage: u, used: u.cmr + u.history + u.uans > 0 };
            }),
            missing,
        });
    } catch (error) {
        console.error("getSeasons error:", error);
        return res.status(500).json({ success: false, message: "Unable to load seasons" });
    }
};

export const getActiveSeasons = async (req, res) => {
    try {
        if (!(await seasonTableExists())) return res.json({ success: true, seasons: [] });
        const rows = await q(`SELECT SeasonCode, SeasonName, IsCurrent FROM seasons WHERE ${stateSql()} AND Status = '1' ORDER BY IsCurrent DESC, StartDate DESC, SeasonCode DESC`);
        return res.json({ success: true, seasons: rows, current: rows.find((r) => r.IsCurrent === "1")?.SeasonCode || null });
    } catch (error) {
        console.error("getActiveSeasons error:", error);
        return res.status(500).json({ success: false, message: "Unable to load seasons" });
    }
};

const isYmd = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s));
const SEASON_TYPES = ["KMS", "RMS", "OTHER"];

const readSeason = (body) => {
    const b = body || {};
    const errors = [];
    const code = String(b.SeasonCode || "").trim().toUpperCase();
    if (!/^[A-Z]{2,6}-?\d{2,4}$/.test(code)) errors.push("Season code must look like KMS-26 or RMS-2026.");
    const name = String(b.SeasonName || "").trim();
    if (name.length > 100) errors.push("Season name can be at most 100 characters.");
    const type = String(b.SeasonType || "").trim().toUpperCase() || null;
    if (type && !SEASON_TYPES.includes(type)) errors.push("Season type must be KMS, RMS or OTHER.");
    const start = b.StartDate ? String(b.StartDate) : null;
    const end = b.EndDate ? String(b.EndDate) : null;
    if (start && !isYmd(start)) errors.push("Start date is not valid.");
    if (end && !isYmd(end)) errors.push("End date is not valid.");
    if (start && end && isYmd(start) && isYmd(end) && end < start) errors.push("End date must be on or after the start date.");
    const remarks = String(b.Remarks || "").trim();
    if (remarks.length > 300) errors.push("Remarks can be at most 300 characters.");
    return errors.length ? { errors } : { values: { code, name: name || code, type, start, end, remarks: remarks || null } };
};

const seasonById = async (id) => (await q(`SELECT ${SEASON_COLS} FROM seasons WHERE SeasonID = :id AND ${stateSql()} LIMIT 1`, { id }))[0];
const idParam = (req) => {
    const n = Number(req.params.id);
    return Number.isInteger(n) && n > 0 ? n : null;
};

export const createSeason = async (req, res) => {
    try {
        const user = await requireOffice(req, res, "Seasons", "add");
        if (!user) return;
        if (!(await seasonTableExists())) return noTable(res);
        const { values: v, errors } = readSeason(req.body);
        if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
        const dup = await q(`SELECT SeasonID FROM seasons WHERE SeasonCode = :code AND ${stateSql()} LIMIT 1`, { code: v.code });
        if (dup.length) return res.status(409).json({ success: false, message: `Season ${v.code} already exists.` });
        await run(
            `INSERT INTO seasons (SeasonCode, SeasonName, SeasonType, StartDate, EndDate, Remarks, IsCurrent, Status, TenantState, Added_On, Added_By)
             VALUES (:code, :name, :type, :start, :end, :remarks, '0', '1', :state, NOW(), :by)`,
            { ...v, state: stateNow(), by: user.un }
        );
        return res.json({ success: true, message: `Season ${v.code} added` });
    } catch (error) {
        console.error("createSeason error:", error);
        return res.status(500).json({ success: false, message: "Unable to add the season" });
    }
};

export const updateSeason = async (req, res) => {
    try {
        const user = await requireOffice(req, res, "Seasons", "edit");
        if (!user) return;
        if (!(await seasonTableExists())) return noTable(res);
        const id = idParam(req);
        const existing = id && (await seasonById(id));
        if (!existing) return res.status(404).json({ success: false, message: "Season not found" });
        const { values: v, errors } = readSeason(req.body);
        if (errors) return res.status(400).json({ success: false, message: errors.join(" "), errors });
        if (v.code !== existing.SeasonCode.toUpperCase()) {
            const use = (await seasonUsage()).get(existing.SeasonCode.toUpperCase());
            if (use && use.cmr + use.history + use.uans > 0) {
                return res.status(409).json({ success: false, message: `The code of ${existing.SeasonCode} cannot change: records already use it.` });
            }
            const dup = await q(`SELECT SeasonID FROM seasons WHERE SeasonCode = :code AND SeasonID <> :id AND ${stateSql()} LIMIT 1`, { code: v.code, id });
            if (dup.length) return res.status(409).json({ success: false, message: `Season ${v.code} already exists.` });
        }
        await run(
            `UPDATE seasons SET SeasonCode = :code, SeasonName = :name, SeasonType = :type, StartDate = :start, EndDate = :end,
                    Remarks = :remarks, Updated_On = NOW(), Updated_By = :by
             WHERE SeasonID = :id AND ${stateSql()}`,
            { ...v, id, by: user.un }
        );
        return res.json({ success: true, message: `Season ${v.code} updated` });
    } catch (error) {
        console.error("updateSeason error:", error);
        return res.status(500).json({ success: false, message: "Unable to update the season" });
    }
};

export const setSeasonStatus = async (req, res) => {
    try {
        const user = await requireOffice(req, res, "Seasons", "status");
        if (!user) return;
        if (!(await seasonTableExists())) return noTable(res);
        const id = idParam(req);
        const status = String((req.body || {}).Status) === "1" ? "1" : "0";
        const existing = id && (await seasonById(id));
        if (!existing) return res.status(404).json({ success: false, message: "Season not found" });
        if (status === "0" && existing.IsCurrent === "1") {
            return res.status(409).json({ success: false, message: "The current season cannot be disabled. Make another season current first." });
        }
        await run(`UPDATE seasons SET Status = :status, Updated_On = NOW(), Updated_By = :by WHERE SeasonID = :id AND ${stateSql()}`, { status, id, by: user.un });
        return res.json({ success: true, message: `Season ${existing.SeasonCode} ${status === "1" ? "enabled" : "disabled"}` });
    } catch (error) {
        console.error("setSeasonStatus error:", error);
        return res.status(500).json({ success: false, message: "Unable to change the season status" });
    }
};

export const setCurrentSeason = async (req, res) => {
    const t = await db.transaction();
    try {
        const user = await requireOffice(req, res, "Seasons", "status");
        if (!user) { await t.rollback(); return; }
        if (!(await seasonTableExists())) { await t.rollback(); return noTable(res); }
        const id = idParam(req);
        const existing = id && (await seasonById(id));
        if (!existing) { await t.rollback(); return res.status(404).json({ success: false, message: "Season not found" }); }
        if (existing.Status !== "1") { await t.rollback(); return res.status(409).json({ success: false, message: "Enable the season before making it current." }); }
        await db.query(`UPDATE seasons SET IsCurrent = '0' WHERE IsCurrent = '1' AND ${stateSql()}`, { transaction: t });
        await db.query(`UPDATE seasons SET IsCurrent = '1', Updated_On = NOW(), Updated_By = :by WHERE SeasonID = :id AND ${stateSql()}`, { replacements: { id, by: user.un }, transaction: t });
        await t.commit();
        return res.json({ success: true, message: `${existing.SeasonCode} is now the current season` });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error("setCurrentSeason error:", error);
        return res.status(500).json({ success: false, message: "Unable to set the current season" });
    }
};

export const deleteSeason = async (req, res) => {
    try {
        const user = await requireOffice(req, res, "Seasons", "delete");
        if (!user) return;
        if (!(await seasonTableExists())) return noTable(res);
        const id = idParam(req);
        const existing = id && (await seasonById(id));
        if (!existing) return res.status(404).json({ success: false, message: "Season not found" });
        if (existing.IsCurrent === "1") return res.status(409).json({ success: false, message: "The current season cannot be deleted." });
        const use = (await seasonUsage()).get(existing.SeasonCode.toUpperCase());
        if (use && use.cmr + use.history + use.uans > 0) {
            return res.status(409).json({ success: false, message: `${existing.SeasonCode} is used by ${use.cmr + use.history + use.uans} records. Disable it instead.` });
        }
        const result = await run(`DELETE FROM seasons WHERE SeasonID = :id AND ${stateSql()}`, { id });
        if (!affected(result)) return res.status(404).json({ success: false, message: "Season not found" });
        return res.json({ success: true, message: `Season ${existing.SeasonCode} deleted` });
    } catch (error) {
        console.error("deleteSeason error:", error);
        return res.status(500).json({ success: false, message: "Unable to delete the season" });
    }
};

/* ---------------------------------------------------------- locations */

const LOCATION_TYPES = ["DEPT", "RM", "GD", "ML", "FPS"];
const PAGE_OF_TYPE = { DEPT: "/oemdepartments", RM: "/tcsricemills", GD: "/tcsfci", ML: "/tcsmls", FPS: "/tcsfps" };

export const getLocations = async (req, res) => {
    try {
        const b = req.body || {};
        const p = dtParams(b);
        const types = LOCATION_TYPES.includes(b.Type) ? [b.Type] : LOCATION_TYPES;
        const [held, ...lists] = await Promise.all([
            q(`SELECT ${stageCase()} stage, CASE ${CHAIN.map((s) => `WHEN ${stageCase()} = '${s.key}' THEN ${s.code}`).join(" ")} END code, COUNT(*) n
               FROM tagsdata WHERE ${stateSql()} GROUP BY stage, code`),
            ...types.map(async (type) => {
                if (type === "DEPT") {
                    const rows = await q(`SELECT DeptID code, DeptCode alt, DeptName name, UserName userId, status FROM department WHERE ${stateSql()}`);
                    return rows.map((r) => ({ type, ...r }));
                }
                const t = PARTY_TABLE[type];
                const rows = await q(`SELECT ${t.id} code, NULL alt, ${t.name} name, user_id userId, status FROM ${t.table} WHERE ${stateSql()}`);
                return rows.map((r) => ({ type, ...r }));
            }),
        ]);
        const heldMap = new Map(held.filter((h) => h.code).map((h) => [`${h.stage}:${h.code}`, num(h.n)]));
        const stageOf = { DEPT: "dept", RM: "ricemill", GD: "godown", ML: "mls", FPS: "fps" };
        const all = lists.flat().map((r) => ({
            type: r.type, typeLabel: PARTY_LABELS[r.type], code: String(r.code ?? ""), altCode: r.alt || "",
            name: r.name || "", userId: r.userId || "", active: String(r.status ?? "1") === "1",
            tagsHeld: (heldMap.get(`${stageOf[r.type]}:${r.code}`) || 0) + (r.alt ? heldMap.get(`${stageOf[r.type]}:${r.alt}`) || 0 : 0),
            page: PAGE_OF_TYPE[r.type],
        }));
        let rows = all;
        if (b.Status === "1") rows = rows.filter((r) => r.active);
        if (b.Status === "0") rows = rows.filter((r) => !r.active);
        if (p.search) {
            const s = p.search.toLowerCase();
            rows = rows.filter((r) => [r.code, r.altCode, r.name, r.userId].some((v) => v.toLowerCase().includes(s)));
        }
        const counts = LOCATION_TYPES.map((t) => ({
            type: t, label: PARTY_LABELS[t],
            total: all.filter((r) => r.type === t).length, active: all.filter((r) => r.type === t && r.active).length,
        }));
        const sortBy = ["name", "code", "typeLabel", "tagsHeld"].includes(b.SortBy) ? b.SortBy : null;
        const dir = String(b.SortDir || "").toLowerCase() === "desc" ? -1 : 1;
        const sorted = sortBy
            ? [...rows].sort((x, y) => (typeof x[sortBy] === "number" ? x[sortBy] - y[sortBy] : String(x[sortBy]).localeCompare(String(y[sortBy]), "en", { numeric: true })) * dir)
            : rows;
        return res.json({
            draw: p.draw, recordsTotal: all.length, recordsFiltered: rows.length,
            data: sorted.slice(p.start, p.start + p.length),
            counts: types.length === 1 ? counts : counts,
        });
    } catch (error) {
        console.error("getLocations error:", error);
        return res.status(500).json({ message: "Unable to load locations", error: error.message });
    }
};

/* --------------------------------------------------- states / districts */

export const getStates = async (req, res) => {
    try {
        const [states, districts] = await Promise.all([
            q("SELECT StateCode, StateName, DATE_FORMAT(Added_On, '%Y-%m-%d') Added_On FROM states ORDER BY StateName"),
            q("SELECT StateCode, COUNT(*) n FROM cities GROUP BY StateCode"),
        ]);
        const dc = new Map(districts.map((d) => [d.StateCode, num(d.n)]));
        return res.json({ success: true, states: states.map((s) => ({ ...s, districts: dc.get(s.StateCode) || 0 })) });
    } catch (error) {
        console.error("getStates error:", error);
        return res.status(500).json({ success: false, message: "Unable to load states" });
    }
};

export const getDistricts = async (req, res) => {
    try {
        const b = req.body || {};
        const { start, length, draw, search } = dtParams(b);
        const where = ["1=1"];
        const params = {};
        if (/^[A-Za-z]{2}$/.test(String(b.StateCode || ""))) { where.push("c.StateCode = :st"); params.st = String(b.StateCode).toUpperCase(); }
        if (search) { where.push("(c.CityName LIKE :s OR CAST(c.CityCode AS CHAR) LIKE :s)"); params.s = `%${search}%`; }
        const [[total], [filtered], rows, states] = await Promise.all([
            q("SELECT COUNT(*) n FROM cities"),
            q(`SELECT COUNT(*) n FROM cities c WHERE ${where.join(" AND ")}`, params),
            q(`SELECT c.CityCode, c.CityName, c.StateCode FROM cities c WHERE ${where.join(" AND ")} ORDER BY c.StateCode, c.CityName LIMIT ${length} OFFSET ${start}`, params),
            q("SELECT StateCode, StateName FROM states"),
        ]);
        const names = new Map(states.map((s) => [s.StateCode, s.StateName]));
        return res.json({
            draw, recordsTotal: num(total.n), recordsFiltered: num(filtered.n),
            data: rows.map((r) => ({ ...r, StateName: names.get(r.StateCode) || "" })),
        });
    } catch (error) {
        console.error("getDistricts error:", error);
        return res.status(500).json({ message: "Unable to load districts", error: error.message });
    }
};
