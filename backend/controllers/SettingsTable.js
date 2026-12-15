import SettingsTable from "../models/SettingsTableModel.js";
import { QueryTypes } from "sequelize";
import { db } from '../config/database.js';


export const getAllSettingsTable = async (req, res) => {
    try {
        const adminTable = await SettingsTable.findOne({
            where: {
                Status: '1'
            }
        });
        res.json(adminTable);
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

/* ============ Tag box settings (max tags per box + box code format) ============
 * Tag box code = BoxPrefix + date part + running number, e.g. B + 2612 + 0001.
 * The same rule is in controllers/TagBoxTable.js (createTagBoxCode).
 */
const BOX_DATE_FORMATS = ["YYMM", "YYYYMM", "YYMMDD", "NONE"];
const DEFAULT_BOX_FORMAT = { BoxPrefix: "B", BoxDateFormat: "YYMM", BoxDigits: 4 };
const MAX_TAGS_PER_BOX = 1000;
const BOX_PREFIX_RE = /^[A-Z0-9-]{0,10}$/;

const readBoxSettings = async () => {
    const row = await SettingsTable.findOne({ where: { Status: "1" }, raw: true });
    if (!row) return null;
    const digits = Number(row.BoxDigits);
    return {
        MaxCount: Number(row.MaxCount) || 0,
        BoxPrefix: row.BoxPrefix === undefined || row.BoxPrefix === null ? DEFAULT_BOX_FORMAT.BoxPrefix : String(row.BoxPrefix),
        BoxDateFormat: BOX_DATE_FORMATS.includes(row.BoxDateFormat) ? row.BoxDateFormat : DEFAULT_BOX_FORMAT.BoxDateFormat,
        BoxDigits: digits >= 1 && digits <= 8 ? digits : DEFAULT_BOX_FORMAT.BoxDigits,
    };
};

const boxPrefixFor = (fmt, date = new Date()) => {
    const yyyy = String(date.getFullYear());
    const yy = yyyy.slice(-2);
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const part = { YYMM: yy + mm, YYYYMM: yyyy + mm, YYMMDD: yy + mm + dd, NONE: "" }[fmt.BoxDateFormat] ?? yy + mm;
    return `${fmt.BoxPrefix}${part}`;
};

const boxCodeOf = (prefix, n, digits) => `${prefix}${String(n).padStart(digits, "0")}`;

const nextBoxNumber = async (prefix, digits) => {
    const rows = await db.query(
        `SELECT MAX(CAST(SUBSTRING(TagBoxCode, :start) AS UNSIGNED)) AS maxNo
         FROM tagboxs
         WHERE TagBoxCode LIKE :like
           AND CHAR_LENGTH(TagBoxCode) = :len
           AND SUBSTRING(TagBoxCode, :start) REGEXP '^[0-9]+$'`,
        {
            replacements: { start: prefix.length + 1, like: `${prefix}%`, len: prefix.length + digits },
            type: QueryTypes.SELECT,
        }
    );
    return (Number(rows[0] && rows[0].maxNo) || 0) + 1;
};

const withNextBoxCode = async (s) => {
    const prefix = boxPrefixFor(s);
    const next = await nextBoxNumber(prefix, s.BoxDigits);
    return { ...s, currentPrefix: prefix, nextBoxCode: boxCodeOf(prefix, next, s.BoxDigits) };
};

/* GET /settingsRoutes/getTagBoxSettings */
export const getTagBoxSettings = async (req, res) => {
    try {
        const s = await readBoxSettings();
        if (!s) return res.status(404).json({ success: false, message: "No active settings row (settings.Status = '1')" });
        return res.json({ success: true, data: await withNextBoxCode(s) });
    } catch (error) {
        console.error("getTagBoxSettings ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to read tag box settings" });
    }
};

/* POST /settingsRoutes/updateTagBoxSettings
 * body: { MaxCount, BoxPrefix, BoxDateFormat, BoxDigits, UserRole } - SuperAdmin only */
export const updateTagBoxSettings = async (req, res) => {
    try {
        const body = req.body || {};
        if (String(body.UserRole || "") !== "SuperAdmin") {
            return res.status(403).json({ success: false, message: "Only SuperAdmin can change tag box settings" });
        }

        const maxCount = Number(String(body.MaxCount ?? "").trim());
        const prefix = String(body.BoxPrefix ?? "").trim().toUpperCase();
        const dateFormat = String(body.BoxDateFormat ?? "").trim().toUpperCase();
        const digits = Number(String(body.BoxDigits ?? "").trim());

        if (!Number.isInteger(maxCount) || maxCount < 1 || maxCount > MAX_TAGS_PER_BOX) {
            return res.status(400).json({ success: false, message: `Max tags per box must be a whole number from 1 to ${MAX_TAGS_PER_BOX}` });
        }
        if (!BOX_PREFIX_RE.test(prefix)) {
            return res.status(400).json({ success: false, message: "Box prefix: up to 10 characters, only A-Z, 0-9 and -" });
        }
        if (!BOX_DATE_FORMATS.includes(dateFormat)) {
            return res.status(400).json({ success: false, message: `Date part must be one of ${BOX_DATE_FORMATS.join(", ")}` });
        }
        if (!Number.isInteger(digits) || digits < 3 || digits > 8) {
            return res.status(400).json({ success: false, message: "Running number digits must be from 3 to 8" });
        }
        if (prefix === "" && dateFormat === "NONE") {
            return res.status(400).json({ success: false, message: "Enter a box prefix or choose a date part" });
        }
        if (prefix.length + 6 + digits > 30) {
            return res.status(400).json({ success: false, message: "Box code would be longer than 30 characters" });
        }

        if (!(await readBoxSettings())) {
            return res.status(404).json({ success: false, message: "No active settings row (settings.Status = '1')" });
        }
        await SettingsTable.update(
            { MaxCount: maxCount, BoxPrefix: prefix, BoxDateFormat: dateFormat, BoxDigits: digits },
            { where: { Status: "1" } }
        );

        const s = await readBoxSettings();
        return res.json({ success: true, message: "Tag box settings saved", data: await withNextBoxCode(s) });
    } catch (error) {
        console.error("updateTagBoxSettings ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to save tag box settings" });
    }
};


/* GET /settingsRoutes/getLoginMode   (used by the login page, no login needed)
 * -> { success, LoginRequired: true | false } */
export const getLoginMode = async (req, res) => {
    try {
        const row = await SettingsTable.findOne({ where: { Status: '1' }, raw: true });
        // no settings row -> treat as ON (safer: never open the site by accident)
        const required = !row || String(row.LoginRequired ?? '1') === '1';
        return res.json({ success: true, LoginRequired: required });
    } catch (error) {
        console.error("getLoginMode ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to read login setting" });
    }
};

/* POST /settingsRoutes/updateLoginMode
 * body: { LoginRequired: true | false, UserRole, UserName }   SuperAdmin only */
export const updateLoginMode = async (req, res) => {
    try {
        const body = req.body || {};
        if (String(body.UserRole || '') !== 'SuperAdmin') {
            return res.status(403).json({ success: false, message: "Only SuperAdmin can change the login setting" });
        }
        if (typeof body.LoginRequired !== 'boolean') {
            return res.status(400).json({ success: false, message: "LoginRequired must be true or false" });
        }
        const row = await SettingsTable.findOne({ where: { Status: '1' }, raw: true });
        if (!row) {
            return res.status(404).json({ success: false, message: "No active settings row (settings.Status = '1')" });
        }

        await SettingsTable.update(
            { LoginRequired: body.LoginRequired ? '1' : '0' },
            { where: { Status: '1' } }
        );
        console.log(`Login mode set to ${body.LoginRequired ? 'ON' : 'OFF'} by ${String(body.UserName || 'unknown').slice(0, 50)}`);

        return res.json({ success: true, LoginRequired: body.LoginRequired });
    } catch (error) {
        console.error("updateLoginMode ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to save login setting" });
    }
};

/* GET /settingsRoutes/getConsoleMode   (every page reads it, no login needed)
 * -> { success, ConsoleSilent: true | false } */
export const getConsoleMode = async (req, res) => {
    try {
        const rows = await db.query(
            "SELECT ConsoleSilent FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1",
            { type: QueryTypes.SELECT }
        );
        return res.json({ success: true, ConsoleSilent: String(rows[0]?.ConsoleSilent ?? "0") === "1" });
    } catch (error) {
        console.error("getConsoleMode ERROR:", error.message);
        return res.status(500).json({ success: false, message: "Unable to read the console setting (run console_silence.sql?)" });
    }
};

/* POST /settingsRoutes/updateConsoleMode
 * body: { ConsoleSilent: true | false, UserRole, UserName }   SuperAdmin only */
export const updateConsoleMode = async (req, res) => {
    try {
        const body = req.body || {};
        if (String(body.UserRole || "") !== "SuperAdmin") {
            return res.status(403).json({ success: false, message: "Only SuperAdmin can change the console setting" });
        }
        if (typeof body.ConsoleSilent !== "boolean") {
            return res.status(400).json({ success: false, message: "ConsoleSilent must be true or false" });
        }
        await db.query(
            "UPDATE settings SET ConsoleSilent = :v WHERE Status = '1'",
            { replacements: { v: body.ConsoleSilent ? "1" : "0" }, type: QueryTypes.UPDATE }
        );
        return res.json({ success: true, ConsoleSilent: body.ConsoleSilent });
    } catch (error) {
        console.error("updateConsoleMode ERROR:", error.message);
        return res.status(500).json({ success: false, message: "Unable to save the console setting (run console_silence.sql?)" });
    }
};
