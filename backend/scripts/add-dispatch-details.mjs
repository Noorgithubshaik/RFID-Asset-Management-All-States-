// Delivery details + truck acknowledgement columns on `dispatches` (safe to run again):
//   node scripts/add-dispatch-tables.mjs      (first, creates the tables)
//   node scripts/add-dispatch-details.mjs
//
// Delivery (the Custom Milled Rice Delivery form): driver licence, way bill no / date, grade code,
// bag type, broken %, last consignment, fine rice, net weight (MT).
// Truck sheet acknowledgement (done at the destination): moisture, broken %, foreign matter,
// damaged / discoloured, net weight received, FAQ result, remarks, who and when.
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB });

const COLUMNS = [
    ["DriverLicenseNo", "VARCHAR(30) NULL"],
    ["WayBillNo", "VARCHAR(30) NULL"],
    ["WayBillDate", "DATE NULL"],
    ["GradeCode", "VARCHAR(40) NULL"],
    ["BagType", "VARCHAR(20) NULL"],
    ["BrokenPercent", "DECIMAL(5,2) NULL"],
    ["IsLastConsignment", "CHAR(1) NOT NULL DEFAULT '0'"],
    ["IsFineRice", "CHAR(1) NOT NULL DEFAULT '0'"],
    ["NetWeightMT", "DECIMAL(10,3) NULL"],
    ["AckStatus", "VARCHAR(12) NOT NULL DEFAULT 'Pending'"],
    ["AckOn", "DATETIME NULL"],
    ["AckBy", "VARCHAR(50) NULL"],
    ["AckMoisture", "DECIMAL(5,2) NULL"],
    ["AckBrokenPercent", "DECIMAL(5,2) NULL"],
    ["AckForeignMatter", "DECIMAL(5,2) NULL"],
    ["AckDamaged", "DECIMAL(5,2) NULL"],
    ["AckNetWeightMT", "DECIMAL(10,3) NULL"],
    ["AckFaqOk", "CHAR(1) NULL"],
    ["AckRemarks", "VARCHAR(300) NULL"],
];

try {
    const [have] = await c.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'dispatches'", [DB]);
    if (!have.length) throw new Error("The dispatches table is missing. Run: node scripts/add-dispatch-tables.mjs");
    const names = new Set(have.map((r) => r.COLUMN_NAME));
    let added = 0;
    for (const [name, def] of COLUMNS) {
        if (names.has(name)) continue;
        await c.query(`ALTER TABLE dispatches ADD COLUMN ${name} ${def}`);
        added += 1;
        console.log(`added ${name}`);
    }
    const [idx] = await c.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'dispatches'", [DB]);
    const have2 = new Set(idx.map((r) => r.INDEX_NAME));
    if (!have2.has("idx_dispatch_ack")) await c.query("ALTER TABLE dispatches ADD KEY idx_dispatch_ack (TenantState, AckStatus)");
    if (!have2.has("idx_dispatch_waybill")) await c.query("ALTER TABLE dispatches ADD KEY idx_dispatch_waybill (TenantState, WayBillNo)");
    console.log(added ? `Done: ${added} column(s) added.` : "Already up to date.");
} finally {
    await c.end();
}
