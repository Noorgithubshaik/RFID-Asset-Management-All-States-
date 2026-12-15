// My Profile (ported from the new web's Profile page): the signed-in office user
// (admin table) or SuperAdmin reads / updates their own details and changes their password.
//
//   GET  /profileRoutes/me
//   POST /profileRoutes/update          { FirstName, LastName, EmailAddress, MobileNo }
//   POST /profileRoutes/changePassword  { CurrentPassword, NewPassword }
//
// Who is asking comes from the login token (config/officeAuth.js), never from the body.
// Passwords arrive AES-encrypted, exactly like the login page sends them (same key as the
// stored passwords), so stored and sent values compare directly.
import CryptoJS from "crypto-js";
import { QueryTypes } from "sequelize";
import { db, aesKey, aesOptions } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";
import { requireOffice } from "../config/officeAuth.js";

const MIN_PASSWORD = 8;

const decrypt = (hex) => {
    try {
        return CryptoJS.AES.decrypt({ ciphertext: CryptoJS.enc.Hex.parse(String(hex || "")) }, aesKey, aesOptions)
            .toString(CryptoJS.enc.Utf8);
    } catch (e) {
        return "";
    }
};

const isSuper = (u) => u.typ === "superadmin" || u.role === "SuperAdmin";
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// rows matched by a raw UPDATE (mysql2 returns [ResultSetHeader, ResultSetHeader])
const affected = (result) => {
    const r = Array.isArray(result) ? result[0] : result;
    return Number((r && (r.affectedRows ?? r.changedRows)) || 0);
};

const lastLogin = async (userName) => {
    const rows = await db.query(
        `SELECT MAX(LoginDate) AS last FROM userlogs WHERE UserName = :u AND ${stateSql()}`,
        { replacements: { u: userName }, type: QueryTypes.SELECT }
    );
    return rows.length ? rows[0].last : null;
};

export const getMyProfile = async (req, res) => {
    try {
        const user = await requireOffice(req, res);
        if (!user) return;

        if (isSuper(user)) {
            const rows = await db.query(
                "SELECT UserName, MobileNo, EmailAddress, Added_On FROM superadmin WHERE UserName = :u LIMIT 1",
                { replacements: { u: user.un }, type: QueryTypes.SELECT }
            );
            const r = rows[0] || { UserName: user.un };
            return res.json({
                success: true,
                profile: {
                    UserName: r.UserName, UserRole: "SuperAdmin", FirstName: "Super", LastName: "Admin",
                    EmailAddress: r.EmailAddress || "", MobileNo: r.MobileNo || "", Added_On: r.Added_On || null,
                    LastLogin: await lastLogin(user.un), isSuperAdmin: true, canEditName: false,
                    hasAccount: rows.length > 0,
                },
            });
        }

        const rows = await db.query(
            `SELECT UserName, UserRole, FirstName, LastName, EmailAddress, MobileNo, EmployeeID, StateCode, Added_On
             FROM admin WHERE UserName = :u AND ${stateSql()} LIMIT 1`,
            { replacements: { u: user.un }, type: QueryTypes.SELECT }
        );
        if (!rows.length) return res.status(404).json({ success: false, message: "Your account was not found in this state." });
        return res.json({
            success: true,
            profile: { ...rows[0], LastLogin: await lastLogin(user.un), isSuperAdmin: false, canEditName: true, hasAccount: true },
        });
    } catch (error) {
        console.error("getMyProfile error:", error);
        return res.status(500).json({ success: false, message: "Unable to load your profile" });
    }
};

export const updateMyProfile = async (req, res) => {
    try {
        const user = await requireOffice(req, res);
        if (!user) return;
        const b = req.body || {};
        const email = clip(b.EmailAddress, 100);
        const mobile = clip(b.MobileNo, 20);
        if (email && !EMAIL.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
        if (mobile && !/^[0-9+\- ]{6,20}$/.test(mobile)) return res.status(400).json({ success: false, message: "Enter a valid mobile number." });

        if (isSuper(user)) {
            const result = await db.query(
                "UPDATE superadmin SET EmailAddress = :email, MobileNo = :mobile, Updated_On = NOW(), Updated_By = :u WHERE UserName = :u",
                { replacements: { email, mobile, u: user.un } }
            );
            if (!affected(result)) return res.status(404).json({ success: false, message: "The SuperAdmin account was not found." });
            return res.json({ success: true, message: "Profile updated" });
        }

        const first = clip(b.FirstName, 50);
        const last = clip(b.LastName, 50);
        if (!first) return res.status(400).json({ success: false, message: "First name is required." });
        const result = await db.query(
            `UPDATE admin SET FirstName = :first, LastName = :last, EmailAddress = :email, MobileNo = :mobile,
                    Updated_On = NOW(), Updated_By = :u
             WHERE UserName = :u AND ${stateSql()}`,
            { replacements: { first, last, email, mobile, u: user.un } }
        );
        if (!affected(result)) return res.status(404).json({ success: false, message: "Your account was not found in this state." });
        return res.json({ success: true, message: "Profile updated" });
    } catch (error) {
        console.error("updateMyProfile error:", error);
        return res.status(500).json({ success: false, message: "Unable to save your profile" });
    }
};

export const changeMyPassword = async (req, res) => {
    try {
        const user = await requireOffice(req, res);
        if (!user) return;
        const current = String((req.body || {}).CurrentPassword || "");
        const next = String((req.body || {}).NewPassword || "");
        const plainNext = decrypt(next);
        if (!current || !next) return res.status(400).json({ success: false, message: "Enter the current and the new password." });
        if (plainNext.length < MIN_PASSWORD) {
            return res.status(400).json({ success: false, message: `The new password must be at least ${MIN_PASSWORD} characters.` });
        }
        if (current === next) return res.status(400).json({ success: false, message: "The new password must be different from the current one." });

        const table = isSuper(user) ? "superadmin" : "admin";
        const scope = isSuper(user) ? "1=1" : stateSql();
        const rows = await db.query(
            `SELECT Password FROM ${table} WHERE UserName = :u AND ${scope} LIMIT 1`,
            { replacements: { u: user.un }, type: QueryTypes.SELECT }
        );
        if (!rows.length) return res.status(404).json({ success: false, message: "Your account was not found." });
        if (String(rows[0].Password || "") !== current) {
            return res.status(400).json({ success: false, message: "The current password is not correct." });
        }
        await db.query(
            `UPDATE ${table} SET Password = :p, Updated_On = NOW(), Updated_By = :u WHERE UserName = :u AND ${scope}`,
            { replacements: { p: next, u: user.un } }
        );
        return res.json({ success: true, message: "Password changed" });
    } catch (error) {
        console.error("changeMyPassword error:", error);
        return res.status(500).json({ success: false, message: "Unable to change the password" });
    }
};
