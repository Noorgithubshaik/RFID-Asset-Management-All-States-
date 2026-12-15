// Prepares the existing Andhra Pradesh database for several states.
//
//   node scripts/migrate-multistate.js            -> dry run: prints what it would change, changes nothing
//   node scripts/migrate-multistate.js --apply    -> makes the changes
//
// TAKE A DATABASE BACKUP FIRST (mysqldump ricemanagement > backup.sql).
// (database/rfidassetmanagement.sql already contains these changes; this script is for
//  upgrading a live AP database in place.)
//
// For every state-owned table (every model except the shared ones in config/stateContext.js,
// plus login_locks):
//   1. adds a TenantState VARCHAR(2) column, default DEFAULT_STATE (AP), so all existing rows
//      become Andhra Pradesh rows (the StateCode address column of admin / fci / mlstore /
//      rationshop is not touched)
//   2. adds an index on TenantState
//   3. reports UNIQUE indexes that do not include TenantState. With --apply they are rebuilt as
//      (TenantState, ...), so two states can use the same pcc code / UAN / login name.
//      The primary key is never changed.
// Safe to run more than once.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { STATE_COLUMN, STATE_EXEMPT_TABLES, DEFAULT_STATE } from "../config/stateContext.js";

const APPLY = process.argv.includes("--apply");
const here = path.dirname(fileURLToPath(import.meta.url));
const modelsDir = path.join(here, "..", "models");

const run = async (sql) => {
    console.log(`  ${APPLY ? "RUN " : "WOULD RUN"}: ${sql}`);
    if (APPLY) await db.query(sql);
};

// load every model so db.models is complete
for (const f of fs.readdirSync(modelsDir).filter((f) => f.endsWith(".js"))) {
    await import(pathToFileURL(path.join(modelsDir, f)).href);
}

const tables = new Set(["login_locks"]);
for (const m of Object.values(db.models)) {
    const t = String(m.getTableName()).toLowerCase();
    if (!STATE_EXEMPT_TABLES.includes(t)) tables.add(m.getTableName());
}

const existing = new Set(
    (await db.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()", { type: QueryTypes.SELECT }))
        .map((r) => r.t)
);

console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${tables.size} state-owned tables, default state ${DEFAULT_STATE}\n`);

for (const table of [...tables].sort()) {
    if (!existing.has(table)) {
        console.log(`- ${table}: table not in this database, skipped`);
        continue;
    }
    console.log(`- ${table}`);
    const cols = await db.query(`SHOW COLUMNS FROM \`${table}\``, { type: QueryTypes.SELECT });
    const hasCol = cols.some((c) => c.Field === STATE_COLUMN);

    if (!hasCol) {
        await run(`ALTER TABLE \`${table}\` ADD COLUMN \`${STATE_COLUMN}\` VARCHAR(2) NOT NULL DEFAULT '${DEFAULT_STATE}'`);
    } else {
        // already upgraded: only fill rows that have no state
        await run(`UPDATE \`${table}\` SET \`${STATE_COLUMN}\` = '${DEFAULT_STATE}' WHERE \`${STATE_COLUMN}\` IS NULL OR TRIM(\`${STATE_COLUMN}\`) = ''`);
    }

    const idx = await db.query(`SHOW INDEX FROM \`${table}\``, { type: QueryTypes.SELECT });
    const byName = new Map();
    idx.forEach((r) => {
        if (!byName.has(r.Key_name)) byName.set(r.Key_name, { unique: Number(r.Non_unique) === 0, cols: [] });
        byName.get(r.Key_name).cols[r.Seq_in_index - 1] = r.Column_name;
    });

    if (![...byName.values()].some((k) => k.cols[0] === STATE_COLUMN)) {
        await run(`ALTER TABLE \`${table}\` ADD INDEX \`idx_state\` (\`${STATE_COLUMN}\`)`);
    }

    for (const [name, k] of byName) {
        if (name === "PRIMARY" || !k.unique || k.cols.includes(STATE_COLUMN)) continue;
        const list = [STATE_COLUMN, ...k.cols].map((c) => `\`${c}\``).join(", ");
        console.log(`  UNIQUE index ${name} (${k.cols.join(", ")}) is national; it becomes per state:`);
        await run(`ALTER TABLE \`${table}\` DROP INDEX \`${name}\`, ADD UNIQUE INDEX \`${name}\` (${list})`);
    }
}

console.log(APPLY ? "\nDone." : "\nDry run only. Nothing was changed. Run again with --apply after taking a backup.");
await db.close();
