// Repairs tagsassignedhistory rows written by the old tag box assignment code, which used
// "Code" / "PartyType" (not columns of the table), so the rows were saved with no party.
//
//   node scripts/repair-assign-history.mjs           report only
//   node scripts/repair-assign-history.mjs --apply   repair (the old rows are saved to a JSON file first)
//
// How a row is matched: the old code wrote the same date into the history row (UnLoadDateTime)
// and into the tag box (AssinedDeptDate for a department, AssignedRiceMillDate for a rice mill),
// so equal dates tell which assignment it was and the box tells the department / rice mill.
// Repaired rows look like the new ones: LoadType 'Assign', ToPartyType / ToCode, and the dates
// in UTC (the old value was the +5:30 storage clock).
import mysql from "mysql2/promise";
import fs from "fs";

const APPLY = process.argv.includes("--apply");
const DB = process.env.DB_NAME || "rfidassetmanagement";
const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB, dateStrings: true });

try {
    const [rows] = await c.query(`
        SELECT SlNo, TagBoxID, InternalID1, LoadDateTime, UnLoadDateTime, TenantState
        FROM tagsassignedhistory
        WHERE (FromPartyType IS NULL OR FromPartyType = '') AND (ToPartyType IS NULL OR ToPartyType = '')
          AND (FromCode IS NULL OR FromCode = '') AND (ToCode IS NULL OR ToCode = '')
          AND TagBoxID IS NOT NULL AND TagBoxID <> '' AND UnLoadDateTime IS NOT NULL`);
    console.log(`${rows.length} history row(s) with no party.`);
    if (!rows.length) process.exit(0);

    const boxes = [...new Set(rows.map((r) => r.TagBoxID))];
    const [boxRows] = await c.query(
        `SELECT TagBoxCode, TenantState, DepartmentID, RicemillID, AssinedDeptDate, AssignedRiceMillDate
         FROM tagboxs WHERE TagBoxCode IN (?)`, [boxes]);
    const boxOf = new Map(boxRows.map((b) => [`${b.TenantState}|${b.TagBoxCode}`, b]));

    const fixes = [];
    const unmatched = [];
    for (const r of rows) {
        const b = boxOf.get(`${r.TenantState}|${r.TagBoxID}`);
        let to = null;
        if (b && b.AssinedDeptDate && b.AssinedDeptDate === r.UnLoadDateTime && b.DepartmentID) to = { type: "DEPT", code: b.DepartmentID };
        else if (b && b.AssignedRiceMillDate && b.AssignedRiceMillDate === r.UnLoadDateTime && b.RicemillID) to = { type: "RM", code: b.RicemillID };
        if (to) fixes.push({ ...r, to });
        else unmatched.push({ ...r, reason: b ? "the box's assignment dates no longer match (it was assigned again later)" : "tag box not found" });
    }

    fixes.forEach((f) => console.log(`  #${f.SlNo} ${f.TenantState} box ${f.TagBoxID} tag ${f.InternalID1}: assigned to ${f.to.type} ${f.to.code}`));
    unmatched.forEach((u) => console.log(`  #${u.SlNo} ${u.TenantState} box ${u.TagBoxID}: NOT repaired - ${u.reason}`));
    console.log(`${fixes.length} can be repaired, ${unmatched.length} cannot.`);

    if (!APPLY) {
        console.log("Report only. Run again with --apply to repair.");
    } else if (fixes.length) {
        const file = `repair-assign-history-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
        fs.writeFileSync(file, JSON.stringify(rows, null, 2));
        console.log(`Old rows saved to ${file}`);
        await c.beginTransaction();
        for (const f of fixes) {
            await c.query(
                `UPDATE tagsassignedhistory
                 SET LoadType = 'Assign', ToPartyType = ?, ToCode = ?,
                     LoadDateTime = DATE_SUB(UnLoadDateTime, INTERVAL 330 MINUTE),
                     UnLoadDateTime = DATE_SUB(UnLoadDateTime, INTERVAL 330 MINUTE)
                 WHERE SlNo = ?`, [f.to.type, f.to.code, f.SlNo]);
        }
        await c.commit();
        console.log(`Repaired ${fixes.length} row(s).`);
    }
} catch (e) {
    try { await c.rollback(); } catch (_) { /* nothing open */ }
    console.error("Failed, nothing was changed:", e.message);
    process.exitCode = 1;
} finally {
    await c.end();
}
