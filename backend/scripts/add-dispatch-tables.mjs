// Dispatch (CMR / UAN) tables - our own truck documents, no outside system (safe to run again):
//   node scripts/add-dispatch-tables.mjs
//
//   dispatches     one truck: leg (rice mill -> godown, godown -> MLS, MLS -> FPS), CMR / document
//                  number, UAN, vehicle, bags, status (Created -> In Transit -> Received / Short / Cancelled)
//   dispatch_tags  the tags loaded on a dispatch and whether each one arrived
//   doc_counters   running numbers per state, document type and season
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB });

try {
    await c.query(`
        CREATE TABLE IF NOT EXISTS dispatches (
            DispatchID       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            DispatchNo       VARCHAR(40)  NOT NULL,
            UanNo            VARCHAR(20)  NOT NULL,
            Leg              VARCHAR(10)  NOT NULL,
            Season           VARCHAR(20)  NOT NULL,
            FromPartyType    VARCHAR(10)  NOT NULL,
            FromCode         VARCHAR(20)  NOT NULL,
            ToPartyType      VARCHAR(10)  NOT NULL,
            ToCode           VARCHAR(20)  NOT NULL,
            VehicleNo        VARCHAR(20)  NULL,
            DriverName       VARCHAR(100) NULL,
            DriverMobile     VARCHAR(20)  NULL,
            Commodity        VARCHAR(50)  NULL,
            ExpectedBags     INT NOT NULL DEFAULT 0,
            QuantityQuintals DECIMAL(10,2) NULL,
            TagsLoaded       INT NOT NULL DEFAULT 0,
            TagsReceived     INT NOT NULL DEFAULT 0,
            Status           VARCHAR(20)  NOT NULL DEFAULT 'Created',
            Remarks          VARCHAR(300) NULL,
            CreatedOn        DATETIME NULL,
            CreatedBy        VARCHAR(50) NULL,
            DispatchedOn     DATETIME NULL,
            DispatchedBy     VARCHAR(50) NULL,
            ReceivedOn       DATETIME NULL,
            ReceivedBy       VARCHAR(50) NULL,
            CancelledOn      DATETIME NULL,
            CancelledBy      VARCHAR(50) NULL,
            TenantState      VARCHAR(2) NOT NULL DEFAULT 'AP',
            UNIQUE KEY uq_dispatch_no (TenantState, DispatchNo),
            UNIQUE KEY uq_dispatch_uan (TenantState, UanNo),
            KEY idx_dispatch_state_status (TenantState, Status),
            KEY idx_dispatch_from (TenantState, FromPartyType, FromCode),
            KEY idx_dispatch_to (TenantState, ToPartyType, ToCode)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`);

    await c.query(`
        CREATE TABLE IF NOT EXISTS dispatch_tags (
            ID             BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            DispatchID     INT NOT NULL,
            InternalID1    VARCHAR(100) NOT NULL,
            UniqueSerialNo VARCHAR(32) NULL,
            TagBoxCode     VARCHAR(30) NULL,
            TagStatus      VARCHAR(12) NOT NULL DEFAULT 'Loaded',
            AddedOn        DATETIME NULL,
            AddedBy        VARCHAR(50) NULL,
            ReceivedOn     DATETIME NULL,
            HistorySlNo    BIGINT NULL,
            TenantState    VARCHAR(2) NOT NULL DEFAULT 'AP',
            UNIQUE KEY uq_dispatch_tag (DispatchID, InternalID1),
            KEY idx_dt_tag (TenantState, InternalID1),
            KEY idx_dt_dispatch (DispatchID)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`);

    await c.query(`
        CREATE TABLE IF NOT EXISTS doc_counters (
            TenantState VARCHAR(2)  NOT NULL,
            DocType     VARCHAR(10) NOT NULL,
            Period      VARCHAR(20) NOT NULL,
            LastNo      INT NOT NULL DEFAULT 0,
            PRIMARY KEY (TenantState, DocType, Period)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`);

    const [t] = await c.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('dispatches','dispatch_tags','doc_counters')", [DB]);
    console.log(`Ready: ${t.map((x) => x.TABLE_NAME).sort().join(", ")}`);
} finally {
    await c.end();
}
