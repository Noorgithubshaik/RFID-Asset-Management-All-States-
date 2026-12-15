import ErrorLog from "../models/ErrorLogTableModel.js";
import { Sequelize } from "sequelize";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const { Op } = Sequelize;

// Open = new, Fixed / Ignored = set by a person, Rectified = set by the automatic check
const STATUSES = ["Open", "Fixed", "Ignored", "Rectified"];
const DONE_STATUSES = ["Fixed", "Rectified"];
const cut = (v, n) => (v === undefined || v === null ? null : String(v).slice(0, n));

// ---------------------------------------------------------------------
// Save one error. ErrorNo = max + 1 (8 digits); if two errors arrive at the
// same moment and get the same number, try again so no error is lost.
// ---------------------------------------------------------------------
// inserts run one after another inside this server, so two errors never read the same max
let saveQueue = Promise.resolve();
export const saveError = (data) => {
    const p = saveQueue.then(() => insertError(data));
    saveQueue = p.catch(() => {});
    return p;
};

const insertError = async (data) => {
    const row = {
        ErrorMessage: cut(data.ErrorMessage || "Unknown error", 1000),
        CustomerID: cut(data.CustomerID, 20),
        ClientID: cut(data.ClientID, 20),
        HubID: cut(data.HubID, 20),
        ApplicationType: cut(data.ApplicationType || "WEB", 10),
        FormName: cut(data.FormName || "", 50),
        FunctionName: cut(data.FunctionName || "", 200),
        LineNo: data.LineNo === undefined || data.LineNo === null ? "" : String(data.LineNo).slice(0, 20000),
        Severity: cut(data.Severity, 10),
        PageUrl: cut(data.PageUrl, 300),
        ApiUrl: cut(data.ApiUrl, 300),
        HttpStatus: cut(data.HttpStatus, 10),
        UserName: cut(data.UserName, 50),
        UserRole: cut(data.UserRole, 50),
        Status: "Open",
        Added_On: data.Added_On ? new Date(data.Added_On) : new Date(),
        Added_By: cut(data.Added_By, 20),
    };
    if (isNaN(row.Added_On.getTime())) row.Added_On = new Date();

    // the same error was marked Fixed / Rectified before: say that it came back
    try {
        const before = await ErrorLog.findOne({
            where: {
                ApplicationType: row.ApplicationType, FormName: row.FormName,
                FunctionName: row.FunctionName, ErrorMessage: row.ErrorMessage,
                Status: { [Op.in]: DONE_STATUSES },
            },
            order: [["Updated_On", "DESC"]],
            attributes: ["Status", "Updated_On"],
            raw: true,
        });
        if (before) {
            row.Remarks = cut(`Came back after it was marked ${before.Status}${before.Updated_On ? " on " + new Date(before.Updated_On).toLocaleString("en-IN") : ""}`, 500);
        }
    } catch (e) {
        // only extra information
    }

    // another program writing to the table at the same moment: try the next numbers
    for (let attempt = 0; attempt < 10; attempt++) {
        const last = await ErrorLog.findOne({
            attributes: [[Sequelize.fn("max", Sequelize.col("ErrorNo")), "ErrorNo"]],
            raw: true,
        });
        const next = Number(last?.ErrorNo || 0) + 1 + attempt;
        try {
            await ErrorLog.create({ ...row, ErrorNo: String(next).padStart(8, "0") });
            return true;
        } catch (e) {
            if (e.name !== "SequelizeUniqueConstraintError") throw e;
        }
    }
    throw new Error("Could not get a free ErrorNo");
};

// log an error raised on the server itself (never throws)
export const logServerError = async (err, req, extra = {}) => {
    try {
        const body = req?.body && typeof req.body === "object" ? req.body : {};
        await saveError({
            ApplicationType: "API",
            ErrorMessage: err?.message || String(err),
            FormName: "API",
            FunctionName: req ? `${req.method} ${String(req.originalUrl || "").split("?")[0]}` : (extra.FunctionName || "process"),
            ApiUrl: req?.originalUrl,
            HttpStatus: extra.HttpStatus,
            LineNo: err?.stack || extra.LineNo || "",
            UserName: body.UserName || body.Added_By || body.Updated_By,
            UserRole: body.UserRole,
            ...extra,
        });
    } catch (e) {
        console.error("Error log could not be saved:", e.message, "| original:", err?.message || err);
    }
};

// ---------------------------------------------------------------------
// Express middleware (put it BEFORE the routes): stores every API answer
// with status 500+, and 200 answers whose message is a database / code error
// (many controllers do res.json({ message: error.message }) on failure).
// ---------------------------------------------------------------------
const EXCEPTION_TEXT = /Sequelize|ER_[A-Z_]{3,}|Unknown column|doesn't exist|does not exist|is not defined|is not a function|Cannot read propert|Cannot set propert|ECONNREFUSED|ETIMEDOUT|Deadlock|Data too long|Incorrect [a-z]+ value|Duplicate entry|Out of range value|syntax error|WHERE parameter/i;

export const captureApiErrors = (req, res, next) => {
    if (req.originalUrl.startsWith("/errorRoutes")) return next();
    let payload;
    const json = res.json.bind(res);
    res.json = (body) => { payload = body; return json(body); };
    res.on("finish", () => {
        if (res.locals.errorLogged) return; // already stored by the error handler (with its stack)
        let msg = "";
        if (payload && typeof payload === "object") msg = payload.message || payload.error || "";
        if (typeof msg !== "string") msg = JSON.stringify(msg);
        const failed = res.statusCode >= 500 || (msg && EXCEPTION_TEXT.test(msg));
        if (!failed) {
            if (res.statusCode < 400) recordSuccess(req);
            return;
        }
        logServerError({ message: msg || `HTTP ${res.statusCode}`, stack: "" }, req, { HttpStatus: String(res.statusCode) });
    });
    next();
};

// ---------------------------------------------------------------------
// POST /errorRoutes  (pages and the app send their errors here)
// ---------------------------------------------------------------------
export const createErrorLog = async (req, res) => {
    try {
        await saveError(req.body || {});
        res.json({ message: "Created" });
    } catch (error) {
        console.error("createErrorLog:", error.message);
        res.json({ message: error.message });
    }
};

export const getAllErrorLogTable = async (req, res) => {
    try {
        const errorLogs = await ErrorLog.findAll({ order: [["ErrorNo", "DESC"]], limit: 5000 });
        res.json(errorLogs);
    } catch (error) {
        console.error('Error fetching error logs:', error);
        res.status(500).json({ message: error.message });
    }
};

export const getMaxErrorID = async (req, res) => {
    try {
        const errorLog = await ErrorLog.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('ErrorNo')), 'ErrorNo']],
            raw: true,
        });
        res.json({ ErrorNo: errorLog?.ErrorNo || "00000000" });
    } catch (error) {
        res.json({ message: error.message });
    }
};

// ---------------------------------------------------------------------
// Monitoring page
// ---------------------------------------------------------------------
const buildWhere = (q) => {
    const where = {};
    const and = [];
    if (q.app) where.ApplicationType = String(q.app);
    if (q.status && STATUSES.includes(q.status)) where.Status = q.status;
    if (q.form) where.FormName = String(q.form);
    if (q.from || q.to) {
        where.Added_On = {};
        if (q.from) where.Added_On[Op.gte] = new Date(`${q.from}T00:00:00`);
        if (q.to) where.Added_On[Op.lte] = new Date(`${q.to}T23:59:59.999`);
    }
    const s = String(q.search || "").trim();
    if (s) {
        const like = { [Op.like]: `%${s}%` };
        and.push({
            [Op.or]: [
                { ErrorNo: like }, { ErrorMessage: like }, { FormName: like }, { FunctionName: like },
                { ApiUrl: like }, { PageUrl: like }, { UserName: like }, { Remarks: like },
            ],
        });
    }
    if (and.length) where[Op.and] = and;
    return where;
};

// GET /errorRoutes/getErrorLogs?page&limit&search&app&status&form&from&to
export const getErrorLogs = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const { rows, count } = await ErrorLog.findAndCountAll({
            where: buildWhere(req.query),
            order: [["Added_On", "DESC"], ["ErrorNo", "DESC"]],
            offset: (page - 1) * limit,
            limit,
        });
        res.json({ success: true, data: rows, total: count, page, totalPages: Math.max(1, Math.ceil(count / limit)) });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /errorRoutes/getErrorGroups  - same errors counted together (same filters)
export const getErrorGroups = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const where = buildWhere(req.query);
        const group = ["ApplicationType", "FormName", "FunctionName", "ErrorMessage"];
        const rows = await ErrorLog.findAll({
            where,
            attributes: [
                ...group,
                [Sequelize.fn("COUNT", Sequelize.col("ErrorNo")), "Count"],
                [Sequelize.fn("SUM", Sequelize.literal("CASE WHEN `Status` = 'Open' THEN 1 ELSE 0 END")), "OpenCount"],
                [Sequelize.fn("MAX", Sequelize.col("Added_On")), "LastSeen"],
                [Sequelize.fn("MIN", Sequelize.col("Added_On")), "FirstSeen"],
                [Sequelize.fn("MAX", Sequelize.col("ErrorNo")), "LastErrorNo"],
            ],
            group,
            order: [[Sequelize.literal("LastSeen"), "DESC"]],
            raw: true,
        });
        const total = rows.length;
        res.json({
            success: true,
            data: rows.slice((page - 1) * limit, page * limit),
            total,
            page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// GET /errorRoutes/getErrorSummary?from&to
export const getErrorSummary = async (req, res) => {
    try {
        const where = buildWhere({ from: req.query.from, to: req.query.to });
        const byStatus = await ErrorLog.findAll({
            where, attributes: ["Status", [Sequelize.fn("COUNT", Sequelize.col("ErrorNo")), "n"]], group: ["Status"], raw: true,
        });
        const byApp = await ErrorLog.findAll({
            where, attributes: ["ApplicationType", [Sequelize.fn("COUNT", Sequelize.col("ErrorNo")), "n"]], group: ["ApplicationType"], raw: true,
        });
        const start = new Date(); start.setHours(0, 0, 0, 0);
        const today = await ErrorLog.count({ where: { Added_On: { [Op.gte]: start } } });
        const forms = await ErrorLog.findAll({
            attributes: [[Sequelize.fn("DISTINCT", Sequelize.col("FormName")), "FormName"]], raw: true,
        });
        const s = Object.fromEntries(byStatus.map((r) => [r.Status || "Open", Number(r.n)]));
        res.json({
            success: true,
            total: Object.values(s).reduce((a, b) => a + b, 0),
            open: s.Open || 0,
            fixed: s.Fixed || 0,
            ignored: s.Ignored || 0,
            rectified: s.Rectified || 0,
            today,
            lastAutoCheck,
            byApp: Object.fromEntries(byApp.map((r) => [r.ApplicationType || "WEB", Number(r.n)])),
            forms: forms.map((f) => f.FormName).filter(Boolean).sort(),
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// POST /errorRoutes/updateErrorStatus
//   { ErrorNos: ["00000012", ...], Status, Remarks, Updated_By }
//   or { Group: { ApplicationType, FormName, FunctionName, ErrorMessage }, OnlyOpen: true, Status, Remarks, Updated_By }
export const updateErrorStatus = async (req, res) => {
    try {
        const { ErrorNos, Group, Status, Remarks, Updated_By, OnlyOpen } = req.body || {};
        if (!STATUSES.includes(Status)) return res.status(400).json({ success: false, message: "Status must be Open, Fixed, Ignored or Rectified" });

        let where;
        if (Array.isArray(ErrorNos) && ErrorNos.length) {
            where = { ErrorNo: { [Op.in]: ErrorNos.map(String).slice(0, 1000) } };
        } else if (Group && typeof Group === "object") {
            where = {
                ApplicationType: Group.ApplicationType ?? null,
                FormName: Group.FormName ?? null,
                FunctionName: Group.FunctionName ?? null,
                ErrorMessage: Group.ErrorMessage ?? null,
            };
            if (OnlyOpen) where.Status = "Open";
        } else {
            return res.status(400).json({ success: false, message: "Select at least one error" });
        }

        const [n] = await ErrorLog.update(
            { Status, Remarks: cut(Remarks, 500), Updated_By: cut(Updated_By, 20), Updated_On: new Date() },
            { where },
        );
        res.json({ success: true, updated: n, message: `${n} error(s) marked ${Status}` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// =====================================================================
// Automatic check: Open errors that are gone are marked "Rectified"
// (green on the Error Logs page), with the reason in Remarks.
//
//  A. code fixed : the server code changed after the error, the same API has
//                  answered correctly since then, and the error has not come back
//  B. working    : the same API answered correctly AUTO.workingCount times since
//                  the error, and the error has not come back for 24 hours
//  C. quiet      : the error has not come back for AUTO.quietDays days
//                  (also used for page / JavaScript errors that have no API)
//
// Runs 1 minute after the server starts, then every 10 minutes, and from the
// "Check now" button. If a rectified error happens again it is stored as a new
// Open error with the remark "Came back after it was marked Rectified ...".
// =====================================================================
const AUTO = {
    firstRunMs: 60 * 1000,
    everyMs: 10 * 60 * 1000,
    workingCount: 5,
    workingQuietMs: 24 * 60 * 60 * 1000,
    quietDays: 7,
    lookBackDays: 180,
};

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER_STARTED = Date.now();

// correct API answers seen by this server since it started
const okCalls = new Map();    // "POST /riceMillRoutes/x" or "* /riceMillRoutes/x" -> { times }
const okPatterns = new Map(); // "GET /adminRoutes/checkMobileNo/:id" -> { re, times }
const MAX_KEYS = 5000;

// each answer gets its own id, so one answer stored under two keys is counted once
let successSeq = 0;
const remember = (map, key, hit, makeRe) => {
    let entry = map.get(key);
    if (!entry) {
        if (map.size >= MAX_KEYS) map.delete(map.keys().next().value);
        entry = { times: [], re: makeRe ? makeRe() : null };
        map.set(key, entry);
    }
    entry.times.push(hit);
    if (entry.times.length > 50) entry.times.shift();
};

const patternRe = (pattern) => {
    const p = pattern.length > 1 ? pattern.replace(/\/+$/, "") : pattern;
    const body = p
        .split("/")
        .map((seg) => (seg.startsWith(":") ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        .join("/");
    return new RegExp(`^${body}/?$`, "i");
};

function recordSuccess(req) {
    try {
        const now = { t: Date.now(), id: ++successSeq };
        let p = String(req.originalUrl || "").split("?")[0];
        if (p.length > 1) p = p.replace(/\/+$/, "");
        remember(okCalls, `${req.method} ${p}`, now);
        remember(okCalls, `* ${p}`, now);
        if (req.route && typeof req.route.path === "string") {
            const pattern = `${req.baseUrl || ""}${req.route.path}`;
            if (pattern.includes(":")) {
                remember(okPatterns, `${req.method} ${pattern}`, now, () => patternRe(pattern));
                remember(okPatterns, `* ${pattern}`, now, () => patternRe(pattern));
            }
        }
    } catch (e) {
        // never break a request
    }
}

// newest change time of the server code (server.js, controllers, routes, models, config ...)
const latestCodeChange = () => {
    let latest = 0;
    const scan = (dir, depth) => {
        let list;
        try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
        for (const d of list) {
            if (d.name === "node_modules" || d.name.startsWith(".")) continue;
            const p = path.join(dir, d.name);
            if (d.isDirectory()) { if (depth < 2) scan(p, depth + 1); }
            else if (/\.(js|mjs)$/.test(d.name)) {
                try { latest = Math.max(latest, fs.statSync(p).mtimeMs); } catch (e) { /* ignore */ }
            }
        }
    };
    scan(SERVER_DIR, 0);
    return latest;
};

// the API behind an error: "POST /tcsRiceMillRoutes/x" (API / failed call) or the ApiUrl
const endpointOf = (g) => {
    let method = "*";
    let p = "";
    const m = /^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)/i.exec(g.FunctionName || "");
    if (m) { method = m[1].toUpperCase(); p = m[2]; }
    if (!p && g.ApiUrl) { try { p = new URL(g.ApiUrl, "http://x").pathname; } catch (e) { /* ignore */ } }
    if (!p) return null;
    p = p.split("?")[0];
    if (p.length > 1) p = p.replace(/\/+$/, "");
    if (p.startsWith("/errorRoutes")) return null;
    return { method, path: p };
};

const successTimes = (ep) => {
    const hits = new Map(); // id -> time
    const add = (e) => e && e.times.forEach((h) => hits.set(h.id, h.t));
    add(okCalls.get(`${ep.method} ${ep.path}`));
    for (const [key, e] of okPatterns) {
        if (key.startsWith(`${ep.method} `) && e.re.test(ep.path)) add(e);
    }
    return [...hits.values()].sort((a, b) => a - b);
};

const when = (ms) => new Date(ms).toLocaleString("en-IN");

let lastAutoCheck = null;
let autoRunning = null;

export const autoRectify = () => {
    if (!autoRunning) autoRunning = runAutoRectify().finally(() => { autoRunning = null; });
    return autoRunning;
};

const runAutoRectify = async () => {
    const now = Date.now();
    const result = { at: new Date(now), checked: 0, rectified: 0, groups: [], serverStarted: new Date(SERVER_STARTED) };
    try {
        const codeAt = latestCodeChange();
        result.codeChanged = codeAt ? new Date(codeAt) : null;
        const groups = await ErrorLog.findAll({
            where: { Status: "Open", Added_On: { [Op.gte]: new Date(now - AUTO.lookBackDays * 864e5) } },
            attributes: [
                "ApplicationType", "FormName", "FunctionName", "ErrorMessage",
                [Sequelize.fn("MAX", Sequelize.col("Added_On")), "LastSeen"],
                [Sequelize.fn("MAX", Sequelize.col("ApiUrl")), "ApiUrl"],
            ],
            group: ["ApplicationType", "FormName", "FunctionName", "ErrorMessage"],
            raw: true,
        });
        result.checked = groups.length;

        for (const g of groups) {
            const seen = new Date(g.LastSeen).getTime();
            if (!seen) continue;
            // Added_On is kept to the second: count from the end of that second
            const last = seen + 999;
            const ep = endpointOf(g);
            let reason = null;
            if (ep) {
                const label = `${ep.method === "*" ? "" : ep.method + " "}${ep.path}`;
                const after = successTimes(ep).filter((t) => t > last);
                const afterCode = after.filter((t) => t > codeAt);
                if (codeAt > last && afterCode.length) {
                    reason = `${label} worked again on ${when(afterCode[afterCode.length - 1])}, after the server code changed on ${when(codeAt)}. The error has not come back.`;
                } else if (now - last >= AUTO.workingQuietMs && after.length >= AUTO.workingCount) {
                    reason = `${label} worked ${after.length} times since the error and the error has not come back for ${Math.floor((now - seen) / 3600e3)} hours.`;
                }
            }
            if (!reason && now - last >= AUTO.quietDays * 864e5) {
                reason = `Not seen again for ${Math.floor((now - seen) / 864e5)} days.`;
            }
            if (!reason) continue;

            const [n] = await ErrorLog.update(
                { Status: "Rectified", Remarks: cut(`Auto: ${reason}`, 500), Updated_By: "AUTO", Updated_On: new Date() },
                {
                    where: {
                        ApplicationType: g.ApplicationType, FormName: g.FormName,
                        FunctionName: g.FunctionName, ErrorMessage: g.ErrorMessage,
                        Status: "Open", Added_On: { [Op.lte]: g.LastSeen },
                    },
                },
            );
            if (n) {
                result.rectified += n;
                if (result.groups.length < 50) result.groups.push({ FormName: g.FormName, FunctionName: g.FunctionName, ErrorMessage: cut(g.ErrorMessage, 120), count: n, reason });
            }
        }
    } catch (e) {
        result.error = e.message;
        console.error("autoRectify:", e.message);
    }
    lastAutoCheck = { at: result.at, checked: result.checked, rectified: result.rectified, error: result.error || null };
    return result;
};

// POST /errorRoutes/autoRectify  ("Check now" on the page)
export const autoRectifyNow = async (req, res) => {
    const r = await autoRectify();
    if (r.error) return res.status(500).json({ success: false, message: r.error });
    res.json({
        success: true,
        ...r,
        message: r.rectified
            ? `${r.rectified} error(s) marked Rectified`
            : `Checked ${r.checked} open error group(s). Nothing to mark yet.`,
    });
};

// background check (does not keep the process alive on its own)
setTimeout(() => {
    autoRectify();
    setInterval(autoRectify, AUTO.everyMs).unref();
}, AUTO.firstRunMs).unref();

// for tests
export const _autoTest = { okCalls, okPatterns, recordSuccess, endpointOf, latestCodeChange, AUTO };
