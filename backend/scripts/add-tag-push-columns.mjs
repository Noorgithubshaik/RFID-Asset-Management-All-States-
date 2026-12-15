// Adds the TCS push audit columns to tagsdata (safe to run more than once):
//   push_status  CHAR(1)       '1' pushed, '0' failed, NULL never pushed
//   push_date    DATETIME      last push attempt
//   push_message VARCHAR(300)  APSCSCL's answer
//
//   node scripts/add-tag-push-columns.mjs
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const COLUMNS = [
    ["push_status", "CHAR(1) NULL DEFAULT NULL"],
    ["push_date", "DATETIME NULL DEFAULT NULL"],
    ["push_message", "VARCHAR(300) NULL DEFAULT NULL"],
];

const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB });
try {
    const [have] = await c.query(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'tagsdata'",
        [DB]
    );
    const existing = new Set(have.map((r) => r.COLUMN_NAME));
    const missing = COLUMNS.filter(([name]) => !existing.has(name));
    if (!missing.length) {
        console.log("tagsdata already has push_status, push_date and push_message.");
    } else {
        await c.query(`ALTER TABLE tagsdata ${missing.map(([n, def]) => `ADD COLUMN \`${n}\` ${def}`).join(", ")}`);
        console.log(`Added to tagsdata: ${missing.map(([n]) => n).join(", ")}`);
    }
} finally {
    await c.end();
}
