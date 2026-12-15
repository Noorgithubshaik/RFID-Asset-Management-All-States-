// =====================================================================
// controllers/CmrChildTables.js   (NEW FILE)
//
// One child table per CMR, created from the master tables
//   godownpendinguanno, millpendinguanno, fpspendinguanno
// Name:    <prefix>_<sender code>_<cmr number>_<ddmmyy>
//   e.g.   rm_204201401_cmr2042014012601101_291126
//          gd_204201401_tcreg74604880141220261_281126
//          rm_204201401_uan000096_291126            (mill master: UAN, no CMR number)
//   The CMR number is kept as it is (it already starts with "CMR"), only
//   lower case and without separators (/ - space).
// Columns (per module, see childColumns / CMR_SOURCES), empty at first:
//   Rice Mill       SlNo, UanNo, MillerID, InternalID1, UniqueSerialNo
//   Buffer Godown   SlNo, CmrNo, GodownID, InternalID1, UniqueSerialNo
//   Fair Price Shop SlNo, CmrNo, FPSID,    InternalID1, UniqueSerialNo
// Duplicate check: on <prefix>_<sender code>_<cmr number>, the date is
// not part of the check, so a CMR never gets a second table.
// =====================================================================
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";

const MAX_NAME = 64; // MySQL limit for a table name

// columns of a child table (one row per tag of that CMR / UAN):
//   SlNo, <number column>, <place column>, InternalID1, UniqueSerialNo
// The number and place columns depend on the module (see CMR_SOURCES):
//   Rice Mill       UanNo  + MillerID
//   Buffer Godown   CmrNo  + GodownID
//   Fair Price Shop CmrNo  + FPSID
const childColumns = (cfg) => `
    \`SlNo\` BIGINT NOT NULL AUTO_INCREMENT,
    \`${cfg.numberColumn}\` VARCHAR(50) DEFAULT NULL,
    \`${cfg.placeColumn}\` VARCHAR(20) DEFAULT NULL,
    \`InternalID1\` VARCHAR(100) DEFAULT NULL,
    \`UniqueSerialNo\` VARCHAR(32) DEFAULT NULL,
    PRIMARY KEY (\`SlNo\`),
    KEY \`idx_internalid1\` (\`InternalID1\`),
    KEY \`idx_uniqueserialno\` (\`UniqueSerialNo\`)`;

// master table -> how its child table names are built.
// prefix   : first part of the name (rm = rice mill, gd = godown, ...)
// code     : column with the sender's code (the place the CMR comes from)
// cmr      : column with the CMR number
// numPrefix: put in front of the number when the number itself does not say what it is
// date     : column for the date part (falls back to serviceDateTime, then today)
// filters  : columns the caller may narrow the scan with
// numberColumn / placeColumn : the 2 module columns of its child tables
export const CMR_SOURCES = {
    // Rice Mill -> Buffer Godown trucks (miller_id = rice mill)
    godown: {
        table: "godownpendinguanno",
        prefix: "rm",
        code: "miller_id",
        cmr: "cmr_transid",
        numPrefix: "",
        date: "truck_gen_date",
        filters: ["season", "godownId", "miller_id"],
        numberColumn: "CmrNo",
        placeColumn: "GodownID",
    },
    // trucks to Fair Price Shops (godownId holds the FPS, miller_id the sending godown / MLS point)
    fps: {
        table: "fpspendinguanno",
        prefix: "gd",
        code: "miller_id",
        cmr: "cmr_transid",
        numPrefix: "",
        date: "truck_gen_date",
        filters: ["season", "godownId", "miller_id"],
        numberColumn: "CmrNo",
        placeColumn: "FPSID",
    },
    // rice mill UANs: this table has no cmr_transid, so the UAN number is used ("uan" + number)
    mill: {
        table: "millpendinguanno",
        prefix: "rm",
        code: "miller_id",
        cmr: "uan_number",
        numPrefix: "uan",
        date: "created_date",
        filters: ["season", "miller_id"],
        numberColumn: "UanNo",
        placeColumn: "MillerID",
    },
};

const PREFIXES = [...new Set(Object.values(CMR_SOURCES).map((s) => s.prefix))];
// a child table name: <prefix>_<code>_<number>_<ddmmyy>
const CHILD_NAME_RE = new RegExp(`^((?:${PREFIXES.join("|")})_[a-z0-9]+_[a-z0-9]+)_(\\d{6})$`);

// lower case letters and digits only (same name on Windows and Linux)
const clean = (v) =>
    String(v === null || v === undefined ? "" : v)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "");

//   "CMR2042014012601101"          -> "cmr2042014012601101"
//   "TC/REG/746/04880141/2/2026/1" -> "tcreg74604880141220261"
const numberPart = (cfg, v) => {
    const n = clean(v);
    return n ? `${cfg.numPrefix || ""}${n}` : "";
};

export const cmrTableKey = (cfg, code, cmr) => `${clean(cfg.prefix)}_${clean(code)}_${numberPart(cfg, cmr)}`;

// "rm_204201401_cmr2042014012601101_291126" -> "rm_204201401_cmr2042014012601101"
const keyOfTableName = (name) => {
    const m = CHILD_NAME_RE.exec(String(name).toLowerCase());
    return m ? m[1] : null;
};

/**
 * Creates the missing child tables for the rows of one master table.
 * @param {"godown"|"fps"|"mill"} source
 * @param {object} where  optional filters, e.g. { season: "KMS-26", godownId: "704251402" }
 * @returns {{ created: string[], existing: number, skipped: {cmr, reason}[] }}
 * Never throws: a failure is returned in `error`, so the calling API keeps working.
 */
export const ensureCmrTables = async (source, where = {}) => {
    const cfg = CMR_SOURCES[source];
    const result = { source, created: [], existing: 0, skipped: [] };
    if (!cfg) {
        console.error(`CMR TABLES: unknown source "${source}" (use godown, fps or mill)`);
        return { ...result, error: `Unknown source "${source}"` };
    }

    try {
        // 1. CMRs in the master table (column names come from CMR_SOURCES, never from the request)
        const conds = [stateSql(), `\`${cfg.cmr}\` IS NOT NULL`, `TRIM(\`${cfg.cmr}\`) <> ''`, `\`${cfg.code}\` IS NOT NULL`, `TRIM(\`${cfg.code}\`) <> ''`];
        const replacements = {};
        cfg.filters.forEach((f) => {
            const v = where[f];
            if (v !== undefined && v !== null && String(v).trim() !== "") {
                conds.push(`\`${f}\` = :${f}`);
                replacements[f] = String(v).trim();
            }
        });
        const rows = await db.query(
            `SELECT \`${cfg.code}\` AS code, \`${cfg.cmr}\` AS cmr,
                    DATE_FORMAT(COALESCE(\`${cfg.date}\`, serviceDateTime, NOW()), '%d%m%y') AS d
             FROM \`${cfg.table}\`
             WHERE ${conds.join(" AND ")}
             ORDER BY slno ASC`,
            { replacements, type: QueryTypes.SELECT }
        );
        if (!rows.length) {
            console.log(`CMR TABLES (${source}): no CMR rows in ${cfg.table} for`, JSON.stringify(replacements), "- nothing to create");
            return result;
        }

        // 2. child tables that already exist (any date)
        const tables = await db.query(
            `SELECT TABLE_NAME AS name FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE :like`,
            { replacements: { like: `${clean(cfg.prefix)}\\_%` }, type: QueryTypes.SELECT }
        );
        // key -> existing table name (for the console)
        const have = new Map();
        tables.forEach((t) => {
            const k = keyOfTableName(t.name);
            if (k) have.set(k, t.name);
        });

        console.log(`CMR TABLES (${source}): ${rows.length} row(s) in ${cfg.table}, ${have.size} child table(s) already in the database`);

        // 3. create the missing ones
        for (const r of rows) {
            if (!numberPart(cfg, r.cmr) || !clean(r.code)) {
                result.skipped.push({ cmr: r.cmr, reason: "CMR number or code has no letters / digits" });
                console.warn(`CMR TABLE NOT CREATED (${source}): "${r.cmr}" - CMR number or code has no letters / digits`);
                continue;
            }
            const key = cmrTableKey(cfg, r.code, r.cmr);
            if (have.has(key)) {
                result.existing++;
                console.log(`CMR TABLE ALREADY EXISTS (${source}): ${have.get(key)}  [${r.cmr}]`);
                continue;
            }
            const name = `${key}_${r.d}`;
            if (!CHILD_NAME_RE.test(name) || name.length > MAX_NAME) {
                result.skipped.push({ cmr: r.cmr, reason: `table name too long or invalid (${name.length} chars)` });
                console.warn(`CMR TABLE NOT CREATED (${source}): ${name} - name too long or invalid (${name.length} chars)`);
                have.set(key, name);
                continue;
            }
            try {
                await db.query(
                    `CREATE TABLE IF NOT EXISTS \`${name}\` (${childColumns(cfg)}
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
                );
                have.set(key, name); // same CMR twice in one call: only one table
                result.created.push(name);
                console.log(`CMR TABLE CREATED (${source}): ${name}  [${r.cmr}]`);
            } catch (e) {
                const reason = (e.original && e.original.sqlMessage) || e.message;
                result.skipped.push({ cmr: r.cmr, reason });
                have.set(key, name);
                console.error(`CMR TABLE NOT CREATED (${source}): ${name} - ${reason}`);
            }
        }
        console.log(
            `CMR TABLES (${source}) DONE: created ${result.created.length}, already existing ${result.existing}, not created ${result.skipped.length}`
        );
        return result;
    } catch (error) {
        console.error(`CMR TABLES (${source}) FAILED:`, error.message);
        return { ...result, error: error.message };
    }
};

// ---------------------------------------------------------------------
// GET /cmrTableRoutes/sync/:source?season=&godownId=&miller_id=
// creates the missing child tables for rows already in a master table
// (run once for old data: /cmrTableRoutes/sync/godown , /sync/fps , /sync/mill)
// ---------------------------------------------------------------------
export const syncCmrTables = async (req, res) => {
    const source = String(req.params.source || "").trim().toLowerCase();
    if (!CMR_SOURCES[source]) {
        return res.status(400).json({ success: false, message: "source must be godown, fps or mill" });
    }
    const out = await ensureCmrTables(source, req.query || {});
    return res.status(out.error ? 500 : 200).json({ success: !out.error, ...out });
};

// ---------------------------------------------------------------------
// GET /cmrTableRoutes/list?search=   the child tables that exist, newest first
// ---------------------------------------------------------------------
export const listCmrTables = async (req, res) => {
    try {
        const search = clean(req.query.search || "");
        const rows = await db.query(
            `SELECT TABLE_NAME AS name, TABLE_ROWS AS approxRows, CREATE_TIME AS createdOn
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME REGEXP :re
               ${search ? "AND TABLE_NAME LIKE :like" : ""}
             ORDER BY CREATE_TIME DESC, TABLE_NAME DESC
             LIMIT 1000`,
            {
                replacements: { re: `^(${PREFIXES.join("|")})_[a-z0-9]+_[a-z0-9]+_[0-9]{6}$`, like: `%${search}%` },
                type: QueryTypes.SELECT,
            }
        );
        return res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        console.error("listCmrTables ERROR:", error.message);
        return res.status(500).json({ success: false, message: "Unable to list CMR tables" });
    }
};


// =====================================================================
// Storing tags in a child table (used by the push APIs)
//
//   const child = await prepareCmrChildTable("mill", millerId, uanNumber);   // BEFORE the transaction
//   ... inside the transaction:
//   await insertCmrChildRows(child, rows, transaction);                      // rows: [{ InternalID1, UniqueSerialNo }]
//
// prepare is outside the transaction because CREATE TABLE commits an open
// MySQL transaction by itself.
// =====================================================================

/**
 * Finds the child table of one CMR / UAN, or creates it when it is missing.
 * @returns {{ ok, table, source, numberColumn, placeColumn, number, place, created, error }}
 * Never throws.
 */
export const prepareCmrChildTable = async (source, placeCode, number) => {
    const cfg = CMR_SOURCES[source];
    const out = { ok: false, source, table: null, created: false };
    if (!cfg) return { ...out, error: `Unknown source "${source}"` };
    const place = String(placeCode === null || placeCode === undefined ? "" : placeCode).trim();
    const num = String(number === null || number === undefined ? "" : number).trim();
    if (!clean(place) || !numberPart(cfg, num)) {
        console.warn(`CMR CHILD TABLE (${source}): no table for "${place}" / "${num}" - code or number missing`);
        return { ...out, error: "code or CMR / UAN number missing" };
    }
    const key = cmrTableKey(cfg, place, num);
    const base = { ...out, numberColumn: cfg.numberColumn, placeColumn: cfg.placeColumn, number: num, place };

    try {
        // existing table (any date)
        const found = await db.query(
            `SELECT TABLE_NAME AS name FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE :like`,
            { replacements: { like: `${key.replace(/_/g, "\\_")}\\_%` }, type: QueryTypes.SELECT }
        );
        const existing = found.map((t) => t.name).find((n) => keyOfTableName(n) === key);
        if (existing) {
            console.log(`CMR CHILD TABLE (${source}): using ${existing}`);
            return { ...base, ok: true, table: existing };
        }

        // not there yet: create it, the date from the master row (else today)
        const rows = await db.query(
            `SELECT DATE_FORMAT(COALESCE(\`${cfg.date}\`, serviceDateTime, NOW()), '%d%m%y') AS d
             FROM \`${cfg.table}\` WHERE \`${cfg.code}\` = :place AND \`${cfg.cmr}\` = :num AND ${stateSql()}
             ORDER BY slno ASC LIMIT 1`,
            { replacements: { place, num }, type: QueryTypes.SELECT }
        );
        const d = (rows[0] && rows[0].d) ||
            (await db.query("SELECT DATE_FORMAT(NOW(), '%d%m%y') AS d", { type: QueryTypes.SELECT }))[0].d;
        const name = `${key}_${d}`;
        if (!CHILD_NAME_RE.test(name) || name.length > MAX_NAME) {
            console.warn(`CMR CHILD TABLE NOT CREATED (${source}): ${name} - name too long or invalid`);
            return { ...base, error: `table name too long or invalid (${name.length} chars)` };
        }
        await db.query(
            `CREATE TABLE IF NOT EXISTS \`${name}\` (${childColumns(cfg)}
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
        );
        console.log(`CMR TABLE CREATED (${source}): ${name}  [${num}]`);
        return { ...base, ok: true, table: name, created: true };
    } catch (error) {
        const reason = (error.original && error.original.sqlMessage) || error.message;
        console.error(`CMR CHILD TABLE (${source}) FAILED for ${key}: ${reason}`);
        return { ...base, error: reason };
    }
};

/**
 * Adds the tags to a child table prepared with prepareCmrChildTable.
 * Tags already in that table (same InternalID1) are not added twice.
 * Runs inside the caller's transaction; throws on a database error so the
 * caller rolls everything back together.
 * @param rows [{ InternalID1, UniqueSerialNo }]
 * @returns {{ inserted, alreadyThere }}
 */
export const insertCmrChildRows = async (child, rows, transaction) => {
    if (!child || !child.ok || !child.table) return { inserted: 0, alreadyThere: 0 };
    if (!CHILD_NAME_RE.test(child.table)) throw new Error(`Invalid CMR child table name ${child.table}`);
    const list = (rows || [])
        .map((r) => ({
            InternalID1: String(r.InternalID1 === null || r.InternalID1 === undefined ? "" : r.InternalID1).trim(),
            UniqueSerialNo: String(r.UniqueSerialNo === null || r.UniqueSerialNo === undefined ? "" : r.UniqueSerialNo).trim() || null,
        }))
        .filter((r) => r.InternalID1);
    if (!list.length) return { inserted: 0, alreadyThere: 0 };

    const ids = [...new Set(list.map((r) => r.InternalID1))];
    const have = await db.query(
        `SELECT InternalID1 FROM \`${child.table}\` WHERE InternalID1 IN (:ids)`,
        { replacements: { ids }, type: QueryTypes.SELECT, transaction }
    );
    const haveSet = new Set(have.map((r) => String(r.InternalID1)));
    const seen = new Set();
    const toAdd = list.filter((r) => {
        if (haveSet.has(r.InternalID1) || seen.has(r.InternalID1)) return false;
        seen.add(r.InternalID1);
        return true;
    });

    if (toAdd.length) {
        const values = toAdd.map(() => "(?, ?, ?, ?)").join(", ");
        const params = [];
        toAdd.forEach((r) => params.push(child.number, child.place, r.InternalID1, r.UniqueSerialNo));
        await db.query(
            `INSERT INTO \`${child.table}\` (\`${child.numberColumn}\`, \`${child.placeColumn}\`, \`InternalID1\`, \`UniqueSerialNo\`)
             VALUES ${values}`,
            { replacements: params, type: QueryTypes.INSERT, transaction }
        );
    }
    console.log(`CMR CHILD ROWS (${child.source}): ${child.table} - added ${toAdd.length}, already there ${list.length - toAdd.length}`);
    return { inserted: toAdd.length, alreadyThere: list.length - toAdd.length };
};


// ---------------------------------------------------------------------
// GET /cmrTableRoutes/rows/:table?page=1&limit=10&search=
// the tags saved in one child table, e.g. /cmrTableRoutes/rows/rm_204201401_uan000096_291126
// ---------------------------------------------------------------------
export const getCmrChildRows = async (req, res) => {
    try {
        const table = String(req.params.table || "").trim().toLowerCase();
        // only real child table names (never any other table of the database)
        if (!CHILD_NAME_RE.test(table)) {
            return res.status(400).json({ success: false, message: "Not a CMR child table name" });
        }
        const found = await db.query(
            `SELECT TABLE_NAME AS name FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table`,
            { replacements: { table }, type: QueryTypes.SELECT }
        );
        if (!found.length) {
            return res.status(404).json({ success: false, message: `Table ${table} not found` });
        }

        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 5000);
        const offset = (page - 1) * limit;
        const search = String(req.query.search || "").trim().slice(0, 100);
        const where = search ? "WHERE InternalID1 LIKE :like OR UniqueSerialNo LIKE :like" : "";
        const replacements = { like: `%${search}%`, limit, offset };

        const [{ total }] = await db.query(
            `SELECT COUNT(*) AS total FROM \`${table}\` ${where}`,
            { replacements, type: QueryTypes.SELECT }
        );
        const rows = await db.query(
            `SELECT * FROM \`${table}\` ${where} ORDER BY SlNo ASC LIMIT :limit OFFSET :offset`,
            { replacements, type: QueryTypes.SELECT }
        );

        return res.json({
            success: true,
            table,
            data: rows,
            pagination: { totalRecords: Number(total), currentPage: page, totalPages: Math.ceil(Number(total) / limit) },
        });
    } catch (error) {
        console.error("getCmrChildRows ERROR:", error.message);
        return res.status(500).json({ success: false, message: "Unable to read the CMR table" });
    }
};
