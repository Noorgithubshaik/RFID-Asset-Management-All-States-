// Session timeout (auto logout) - stored in the `settings` table, active row (Status = '1'):
//   SessionTimeoutMinutes  int      minutes of no activity before logout
//   SessionTimeoutEnabled  char(1)  '1' = on, '0' = off
// Same API as before, so the web does not change:
//   GET  /sessionTimeoutRoutes/getSessionTimeout   -> { timeoutMinutes, enabled }
//   POST /sessionTimeoutRoutes/saveSessionTimeout  { timeoutMinutes, enabled } -> { success, timeoutMinutes, enabled }
import { db } from "../config/database.js";
import { QueryTypes } from "sequelize";

const DEFAULT_MINUTES = 10;

const readRow = async () => {
  const rows = await db.query(
    "SELECT SlNo, SessionTimeoutMinutes, SessionTimeoutEnabled FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1",
    { type: QueryTypes.SELECT }
  );
  return rows[0] || null;
};

export const getSessionTimeout = async (req, res) => {
  try {
    const row = await readRow();
    res.json({
      timeoutMinutes: Number(row?.SessionTimeoutMinutes) || DEFAULT_MINUTES,
      enabled: row ? String(row.SessionTimeoutEnabled ?? "1") === "1" : true,
    });
  } catch (error) {
    console.error("getSessionTimeout:", error.message);
    res.status(500).json({ success: false, message: "Unable to load session timeout settings." });
  }
};

export const saveSessionTimeout = async (req, res) => {
  try {
    const timeoutMinutes = Number(req.body?.timeoutMinutes);
    const enabled = req.body?.enabled === true || req.body?.enabled === 1 || req.body?.enabled === "true";

    if (!Number.isInteger(timeoutMinutes) || timeoutMinutes < 1 || timeoutMinutes > 1440) {
      return res.status(400).json({
        success: false,
        message: "Timeout must be a whole number between 1 and 1440 minutes.",
      });
    }

    const row = await readRow();
    if (!row) {
      return res.status(404).json({ success: false, message: "No active settings row (settings.Status = '1')" });
    }
    await db.query(
      "UPDATE settings SET SessionTimeoutMinutes = :timeoutMinutes, SessionTimeoutEnabled = :enabled WHERE SlNo = :slNo",
      { replacements: { timeoutMinutes, enabled: enabled ? "1" : "0", slNo: row.SlNo }, type: QueryTypes.UPDATE }
    );

    res.json({ success: true, timeoutMinutes, enabled });
  } catch (error) {
    console.error("saveSessionTimeout:", error.message);
    res.status(500).json({ success: false, message: "Unable to save session timeout settings." });
  }
};
