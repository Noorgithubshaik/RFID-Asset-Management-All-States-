// Who is calling, and may they do it? Used by APIs that change data or read the caller's
// own account (My Profile, Tags History add / edit / delete).
//
// The global token check (requireApiToken) is switched off in server.js, so these APIs
// verify the "Authorization: Bearer <token>" header themselves (same token as everywhere:
// controllers/ApiAuth.js).
//
// Permission strings are the ones the Roles & Permissions page saves (web/src/common/permissions.js):
//   Users|RiceMills|FCI|MLStore|RationShop|<tags rows joined by "-">|<reports>|<masters>
// every row = 8 flags: allow add edit delete view status export print
import { QueryTypes } from "sequelize";
import { db } from "./database.js";
import { stateSql } from "./stateContext.js";
import { verifyApiToken } from "../controllers/ApiAuth.js";

const ACTIONS = ["allow", "add", "edit", "delete", "view", "status", "export", "print"];
const LEGACY_ACTIONS = 6; // rows saved before export / print existed only have 6 flags
const MAIN_MODULES = ["Users", "RiceMills", "FCI", "MLStore", "RationShop"];
// same order as TAGS_ASSIGN_ROWS in web/src/common/permissions.js
const TAGS_ROWS = [
    "GenerateSerial", "CMRTransactions", "AssignDept", "AssignRiceMill", "RiceMill",
    "BufferGodown", "MLSPoint", "FairPriceShop", "TagsHistory", "PendingUAN",
    "DamagedTags", "TagsData", "TagBoxes", "RFIDTracking", "RFIDLifecycle", "Inventory", "Dispatch",
];

const bearer = (req) => {
    const h = String(req.headers.authorization || "");
    return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
};

// -> { typ: "office" | "superadmin", un, role } or null (no / bad / expired token, or not an office login)
export const officeUser = async (req) => {
    const token = bearer(req);
    if (!token) return null;
    const p = await verifyApiToken(token);
    if (!p || !["office", "superadmin"].includes(p.typ)) return null;
    return p;
};

// same order as MASTER_ROWS in web/src/common/permissions.js (the last segment;
// REPORT_ROWS, between tags and masters, is not checked by the server)
// index 1 is the retired "Dashboard" slot (old saved strings still have flags there)
const MASTER_ROWS = ["Department", "RetiredDashboard", "Seasons", "MasterData"];

const rowFlags = (permString, moduleKey) => {
    const parts = String(permString || "").split("|");
    let row = "";
    const m = MAIN_MODULES.indexOf(moduleKey);
    if (m >= 0) row = parts[m] || "";
    const t = TAGS_ROWS.indexOf(moduleKey);
    if (t >= 0) row = (parts[MAIN_MODULES.length] || "").split("-")[t] || "";
    const ms = MASTER_ROWS.indexOf(moduleKey);
    if (ms >= 0) row = (parts[MAIN_MODULES.length + 2] || "").split("-")[ms] || "";
    return row;
};

// may this office user do `action` on `moduleKey`? SuperAdmin: always.
export const officeCan = async (user, moduleKey, action) => {
    if (!user) return false;
    if (user.typ === "superadmin" || user.role === "SuperAdmin") return true;
    const rows = await db.query(
        `SELECT Permissions FROM permissions WHERE GroupOrUserName = :role AND ${stateSql()} LIMIT 1`,
        { replacements: { role: String(user.role || "") }, type: QueryTypes.SELECT }
    );
    if (!rows.length) return false;
    const flags = rowFlags(rows[0].Permissions, moduleKey);
    const idx = ACTIONS.indexOf(action);
    const allowed = (i) => flags.length > i && (i < LEGACY_ACTIONS || flags.length >= ACTIONS.length) && flags[i] === "1";
    return allowed(0) && allowed(idx);
};

// sends 401 / 403 and returns null when the caller may not do it
export const requireOffice = async (req, res, moduleKey, action) => {
    const user = await officeUser(req);
    if (!user) {
        res.status(401).json({ success: false, code: "LOGIN_REQUIRED", message: "Please sign in again." });
        return null;
    }
    if (moduleKey && !(await officeCan(user, moduleKey, action))) {
        res.status(403).json({ success: false, message: "You do not have permission for this action." });
        return null;
    }
    return user;
};
