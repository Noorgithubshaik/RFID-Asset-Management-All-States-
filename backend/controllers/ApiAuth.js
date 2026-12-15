// controllers/ApiAuth.js
// Login token check on every API.
//   - office logins (SuperAdmin, Users) get a token from checkSuperAdmin / checkAdmin
//   - supply chain logins already get one from /entityAuthRoutes/login
//   - every page sends it:  Authorization: Bearer <token>
//   - requireApiToken (server.js, before the routes) checks it
// Same token format and secret as EntityAuth.js (JWT HS256, settings.TokenSecret),
// so both kinds of token are accepted.
//
// Mode  settings.ApiTokenMode  (Profiles > Settings > API login check):
//   off     - no check
//   report  - every call is allowed, calls without a valid token are listed (default)
//   enforce - calls without a valid token get 401 "Please sign in again"
import crypto from "crypto";
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";

const TOKEN_HOURS = 12;
const MODES = ["off", "report", "enforce"];
const ENTITY_TYPES = ["dept", "ricemill", "godown", "mls", "fps"];
const OFFICE_TYPES = ["office", "superadmin"];

// APIs that must work before signing in (method + exact path, or path prefix ending with *)
const PUBLIC = [
    "POST /entityAuthRoutes/login",
    "POST /superAdminRoutes/checkSuperAdmin",
    "POST /adminRoutes/checkAdmin",
    "GET /settingsRoutes/getLoginMode",
    "GET /settingsRoutes/getConsoleMode",
    "GET /health",                          // API status dot in the top bar
    "GET /roleRoutes/getAllRoles",          // role list on the login page
    "POST /errorRoutes",                    // errors are saved even before signing in
    "POST /apiAuthRoutes/openSession",      // Credential login OFF -> SuperAdmin token
];

/* ---------------- token (same as EntityAuth.js) ---------------- */
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

let cachedSecret = null;
const tokenSecret = async () => {
    if (process.env.ENTITY_TOKEN_SECRET) return process.env.ENTITY_TOKEN_SECRET;
    if (cachedSecret) return cachedSecret;
    const rows = await db.query(
        "SELECT TokenSecret FROM settings WHERE TokenSecret IS NOT NULL AND TokenSecret <> '' ORDER BY Status DESC, SlNo DESC LIMIT 1",
        { type: QueryTypes.SELECT }
    );
    if (!rows.length) throw new Error("settings.TokenSecret is not set (run entity_logins.sql)");
    cachedSecret = rows[0].TokenSecret;
    return cachedSecret;
};

const signToken = async (payload) => {
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const body = b64url(JSON.stringify(payload));
    const sig = b64url(crypto.createHmac("sha256", await tokenSecret()).update(`${header}.${body}`).digest());
    return `${header}.${body}.${sig}`;
};

// -> payload, or null when the token is missing / wrong / expired
export const verifyApiToken = async (token) => {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    let header;
    try { header = JSON.parse(fromB64url(parts[0]).toString("utf8")); } catch (e) { return null; }
    if (!header || header.alg !== "HS256") return null;
    const expected = crypto.createHmac("sha256", await tokenSecret()).update(`${parts[0]}.${parts[1]}`).digest();
    const given = fromB64url(parts[2]);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    let payload;
    try { payload = JSON.parse(fromB64url(parts[1]).toString("utf8")); } catch (e) { return null; }
    if (!payload || typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) return null;
    if (![...ENTITY_TYPES, ...OFFICE_TYPES].includes(payload.typ)) return null;
    return payload;
};

/* token for an office login (SuperAdmin or a user of the admin table) */
export const issueOfficeToken = async (userName, role) => {
    const now = Math.floor(Date.now() / 1000);
    const superAdmin = String(role) === "SuperAdmin";
    return signToken({
        sub: `${superAdmin ? "superadmin" : "office"}:${userName}`,
        typ: superAdmin ? "superadmin" : "office",
        un: String(userName || ""),
        role: String(role || ""),
        iat: now,
        exp: now + TOKEN_HOURS * 3600,
    });
};

const bearer = (req) => {
    const h = String(req.headers.authorization || "");
    return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
};

/* ---------------- mode (settings.ApiTokenMode), cached 10 s ---------------- */
let modeCache = { value: "report", at: 0 };
export const apiTokenMode = async () => {
    if (Date.now() - modeCache.at < 10000) return modeCache.value;
    let value = "report";
    try {
        const rows = await db.query(
            "SELECT ApiTokenMode AS m FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1",
            { type: QueryTypes.SELECT }
        );
        if (rows.length && MODES.includes(String(rows[0].m))) value = String(rows[0].m);
    } catch (e) {
        value = "report"; // column not added yet: never block
    }
    modeCache = { value, at: Date.now() };
    return value;
};

/* ---------------- calls without a valid token (kept in memory) ---------------- */
const missing = new Map(); // "GET /tagBoxRoutes/getAllTagBox" -> { count, lastSeen, reason, agent, ip }
const noteMissing = (req, reason) => {
    const parts = String(req.path || "").split("/").filter(Boolean);
    const key = `${req.method} /${parts.slice(0, 2).join("/")}`;
    const e = missing.get(key) || { count: 0 };
    e.count += 1;
    e.lastSeen = new Date();
    e.reason = reason;
    e.agent = String(req.headers["user-agent"] || "").slice(0, 120);
    e.ip = String(req.ip || "").slice(0, 60);
    missing.set(key, e);
    if (missing.size > 500) missing.delete(missing.keys().next().value);
};

const isPublic = (req) => {
    const path = String(req.path || "").replace(/\/+$/, "") || "/";
    const call = `${req.method} ${path}`;
    return PUBLIC.some((p) => (p.endsWith("*") ? call.startsWith(p.slice(0, -1)) : call === p));
};

/* ---------------- the check (server.js, before the routes) ---------------- */
export const requireApiToken = async (req, res, next) => {
    try {
        if (req.method === "OPTIONS") return next();                       // browser pre-check (CORS)
        if (/\.[a-z0-9]{2,5}$/i.test(req.path || "")) return next();        // photos and other files
        if (isPublic(req)) return next();

        const token = bearer(req);
        const payload = token ? await verifyApiToken(token) : null;
        if (payload) {
            req.auth = payload; // { typ, un, role / code, ... } for the controllers
            return next();
        }

        const mode = await apiTokenMode();
        if (mode === "off") return next();
        noteMissing(req, token ? "invalid or expired token" : "no token");
        if (mode === "report") return next();
        return res.status(401).json({
            success: false,
            code: "LOGIN_REQUIRED",
            message: "Please sign in again.",
        });
    } catch (error) {
        // a problem in the check itself must not stop the site
        console.error("requireApiToken:", error.message);
        return next();
    }
};

/* ---------------- APIs (/apiAuthRoutes) ---------------- */
const isSuperAdminCall = (req) => req.auth && req.auth.typ === "superadmin";

/* POST /apiAuthRoutes/openSession  - Credential login OFF only: a SuperAdmin token */
export const openSession = async (req, res) => {
    try {
        const rows = await db.query(
            "SELECT LoginRequired FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1",
            { type: QueryTypes.SELECT }
        );
        const open = rows.length && String(rows[0].LoginRequired) === "0";
        if (!open) return res.status(403).json({ success: false, message: "Credential login is ON. Please sign in." });
        return res.json({ success: true, token: await issueOfficeToken("SuperAdmin", "SuperAdmin") });
    } catch (error) {
        return res.status(500).json({ success: false, message: "Unable to open the session" });
    }
};

/* GET /apiAuthRoutes/getMode  -> { mode, missing: [...] }   SuperAdmin */
export const getMode = async (req, res) => {
    if (!isSuperAdminCall(req)) return res.status(403).json({ success: false, message: "Only SuperAdmin" });
    const list = [...missing.entries()]
        .map(([api, e]) => ({ api, ...e }))
        .sort((a, b) => b.lastSeen - a.lastSeen);
    return res.json({ success: true, mode: await apiTokenMode(), missing: list });
};

/* POST /apiAuthRoutes/setMode  { mode: off | report | enforce }   SuperAdmin */
export const setMode = async (req, res) => {
    try {
        if (!isSuperAdminCall(req)) return res.status(403).json({ success: false, message: "Only SuperAdmin" });
        const mode = String((req.body || {}).mode || "");
        if (!MODES.includes(mode)) return res.status(400).json({ success: false, message: "Mode must be off, report or enforce" });
        await db.query("UPDATE settings SET ApiTokenMode = :mode WHERE Status = '1'", { replacements: { mode }, type: QueryTypes.UPDATE });
        modeCache = { value: mode, at: Date.now() };
        return res.json({ success: true, mode });
    } catch (error) {
        return res.status(500).json({ success: false, message: "Unable to save (run api_token.sql?)" });
    }
};

/* POST /apiAuthRoutes/clearMissing   SuperAdmin */
export const clearMissing = async (req, res) => {
    if (!isSuperAdminCall(req)) return res.status(403).json({ success: false, message: "Only SuperAdmin" });
    missing.clear();
    return res.json({ success: true });
};
