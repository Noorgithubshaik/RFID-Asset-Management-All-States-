// Season Master table (safe to run more than once):
//   node scripts/add-seasons-table.mjs
//
// 1. creates `seasons` (one row per state and season code, e.g. AP / KMS-26)
// 2. adds every season already used in that state's data (CMR, tag history, pending UANs)
// 3. marks the latest KMS season of each state as current, when none is current yet
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB });

try {
    await c.query(`
        CREATE TABLE IF NOT EXISTS seasons (
            SeasonID     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            SeasonCode   VARCHAR(20)  NOT NULL,
            SeasonName   VARCHAR(100) NULL,
            SeasonType   VARCHAR(10)  NULL,
            StartDate    DATE NULL,
            EndDate      DATE NULL,
            IsCurrent    CHAR(1) NOT NULL DEFAULT '0',
            Status       CHAR(1) NOT NULL DEFAULT '1',
            Remarks      VARCHAR(300) NULL,
            TenantState  VARCHAR(2) NOT NULL DEFAULT 'AP',
            Added_On     DATETIME NULL,
            Added_By     VARCHAR(50) NULL,
            Updated_On   DATETIME NULL,
            Updated_By   VARCHAR(50) NULL,
            UNIQUE KEY uq_season_state (TenantState, SeasonCode),
            KEY idx_season_state (TenantState)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`);
    console.log("seasons table is ready.");

    // seasons already used in the data, per state
    const sources = [
        "SELECT DISTINCT TenantState s, season c FROM mill_godown_details",
        "SELECT DISTINCT TenantState s, Season c FROM tagsassignedhistory",
        "SELECT DISTINCT TenantState s, season c FROM millpendinguanno",
        "SELECT DISTINCT TenantState s, season c FROM godownpendinguanno",
        "SELECT DISTINCT TenantState s, season c FROM fpspendinguanno",
    ];
    const found = new Map();
    for (const sql of sources) {
        const [rows] = await c.query(sql);
        rows.forEach((r) => {
            const code = String(r.c || "").trim().toUpperCase();
            if (!r.s || !code || code.length > 20) return;
            found.set(`${r.s}|${code}`, { state: r.s, code });
        });
    }

    // KMS-26 -> Kharif Marketing Season 2026-27, 1 Oct 2026 to 30 Sep 2027
    // RMS-26 -> Rabi Marketing Season 2026-27, 1 Apr 2026 to 31 Mar 2027
    const describe = (code) => {
        const m = /^(KMS|RMS)-?(\d{2})$/.exec(code);
        if (!m) return { name: code, type: null, start: null, end: null };
        const y = 2000 + Number(m[2]);
        const span = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
        return m[1] === "KMS"
            ? { name: `Kharif Marketing Season ${span}`, type: "KMS", start: `${y}-10-01`, end: `${y + 1}-09-30` }
            : { name: `Rabi Marketing Season ${span}`, type: "RMS", start: `${y}-04-01`, end: `${y + 1}-03-31` };
    };

    let added = 0;
    for (const { state, code } of found.values()) {
        const d = describe(code);
        const [r] = await c.query(
            `INSERT IGNORE INTO seasons (SeasonCode, SeasonName, SeasonType, StartDate, EndDate, Status, TenantState, Added_On, Added_By, Remarks)
             VALUES (?, ?, ?, ?, ?, '1', ?, NOW(), 'MIGRATION', 'Added from existing data')`,
            [code, d.name, d.type, d.start, d.end, state]
        );
        added += r.affectedRows;
    }
    console.log(`Added ${added} season(s) found in the data.`);

    // one current season per state: the latest KMS (else the latest code)
    const [states] = await c.query("SELECT TenantState s, SUM(IsCurrent = '1') cur FROM seasons GROUP BY TenantState");
    for (const st of states) {
        if (Number(st.cur) > 0) continue;
        const [[pick]] = await c.query(
            "SELECT SeasonID FROM seasons WHERE TenantState = ? AND Status = '1' ORDER BY (SeasonType = 'KMS') DESC, StartDate DESC, SeasonCode DESC LIMIT 1",
            [st.s]
        );
        if (pick) {
            await c.query("UPDATE seasons SET IsCurrent = '1' WHERE SeasonID = ?", [pick.SeasonID]);
            console.log(`${st.s}: current season set.`);
        }
    }

    const [summary] = await c.query("SELECT TenantState, GROUP_CONCAT(CONCAT(SeasonCode, IF(IsCurrent = '1', '*', '')) ORDER BY SeasonCode) seasons FROM seasons GROUP BY TenantState");
    summary.forEach((s) => console.log(`  ${s.TenantState}: ${s.seasons}`));
} finally {
    await c.end();
}
