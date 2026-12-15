// controllers/DeptTable.js
// Departments master: list / view / create / update / delete.
// Routes: routes/deptRouter.js, mounted at /deptRoutes in server.js.
import Dept from "../models/DeptTableModel.js";
import { Op, QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";

const LIST_ATTRIBUTES = ["SlNo", "UserName", "DeptName", "DeptID", "DeptCode", "DateAssigned", "status"]; // never the password
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shiftIST = (d) => (d ? new Date(new Date(d).getTime() - IST_OFFSET_MS) : d);

const DEPT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9/_-]{0,19}$/;   // DeptID / DeptCode: varchar(20)
const USERNAME_RE = /^[A-Za-z0-9._@-]{3,100}$/;

const readSlNo = (v) => {
    const n = Number(String(v ?? "").trim());
    return Number.isSafeInteger(n) && n > 0 ? n : null;
};

const cleanDept = (body) => ({
    DeptName: String(body.DeptName ?? "").trim(),
    DeptID: String(body.DeptID ?? "").trim().toUpperCase(),
    DeptCode: String(body.DeptCode ?? "").trim(),
    UserName: String(body.UserName ?? "").trim(),
    // the page sends the password already AES-encrypted (same as Users / Super Admin)
    Password: String(body.Password ?? "").trim(),
});

const validateDept = (d, isNew) => {
    if (!d.DeptName || d.DeptName.length > 100) return "Department name is required (max 100 characters)";
    if (!DEPT_ID_RE.test(d.DeptID)) return "Department ID is required: up to 20 characters, letters, numbers, / _ -";
    if (d.DeptCode && !DEPT_ID_RE.test(d.DeptCode)) return "Department code: up to 20 characters, letters, numbers, / _ -";
    if (d.UserName && !USERNAME_RE.test(d.UserName)) return "User name: 3-100 characters, letters, numbers, . _ @ -";
    if (d.Password && (d.Password.length > 255 || !/^[0-9a-fA-F]+$/.test(d.Password))) return "Invalid password value";
    if (isNew && d.UserName && !d.Password) return "Enter a password for the user name";
    return null;
};

// DeptID / DeptCode / UserName must be unique (exceptSlNo = the row being edited)
const findConflict = async (d, exceptSlNo, transaction) => {
    const or = [{ DeptID: d.DeptID }];
    if (d.DeptCode) or.push({ DeptCode: d.DeptCode });
    if (d.UserName) or.push({ UserName: d.UserName });
    const where = { [Op.or]: or };
    if (exceptSlNo !== undefined) where.SlNo = { [Op.ne]: exceptSlNo };
    const hit = await Dept.findOne({ attributes: ["DeptID", "DeptCode", "UserName"], where, raw: true, transaction });
    if (!hit) return null;
    if (String(hit.DeptID).toUpperCase() === d.DeptID) return `Department ID ${d.DeptID} already exists`;
    if (d.DeptCode && hit.DeptCode === d.DeptCode) return `Department code ${d.DeptCode} already exists`;
    return `User name ${d.UserName} already exists`;
};

// tag boxes (tagboxs.DepartmentID) and tags (tagsdata.DeptID) that use this DeptID
const deptUsage = async (deptId, transaction) => {
    const [boxes, tags] = await Promise.all([
        db.query(`SELECT COUNT(*) AS n FROM tagboxs WHERE DepartmentID = :id AND ${stateSql()}`, { replacements: { id: deptId }, type: QueryTypes.SELECT, transaction }),
        db.query(`SELECT COUNT(*) AS n FROM tagsdata WHERE DeptID = :id AND ${stateSql()}`, { replacements: { id: deptId }, type: QueryTypes.SELECT, transaction }),
    ]);
    return { boxes: Number(boxes[0].n) || 0, tags: Number(tags[0].n) || 0 };
};

/* POST /deptRoutes/getPaginatedDepartments   (DataTables server side) */
export const getPaginatedDepartments = async (req, res) => {
    try {
        const body = req.body || {};
        const start = Math.max(parseInt(body.start, 10) || 0, 0);
        let length = parseInt(body.length, 10) || 10;
        if (length < 1 || length > 500) length = 500;
        const draw = parseInt(body.draw, 10) || 0;
        const search = String((body.search && body.search.value) || "").trim().slice(0, 100);

        const where = search
            ? {
                [Op.or]: [
                    { DeptName: { [Op.like]: `%${search}%` } },
                    { DeptID: { [Op.like]: `%${search}%` } },
                    { DeptCode: { [Op.like]: `%${search}%` } },
                    { UserName: { [Op.like]: `%${search}%` } },
                ],
            }
            : {};

        const [recordsTotal, { count, rows }] = await Promise.all([
            Dept.count(),
            Dept.findAndCountAll({
                attributes: LIST_ATTRIBUTES,
                where,
                order: [["SlNo", "ASC"]],
                offset: start,
                limit: length,
                raw: true,
            }),
        ]);

        return res.json({
            draw,
            recordsTotal,
            recordsFiltered: count,
            data: rows.map((r) => ({ ...r, DateAssigned: shiftIST(r.DateAssigned) })),
        });
    } catch (error) {
        console.error("getPaginatedDepartments error:", error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};

/* GET /deptRoutes/getAllDepartments   -> every department (no password), for dropdowns */
export const getAllDepartments = async (req, res) => {
    try {
        const where = String(req.query.activeOnly || "") === "1" ? { status: { [Op.ne]: "0" } } : {};
        const rows = await Dept.findAll({ attributes: LIST_ATTRIBUTES, where, order: [["SlNo", "ASC"]], raw: true });
        return res.json(rows.map((r) => ({ ...r, DateAssigned: shiftIST(r.DateAssigned) })));
    } catch (error) {
        console.error("getAllDepartments error:", error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
};

/* GET /deptRoutes/getDepartment/:slNo   -> one department (no password) + usage */
export const getDepartment = async (req, res) => {
    try {
        const slNo = readSlNo(req.params.slNo);
        if (!slNo) return res.status(400).json({ success: false, message: "Invalid department" });
        const row = await Dept.findOne({ attributes: LIST_ATTRIBUTES, where: { SlNo: slNo }, raw: true });
        if (!row) return res.status(404).json({ success: false, message: "Department not found" });
        const usage = await deptUsage(row.DeptID);
        return res.json({ success: true, data: { ...row, DateAssigned: shiftIST(row.DateAssigned), usage } });
    } catch (error) {
        console.error("getDepartment error:", error);
        return res.status(500).json({ success: false, message: "Unable to read department" });
    }
};

/* POST /deptRoutes/createDepartment
 * body: { DeptName, DeptID, DeptCode?, UserName?, Password? (encrypted) } */
export const createDepartment = async (req, res) => {
    const d = cleanDept(req.body || {});
    const invalid = validateDept(d, true);
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    const t = await db.transaction();
    try {
        const conflict = await findConflict(d, undefined, t);
        if (conflict) {
            await t.rollback();
            return res.status(409).json({ success: false, message: conflict });
        }
        // SlNo is not AUTO_INCREMENT in this table: next number, locked for the transaction
        const maxRow = await db.query("SELECT MAX(SlNo) AS m FROM department FOR UPDATE", { type: QueryTypes.SELECT, transaction: t });
        const slNo = (Number(maxRow[0].m) || 0) + 1;

        await Dept.create(
            {
                SlNo: slNo,
                DeptName: d.DeptName,
                DeptID: d.DeptID,
                DeptCode: d.DeptCode || null,
                UserName: d.UserName || null,
                Password: d.UserName ? d.Password : null,
                DateAssigned: new Date(),
            },
            { transaction: t }
        );
        await t.commit();
        return res.status(201).json({ success: true, message: `Department ${d.DeptName} created`, SlNo: slNo });
    } catch (error) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        if (error && error.name === "SequelizeUniqueConstraintError") {
            return res.status(409).json({ success: false, message: "Department ID, code or user name already exists" });
        }
        console.error("createDepartment error:", error);
        return res.status(500).json({ success: false, message: "Unable to create department" });
    }
};

/* POST /deptRoutes/updateDepartment
 * body: { SlNo, DeptName, DeptID, DeptCode?, UserName?, Password? }  (empty Password = keep the old one) */
export const updateDepartment = async (req, res) => {
    const slNo = readSlNo(req.body && req.body.SlNo);
    if (!slNo) return res.status(400).json({ success: false, message: "Invalid department" });
    const d = cleanDept(req.body || {});
    const invalid = validateDept(d, false);
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    const t = await db.transaction();
    try {
        const current = await Dept.findOne({ where: { SlNo: slNo }, raw: true, transaction: t, lock: t.LOCK.UPDATE });
        if (!current) {
            await t.rollback();
            return res.status(404).json({ success: false, message: "Department not found" });
        }
        // tag boxes and tags store the DeptID: it cannot change once used
        if (String(current.DeptID || "").toUpperCase() !== d.DeptID) {
            const usage = await deptUsage(current.DeptID, t);
            if (usage.boxes || usage.tags) {
                await t.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Department ID ${current.DeptID} is used by ${usage.boxes} tag box(es) and ${usage.tags} tag(s), so it cannot be changed`,
                });
            }
        }
        const conflict = await findConflict(d, slNo, t);
        if (conflict) {
            await t.rollback();
            return res.status(409).json({ success: false, message: conflict });
        }
        if (d.UserName && !d.Password && !current.Password) {
            await t.rollback();
            return res.status(400).json({ success: false, message: "Enter a password for the user name" });
        }

        const values = {
            DeptName: d.DeptName,
            DeptID: d.DeptID,
            DeptCode: d.DeptCode || null,
            UserName: d.UserName || null,
        };
        if (!d.UserName) values.Password = null;          // login removed
        else if (d.Password) values.Password = d.Password; // new password given

        await Dept.update(values, { where: { SlNo: slNo }, transaction: t });
        await t.commit();
        return res.json({ success: true, message: `Department ${d.DeptName} updated` });
    } catch (error) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        if (error && error.name === "SequelizeUniqueConstraintError") {
            return res.status(409).json({ success: false, message: "Department ID, code or user name already exists" });
        }
        console.error("updateDepartment error:", error);
        return res.status(500).json({ success: false, message: "Unable to update department" });
    }
};

/* POST /deptRoutes/deleteDepartment   body: { SlNo }
 * Not allowed while tag boxes or tags are assigned to the department. */
export const deleteDepartment = async (req, res) => {
    const slNo = readSlNo(req.body && req.body.SlNo);
    if (!slNo) return res.status(400).json({ success: false, message: "Invalid department" });

    const t = await db.transaction();
    try {
        const current = await Dept.findOne({ where: { SlNo: slNo }, raw: true, transaction: t, lock: t.LOCK.UPDATE });
        if (!current) {
            await t.rollback();
            return res.status(404).json({ success: false, message: "Department not found" });
        }
        const usage = await deptUsage(current.DeptID, t);
        if (usage.boxes || usage.tags) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                message: `${current.DeptName} has ${usage.boxes} tag box(es) and ${usage.tags} tag(s) assigned, so it cannot be deleted`,
            });
        }
        await Dept.destroy({ where: { SlNo: slNo }, transaction: t });
        await t.commit();
        return res.json({ success: true, message: `Department ${current.DeptName} deleted` });
    } catch (error) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        console.error("deleteDepartment error:", error);
        return res.status(500).json({ success: false, message: "Unable to delete department" });
    }
};

/* POST /deptRoutes/updateDepartmentStatus   body: { SlNo, status: '1' | '0', UserRole, UserName }
 * Enable / Disable a department. A disabled department cannot sign in and is not
 * offered on Assign Tag Boxes to Dept.; its tag boxes and tags stay as they are. */
export const updateDepartmentStatus = async (req, res) => {
    try {
        const slNo = readSlNo(req.body && req.body.SlNo);
        const status = String((req.body && req.body.status) ?? "");
        if (!slNo) return res.status(400).json({ success: false, message: "Invalid department" });
        if (status !== "0" && status !== "1") return res.status(400).json({ success: false, message: "Status must be 1 (Enabled) or 0 (Disabled)" });
        const current = await Dept.findOne({ attributes: ["SlNo", "DeptName", "DeptID"], where: { SlNo: slNo }, raw: true });
        if (!current) return res.status(404).json({ success: false, message: "Department not found" });
        await Dept.update({ status }, { where: { SlNo: slNo } });
        return res.json({
            success: true,
            status,
            message: `${current.DeptName} ${status === "1" ? "enabled" : "disabled"}`,
        });
    } catch (error) {
        console.error("updateDepartmentStatus error:", error);
        return res.status(500).json({ success: false, message: "Unable to change the status (run department_status.sql?)" });
    }
};
