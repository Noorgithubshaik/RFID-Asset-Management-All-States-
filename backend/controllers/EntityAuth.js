// controllers/EntityAuth.js
// Logins for Department, Rice Mill, Godown, MLS Point and Fair Price Shop users
// (web + Android app), straight from their own tables. No extra login table.
// Routes: routes/entityAuthRouter.js -> /entityAuthRoutes
//
//   type      table              user name                                  password column  blocked when
//   ricemill  rice_mills         pcc_code                                   password         status <> '1'
//   godown    godown             pcc_code                                   password         status <> '1'
//   mls       mls_point          pcc_code                                   password         status <> '1'
//   fps       fair_price_shops   pcc_code                                   password         status <> '1'
//   dept      department         DeptCode, or DeptID when DeptCode is empty Password         (never)
//   (pcc_code / DeptCode are unique across all five tables)
//
// * password column blank (NULL / '') -> the password is the user name (first
//   password). The user may change it any time from Change Password; it is never forced.
// * a changed password is stored as an scrypt hash ("scrypt$..."). Department
//   passwords set on the Departments page (AES, as for Users) also work.
// * token: standard JWT (HS256), valid 12 hours, "Authorization: Bearer <token>".
//   Secret: env ENTITY_TOKEN_SECRET, else settings.TokenSecret.
// * no wrong-password count and no lock: the web shows a new captcha after every try.
import crypto from "crypto";
import CryptoJS from "crypto-js";
import { QueryTypes } from "sequelize";
import { db, aesKey, aesOptions } from "../config/database.js";
import { stateSql, currentState } from "../config/stateContext.js";

// table / column names come from this map only, never from the request
const TYPES = {
    dept: {
        label: "Department", table: "department", code: "DeptID", name: "DeptName",
        login: "COALESCE(NULLIF(TRIM(DeptCode), ''), TRIM(DeptID))", password: "Password", status: "status",
    },
    ricemill: { label: "Rice Mill", table: "rice_mills", code: "pcc_code", name: "pcc_name", login: "TRIM(pcc_code)", password: "password", status: "status" },
    godown: { label: "Godown", table: "godown", code: "pcc_code", name: "pcc_name", login: "TRIM(pcc_code)", password: "password", status: "status" },
    mls: { label: "MLS Point", table: "mls_point", code: "pcc_code", name: "pcc_name", login: "TRIM(pcc_code)", password: "password", status: "status" },
    fps: { label: "Fair Price Shop", table: "fair_price_shops", code: "pcc_code", name: "pcc_name", login: "TRIM(pcc_code)", password: "password", status: "status" },
};
const TYPE_KEYS = Object.keys(TYPES);

const TOKEN_HOURS = 12;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 50;

/* ---------------- password hashing (scrypt) ---------------- */
const SCRYPT = { N: 16384, r: 8, p: 1, keyLen: 64 };

const scryptAsync = (password, salt, keyLen, opts) =>
    new Promise((resolve, reject) =>
        crypto.scrypt(password, salt, keyLen, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)))
    );

const hashPassword = async (password) => {
    const salt = crypto.randomBytes(16);
    const key = await scryptAsync(String(password), salt, SCRYPT.keyLen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
    return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
};

// constant-time compare of two strings of any length
const sameText = (a, b) => {
    const ha = crypto.createHash("sha256").update(String(a)).digest();
    const hb = crypto.createHash("sha256").update(String(b)).digest();
    return crypto.timingSafeEqual(ha, hb);
};

const isBlank = (v) => v === null || v === undefined || String(v).trim() === "";

// blank -> the user name; "scrypt$..." -> hash; anything else -> AES (Departments page)
const checkPassword = async (stored, userName, password) => {
    if (isBlank(stored)) return sameText(password, userName);
    const s = String(stored);
    if (s.startsWith("scrypt$")) {
        const parts = s.split("$");
        if (parts.length !== 6) return false;
        const [, N, r, p, saltB64, keyB64] = parts;
        const expected = Buffer.from(keyB64, "base64");
        const key = await scryptAsync(String(password), Buffer.from(saltB64, "base64"), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
        return key.length === expected.length && crypto.timingSafeEqual(key, expected);
    }
    try {
        const plain = CryptoJS.enc.Utf8.stringify(
            CryptoJS.AES.decrypt({ ciphertext: CryptoJS.enc.Hex.parse(s) }, aesKey, aesOptions)
        );
        return plain !== "" && sameText(password, plain);
    } catch (e) {
        return false;
    }
};

/* ---------------- password check on / off (settings.EntityPasswordRequired) ----------------
 * '1' (default) = the password is checked. '0' = any password is accepted for an existing,
 * enabled user name (testing). Set by SuperAdmin on the Super Admin page. Read from the
 * active settings row; cached for 10 s. Missing / unreadable -> checked (fail closed). */
let pwModeCache = { value: true, at: 0 };
const passwordRequired = async () => {
    if (Date.now() - pwModeCache.at < 10000) return pwModeCache.value;
    let value = true;
    try {
        const rows = await db.query(
            "SELECT EntityPasswordRequired AS v FROM settings WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1",
            { type: QueryTypes.SELECT }
        );
        value = !rows.length || String(rows[0].v) !== "0";
    } catch (e) {
        value = true;
    }
    pwModeCache = { value, at: Date.now() };
    return value;
};


/* ---------------- token (JWT HS256) ---------------- */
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
export const verifyEntityToken = async (token) => {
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
    if (!payload || typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now() || !TYPES[payload.typ]) return null;
    if (payload.st && currentState() && payload.st !== currentState()) return null;
    return payload;
};

const bearerToken = (req) => {
    const h = String(req.headers.authorization || "");
    return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
};

/* ---------------- reading the entity tables ---------------- */
// one entity of a type, by login name or by code -> row or null
const findEntity = async (type, by, value) => {
    const t = TYPES[type];
    const where = by === "login" ? `${t.login} = :v` : `\`${t.code}\` = :v`;
    const statusSql = t.status ? `, \`${t.status}\` AS st` : ", '1' AS st";
    const rows = await db.query(
        `SELECT TRIM(\`${t.code}\`) AS code, \`${t.name}\` AS name, ${t.login} AS userName,
                \`${t.password}\` AS pw${statusSql}
         FROM \`${t.table}\` WHERE ${where} AND ${stateSql()} AND \`${t.code}\` IS NOT NULL AND TRIM(\`${t.code}\`) <> '' LIMIT 2`,
        { replacements: { v: value }, type: QueryTypes.SELECT }
    );
    if (rows.length !== 1) return null; // none, or an ambiguous duplicate
    return { type, ...rows[0], active: String(rows[0].st) === "1" };
};

// The password is the PCC code (user name) until the user decides to change it.
// Changing it is optional: never forced (users are not used to the web / app).
// UsingDefaultPassword only tells the screen that the PCC code is still the password.
const publicUser = (e) => ({
    EntityType: e.type,
    EntityLabel: TYPES[e.type].label,
    EntityCode: e.code,
    EntityName: e.name,
    UserName: e.userName,
    MustChangePassword: false,
    UsingDefaultPassword: isBlank(e.pw),
});

const issueToken = async (e, checkOn = true) => {
    const now = Math.floor(Date.now() / 1000);
    return signToken({
        sub: `${e.type}:${e.code}`,
        typ: e.type,
        code: e.code,
        un: e.userName,
        name: e.name,
        mcp: false, // password change is never forced
        st: currentState(), // the token only works in the state it was issued for
        iat: now,
        exp: now + TOKEN_HOURS * 3600,
    });
};

// checks the Bearer token and that the entity is still active; sends the error itself
const requireEntityLogin = async (req, res) => {
    const claims = await verifyEntityToken(bearerToken(req));
    if (!claims) {
        res.status(401).json({ success: false, message: "Please sign in again" });
        return null;
    }
    const entity = await findEntity(claims.typ, "code", claims.code);
    if (!entity) {
        res.status(401).json({ success: false, message: "This account no longer exists. Contact the office." });
        return null;
    }
    if (!entity.active) {
        res.status(403).json({ success: false, message: `This ${TYPES[entity.type].label} is disabled. Contact the office.` });
        return null;
    }
    return { claims, entity };
};

const passwordProblem = (newPassword, userName, current) => {
    if (newPassword.length < MIN_PASSWORD || newPassword.length > MAX_PASSWORD) {
        return `Password must be ${MIN_PASSWORD} to ${MAX_PASSWORD} characters`;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) return "Password must contain letters and numbers";
    if (newPassword.toLowerCase() === String(userName).toLowerCase()) return "Password cannot be the same as the user name";
    if (newPassword === current) return "New password must be different from the current one";
    return null;
};

/* =====================================================================
   POST /entityAuthRoutes/login
   body: { UserName, Password, UserType? }   UserType: dept | ricemill | godown | mls | fps
   -> { success, token, tokenType, expiresIn, user }
   ===================================================================== */
export const entityLogin = async (req, res) => {
    try {
        const body = req.body || {};
        const userName = String(body.UserName ?? "").trim().slice(0, 100);
        const password = String(body.Password ?? "");
        const type = String(body.UserType ?? "").trim().toLowerCase();

        if (!userName || !password) return res.status(400).json({ success: false, message: "Enter the user name and password" });
        if (password.length > 200) return res.status(400).json({ success: false, message: "Invalid user name or password" });
        if (type && !TYPES[type]) return res.status(400).json({ success: false, message: "Invalid user type" });

        const checkOn = await passwordRequired();

        // look in the chosen table, or in all five (user names are unique across them)
        let entity = null;
        for (const t of type ? [type] : TYPE_KEYS) {
            entity = await findEntity(t, "login", userName);
            if (entity) break;
        }

        // password check OFF: the user name must exist, the password is not compared
        const passwordOk = entity && (!checkOn || (await checkPassword(entity.pw, entity.userName, password)));
        if (!passwordOk) {
            return res.status(401).json({ success: false, message: checkOn ? "Invalid user name or password" : "Invalid user name" });
        }

        if (!entity.active) {
            return res.status(403).json({ success: false, message: `This ${TYPES[entity.type].label} is disabled. Contact the office.` });
        }

        return res.json({
            success: true,
            token: await issueToken(entity, checkOn),
            tokenType: "Bearer",
            expiresIn: TOKEN_HOURS * 3600,
            passwordCheck: checkOn,
            user: publicUser(entity, checkOn),
        });
    } catch (error) {
        console.error("entityLogin error:", error);
        return res.status(500).json({ success: false, message: "Unable to sign in" });
    }
};

/* GET /entityAuthRoutes/me   header: Authorization: Bearer <token>   -> { success, user } */
export const entityMe = async (req, res) => {
    try {
        const auth = await requireEntityLogin(req, res);
        if (!auth) return;
        return res.json({ success: true, user: publicUser(auth.entity, await passwordRequired()) });
    } catch (error) {
        console.error("entityMe error:", error);
        return res.status(500).json({ success: false, message: "Unable to read the login" });
    }
};

/* POST /entityAuthRoutes/changePassword   header: Authorization: Bearer <token>
 * body: { CurrentPassword, NewPassword }   -> { success, token, user }  (new token) */
export const entityChangePassword = async (req, res) => {
    try {
        const auth = await requireEntityLogin(req, res);
        if (!auth) return;
        const e = auth.entity;
        const current = String((req.body && req.body.CurrentPassword) ?? "");
        const next = String((req.body && req.body.NewPassword) ?? "");

        if (!(await checkPassword(e.pw, e.userName, current))) {
            return res.status(400).json({ success: false, message: "Current password is incorrect" });
        }
        const problem = passwordProblem(next, e.userName, current);
        if (problem) return res.status(400).json({ success: false, message: problem });

        const t = TYPES[e.type];
        const hash = await hashPassword(next);
        await db.query(
            `UPDATE \`${t.table}\` SET \`${t.password}\` = :hash WHERE \`${t.code}\` = :code AND ${stateSql()}`,
            { replacements: { hash, code: e.code }, type: QueryTypes.UPDATE }
        );
        const updated = { ...e, pw: hash };
        return res.json({
            success: true,
            message: "Password changed",
            token: await issueToken(updated),
            tokenType: "Bearer",
            expiresIn: TOKEN_HOURS * 3600,
            user: publicUser(updated),
        });
    } catch (error) {
        console.error("entityChangePassword error:", error);
        return res.status(500).json({ success: false, message: "Unable to change the password" });
    }
};

/* =====================================================================
   Office (SuperAdmin). Like the other admin APIs today, these check the
   UserRole sent by the page; a server-side admin login check comes in phase 2.
   Blocking = the existing Enable / Disable (status) on each module's page.
   ===================================================================== */
const requireAdmin = (req, res) => {
    if (String((req.body && req.body.UserRole) || "") !== "SuperAdmin") {
        res.status(403).json({ success: false, message: "Only SuperAdmin can manage entity logins" });
        return false;
    }
    return true;
};

/* POST /entityAuthRoutes/admin/getPasswordMode   body: { UserRole }  -> { success, EntityPasswordRequired } */
export const adminGetEntityPasswordMode = async (req, res) => {
    try {
        if (!requireAdmin(req, res)) return;
        pwModeCache.at = 0;
        return res.json({ success: true, EntityPasswordRequired: await passwordRequired() });
    } catch (error) {
        console.error("adminGetEntityPasswordMode error:", error);
        return res.status(500).json({ success: false, message: "Unable to read the setting" });
    }
};

/* POST /entityAuthRoutes/admin/setPasswordMode
 * body: { UserRole, UserName, EntityPasswordRequired: true | false }
 * false = entity users sign in with the user name only (any password is accepted). */
export const adminSetEntityPasswordMode = async (req, res) => {
    try {
        if (!requireAdmin(req, res)) return;
        const v = req.body && req.body.EntityPasswordRequired;
        if (typeof v !== "boolean") return res.status(400).json({ success: false, message: "EntityPasswordRequired must be true or false" });
        const [, affected] = await db.query(
            "UPDATE settings SET EntityPasswordRequired = :v WHERE Status = '1'",
            { replacements: { v: v ? "1" : "0" }, type: QueryTypes.UPDATE }
        );
        pwModeCache = { value: v, at: Date.now() };
        console.log(`Entity password check set to ${v ? "ON" : "OFF"} by ${String((req.body && req.body.UserName) || "unknown").slice(0, 50)} (${affected} row)`);
        return res.json({ success: true, EntityPasswordRequired: v });
    } catch (error) {
        console.error("adminSetEntityPasswordMode error:", error);
        return res.status(500).json({ success: false, message: "Unable to save the setting (run entity_logins.sql?)" });
    }
};

/* POST /entityAuthRoutes/admin/list
 * body: { UserRole, EntityType?, search?, start?, length?, draw? }  (DataTables-style paging) */
export const adminListEntityLogins = async (req, res) => {
    try {
        if (!requireAdmin(req, res)) return;
        const body = req.body || {};
        const type = String(body.EntityType || "").trim().toLowerCase();
        if (type && !TYPES[type]) return res.status(400).json({ success: false, message: "Invalid user type" });
        const start = Math.max(parseInt(body.start, 10) || 0, 0);
        let length = parseInt(body.length, 10) || 10;
        if (length < 1 || length > 500) length = 500;
        const search = String((body.search && body.search.value !== undefined ? body.search.value : body.search) || "").trim().slice(0, 100);

        const parts = (type ? [type] : TYPE_KEYS).map((k) => {
            const t = TYPES[k];
            return `SELECT '${k}' AS EntityType, TRIM(\`${t.code}\`) AS EntityCode, \`${t.name}\` AS EntityName,
                           ${t.login} AS UserName,
                           (\`${t.password}\` IS NULL OR TRIM(\`${t.password}\`) = '') AS FirstPassword,
                           ${t.status ? `\`${t.status}\`` : "'1'"} AS Status
                    FROM \`${t.table}\` WHERE ${stateSql()} AND \`${t.code}\` IS NOT NULL AND TRIM(\`${t.code}\`) <> ''`;
        });
        const union = parts.join(" UNION ALL ");
        const rep = { start, length, s: `%${search}%` };
        const where = search ? "WHERE x.UserName LIKE :s OR x.EntityCode LIKE :s OR x.EntityName LIKE :s" : "";

        const [totalRows, filteredRows, rows] = await Promise.all([
            db.query(`SELECT COUNT(*) AS n FROM (${union}) x`, { replacements: rep, type: QueryTypes.SELECT }),
            db.query(`SELECT COUNT(*) AS n FROM (${union}) x ${where}`, { replacements: rep, type: QueryTypes.SELECT }),
            db.query(`SELECT * FROM (${union}) x ${where} ORDER BY x.EntityType, x.UserName LIMIT :start, :length`,
                { replacements: rep, type: QueryTypes.SELECT }),
        ]);

        return res.json({
            success: true,
            draw: parseInt(body.draw, 10) || 0,
            recordsTotal: Number(totalRows[0].n) || 0,
            recordsFiltered: Number(filteredRows[0].n) || 0,
            data: rows.map((r) => ({
                ...r,
                EntityLabel: TYPES[r.EntityType].label,
                FirstPassword: Number(r.FirstPassword) === 1,
                Locked: false, // no wrong-password lock any more
            })),
        });
    } catch (error) {
        console.error("adminListEntityLogins error:", error);
        return res.status(500).json({ success: false, message: "Unable to read entity logins" });
    }
};

/* POST /entityAuthRoutes/admin/resetPassword   body: { UserRole, EntityType, EntityCode }
 * Clears the password, so it is the user name (PCC code) again, and removes a
 * wrong-password lock. */
export const adminResetEntityPassword = async (req, res) => {
    try {
        if (!requireAdmin(req, res)) return;
        const type = String((req.body && req.body.EntityType) || "").trim().toLowerCase();
        const code = String((req.body && req.body.EntityCode) || "").trim().slice(0, 50);
        if (!TYPES[type] || !code) return res.status(400).json({ success: false, message: "Invalid request" });
        const e = await findEntity(type, "code", code);
        if (!e) return res.status(404).json({ success: false, message: "Not found" });
        const t = TYPES[type];
        await db.query(
            `UPDATE \`${t.table}\` SET \`${t.password}\` = NULL WHERE \`${t.code}\` = :code AND ${stateSql()}`,
            { replacements: { code: e.code }, type: QueryTypes.UPDATE }
        );
        return res.json({
            success: true,
            message: `Password of ${e.userName} reset. The password is now the user name (${e.userName}); they can change it later from Change Password if they want.`,
        });
    } catch (error) {
        console.error("adminResetEntityPassword error:", error);
        return res.status(500).json({ success: false, message: "Unable to reset the password" });
    }
};
