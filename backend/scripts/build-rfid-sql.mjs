// Builds database/rfidassetmanagement.sql from the AP dump (ricemanagement.sql):
//   node scripts/build-rfid-sql.mjs <path to ricemanagement.sql>
//
// The output is the AP dump unchanged (all tables and rows), with:
//   - a header that creates and selects the `rfidassetmanagement` database
//   - at the end, the multi-state changes (same as scripts/migrate-multistate.js --apply):
//       every state-owned table gets TenantState VARCHAR(2) NOT NULL DEFAULT 'AP' + an index,
//       so every existing row is an Andhra Pradesh row, and its UNIQUE keys become
//       (TenantState, ...).
// The changes are added after the data on purpose: the dump's INSERTs list values by
// position, so the column must not exist yet while they run.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { db } from "../config/database.js";
import { STATE_COLUMN, STATE_EXEMPT_TABLES, DEFAULT_STATE } from "../config/stateContext.js";

const DB_NAME = "rfidassetmanagement";
const src = process.argv[2];
if (!src || !fs.existsSync(src)) {
    console.error("Usage: node scripts/build-rfid-sql.mjs <path to ricemanagement.sql>");
    process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "database");
const outFile = path.join(outDir, `${DB_NAME}.sql`);
fs.mkdirSync(outDir, { recursive: true });

// state-owned tables = every model except the shared ones, plus login_locks (raw SQL only)
const modelsDir = path.join(here, "..", "models");
for (const f of fs.readdirSync(modelsDir).filter((f) => f.endsWith(".js"))) {
    await import(pathToFileURL(path.join(modelsDir, f)).href);
}
const owned = new Set(["login_locks"]);
for (const m of Object.values(db.models)) {
    const t = String(m.getTableName()).toLowerCase();
    if (!STATE_EXEMPT_TABLES.includes(t)) owned.add(t);
}

const out = fs.createWriteStream(outFile, "utf8");
const write = (s) => new Promise((res) => (out.write(s) ? res() : out.once("drain", res)));

await write(
`-- =====================================================================
-- RFID Asset Management (multi-state) database
-- Built ${new Date().toISOString()} by backend/scripts/build-rfid-sql.mjs
-- from the Andhra Pradesh dump (ricemanagement.sql). All existing data is
-- Andhra Pradesh data (TenantState = '${DEFAULT_STATE}').
--
-- Import:  mysql -u root -p < rfidassetmanagement.sql
-- =====================================================================

CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE \`${DB_NAME}\`;

`);

// 1) copy the dump byte for byte (line endings and data untouched)
await new Promise((res, rej) => {
    const input = fs.createReadStream(src);
    input.on("error", rej);
    input.on("end", res);
    input.pipe(out, { end: false });
});

// 2) read it again to note each table's real name, columns and UNIQUE keys
const tables = new Map(); // lower name -> { name, cols:Set, uniques:[{name, cols}] }
let cur = null;
let lines = 0;
const rl = readline.createInterface({ input: fs.createReadStream(src, "utf8"), crlfDelay: Infinity });
for await (const line of rl) {
    lines++;
    const m = line.match(/^CREATE TABLE `([^`]+)`/);
    if (m) { cur = { name: m[1], cols: new Set(), uniques: [] }; tables.set(m[1].toLowerCase(), cur); continue; }
    if (!cur) continue;
    const c = line.match(/^\s+`([^`]+)`\s/);
    if (c) cur.cols.add(c[1]);
    const u = line.match(/^\s+UNIQUE KEY `([^`]+)` \(([^)]+)\)/);
    if (u) cur.uniques.push({ name: u[1], cols: u[2] });
    if (/^\)/.test(line)) cur = null;
}

await write(`
-- =====================================================================
-- Multi-state: every row belongs to one state (TenantState).
-- The StateCode column of admin / fci / mlstore / rationshop is the
-- postal address state and is not changed.
-- =====================================================================
SET FOREIGN_KEY_CHECKS=0;
`);

const done = [];
const missing = [];
for (const lower of [...owned].sort()) {
    const t = tables.get(lower);
    if (!t) { missing.push(lower); continue; }
    if (t.cols.has(STATE_COLUMN)) { done.push(`${t.name} (already had ${STATE_COLUMN})`); continue; }
    const parts = [
        `ADD COLUMN \`${STATE_COLUMN}\` VARCHAR(2) NOT NULL DEFAULT '${DEFAULT_STATE}'`,
        `ADD INDEX \`idx_tenant_state\` (\`${STATE_COLUMN}\`)`,
    ];
    t.uniques.forEach((u) => {
        parts.push(`DROP INDEX \`${u.name}\``, `ADD UNIQUE INDEX \`${u.name}\` (\`${STATE_COLUMN}\`, ${u.cols})`);
    });
    await write(`\n-- ${t.name}${t.uniques.length ? `: UNIQUE ${t.uniques.map((u) => u.name).join(", ")} now per state` : ""}\n`);
    await write(`ALTER TABLE \`${t.name}\`\n  ${parts.join(",\n  ")};\n`);
    done.push(t.name + (t.uniques.length ? ` [unique: ${t.uniques.map((u) => u.name).join(", ")}]` : ""));
}

await write("\nSET FOREIGN_KEY_CHECKS=1;\n");
await new Promise((res) => out.end(res));

console.log(`Read ${lines.toLocaleString()} lines, ${tables.size} tables.`);
console.log(`Wrote ${outFile} (${(fs.statSync(outFile).size / 1048576).toFixed(1)} MB)`);
console.log(`\n${done.length} state-owned tables changed:\n  ${done.join("\n  ")}`);
if (missing.length) console.log(`\nModels with no table in the dump (not changed): ${missing.join(", ")}`);
