// Adds index idx_tah_tag_load (InternalID1, TenantState, LoadDateTime) to tagsassignedhistory
// (safe to run more than once). The "in transit" rule (OPEN_LOAD in TagTrackingController)
// looks up each tag's newer loads; without this index that is a full scan per row.
// No data changes. To undo: ALTER TABLE tagsassignedhistory DROP INDEX idx_tah_tag_load;
//
//   node scripts/add-history-tag-index.mjs
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const NAME = "idx_tah_tag_load";

const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB });
try {
    const [have] = await c.query(
        "SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'tagsassignedhistory' AND INDEX_NAME = ?",
        [DB, NAME]
    );
    if (have.length) {
        console.log(`tagsassignedhistory already has ${NAME}.`);
    } else {
        await c.query(`ALTER TABLE tagsassignedhistory ADD INDEX ${NAME} (InternalID1, TenantState, LoadDateTime)`);
        console.log(`Added ${NAME} to tagsassignedhistory.`);
    }
} finally {
    await c.end();
}
