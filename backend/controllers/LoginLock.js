// controllers/LoginLock.js
// Wrong-password lock for every login: SuperAdmin, office users (admin table)
// and supply chain users (department, rice mill, godown, MLS point, FPS).
// Table: login_locks (login_locks.sql). Routes: routes/loginLockRouter.js -> /loginLockRoutes
//
//   ROBOT_AFTER (3) wrong passwords in a row -> "I'm not a robot" must be ticked (NotRobot: true)
//   LOCK_AFTER  (5) wrong passwords in a row -> locked until released on the Locked Logins page
//   SuperAdmin: locked for SUPERADMIN_LOCK_MINUTES only, then it opens by itself
//               (otherwise nobody could release it)
//   A correct password resets the count (only while not locked).
//   Only user names that exist are counted.
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql, currentState, DEFAULT_STATE } from "../config/stateContext.js";

// Each lock row belongs to the state the login was made in (the same user name can exist in two states).
const st = () => currentState() || DEFAULT_STATE;

export const ROBOT_AFTER = 3;
export const LOCK_AFTER = 5;
export const SUPERADMIN_LOCK_MINUTES = 15;

export const LOGIN_TYPES = {
    superadmin: "Super Admin",
    office: "Office user",
    dept: "Department",
    ricemill: "Rice Mill",
    godown: "Godown",
    mls: "MLS Point",
    fps: "Fair Price Shop",
};

const norm = (u) => String(u ?? "").trim().toUpperCase().slice(0, 100);
const typeOk = (t) => Object.prototype.hasOwnProperty.call(LOGIN_TYPES, t);
const truthy = (v) => v === true || v === 1 || v === "1" || v === "true";

const readRow = async (type, user) => {
    const rows = await db.query(
        `SELECT * FROM login_locks WHERE LoginType = :type AND UserName = :user AND ${stateSql()} LIMIT 1`,
        { replacements: { type, user }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
};

// SuperAdmin time lock that has run out -> open it again
const expireTimeLock = async (row) => {
    if (row && row.Locked === "1" && row.LockedUntil && new Date(row.LockedUntil).getTime() <= Date.now()) {
        await db.query(
            "UPDATE login_locks SET Locked = '0', FailedCount = 0, ReleasedBy = 'AUTO (time)', ReleasedOn = NOW() WHERE Id = :id",
            { replacements: { id: row.Id }, type: QueryTypes.UPDATE }
        );
        return { ...row, Locked: "0", FailedCount: 0 };
    }
    return row;
};

const lockedMessage = (row) =>
    row.LockedUntil
        ? `Too many wrong passwords. This login is locked until ${new Date(row.LockedUntil).toLocaleTimeString("en-IN")}.`
        : "Too many wrong passwords. This login is locked. Ask the office to release it.";

/* Call BEFORE checking the password.
 * Returns null when the login may go on, else { Res, Locked, RobotRequired, message } to send back. */
export const guardLogin = async (type, userName, notRobot) => {
    const user = norm(userName);
    if (!typeOk(type) || !user) return null;
    const row = await expireTimeLock(await readRow(type, user));
    if (!row) return null;
    if (row.Locked === "1") {
        return { Res: "Locked", Locked: true, RobotRequired: false, message: lockedMessage(row) };
    }
    if (Number(row.FailedCount) >= ROBOT_AFTER && !truthy(notRobot)) {
        return {
            Res: "Robot", Locked: false, RobotRequired: true,
            AttemptsLeft: Math.max(LOCK_AFTER - Number(row.FailedCount), 0),
            message: "Tick \"I'm not a robot\" and try again.",
        };
    }
    return null;
};

/* Call after a WRONG password for an existing user name. */
export const noteLoginFailure = async (type, userName, ip) => {
    const user = norm(userName);
    if (!typeOk(type) || !user) return { Locked: false, RobotRequired: false, AttemptsLeft: LOCK_AFTER, message: "Invalid user name or password" };
    await db.query(
        `INSERT INTO login_locks (TenantState, LoginType, UserName, FailedCount, LastFailedOn, LastIP)
         VALUES (:st, :type, :user, 1, NOW(), :ip)
         ON DUPLICATE KEY UPDATE FailedCount = FailedCount + 1, LastFailedOn = NOW(), LastIP = :ip`,
        { replacements: { st: st(), type, user, ip: String(ip || "").slice(0, 60) }, type: QueryTypes.INSERT }
    );
    const row = await readRow(type, user);
    const failed = Number(row?.FailedCount) || 0;
    if (failed >= LOCK_AFTER) {
        const until = type === "superadmin" ? new Date(Date.now() + SUPERADMIN_LOCK_MINUTES * 60000) : null;
        await db.query(
            `UPDATE login_locks SET Locked = '1', LockedOn = NOW(), LockedUntil = :until, LockCount = LockCount + 1,
                    ReleasedBy = NULL, ReleasedOn = NULL, Remarks = NULL
             WHERE Id = :id`,
            { replacements: { id: row.Id, until }, type: QueryTypes.UPDATE }
        );
        return { Res: "Locked", Locked: true, RobotRequired: false, AttemptsLeft: 0, message: lockedMessage({ LockedUntil: until }) };
    }
    const left = LOCK_AFTER - failed;
    return {
        Res: "No",
        Locked: false,
        RobotRequired: failed >= ROBOT_AFTER,
        AttemptsLeft: left,
        message: `Invalid user name or password. ${left} attempt(s) left before the login is locked.`,
    };
};

/* Call after a CORRECT password. */
export const noteLoginSuccess = async (type, userName) => {
    const user = norm(userName);
    if (!typeOk(type) || !user) return;
    await db.query(
        `UPDATE login_locks SET FailedCount = 0 WHERE LoginType = :type AND UserName = :user AND Locked = '0' AND ${stateSql()}`,
        { replacements: { type, user }, type: QueryTypes.UPDATE }
    );
};

/* Release (also used by Reset password on Entity Logins). */
export const releaseLogin = async (type, userName, by, remarks) => {
    const user = norm(userName);
    if (!typeOk(type) || !user) return 0;
    const [, n] = await db.query(
        `UPDATE login_locks SET Locked = '0', FailedCount = 0, LockedUntil = NULL,
                ReleasedBy = :by, ReleasedOn = NOW(), Remarks = :remarks
         WHERE LoginType = :type AND UserName = :user AND (Locked = '1' OR FailedCount > 0) AND ${stateSql()}`,
        { replacements: { type, user, by: String(by || "").slice(0, 100), remarks: remarks ? String(remarks).slice(0, 300) : null }, type: QueryTypes.UPDATE }
    );
    return n || 0;
};

/* is this user name locked right now? (for lists, e.g. Entity Logins) */
export const lockedNames = async (type) => {
    const rows = await db.query(
        `SELECT UserName, LockedUntil FROM login_locks WHERE Locked = '1' AND (:type = '' OR LoginType = :type) AND ${stateSql()}`,
        { replacements: { type: type || "" }, type: QueryTypes.SELECT }
    );
    const now = Date.now();
    return new Set(rows.filter((r) => !r.LockedUntil || new Date(r.LockedUntil).getTime() > now).map((r) => r.UserName));
};

/* ---------------- who may see / release locks ----------------
 * SuperAdmin always. Office roles: the "Locked Logins" row on the Permissions page
 * (Masters segment, 3rd row): Allow = see the list, Edit = release.
 * Saved string: Users|RiceMills|FCI|MLStore|RationShop|Tags...|Reports|Masters  (Masters = part 7)
 * row = allow add edit delete view status export print */
const MASTERS_PART = 7;
const LOCKED_LOGINS_ROW = 2;
const roleRights = async (userRole) => {
    const role = String(userRole || "").trim();
    if (role === "SuperAdmin") return { see: true, release: true };
    if (!role) return { see: false, release: false };
    try {
        const rows = await db.query(
            `SELECT Permissions FROM permissions WHERE GroupOrUserName = :role AND ${stateSql()} LIMIT 1`,
            { replacements: { role }, type: QueryTypes.SELECT }
        );
        const parts = String(rows[0]?.Permissions || "").split("|");
        const row = String((parts[MASTERS_PART] || "").split("-")[LOCKED_LOGINS_ROW] || "");
        const allow = row[0] === "1";
        return { see: allow, release: allow && row[2] === "1" };
    } catch (e) {
        return { see: false, release: false };
    }
};

/* POST /loginLockRoutes/getLocks   body: { UserRole, Status: "locked" | "all", search } */
export const getLocks = async (req, res) => {
    try {
        const body = req.body || {};
        const rights = await roleRights(body.UserRole);
        if (!rights.see) return res.status(403).json({ success: false, message: "You do not have permission to see locked logins" });

        // open SuperAdmin time locks that have run out
        await db.query(
            "UPDATE login_locks SET Locked = '0', FailedCount = 0, ReleasedBy = 'AUTO (time)', ReleasedOn = NOW() WHERE Locked = '1' AND LockedUntil IS NOT NULL AND LockedUntil <= NOW()",
            { type: QueryTypes.UPDATE }
        );
        const all = String(body.Status || "locked") === "all";
        const search = String(body.search || "").trim().slice(0, 100);
        const where = [stateSql(), all ? "(Locked = '1' OR LockCount > 0 OR FailedCount > 0)" : "Locked = '1'"];
        if (search) where.push("(UserName LIKE :s OR LoginType LIKE :s OR LastIP LIKE :s)");
        const rows = await db.query(
            `SELECT Id, LoginType, UserName, FailedCount, LastFailedOn, LastIP, Locked, LockedOn, LockedUntil,
                    LockCount, ReleasedBy, ReleasedOn, Remarks
             FROM login_locks WHERE ${where.join(" AND ")}
             ORDER BY Locked DESC, COALESCE(LockedOn, LastFailedOn) DESC LIMIT 1000`,
            { replacements: { s: `%${search}%` }, type: QueryTypes.SELECT }
        );
        const count = await db.query(`SELECT COUNT(*) AS n FROM login_locks WHERE Locked = '1' AND ${stateSql()}`, { type: QueryTypes.SELECT });
        return res.json({
            success: true,
            canRelease: rights.release,
            lockedCount: Number(count[0].n) || 0,
            rules: { robotAfter: ROBOT_AFTER, lockAfter: LOCK_AFTER, superAdminMinutes: SUPERADMIN_LOCK_MINUTES },
            data: rows.map((r) => ({ ...r, LoginTypeLabel: LOGIN_TYPES[r.LoginType] || r.LoginType })),
        });
    } catch (error) {
        console.error("getLocks:", error.message);
        return res.status(500).json({ success: false, message: "Unable to read locked logins (run login_locks.sql?)" });
    }
};

/* POST /loginLockRoutes/getLockedCount   body: { UserRole }  (badge on the Super Admin page) */
export const getLockedCount = async (req, res) => {
    try {
        const rights = await roleRights((req.body || {}).UserRole);
        if (!rights.see) return res.status(403).json({ success: false, message: "No permission" });
        const count = await db.query(
            `SELECT COUNT(*) AS n FROM login_locks WHERE Locked = '1' AND (LockedUntil IS NULL OR LockedUntil > NOW()) AND ${stateSql()}`,
            { type: QueryTypes.SELECT }
        );
        return res.json({ success: true, lockedCount: Number(count[0].n) || 0 });
    } catch (error) {
        return res.status(500).json({ success: false, message: "Unable to read locked logins" });
    }
};

/* POST /loginLockRoutes/release   body: { UserRole, UserName (who releases), Ids: [..], Remarks } */
export const releaseLocks = async (req, res) => {
    try {
        const body = req.body || {};
        const rights = await roleRights(body.UserRole);
        if (!rights.release) return res.status(403).json({ success: false, message: "You do not have permission to release locked logins" });
        const ids = (Array.isArray(body.Ids) ? body.Ids : [body.Id]).map((x) => parseInt(x, 10)).filter((x) => x > 0).slice(0, 500);
        if (!ids.length) return res.status(400).json({ success: false, message: "Select at least one login" });
        const [, n] = await db.query(
            `UPDATE login_locks SET Locked = '0', FailedCount = 0, LockedUntil = NULL,
                    ReleasedBy = :by, ReleasedOn = NOW(), Remarks = :remarks
             WHERE Id IN (:ids) AND (Locked = '1' OR FailedCount > 0) AND ${stateSql()}`,
            {
                replacements: {
                    ids,
                    by: String(body.UserName || body.UserRole || "").slice(0, 100),
                    remarks: body.Remarks ? String(body.Remarks).slice(0, 300) : null,
                },
                type: QueryTypes.UPDATE,
            }
        );
        return res.json({ success: true, released: n || 0, message: `${n || 0} login(s) released. They can sign in again.` });
    } catch (error) {
        console.error("releaseLocks:", error.message);
        return res.status(500).json({ success: false, message: "Unable to release the login(s)" });
    }
};
