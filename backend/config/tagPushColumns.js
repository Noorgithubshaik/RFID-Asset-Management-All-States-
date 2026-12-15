// TCS (APSCSCL) push audit on tagsdata (ported from the new web's Tags Data):
//   push_status  '1' = pushed, '0' = push failed
//   push_date    when the last push was tried
//   push_message APSCSCL's answer / the reason it failed
// The columns are added by scripts/add-tag-push-columns.mjs. They are NOT in the tagsdata
// model, so a database without them keeps working: every read / write here checks first.
import { QueryTypes } from "sequelize";
import { db } from "./database.js";

export const PUSH_COLUMNS = ["push_status", "push_date", "push_message"];

let cache = { ok: null, at: 0 };
export const hasPushColumns = async () => {
    if (cache.ok !== null && Date.now() - cache.at < 60000) return cache.ok;
    try {
        const rows = await db.query(
            `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tagsdata' AND COLUMN_NAME IN (:cols)`,
            { replacements: { cols: PUSH_COLUMNS }, type: QueryTypes.SELECT }
        );
        cache = { ok: Number(rows[0]?.n) === PUSH_COLUMNS.length, at: Date.now() };
    } catch (e) {
        cache = { ok: false, at: Date.now() };
    }
    return cache.ok;
};

// push_status / push_date / push_message for the given tagsdata SLNo values -> Map(SLNo -> row)
export const readPushInfo = async (slNos, state) => {
    const ids = (slNos || []).filter((n) => n !== null && n !== undefined);
    if (!ids.length || !(await hasPushColumns())) return new Map();
    const rows = await db.query(
        `SELECT SLNo, push_status, push_date, push_message FROM tagsdata
         WHERE SLNo IN (:ids) ${state ? "AND TenantState = :state" : ""}`,
        { replacements: { ids, state }, type: QueryTypes.SELECT }
    );
    return new Map(rows.map((r) => [String(r.SLNo), r]));
};

// mark the tags of one push (by internal / external RFID) as pushed or failed
export const writePushResult = async ({ state, intrfids, extrfids, ok, message }) => {
    if (!(await hasPushColumns())) return 0;
    const ints = [...new Set((intrfids || []).filter(Boolean).map(String))];
    const exts = [...new Set((extrfids || []).filter(Boolean).map(String))];
    if (!ints.length && !exts.length) return 0;
    const conds = [];
    if (ints.length) conds.push("InternalID1 IN (:ints)");
    if (exts.length) conds.push("UniqueSerialNo IN (:exts)");
    const [result] = await db.query(
        `UPDATE tagsdata SET push_status = :status, push_date = NOW(), push_message = :message
         WHERE (${conds.join(" OR ")}) AND TenantState = :state`,
        {
            replacements: {
                status: ok ? "1" : "0",
                message: String(message || (ok ? "Pushed" : "Push failed")).slice(0, 300),
                ints, exts, state,
            },
        }
    );
    return Number(result?.affectedRows || 0);
};
