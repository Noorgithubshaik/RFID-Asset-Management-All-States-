import TagsDatasTable from "../models/TagsDataTableModel.js";
import TagBox from "../models/TagBoxTable.js";
import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";
import SettingsTable from "../models/SettingsTableModel.js";

import CycleCloseTagsHistory from "../models/CycleCloseTagsHistoryTable.js";
import Department from "../models/TCSDeptTableModel.js";
import RiceMillTable from "../models/RiceMillTableModel.js";
import RiceMill from "../models/TCSRiceMillTableModel.js";
import StateTable from "../models/StateTableModel.js";
import CityTable from "../models/CityTableModel.js";

import CycleClose from "../models/CycleCloseTable.js";
import CycleCloseTagsDataTable from "../models/CycleCloseTagsHistoryTable.js";

import { Sequelize, Op, fn, QueryTypes, col, literal } from "sequelize";
import fns from 'date-fns';
import { db, aesKey, aesOptions } from '../config/database.js';
import multer from 'multer';
import geolib from 'geolib';
import CryptoJS from "crypto-js";
import { readPushInfo } from "../config/tagPushColumns.js";
import { currentState } from "../config/stateContext.js";


TagsDatasTable.belongsTo(RiceMillTable, {
    foreignKey: 'RiceMillID',
    targetKey: 'RiceMillID',
    as: 'rice'

});

TagsDatasTable.belongsTo(RiceMill, {
    foreignKey: 'RiceMillID',
    targetKey: 'pcc_code',
    as: 'rice1'

});

TagsDatasTable.belongsTo(Department, {
    foreignKey: "DeptID",
    targetKey: "DeptID",   // back to DeptID
    as: "dept1"
});

export const getTotalTagsCount = async (req, res) => {
    try {
        const totalTags = await TagsDatasTable.count();

        return res.status(200).json({
            success: true,
            totalTags
        });

    } catch (error) {
        console.error("getTotalTagsCount error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

// Keep your existing imports at the top of the controller file, e.g.:
// import { Op } from "sequelize";
// import TagsDatasTable from "../models/TagsDatasTable.js";

// NOTE: keep your existing imports (Op, TagsDatasTable, etc.) at the top of
// your controller file. Only the DATE_FIELDS / toStoredClock helpers and the
// `data` mapping near the end are new.

const SORTABLE_COLUMNS = [
    "SLNo",
    "DeptID",
    "RiceMillID",
    "FCIID",
    "MSID",
    "RationShopID",
    "UniqueSerialNo",
    "InternalID1",
    "EPC",
    "CreatedDate",
    "DateAssigned",
    "DateAssignedDEPT",
    "DateAssignedRM",
    "DateAssignedFCI",
    "DateAssignedMLS",
    "DateAssignedRS",
    "Status",
    "DeptAssignedStatus",
    "RMAssignedStatus",
    "FCIAssignedStatus",
    "MLSAssignedStatus",
    "RSAssignedStatus"
];

// Date columns returned to the frontend
const DATE_FIELDS = [
    "CreatedDate",
    "DateAssigned",
    "DateAssignedDEPT",
    "DateAssignedRM",
    "DateAssignedFCI",
    "DateAssignedMLS",
    "DateAssignedRS"
];

const pad2 = (n) => String(n).padStart(2, "0");

// Sequelize returns DATE columns as JS Date objects, which JSON turns into
// "2026-11-16T10:14:41.000Z". The database actually holds local clock time,
// so that trailing "Z" makes browsers add +5:30 and show a wrong time.
// This sends the stored clock time as plain "YYYY-MM-DD HH:mm:ss" instead.
//
// It reads the UTC parts because Sequelize's default timezone is "+00:00",
// i.e. it treats the stored clock as UTC. If you set `timezone: "+05:30"` in
// your Sequelize config, switch the getUTC* calls to the local getters.
const toStoredClock = (value) => {
    if (!value) return null;

    const d = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(d.getTime())) return null;

    return (
        `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ` +
        `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
    );
};

export const getPaginatedTagsDatasMapped = async (req, res) => {
    try {
        const {
            start = 0,
            length = 10,
            draw = 0,
            search = {},
            order = [],
            columns = [],
            sortBy,
            sortDirection
        } = req.body;

        const offset = Math.max(parseInt(start, 10) || 0, 0);
        const limit = Math.max(parseInt(length, 10) || 10, 1);

        const searchValue = String(search?.value || "").trim();

        // Requested sorting column
        const firstOrder = Array.isArray(order) ? order[0] : null;

        const requestedColumn =
            columns?.[firstOrder?.column]?.data ||
            sortBy ||
            "UniqueSerialNo";

        const sortColumn = SORTABLE_COLUMNS.includes(requestedColumn)
            ? requestedColumn
            : "UniqueSerialNo";

        // Requested sorting direction
        const requestedDirection = String(
            firstOrder?.dir || sortDirection || "asc"
        ).toLowerCase();

        const sortDir = requestedDirection === "desc" ? "DESC" : "ASC";

        // QR serial is the primary sort.
        // SLNo is only used as a secondary sort when QR values match.
        const orderClause =
            sortColumn === "SLNo"
                ? [["SLNo", sortDir]]
                : [
                    [sortColumn, sortDir],
                    ["SLNo", "ASC"]
                ];

        // Search condition
        const whereClause = {};

        if (searchValue) {
            whereClause[Op.or] = [
                { SLNo: { [Op.like]: `%${searchValue}%` } },
                { DeptID: { [Op.like]: `%${searchValue}%` } },
                { RiceMillID: { [Op.like]: `%${searchValue}%` } },
                { FCIID: { [Op.like]: `%${searchValue}%` } },
                { MSID: { [Op.like]: `%${searchValue}%` } },
                { RationShopID: { [Op.like]: `%${searchValue}%` } },
                { UniqueSerialNo: { [Op.like]: `%${searchValue}%` } },
                { InternalID1: { [Op.like]: `%${searchValue}%` } },
                { TagAddedBy: { [Op.like]: `%${searchValue}%` } },
                { EPC: { [Op.like]: `%${searchValue}%` } },
                { Status: { [Op.like]: `%${searchValue}%` } },
                { DeptAssignedStatus: { [Op.like]: `%${searchValue}%` } },
                { RMAssignedStatus: { [Op.like]: `%${searchValue}%` } },
                { FCIAssignedStatus: { [Op.like]: `%${searchValue}%` } },
                { MLSAssignedStatus: { [Op.like]: `%${searchValue}%` } },
                { RSAssignedStatus: { [Op.like]: `%${searchValue}%` } },
                
            ];
        }

        // Total records without search
        const recordsTotal = await TagsDatasTable.count();

        // Filtered records and paginated rows
        const result = await TagsDatasTable.findAndCountAll({
            where: whereClause,

            attributes: [
                "SLNo",
                "DeptID",
                "RiceMillID",
                "FCIID",
                "MSID",
                "RationShopID",
                "UniqueSerialNo",
                "InternalID1",
                "EPC",
                "CreatedDate",
                
                "DateAssigned",
                "DateAssignedDEPT",
                "DateAssignedRM",
                "DateAssignedFCI",
                "DateAssignedMLS",
                "DateAssignedRS",
                "Status",
                "DeptAssignedStatus",
                "RMAssignedStatus",
                "FCIAssignedStatus",
                "MLSAssignedStatus",
                "RSAssignedStatus"
                
            ],

            offset,
            limit,
            order: orderClause,
            raw: true
        });

        // Send CreatedDate / DateAssigned* as plain "YYYY-MM-DD HH:mm:ss"
        const data = result.rows.map((row) => {
            const out = { ...row };

            DATE_FIELDS.forEach((field) => {
                out[field] = toStoredClock(out[field]);
            });

            return out;
        });

        // TCS push audit (only when the columns exist: scripts/add-tag-push-columns.mjs)
        try {
            const push = await readPushInfo(data.map((r) => r.SLNo), currentState());
            data.forEach((r) => {
                const p = push.get(String(r.SLNo));
                r.push_status = p ? p.push_status : null;
                r.push_date = p && p.push_date ? toStoredClock(p.push_date) : null;
                r.push_message = p ? p.push_message : null;
            });
        } catch (pushError) {
            console.error("getPaginatedTagsDatasMapped push info:", pushError.message);
        }

        return res.status(200).json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered: result.count,
            data
        });

    } catch (error) {
        console.error(
            "getPaginatedTagsDatasMapped error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Unable to fetch tag records",
            error: error.message
        });
    }
};

export const getAllTagBoxIDs = async (req, res) => {
    try {

        const records = await TagsDatasTable.findAll({
            attributes: [
                "TagBoxCode",
                [TagsDatasTable.sequelize.fn("COUNT", "*"), "count"]
            ],
            where: {
                TagBoxCode: {
                    [Op.and]: [
                        { [Op.ne]: null },
                        { [Op.ne]: "" }
                    ]
                }
            },
            group: ["TagBoxCode"],
            order: [["TagBoxCode", "ASC"]],
            raw: true
        });

        const data = records.map(row => ({
            TagBoxCode: row.TagBoxCode,
            count: Number(row.count)
        }));

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {

        console.error("getAllTagBoxIDs Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Box IDs",
            error: error.message
        });
    }
};

// =====================================================
// 1. GET ALL TAG BOX CODES
// GET /tagsDatasRoutes/getAllTagBoxCodes
// =====================================================

export const getAllTagBoxCodes = async (req, res) => {
    try {

        const records = await TagsDatasTable.findAll({
            attributes: ["TagBoxCode"],
            where: {
                TagBoxCode: {
                    [Op.ne]: null
                }
            },
            group: ["TagBoxCode"],
            order: [["TagBoxCode", "ASC"]]
        });

        const data = records.map(row => row.TagBoxCode);

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {

        console.error("getAllTagBoxCodes Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Box Codes",
            error: error.message
        });
    }
};


// =====================================================
// 2. GET RFID BY TAG BOX CODE
// GET /tagsDatasRoutes/getRFIDsByTagBox/:TagBoxCode
//
// InternalID1     = RFID
// UniqueSerialNo  = QR Code
// =====================================================

export const getRFIDsByTagBox = async (req, res) => {
    try {

        const { TagBoxCode } = req.params;

        if (!TagBoxCode) {
            return res.status(400).json({
                success: false,
                message: "TagBoxCode is required"
            });
        }

        const records = await TagsDatasTable.findAll({
            attributes: [
                "InternalID1",
                "UniqueSerialNo",
                "TagBoxCode"
            ],
            where: {
                TagBoxCode: TagBoxCode
            },
            order: [["InternalID1", "ASC"]]
        });

        return res.status(200).json({
            success: true,
            TagBoxCode: TagBoxCode,
            count: records.length,
            data: records
        });

    } catch (error) {

        console.error("getRFIDsByTagBox Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to get RFID records",
            error: error.message
        });
    }
};




export const getTagsByTagBoxID = async (req, res) => {
    try {

        const { TagBoxID } = req.params;

        if (!TagBoxID) {
            return res.status(400).json({
                success: false,
                message: "TagBoxID is required"
            });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const { search } = req.query;

        const whereClause = {
            TagBoxCode: TagBoxID   // adjust to TagBoxID if TagsDatasTable has its own column named that
        };

        if (search) {
            whereClause[Op.or] = [
                { UniqueSerialNo: { [Op.like]: `%${search}%` } },
                { InternalID1: { [Op.like]: `%${search}%` } },
                { Status: { [Op.like]: `%${search}%` } }
            ];
        }

        const { count, rows } = await TagsDatasTable.findAndCountAll({
            where: whereClause,
            order: [["UniqueSerialNo", "ASC"]],
            limit,
            offset
        });

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: `No tags found for Tag Box ${TagBoxID}`
            });
        }

        return res.status(200).json({
            success: true,
            data: rows,
            pagination: {
                totalRecords: count,
                currentPage: page,
                totalPages: Math.ceil(count / limit)
            }
        });

    } catch (error) {

        console.error("getTagsByTagBoxID Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to get tags for this Tag Box",
            error: error.message
        });
    }
};

// -----------------------------------------------------------------
// Route registration — add to tagsDatasRoutes.js:
//
//   import { assignTagsToDept } from '../controllers/<yourFile>.js';
//   router.post('/assignTagsToDept', assignTagsToDept);
// -----------------------------------------------------------------

// =====================================================
// GET PAGINATED TAG DATA
// GET /tagsDatasRoutes/getPaginated
// =====================================================

export const getPaginatedTagsDatas = async (req, res) => {
    try {

        const {
            page = 1,
            limit = 10,
            TagBoxCode
        } = req.query;

        const pageNumber = Math.max(parseInt(page) || 1, 1);
        const pageSize = Math.max(parseInt(limit) || 10, 1);

        const offset = (pageNumber - 1) * pageSize;

        // -----------------------------------------
        // WHERE condition
        // -----------------------------------------

        const whereCondition = {};

        if (TagBoxCode && TagBoxCode.trim() !== "") {
            whereCondition.TagBoxCode = TagBoxCode.trim();
        }

        // -----------------------------------------
        // Get paginated records
        // -----------------------------------------

        const { count, rows } =
            await TagsDatasTable.findAndCountAll({

                attributes: [
                    "InternalID1",
                    "InternalID2",
                    "UniqueSerialNo",
                    "TagBoxCode",
                    "RiceMillID",
                    "DateAssigned",

                ],

                include: [
                    {
                        model: RiceMill,
                        as: "rice1",
                        attributes: ["pcc_name"],
                        required: false
                    }
                ],

                where: whereCondition,

                order: [
                    ["TagBoxCode", "ASC"],
                    ["InternalID1", "ASC"]
                ],

                limit: pageSize,
                offset: offset
            });

        // Flatten the joined Rice Mill name onto each row so the
        // frontend keeps reading a plain "RiceMillName" field.
        const data = rows.map((row) => {
            const plain = row.toJSON();
            const riceMillName = plain.rice1?.pcc_name || "";
            delete plain.rice1;

            return {
                ...plain,
                RiceMillName: riceMillName
            };
        });

        // -----------------------------------------
        // Get Tag Box Codes
        // -----------------------------------------

        const tagBoxRecords =
            await TagsDatasTable.findAll({

                attributes: ["TagBoxCode"],

                where: {
                    TagBoxCode: {
                        [Op.ne]: null
                    }
                },

                group: ["TagBoxCode"],

                order: [
                    ["TagBoxCode", "ASC"]
                ]
            });

        const tagBoxCodes = tagBoxRecords.map(
            row => row.TagBoxCode
        );

        // -----------------------------------------
        // Response
        // -----------------------------------------

        return res.status(200).json({

            success: true,

            data: data,

            tagBoxCodes: tagBoxCodes,

            pagination: {
                currentPage: pageNumber,
                pageSize: pageSize,
                totalRecords: count,
                totalPages: Math.ceil(
                    count / pageSize
                ),

                hasNextPage:
                    pageNumber <
                    Math.ceil(count / pageSize),

                hasPreviousPage:
                    pageNumber > 1
            }

        });

    } catch (error) {

        console.error(
            "getPaginatedTagsDatas Error:",
            error
        );

        return res.status(500).json({

            success: false,

            message: "Failed to get paginated tag data",

            error: error.message

        });
    }
};


// =====================================================
// GET PAGINATED TAG DATA — DEPARTMENT VERSION
// GET /tagsDatasRoutes/getPaginatedDept
// =====================================================

export const getPaginatedTagsDatasForDept = async (req, res) => {
    try {

        const {
            page = 1,
            limit = 10,
            TagBoxCode
        } = req.query;

        const pageNumber = Math.max(parseInt(page) || 1, 1);
        const pageSize = Math.max(parseInt(limit) || 10, 1);

        const offset = (pageNumber - 1) * pageSize;

        // -----------------------------------------
        // WHERE condition
        // -----------------------------------------

        const whereCondition = {};

        if (TagBoxCode && TagBoxCode.trim() !== "") {
            whereCondition.TagBoxCode = TagBoxCode.trim();
        }

        // -----------------------------------------
        // Get paginated records
        // -----------------------------------------

        const { count, rows } =
            await TagsDatasTable.findAndCountAll({

                attributes: [
                    "InternalID1",
                    "InternalID2",
                    "UniqueSerialNo",
                    "TagBoxCode",
                    "DeptID",
                    "DateAssigned",

                ],

                include: [
                    {
                        model: Department,
                        as: "dept1",
                        attributes: ["DeptName"],
                        required: false
                    }
                ],

                where: whereCondition,

                order: [
                    ["TagBoxCode", "ASC"],
                    ["InternalID1", "ASC"]
                ],

                limit: pageSize,
                offset: offset
            });

        // Flatten the joined Department name onto each row so the
        // frontend keeps reading a plain "DeptName" field.
        const data = rows.map((row) => {
            const plain = row.toJSON();
            const deptName = plain.dept1?.DeptName || "";
            delete plain.dept1;

            return {
                ...plain,
                DeptName: deptName
            };
        });

        // -----------------------------------------
        // Get Tag Box Codes
        // -----------------------------------------

        const tagBoxRecords =
            await TagsDatasTable.findAll({

                attributes: ["TagBoxCode"],

                where: {
                    TagBoxCode: {
                        [Op.ne]: null
                    }
                },

                group: ["TagBoxCode"],

                order: [
                    ["TagBoxCode", "ASC"]
                ]
            });

        const tagBoxCodes = tagBoxRecords.map(
            row => row.TagBoxCode
        );

        // -----------------------------------------
        // Response
        // -----------------------------------------

        return res.status(200).json({

            success: true,

            data: data,

            tagBoxCodes: tagBoxCodes,

            pagination: {
                currentPage: pageNumber,
                pageSize: pageSize,
                totalRecords: count,
                totalPages: Math.ceil(
                    count / pageSize
                ),

                hasNextPage:
                    pageNumber <
                    Math.ceil(count / pageSize),

                hasPreviousPage:
                    pageNumber > 1
            }

        });

    } catch (error) {

        console.error(
            "getPaginatedTagsDatasForDept Error:",
            error
        );

        return res.status(500).json({

            success: false,

            message: "Failed to get paginated tag data",

            error: error.message

        });
    }
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shiftIST = (d) => (d ? new Date(new Date(d).getTime() - IST_OFFSET_MS) : d);

/* ============ 3. Godown (FCI) dashboard ============ */
export const getPaginatedGodowns = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { FCIID, search } = req.query;

        const andConditions = [{ FCIAssignedStatus: "1" }]

        if (FCIID) {
            const idList = String(FCIID).split(",").map(id => id.trim()).filter(Boolean);
            if (idList.length === 1) andConditions.push({ FCIID: idList[0] });
            else if (idList.length > 1) andConditions.push({ FCIID: { [Op.in]: idList } });
        }

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { FCIID: { [Op.like]: term } },
                    { TagBoxCode: { [Op.like]: term } },
                    { UniqueSerialNo: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = { [Op.and]: andConditions };
        const totalGroups = await TagsDatasTable.count({ where: whereClause, distinct: true, col: "FCIID" });

        const rows = await TagsDatasTable.findAll({
            attributes: [
                "FCIID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [fn("COUNT", col("SLNo")), "TotalTagsAssigned"],
                [fn("MIN", col("DateAssignedFCI")), "FirstAssignedDate"],
                [fn("MAX", col("DateAssignedFCI")), "LastAssignedDate"],
                [fn("SUM", literal("CASE WHEN MLSAssignedStatus = '1' THEN 1 ELSE 0 END")), "ForwardedToMLS"],
                [fn("SUM", literal("CASE WHEN MLSAssignedStatus IS NULL OR MLSAssignedStatus != '1' THEN 1 ELSE 0 END")), "PendingAtGodown"],
            ],
            where: whereClause,
            group: ["FCIID"],
            order: [[col("LastAssignedDate"), "DESC"]],
            limit,
            offset,
            subQuery: false,
        });

        const data = rows.map(row => {
            const plain = row.toJSON();
            return { ...plain, FirstAssignedDate: shiftIST(plain.FirstAssignedDate), LastAssignedDate: shiftIST(plain.LastAssignedDate) };
        });

        return res.status(200).json({
            success: true, data,
            pagination: { totalRecords: totalGroups, currentPage: page, totalPages: Math.ceil(totalGroups / limit) }
        });
    } catch (error) {
        console.error("getPaginatedGodowns Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get Godowns", error: error.message });
    }
};

/* ============ 4. MLS Point dashboard ============ */
export const getPaginatedMLSPoints = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { MSID, search } = req.query;

        const andConditions = [{ MLSAssignedStatus: "1" }];

        if (MSID) {
            const idList = String(MSID).split(",").map(id => id.trim()).filter(Boolean);
            if (idList.length === 1) andConditions.push({ MSID: idList[0] });
            else if (idList.length > 1) andConditions.push({ MSID: { [Op.in]: idList } });
        }

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { MSID: { [Op.like]: term } },
                    { TagBoxCode: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = { [Op.and]: andConditions };
        const totalGroups = await TagsDatasTable.count({ where: whereClause, distinct: true, col: "MSID" });

        const rows = await TagsDatasTable.findAll({
            attributes: [
                "MSID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [fn("COUNT", col("SLNo")), "TotalTagsAssigned"],
                [fn("MIN", col("DateAssignedMLS")), "FirstAssignedDate"],
                [fn("MAX", col("DateAssignedMLS")), "LastAssignedDate"],
                [fn("SUM", literal("CASE WHEN RSAssignedStatus = '1' THEN 1 ELSE 0 END")), "ForwardedToFPS"],
                [fn("SUM", literal("CASE WHEN RSAssignedStatus IS NULL OR RSAssignedStatus != '1' THEN 1 ELSE 0 END")), "PendingAtMLS"],
            ],
            where: whereClause,
            group: ["MSID"],
            order: [[col("LastAssignedDate"), "DESC"]],
            limit,
            offset,
            subQuery: false,
        });

        const data = rows.map(row => {
            const plain = row.toJSON();
            return { ...plain, FirstAssignedDate: shiftIST(plain.FirstAssignedDate), LastAssignedDate: shiftIST(plain.LastAssignedDate) };
        });

        return res.status(200).json({
            success: true, data,
            pagination: { totalRecords: totalGroups, currentPage: page, totalPages: Math.ceil(totalGroups / limit) }
        });
    } catch (error) {
        console.error("getPaginatedMLSPoints Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get MLS Points", error: error.message });
    }
};

/* ============ 5. FPS (Ration Shop) dashboard ============ */
export const getPaginatedFPS = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { RationShopID, search } = req.query;

        const andConditions = [{ RSAssignedStatus: "1" }];

        if (RationShopID) {
            const idList = String(RationShopID).split(",").map(id => id.trim()).filter(Boolean);
            if (idList.length === 1) andConditions.push({ RationShopID: idList[0] });
            else if (idList.length > 1) andConditions.push({ RationShopID: { [Op.in]: idList } });
        }

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { RationShopID: { [Op.like]: term } },
                    { TagBoxCode: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = { [Op.and]: andConditions };
        const totalGroups = await TagsDatasTable.count({ where: whereClause, distinct: true, col: "RationShopID" });

        const rows = await TagsDatasTable.findAll({
            attributes: [
                "RationShopID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [fn("COUNT", col("SLNo")), "TotalTagsAssigned"],
                [fn("MIN", col("DateAssignedRS")), "FirstAssignedDate"],
                [fn("MAX", col("DateAssignedRS")), "LastAssignedDate"],
                // Returned-to-MLS counter pending the return-leg columns
            ],
            where: whereClause,
            group: ["RationShopID"],
            order: [[col("LastAssignedDate"), "DESC"]],
            limit,
            offset,
            subQuery: false,
        });

        const data = rows.map(row => {
            const plain = row.toJSON();
            return { ...plain, FirstAssignedDate: shiftIST(plain.FirstAssignedDate), LastAssignedDate: shiftIST(plain.LastAssignedDate) };
        });

        return res.status(200).json({
            success: true, data,
            pagination: { totalRecords: totalGroups, currentPage: page, totalPages: Math.ceil(totalGroups / limit) }
        });
    } catch (error) {
        console.error("getPaginatedFPS Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get FPS", error: error.message });
    }
};

/* ============ 6. Tag Box dropdown for a selected entity (FIXED) ============ */
const ENTITY_COLUMN_MAP = { godown: "FCIID", mls: "MSID", fps: "RationShopID" };

export const getTagBoxesForEntity = async (req, res) => {
    try {
        const { entityType, entityId } = req.params;
        const entityColumn = ENTITY_COLUMN_MAP[entityType];
        if (!entityColumn) return res.status(400).json({ success: false, message: "Invalid entity type" });

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { search } = req.query;

        const whereClause = { [entityColumn]: entityId };
        if (search && search.trim()) {
            whereClause.TagBoxCode = { [Op.like]: `%${search.trim()}%` };
        }

        // Total distinct tag boxes for this entity, for pagination.
        const totalGroups = await TagsDatasTable.findAll({
            attributes: ["TagBoxCode"],
            where: whereClause,
            group: ["TagBoxCode"],
        });
        const totalRecords = totalGroups.length;

        // FIX: the aggregate columns depend on which entity (chain stage) we're
        // looking at. Previously this always returned Godown/RiceMill-shaped
        // columns regardless of entityType, so MLS (and FPS) rows came back
        // missing DateAssignedMLS / MLSAssignedStatus / FCIID entirely, and the
        // Godown-stage date/status ended up under the wrong key names.
        //
        // Chain: RiceMill -> Godown (FCI) -> MLS -> Ration Shop (FPS)
        // Each branch below returns BOTH the current entity's own assignment
        // info AND the previous stage's info, using the same key names the
        // existing frontends (Godown dashboard, MLS dashboard) already expect,
        // so nothing else needs to change.
        let stageAttributes = [];
        let dateFields = [];

        if (entityType === "godown") {
            // current: Godown/FCI, previous: RiceMill
            stageAttributes = [
                [fn("MAX", col("DateAssignedFCI")), "DateAssignedGodown"],
                [fn("MAX", col("FCIAssignedStatus")), "FCIAssignedStatus"],
                [fn("MAX", col("RiceMillID")), "RicemillID"],
                [fn("MAX", col("DateAssignedRM")), "AssignedRiceMillDate"],
                [fn("MAX", col("RMAssignedStatus")), "RMAssignedStatus"],
            ];
            dateFields = ["DateAssignedGodown", "AssignedRiceMillDate"];
        } else if (entityType === "mls") {
            // current: MLS, previous: Godown/FCI
            stageAttributes = [
                [fn("MAX", col("DateAssignedMLS")), "DateAssignedMLS"],
                [fn("MAX", col("MLSAssignedStatus")), "MLSAssignedStatus"],
                [fn("MAX", col("FCIID")), "FCIID"],
                [fn("MAX", col("DateAssignedFCI")), "DateAssignedFCI"],
                [fn("MAX", col("FCIAssignedStatus")), "FCIAssignedStatus"],
            ];
            dateFields = ["DateAssignedMLS", "DateAssignedFCI"];
        } else if (entityType === "fps") {
            // current: Ration Shop (FPS), previous: MLS
            stageAttributes = [
                [fn("MAX", col("DateAssignedRS")), "DateAssignedRS"],
                [fn("MAX", col("RSAssignedStatus")), "RSAssignedStatus"],
                [fn("MAX", col("MSID")), "MSID"],
                [fn("MAX", col("DateAssignedMLS")), "DateAssignedMLS"],
                [fn("MAX", col("MLSAssignedStatus")), "MLSAssignedStatus"],
            ];
            dateFields = ["DateAssignedRS", "DateAssignedMLS"];
        }

        const rows = await TagsDatasTable.findAll({
            attributes: [
                "TagBoxCode",
                [fn("COUNT", col("SLNo")), "TagsCount"],
                [fn("MIN", col("CreatedDate")), "TagBoxedDate"],
                ...stageAttributes,
            ],
            where: whereClause,
            group: ["TagBoxCode"],
            order: [["TagBoxCode", "ASC"]],
            limit,
            offset,
        });

        const data = rows.map((row) => {
            const plain = row.toJSON();
            const shifted = { ...plain, TagBoxedDate: shiftIST(plain.TagBoxedDate) };
            dateFields.forEach((f) => {
                shifted[f] = shiftIST(plain[f]);
            });
            return shifted;
        });

        return res.status(200).json({
            success: true,
            data,
            pagination: { totalRecords, currentPage: page, totalPages: Math.ceil(totalRecords / limit) },
        });
    } catch (error) {
        console.error("getTagBoxesForEntity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get Tag Boxes", error: error.message });
    }
};

/* ============ 7. Tags detail table for a selected box, within an entity ============ */
export const getTagsForEntityBox = async (req, res) => {
    try {
        const { entityType, entityId, tagBoxCode } = req.params;
        const entityColumn = ENTITY_COLUMN_MAP[entityType];
        if (!entityColumn) return res.status(400).json({ success: false, message: "Invalid entity type" });

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { search } = req.query;

        const andConditions = [{ [entityColumn]: entityId }, { TagBoxCode: tagBoxCode }];

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { InternalID1: { [Op.like]: term } },
                    { EPC: { [Op.like]: term } },
                    { UniqueSerialNo: { [Op.like]: term } }
                ],
            });
        }

        const whereClause = { [Op.and]: andConditions };

        const { count, rows } = await TagsDatasTable.findAndCountAll({
            attributes: [
                "SLNo", "InternalID1", "EPC", "UniqueSerialNo", "DeviceID" , "CycleNo",
                "DateAssignedFCI", "DateAssignedMLS", "DateAssignedRS",
            ],
            where: whereClause,
            order: [["SLNo", "ASC"]],
            limit,
            offset,
        });

        const data = rows.map(row => {
            const plain = row.toJSON();
            return {
                ...plain,
                DateAssignedFCI: shiftIST(plain.DateAssignedFCI),
                DateAssignedMLS: shiftIST(plain.DateAssignedMLS),
                DateAssignedRS: shiftIST(plain.DateAssignedRS),
            };
        });

        return res.status(200).json({
            success: true, data,
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) }
        });
    } catch (error) {
        console.error("getTagsForEntityBox Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get Tags", error: error.message });
    }
};


const STAGE_CONFIG = {
    dept: { tagBoxField: "AssignedDeptStatus", tagsField: "DeptAssignedStatus" },
    ricemill: { tagBoxField: "AssignedRiceMillStatus", tagsField: "RMAssignedStatus" },
    fci: { tagBoxField: null, tagsField: "FCIAssignedStatus" },
    mls: { tagBoxField: null, tagsField: "MLSAssignedStatus" },
    rs: { tagBoxField: null, tagsField: "RSAssignedStatus" }, // Fair Price Shop / Ration Shop
};

export const getTagBoxSummary = async (req, res) => {
    try {
        const stage = String(req.query.stage || "dept").toLowerCase();
        const config = STAGE_CONFIG[stage];

        if (!config) {
            return res.status(400).json({
                message: `Unknown stage "${stage}". Expected one of: ${Object.keys(STAGE_CONFIG).join(", ")}`,
            });
        }

        const [
            totalTagBoxes,
            assignedTagBoxes,
            totalTagsCount,
            assignedTags,
            activeTags,
            inactiveTags,
            settingsRow,
        ] = await Promise.all([
            TagBox.count(),
            // Stages with a real per-box column (dept, ricemill) count TagBox rows
            // directly. Stages with no per-box column (fci, mls, rs) instead count
            // distinct TagBoxCodes that have at least one tag assigned at that
            // stage, derived from TagsDatasTable.
            config.tagBoxField
                ? TagBox.count({ where: { [config.tagBoxField]: "1" } })
                : TagsDatasTable.count({
                    distinct: true,
                    col: "TagBoxCode",
                    where: { [config.tagsField]: "1" },
                }),
            TagsDatasTable.count(),
            TagsDatasTable.count({ where: { [config.tagsField]: "1" } }),
            TagsDatasTable.count({ where: { Status: "1" } }),
            TagsDatasTable.count({ where: { Status: "0" } }),
            SettingsTable.findOne({ where: { Status: '1' } }),
        ]);

        res.json({
            stage,
            totalTagBoxes,
            assignedTagBoxes,
            totalTagsCount,
            assignedTags,
            activeTags,
            inactiveTags,
            tagBoxLimit: settingsRow?.MaxCount ?? 0,
        });
    } catch (error) {
        console.error("Error fetching Tag Box summary:", error);
        res.status(500).json({ message: error.message });
    }
};

// -----------------------------------------------------------------
// Route registration — add to tagsDatasRoutes.js:
//
//   import { getPaginatedTagsDatasForDept } from '../controllers/<yourFile>.js';
//   router.get('/getPaginatedDept', getPaginatedTagsDatasForDept);
// -----------------------------------------------------------------

export const getAllTags = async (req, res) => {
    try {
        const { ricemillID } = req.params;
        /*const tagsData = await TagsDatasTable.findAll({
            where: {
                FCIID: {
                    [Op.or]: [null, ""]
                },
                RiceMillID: ricemillID
            }
        });*/

        const tagsData = await TagsDatasTable.findAll();

        return res.json({
            success: true,
            data: tagsData
        });

    } catch (error) {

        console.error("getAllTags error:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


export const getAllTagsLocation = async (req, res) => {
    try {
        const { locationID, locationType } = req.params;

        let whereCondition = {};
        let attributes = [];

        if (locationType === "RM") {

            whereCondition = {
                RiceMillID: locationID
            };

            attributes = [
                "InternalID1", "DateAssignedRM", "UniqueSerialNo"
            ];

        } else if (locationType === "GD") {

            whereCondition = {
                FCIID: locationID
            };

            attributes = [
                "InternalID1", "DateAssignedFCI", "UniqueSerialNo"
            ];

        } else if (locationType === "MS") {

            whereCondition = {
                MSID: locationID
            };

            attributes = [
                "InternalID1", "DateAssignedMLS", "UniqueSerialNo"
            ];

        } else if (locationType === "FP") {

            /*whereCondition = {
                RationShopID: locationID
            };*/

            whereCondition = {
                RationShopID: (locationID === "209251481" || locationID === "000001")
                    ? "209251481"
                    : locationID
            };

            attributes = [
                "InternalID1", "DateAssignedRS", "UniqueSerialNo"
            ];

        } else {

            return res.status(400).json({
                success: false,
                message: "Invalid locationType. Use RM, GD, MS or FP."
            });
        }

        const tagsData = await TagsDatasTable.findAll({
            attributes,
            where: whereCondition
        });

        return res.json({
            success: true,
            data: tagsData
        });

    } catch (error) {

        console.error("getAllTagsLocation error:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


export const updateTagsLocation = async (req, res) => {
    const transaction = await sequelize.transaction();

    try {
        const { locationType, locationID } = req.params;

        const {
            loadType,
            tagIds,
            tagBoxID = null,
            fromPartyType,
            fromCode,
            toPartyType,
            toCode,
            season = null,
            cycleNo = null,
            cmr_transaction_id
        } = req.body;

        // =========================================================
        // VALIDATION
        // =========================================================

        if (!["RM", "GD", "MS", "FP"].includes(locationType)) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "Invalid locationType. Use RM, GD, MS or FP."
            });
        }

        if (!["LOAD", "UNLOAD"].includes(loadType)) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "loadType must be LOAD or UNLOAD."
            });
        }

        if (!locationID) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "locationID is required."
            });
        }

        if (!Array.isArray(tagIds) || tagIds.length === 0) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "tagIds must be a non-empty array."
            });
        }

        if (
            !fromPartyType ||
            !fromCode ||
            !toPartyType ||
            !toCode
        ) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message:
                    "fromPartyType, fromCode, toPartyType and toCode are required."
            });
        }

        // =========================================================
        // VALID MOVEMENT
        // =========================================================

        const validMovement = {
            RM: "GD",
            GD: "MS",
            MS: "FP"
        };

        if (
            validMovement[fromPartyType] !== toPartyType
        ) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message:
                    `Invalid movement ${fromPartyType} -> ${toPartyType}.`
            });
        }

        // =========================================================
        // CHECK LOCATION PARAMETER
        // =========================================================

        const expectedLocationID = {
            RM: fromCode,
            GD: toCode,
            MS: fromCode,
            FP: toCode
        };

        if (expectedLocationID[locationType] !== locationID) {
            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message:
                    `locationID does not match the ${locationType} code.`
            });
        }

        // =========================================================
        // UNIQUE TAG IDS
        // =========================================================

        const uniqueTagIds = [...new Set(tagIds)];

        // =========================================================
        // GET TAGS
        // =========================================================

        const tags = await TagsDatasTable.findAll({
            where: {
                InternalID1: uniqueTagIds
            },
            transaction
        });

        if (tags.length === 0) {
            await transaction.rollback();

            return res.status(404).json({
                success: false,
                message: "No tags found."
            });
        }

        const foundTagIds = new Set(
            tags.map(tag => tag.InternalID1)
        );

        const notFoundTags = uniqueTagIds.filter(
            id => !foundTagIds.has(id)
        );

        const now = new Date();

        let processedCount = 0;
        const skippedTags = [];

        // =========================================================
        // LOAD
        // =========================================================

        // =========================================================
        // LOAD
        // =========================================================

        if (loadType === "LOAD") {

            for (const tag of tags) {

                // -------------------------------------------------
                // Update TagsData
                // -------------------------------------------------

                let tagUpdate = {};

                if (fromPartyType === "RM") {

                    tagUpdate = {
                        RiceMillID: fromCode,
                        RMAssignedStatus: "1"
                    };

                } else if (fromPartyType === "GD") {

                    tagUpdate = {
                        FCIID: fromCode,
                        FCIAssignedStatus: "1"
                    };

                } else if (fromPartyType === "MS") {

                    tagUpdate = {
                        MSID: fromCode,
                        MLSAssignedStatus: "1"
                    };
                }

                await tag.update(
                    tagUpdate,
                    {
                        transaction
                    }
                );

                // -------------------------------------------------
                // CREATE NEW HISTORY RECORD
                // -------------------------------------------------

                await TagsAssignedHistory.create(
                    {
                        TagBoxID: tagBoxID,
                        LoadType: "LOAD",
                        FromPartyType: fromPartyType,
                        FromCode: fromCode,
                        ToPartyType: toPartyType,
                        ToCode: toCode,
                        InternalID1: tag.InternalID1,
                        LoadDateTime: Sequelize.literal(
                            "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                        ),
                        UnLoadDateTime: null,
                        Season: season,
                        CycleNo: cycleNo,
                        CycleCompletedDate: null,
                        cmr_transaction_id
                    },
                    {
                        transaction
                    }
                );

                processedCount++;
            }
        }


        // =========================================================
        // UNLOAD
        // =========================================================

        if (loadType === "UNLOAD") {

            for (const tag of tags) {

                // -------------------------------------------------
                // Update TagsData
                // -------------------------------------------------

                let tagUpdate = {};

                // -----------------------------------------------
                // RM -> GD
                // -----------------------------------------------

                if (
                    fromPartyType === "RM" &&
                    toPartyType === "GD"
                ) {

                    tagUpdate = {
                        RiceMillID: fromCode,
                        RMAssignedStatus: "0",

                        FCIID: toCode,
                        FCIAssignedStatus: "1"
                    };
                }

                // -----------------------------------------------
                // GD -> MS
                // -----------------------------------------------

                else if (
                    fromPartyType === "GD" &&
                    toPartyType === "MS"
                ) {

                    tagUpdate = {
                        FCIID: fromCode,
                        FCIAssignedStatus: "0",

                        MSID: toCode,
                        MLSAssignedStatus: "1"
                    };
                }

                // -----------------------------------------------
                // MS -> FP
                // -----------------------------------------------

                else if (
                    fromPartyType === "MS" &&
                    toPartyType === "FP"
                ) {

                    tagUpdate = {
                        MSID: fromCode,
                        MLSAssignedStatus: "0",

                        RationShopID: toCode,
                        RSAssignedStatus: "1"
                    };
                }

                await tag.update(
                    tagUpdate,
                    {
                        transaction
                    }
                );

                // -------------------------------------------------
                // CREATE NEW HISTORY RECORD
                // -------------------------------------------------

                await TagsAssignedHistory.create(
                    {
                        TagBoxID: tagBoxID,
                        LoadType: "UNLOAD",
                        FromPartyType: fromPartyType,
                        FromCode: fromCode,
                        ToPartyType: toPartyType,
                        ToCode: toCode,
                        InternalID1: tag.InternalID1,
                        LoadDateTime: null,
                        UnLoadDateTime: Sequelize.literal(
                            "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                        ),
                        Season: season,
                        CycleNo: cycleNo,
                        CycleCompletedDate: null,
                        cmr_transaction_id
                    },
                    {
                        transaction
                    }
                );

                processedCount++;
            }
        }

        // =========================================================
        // COMMIT
        // =========================================================

        await transaction.commit();

        return res.json({
            success: true,

            message:
                loadType === "LOAD"
                    ? "Tags loaded successfully."
                    : "Tags unloaded successfully.",

            loadType,

            movement: {
                fromPartyType,
                fromCode,
                toPartyType,
                toCode
            },

            requestedCount: uniqueTagIds.length,

            processedCount,

            notFoundCount: notFoundTags.length,

            notFoundTags,

            skippedCount: skippedTags.length,

            skippedTags
        });

    } catch (error) {

        await transaction.rollback();

        console.error(
            "updateTagsLocation error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const getTagsAssignedHistory = async (req, res) => {
    try {

        const history = await TagsAssignedHistory.findAll({
            order: [
                ["SlNo", "DESC"]
            ]
        });

        return res.status(200).json({
            success: true,
            count: history.length,
            data: history
        });

    } catch (error) {

        console.error(
            "getTagsAssignedHistory error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const getAllFromToPaginatedTags = async (req, res) => {
    const { fromUnique, toUnique } = req.params;
    try {
        const vehicleTable = await TagsDatasTable.findAll({
            where: {
                UniqueSerialNo: {
                    [Op.between]: [fromUnique, toUnique]
                }
            }
        });
        return res.json(vehicleTable);
    } catch (error) {
        console.error('getAllFromToPaginatedTags error:', error);
        return res.status(500).json({ message: error.message });
    }
};

export const getPaginatedTags = async (req, res) => {
    try {
        const { start = 0, length = 10, draw = 0, search = {}, HubID } = req.body;
        const searchValue = search.value.trim() || "";
        const offset = parseInt(start, 10);
        const limit = parseInt(length, 10);
        /** 🔹 Base condition (ACTIVE DISPATCH ONLY) */
        let whereClause = {
        };
        /** 🔹 Global search */
        if (searchValue) {
            whereClause = {
                Status: "1",
                [Op.or]: [
                    { RiceMillID: { [Op.like]: `%${searchValue}%` } },
                    { FCIID: { [Op.like]: `%${searchValue}%` } },
                    { MSID: { [Op.like]: `%${searchValue}%` } },
                    { RationShopID: { [Op.like]: `%${searchValue}%` } },
                    { UniqueSerialNo: { [Op.like]: `%${searchValue}%` } },
                    { InternalID1: { [Op.like]: `%${searchValue}%` } }
                ]
            };
        }

        /** 🔹 Total active records (no search) */
        const recordsTotal = await TagsDatasTable.count({
            where: whereClause
        });
        /** 🔹 Paginated + ordered data */
        const { count: recordsFiltered, rows } =
            await TagsDatasTable.findAndCountAll({
                include: [
                    {
                        model: RiceMill,
                        as: "rice1",
                        attributes: ["pcc_name"]
                    }
                ],
                where: whereClause,
                offset,
                raw: true,
                limit,
                order: [
                    //1️⃣ Today's dispatch first
                    [
                        Sequelize.literal(`
                       CASE 
                           WHEN DATE(DateAssigned) = CURDATE() THEN 0 
                           ELSE 1 
                       END
                    `),
                        'ASC'
                    ],
                    //2️⃣ Latest dispatch on top
                    ['Slno', 'DESC']
                ]
            });
        /** 🔹 DataTables response */
        return res.json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered: searchValue ? recordsFiltered : recordsTotal,
            data: rows
        });
    } catch (error) {
        console.error("getPaginatedTags error:", error);
        return res.status(500).json({
            message: "Internal Server Error"
        });
    }
};

export const checkQRCode = async (req, res) => {
    try {
        const tagsTable = await TagsDatasTable.findOne({
            where: { UniqueSerialNo: req.body.UniqueSerialNo }
        });
        if (tagsTable === null) {
            const Dt = { "Res": "No" };
            res.json(Dt);
        } else {
            const Dt = { "Res": "Yes", data: tagsTable };
            res.json(Dt);
        }
    } catch (error) {
        res.json({ message: error.message });
    }
};


export const checkRFIDCode = async (req, res) => {
    try {
        const tagsTable = await TagsDatasTable.findOne({
            where: {
                [Op.or]: [
                    { InternalID1: req.body.InternalID },
                    { InternalID2: req.body.InternalID }
                ]
            }
        });

        if (!tagsTable) {
            const Dt = { "Res": "No" };
            return res.json(Dt);
        }

        const Dt = { "Res": "Yes", data: tagsTable };
        return res.json(Dt);

    } catch (error) {
        return res.json({
            status: "Error",
            message: error.message
        });
    }
};

export const createTagsRM = async (req, res) => {

    try {

        await TagsDatasTable.create(req.body);
        console.log(req.body)
        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};



export const createTags1 = async (req, res) => {
    try {

        // ============================================
        // FIND LATEST TAG BOX
        // Format: B + XXXX
        // Example: B0001
        // ============================================

        const lastTag = await TagsDatasTable.findOne({
            where: {
                TagBoxCode: {
                    [Op.like]: "B%"
                }
            },
            order: [["SLNo", "DESC"]]
        });

        // First TagBoxCode
        let tagBoxCode = "B0001";

        // ============================================
        // IF RECORD EXISTS
        // ============================================

        if (lastTag) {

            const currentBoxCode = lastTag.TagBoxCode;

            // Count records for current box
            const internal1Count = await TagsDatasTable.count({
                where: {
                    TagBoxCode: currentBoxCode,
                    InternalID1: 1,
                    Status: 1
                }
            });

            console.log("Current TagBoxCode:", currentBoxCode);
            console.log("InternalID1 Count:", internal1Count);

            // ========================================
            // 580 COMPLETED -> NEXT BOX
            // ========================================

            if (internal1Count >= 580) {

                // Get XXXX portion
                const boxNumber = parseInt(
                    currentBoxCode.substring(1),
                    10
                );

                const nextBoxNumber = boxNumber + 1;

                tagBoxCode =
                    `B${String(nextBoxNumber).padStart(4, "0")}`;

            } else {

                // Continue same box
                tagBoxCode = currentBoxCode;
            }
        }

        // ============================================
        // CREATE RECORD
        // ============================================

        const data = {
            ...req.body,
            TagBoxCode: tagBoxCode,
            CreatedDate: Sequelize.literal(
                "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
            ),
            Status: 1
        };

        await TagsDatasTable.create(data);

        console.log("Created:", data);

        res.json({
            message: "Created",
            TagBoxCode: tagBoxCode
        });

    } catch (error) {

        console.error("createTagsRM error:", error);

        res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};


export const createTags2 = async (req, res) => {
    try {

        // ============================================
        // CURRENT YEAR + MONTH
        // Format: B + YY + MM
        // Example: September 2026 => B2609
        // ============================================

        const now = new Date();

        const year = String(now.getFullYear()).slice(-2);
        const month = String(now.getMonth() + 1).padStart(2, "0");

        const prefix = `B${year}${month}`;

        // ============================================
        // FIND LATEST TAG BOX FOR CURRENT MONTH
        // ============================================

        const lastTag = await TagsDatasTable.findOne({
            where: {
                TagBoxCode: {
                    [Op.like]: `${prefix}%`
                }
            },
            order: [["SLNo", "DESC"]]
        });

        let tagBoxCode = `${prefix}0001`;

        // ============================================
        // IF RECORD EXISTS
        // ============================================

        if (lastTag) {

            const currentBoxCode = lastTag.TagBoxCode;

            // Count Internal1 = 1 for current box
            const internal1Count = await TagsDatasTable.count({
                where: {
                    TagBoxCode: currentBoxCode,
                    Status: 1
                }
            });

            console.log("Current TagBoxCode:", currentBoxCode);
            console.log("Internal1 Count:", internal1Count);

            // ========================================
            // 580 COMPLETED -> CREATE NEXT BOX
            // ========================================

            if (internal1Count >= 2) {

                const boxNumber = parseInt(
                    currentBoxCode.substring(5),
                    10
                );

                const nextBoxNumber = boxNumber + 1;

                tagBoxCode =
                    `${prefix}${String(nextBoxNumber).padStart(4, "0")}`;

            } else {

                // Continue using same box
                tagBoxCode = currentBoxCode;
            }
        }

        // ============================================
        // CREATE RECORD
        // ============================================

        const data = {
            ...req.body,
            TagBoxCode: tagBoxCode,
            Status: '1'
        };

        await TagsDatasTable.create(data);

        console.log("Created:", data);

        res.json({
            message: "Created",
            TagBoxCode: tagBoxCode
        });

    } catch (error) {

        console.error("createTagsRM error:", error);

        res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};

export const createTags = async (req, res) => {

    const transaction =
        await TagsDatasTable.sequelize.transaction();

    try {

        // =========================================================
        // GET AUTO / CUSTOM MODE
        // =========================================================

        const isAuto = req.body.Auto;


        // =========================================================
        // GET TAG BOX CODE FROM ANDROID
        // =========================================================

        let requestedTagBoxCode =
            req.body.TagBoxCode
                ? String(req.body.TagBoxCode).trim()
                : "";


        console.log("Auto Mode:", isAuto);

        console.log("Requested TagBoxCode:", requestedTagBoxCode);


        // =========================================================
        // AUTO MODE
        // =========================================================

        if (isAuto) {

            // =====================================================
            // CURRENT YEAR + MONTH
            // Format: B + YY + MM
            // Example: September 2026 => B2609
            // =====================================================

            const now = new Date();

            const year = String(now.getFullYear()).slice(-2);

            const month = String(now.getMonth() + 1).padStart(2, "0");

            const prefix = `B${year}${month}`;


            console.log("Auto Prefix:", prefix);


            // =====================================================
            // GET MAX TAG COUNT SETTING
            // =====================================================

            const maxTagCountSettings =
                await SettingsTable.findOne({

                    where: {
                        Status: 1
                    },

                    transaction
                });


            if (!maxTagCountSettings) {

                throw new Error("Active MaxCount setting not found");
            }


            const maxCount =
                Number(maxTagCountSettings.MaxCount);


            console.log("Max Tags Count:", maxCount);


            // =====================================================
            // FIND LATEST TAG FOR CURRENT MONTH
            // =====================================================

            const lastTag =
                await TagsDatasTable.findOne({

                    where: {
                        TagBoxCode: {
                            [Op.like]: `${prefix}%`
                        }
                    },

                    order: [
                        ["SLNo", "DESC"]
                    ],

                    transaction
                });


            // =====================================================
            // DEFAULT FIRST BOX
            // =====================================================

            let tagBoxCode = `${prefix}0001`;

            let isNewBox = false;


            // =====================================================
            // NO TAGS FOR CURRENT MONTH
            // =====================================================

            if (!lastTag) {

                isNewBox = true;

                console.log("Auto: First box for month:", tagBoxCode);

            } else {

                // =================================================
                // GET CURRENT BOX CODE
                // =================================================

                const currentBoxCode = lastTag.TagBoxCode;


                // =================================================
                // GET CURRENT TAG BOX
                // =================================================

                const currentTagBox =
                    await TagBox.findOne({

                        where: {
                            TagBoxCode: currentBoxCode
                        },

                        transaction
                    });


                if (!currentTagBox) {

                    throw new Error(
                        `TagBox not found: ${currentBoxCode}`
                    );
                }


                const currentCount = Number(currentTagBox.TagsCount);


                console.log("Current Auto Box:", currentBoxCode);

                console.log("Current Tags Count:", currentCount);


                // =================================================
                // CURRENT BOX FULL
                // =================================================

                if (currentCount >= maxCount) {

                    const boxNumber = parseInt(currentBoxCode.substring(5), 10);


                    const nextBoxNumber = boxNumber + 1;


                    tagBoxCode = `${prefix}${String(nextBoxNumber).padStart(4, "0")}`;


                    isNewBox = true;


                    console.log("Current box full.");

                    console.log("Creating next box:", tagBoxCode);

                } else {

                    // =============================================
                    // CONTINUE CURRENT BOX
                    // =============================================

                    tagBoxCode = currentBoxCode;


                    console.log("Continue Auto Box:", tagBoxCode);
                }
            }


            // =====================================================
            // CREATE NEW TAG BOX
            // =====================================================

            if (isNewBox) {

                await TagBox.create(
                    {
                        TagBoxCode:
                            tagBoxCode,

                        TagsCount:
                            0,

                        TagBoxedDate:
                            Sequelize.literal(
                                "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                            ),

                        AssignedRiceMillStatus:
                            "0",

                        AssignedDeptStatus:
                            "0"
                    },
                    {
                        transaction
                    }
                );


                console.log("New Auto TagBox Created:", tagBoxCode);
            }


            // =====================================================
            // FINAL TAG BOX CODE
            // =====================================================

            requestedTagBoxCode =
                tagBoxCode;
        }


        // =========================================================
        // CUSTOM MODE
        // =========================================================

        else {

            // =====================================================
            // TAG BOX CODE IS REQUIRED
            // =====================================================

            if (
                !requestedTagBoxCode ||
                requestedTagBoxCode.trim() === ""
            ) {

                throw new Error(
                    "TagBoxCode is required for Custom Boxing"
                );
            }


            // =====================================================
            // CHECK TAG BOX EXISTS
            // =====================================================

            const selectedTagBox =
                await TagBox.findOne({

                    where: {
                        TagBoxCode:
                            requestedTagBoxCode
                    },

                    transaction
                });


            if (!selectedTagBox) {

                throw new Error(
                    `TagBox not found: ${requestedTagBoxCode}`
                );
            }


            console.log(
                "Custom TagBox Selected:",
                requestedTagBoxCode
            );


            console.log(
                "Custom Current Tags Count:",
                Number(selectedTagBox.TagsCount)
            );


            // =====================================================
            // GET MAX COUNT
            // =====================================================

            const maxTagCountSettings =
                await SettingsTable.findOne({

                    where: {
                        Status: 1
                    },

                    transaction
                });


            if (!maxTagCountSettings) {

                throw new Error(
                    "Active MaxCount setting not found"
                );
            }


            const maxCount =
                Number(maxTagCountSettings.MaxCount);


            // =====================================================
            // PREVENT ADDING TAG TO FULL CUSTOM BOX
            // =====================================================

            if (
                Number(selectedTagBox.TagsCount)
                >= maxCount
            ) {

                throw new Error(
                    `TagBox ${requestedTagBoxCode} is full`
                );
            }
        }


        // =========================================================
        // CREATE TAG RECORD
        // =========================================================

        const data = {
            ...req.body,

            TagBoxCode:
                requestedTagBoxCode,

            CreatedDate:
                Sequelize.literal(
                    "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                ),

            Status:
                "1"
        };


        // =========================================================
        // CREATE TAG
        // =========================================================

        await TagsDatasTable.create(
            data,
            {
                transaction
            }
        );


        // =========================================================
        // UPDATE TAG BOX COUNT
        // =========================================================

        await TagBox.increment(
            {
                TagsCount: 1
            },
            {
                where: {
                    TagBoxCode:
                        requestedTagBoxCode
                },

                transaction
            }
        );


        // =========================================================
        // GET UPDATED TAG BOX
        // =========================================================

        const updatedTagBox =
            await TagBox.findOne({

                where: {
                    TagBoxCode:
                        requestedTagBoxCode
                },

                transaction
            });


        if (!updatedTagBox) {

            throw new Error(
                `TagBox not found after update: ${requestedTagBoxCode}`
            );
        }


        const updatedTagsCount =
            Number(updatedTagBox.TagsCount);


        console.log(
            "Final TagBoxCode:",
            requestedTagBoxCode
        );

        console.log(
            "Updated Tags Count:",
            updatedTagsCount
        );


        // =========================================================
        // COMMIT TRANSACTION
        // =========================================================

        await transaction.commit();


        console.log(
            "Created Tag:",
            data
        );


        // =========================================================
        // RESPONSE
        // =========================================================

        res.json({

            message:
                "Created",

            TagBoxCode:
                requestedTagBoxCode,

            TagsCount:
                updatedTagsCount,

            Auto:
                isAuto
        });


    } catch (error) {

        // =========================================================
        // ROLLBACK
        // =========================================================

        await transaction.rollback();


        console.error(
            "createTags error:",
            error
        );


        res.status(500).json({

            message:
                "Internal server error",

            error:
                error.message
        });
    }
};

export const createTagsAuto = async (req, res) => {

    const transaction = await TagsDatasTable.sequelize.transaction();

    try {

        // ============================================
        // CURRENT YEAR + MONTH
        // Format: B + YY + MM
        // Example: September 2026 => B2609
        // ============================================

        const now = new Date();

        const year = String(now.getFullYear()).slice(-2);
        const month = String(now.getMonth() + 1).padStart(2, "0");

        const prefix = `B${year}${month}`;


        // ============================================
        // FIND LATEST TAG BOX
        // ============================================

        const lastTag = await TagsDatasTable.findOne({

            where: {
                TagBoxCode: {
                    [Op.like]: `${prefix}%`
                }
            },

            order: [["SLNo", "DESC"]],

            transaction
        });


        let tagBoxCode = `${prefix}0001`;
        let isNewBox = false;


        // ============================================
        // CHECK EXISTING BOX
        // ============================================

        if (lastTag) {

            const currentBoxCode = lastTag.TagBoxCode;

            // ========================================
            // GET CURRENT TAG BOX
            // ========================================

            const currentTagBox = await TagBox.findOne({

                where: {
                    TagBoxCode: currentBoxCode
                },

                transaction
            });


            if (!currentTagBox) {

                throw new Error(
                    `TagBox not found: ${currentBoxCode}`
                );
            }


            // ========================================
            // GET MAX TAG COUNT SETTING
            // ========================================

            const maxTagCountSettings =
                await SettingsTable.findOne({

                    where: {
                        Status: 1
                    },

                    transaction
                });


            if (!maxTagCountSettings) {

                throw new Error(
                    "Active MaxCount setting not found"
                );
            }


            const maxCount =
                Number(maxTagCountSettings.MaxCount);

            const currentCount =
                Number(currentTagBox.TagsCount);


            console.log(
                "Max Tags Count:",
                maxCount
            );

            console.log(
                "Current TagBoxCode:",
                currentBoxCode
            );

            console.log(
                "Current Tags Count:",
                currentCount
            );


            // ========================================
            // CURRENT BOX FULL
            // CREATE NEW BOX
            // ========================================

            if (currentCount >= maxCount) {

                const boxNumber = parseInt(
                    currentBoxCode.substring(5),
                    10
                );

                const nextBoxNumber = boxNumber + 1;

                tagBoxCode =
                    `${prefix}${String(nextBoxNumber).padStart(4, "0")}`;

                isNewBox = true;


                console.log(
                    "Current box full."
                );

                console.log(
                    "New TagBoxCode:",
                    tagBoxCode
                );

            } else {

                // ====================================
                // CONTINUE CURRENT BOX
                // ====================================

                tagBoxCode = currentBoxCode;

                console.log(
                    "Continue Current TagBox:",
                    tagBoxCode
                );
            }


        } else {

            // ========================================
            // FIRST BOX FOR THIS MONTH
            // ========================================

            isNewBox = true;

            console.log(
                "First TagBox for month:",
                tagBoxCode
            );
        }


        // ============================================
        // CREATE TAGBOX RECORD IF NEW BOX
        // ============================================

        if (isNewBox) {

            await TagBox.create(
                {
                    TagBoxCode: tagBoxCode,
                    TagsCount: 0,

                    TagBoxedDate: Sequelize.literal(
                        "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                    ),

                    AssignedRiceMillStatus: "0",
                    AssignedDeptStatus: "0"
                },
                {
                    transaction
                }
            );


            console.log(
                "New TagBox Created:",
                tagBoxCode
            );
        }


        // ============================================
        // CREATE TAG RECORD
        // ============================================

        const data = {
            ...req.body,

            TagBoxCode: tagBoxCode,

            CreatedDate: Sequelize.literal(
                "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
            ),

            Status: "1"
        };


        await TagsDatasTable.create(
            data,
            {
                transaction
            }
        );


        // ============================================
        // UPDATE TAGBOX COUNT
        // ============================================

        await TagBox.increment(
            {
                TagsCount: 1
            },
            {
                where: {
                    TagBoxCode: tagBoxCode
                },

                transaction
            }
        );


        // ============================================
        // GET UPDATED TAGBOX
        // ============================================

        const updatedTagBox =
            await TagBox.findOne({

                where: {
                    TagBoxCode: tagBoxCode
                },

                transaction
            });


        const updatedTagsCount =
            Number(updatedTagBox.TagsCount);


        console.log(
            "Updated TagBoxCode:",
            tagBoxCode
        );

        console.log(
            "Updated Tags Count:",
            updatedTagsCount
        );


        // ============================================
        // COMMIT
        // ============================================

        await transaction.commit();


        console.log(
            "Created:",
            data
        );


        // ============================================
        // RESPONSE
        // ============================================

        res.json({
            message: "Created",
            TagBoxCode: tagBoxCode,
            TagsCount: updatedTagsCount
        });


    } catch (error) {

        // ============================================
        // ROLLBACK
        // ============================================

        await transaction.rollback();


        console.error(
            "createTags error:",
            error
        );


        res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};



export const createTagsFCI = async (req, res) => {

    try {

        await TagsDatasTable.update(
            { FCIID: req.body.FCIID, DateAssignedFCI: req.body.DateAssignedFCI, RMFCIUan: req.body.RMFCIUan }, // values to update
            { where: { UniqueSerialNo: req.body.UniqueSerialNo } } // condition
        );


        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

export const getRFIDList = async (req, res) => {

    try {

        const { RMFCIUan } = req.body;

        if (!RMFCIUan) {

            return res.status(400).json({
                success: false,
                message: "RMFCIUan is required"
            });
        }

        const rfidRecords = await TagsDatasTable.findAll({
            where: {
                RMFCIUan: RMFCIUan
            },
            attributes: ["InternalID"]
        });

        const rfidList = rfidRecords.map(
            item => item.InternalID
        );

        return res.status(200).json({
            success: true,
            count: rfidList.length,
            data: rfidList
        });

    } catch (error) {

        console.error("getRFIDList Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


export const getPaginatedRiceMillTagsRMID = async (req, res) => {
    try {
        const tagsData = await TagsDatasTable.findAll({
            where: {
                RiceMillID: req.params.riceMillID,
                [Op.or]: [
                    { FCIID: null },
                    { FCIID: "" }
                ]
            }
        });

        return res.json(tagsData);
    } catch (error) {
        console.error("getPaginatedRiceMillTags error:", error);
        return res.status(500).json({ message: error.message });
    }
};

//new code
export const getPaginatedRiceMillTags = async (req, res) => {
    try {
        const { start = 0, length = 10, draw = 0, search = {}, RiceMillID } = req.body;
        const searchValue = search.value.trim() || "";
        const offset = parseInt(start, 10);
        const limit = parseInt(length, 10);
        /** 🔹 Base condition (ACTIVE DISPATCH ONLY) */
        let whereClause = {
            //RiceMillID: RiceMillID
        };
        /** 🔹 Global search */
        if (searchValue) {
            whereClause = {
                Status: "1",
                [Op.or]: [
                    { RiceMillID: { [Op.like]: `%${searchValue}%` } },
                    { FCIID: { [Op.like]: `%${searchValue}%` } },
                    { MSID: { [Op.like]: `%${searchValue}%` } },
                    { RationShopID: { [Op.like]: `%${searchValue}%` } },
                    { ExternalID: { [Op.like]: `%${searchValue}%` } },
                    { InternalID: { [Op.like]: `%${searchValue}%` } }
                ]
            };
        }

        /** 🔹 Total active records (no search) */
        const recordsTotal = await TagsDatasTable.count({
            where: whereClause
        });
        /** 🔹 Paginated + ordered data */
        const { count: recordsFiltered, rows } =
            await TagsDatasTable.findAndCountAll({

                where: whereClause,
                offset,
                limit,
                order: [
                    // 1️⃣ Today's dispatch first
                    [
                        Sequelize.literal(`
                            CASE 
                                WHEN DATE(DateAssigned) = CURDATE() THEN 0 
                                ELSE 1 
                            END
                        `),
                        'ASC'
                    ],
                    // 2️⃣ Latest dispatch on top
                    ['DateAssigned', 'DESC']
                ]
            });
        /** 🔹 DataTables response */
        return res.json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered: searchValue ? recordsFiltered : recordsTotal,
            data: rows
        });
    } catch (error) {
        console.error("getPaginatedRiceMillTags error:", error);
        return res.status(500).json({
            message: "Internal Server Error"
        });
    }
};


export const createTagsRMFCI = async (req, res) => {

    try {

        await TagsDatasTable.update(
            { FCIID: req.body.ClientID, DateAssignedFCI: req.body.DateAssignedFCI }, // values to update
            { where: { ExternalID: req.body.ExternalID } } // condition
        );


        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};



export const getPaginatedFCITags1 = async (req, res) => {
    try {
        const vehicleTable = await TagsDatasTable.findAll({
            where: {
                FCIID: req.params.fci,
            }
        });
        return res.json(vehicleTable);
    } catch (error) {
        console.error('getPaginatedRiceMillTags error:', error);
        return res.status(500).json({ message: error.message });
    }
};

export const getPaginatedFCITags = async (req, res) => {
    try {
        const { start = 0, length = 10, draw = 0, search = {}, FCIID } = req.body;
        const searchValue = search.value.trim() || "";
        const offset = parseInt(start, 10);
        const limit = parseInt(length, 10);
        /** 🔹 Base condition (ACTIVE DISPATCH ONLY) */
        let whereClause = {
            FCIID: FCIID
        };
        /** 🔹 Global search */
        if (searchValue) {
            whereClause = {
                Status: "1",
                [Op.or]: [
                    { RiceMillID: { [Op.like]: `%${searchValue}%` } },
                    { FCIID: { [Op.like]: `%${searchValue}%` } },
                    { MSID: { [Op.like]: `%${searchValue}%` } },
                    { RationShopID: { [Op.like]: `%${searchValue}%` } },
                    { ExternalID: { [Op.like]: `%${searchValue}%` } },
                    { InternalID: { [Op.like]: `%${searchValue}%` } }
                ]
            };
        }

        /** 🔹 Total active records (no search) */
        const recordsTotal = await TagsDatasTable.count({
            where: whereClause
        });
        /** 🔹 Paginated + ordered data */
        const { count: recordsFiltered, rows } =
            await TagsDatasTable.findAndCountAll({
                where: whereClause,
                offset,
                limit,
                order: [
                    // 1️⃣ Today's dispatch first
                    [
                        Sequelize.literal(`
                            CASE 
                                WHEN DATE(DateAssignedFCI) = CURDATE() THEN 0 
                                ELSE 1 
                            END
                        `),
                        'ASC'
                    ],
                    // 2️⃣ Latest dispatch on top
                    ['DateAssignedFCI', 'DESC']
                ]
            });
        /** 🔹 DataTables response */
        return res.json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered: searchValue ? recordsFiltered : recordsTotal,
            data: rows
        });
    } catch (error) {
        console.error("getPaginatedFCITags error:", error);
        return res.status(500).json({
            message: "Internal Server Error"
        });
    }
};


export const createTagsFCIMLS = async (req, res) => {

    try {

        await TagsDatasTable.update(
            { MSID: req.body.ClientID, DateAssignedMLS: req.body.DateAssignedMLS }, // values to update
            { where: { ExternalID: req.body.ExternalID } } // condition
        );


        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};


export const getPaginatedMLSTags = async (req, res) => {
    try {
        const vehicleTable = await TagsDatasTable.findAll({
            where: {
                MSID: req.params.mlsID,
            }
        });
        return res.json(vehicleTable);
    } catch (error) {
        console.error('getPaginatedRiceMillTags error:', error);
        return res.status(500).json({ message: error.message });
    }
};


export const createTagsMLSRS = async (req, res) => {

    try {

        await TagsDatasTable.update(
            { RationShopID: req.body.ClientID, DateAssignedRS: req.body.DateAssignedRS }, // values to update
            { where: { ExternalID: req.body.ExternalID } } // condition
        );


        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};


export const getPaginatedRSTags1 = async (req, res) => {
    try {
        const vehicleTable = await TagsDatasTable.findAll({
            where: {
                RationShopID: req.params.rationShopID,
            }
        });
        return res.json(vehicleTable);
    } catch (error) {
        console.error('getPaginatedRiceMillTags error:', error);
        return res.status(500).json({ message: error.message });
    }
};

export const getPaginatedRSTags = async (req, res) => {
    try {

        const rows = await TagsDatasTable.findAll({
            where: {
                RationShopID: req.params.rationShopID,
            },
            order: [
                ['SLNo', 'DESC']
            ]
        });

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const data = rows.map((row) => {
            const plain = row.toJSON();

            return {
                ...plain,

                DateAssignedRS: plain.DateAssignedRS
                    ? new Date(
                        new Date(plain.DateAssignedRS).getTime() - IST_OFFSET_MS
                    )
                    : plain.DateAssignedRS,
            };
        });

        return res.json(rows);

    } catch (error) {
        console.error('getPaginatedRSTags error:', error);

        return res.status(500).json({
            message: error.message
        });
    }
};


export const closeRFIDTags = async (req, res) => {
    try {

        const {
            TOTAL_TAGS,
            MLSPointID,
            TAGS,
            Latitude,
            Longitude
        } = req.body;

        if (!Array.isArray(TAGS)) {
            return res.status(400).json({
                success: false,
                message: "TAGS must be an array"
            });
        }

        if (TAGS.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No RFID tags received"
            });
        }


        // ============================================
        // TAG ARRAYS
        // ============================================

        const inProcessTags = [];
        let updatedTags = [];
        let tagHistoryData = [];
        let updatedTagsWithSerialNo = [];
        const notUpdatedTags = [];


        // ============================================
        // CHECK RFID TAGS
        // ============================================

        for (const rfid of TAGS) {

            const tagData = await TagsDatasTable.findOne({
                where: {
                    InternalID1: rfid
                }
            });


            // ========================================
            // RFID NOT FOUND
            // ========================================

            if (!tagData) {

                notUpdatedTags.push({
                    RFID: rfid,
                    reason: "RFID not found"
                });

                continue;
            }


            // ========================================
            // CHECK EMPTY VALUES
            // ========================================

            const riceMillEmpty =
                tagData.RiceMillID === null ||
                tagData.RiceMillID === undefined ||
                tagData.RiceMillID === "";

            const fciEmpty =
                tagData.FCIID === null ||
                tagData.FCIID === undefined ||
                tagData.FCIID === "";

            const msEmpty =
                tagData.MSID === null ||
                tagData.MSID === undefined ||
                tagData.MSID === "";

            const rationShopEmpty =
                tagData.RationShopID === null ||
                tagData.RationShopID === undefined ||
                tagData.RationShopID === "";


            const allEmpty =
                riceMillEmpty &&
                fciEmpty &&
                msEmpty &&
                rationShopEmpty;

            const allExists =
                !riceMillEmpty &&
                !fciEmpty &&
                !msEmpty &&
                !rationShopEmpty;


            // ========================================
            // ALREADY CLOSED
            // ========================================

            if (allEmpty) {

                notUpdatedTags.push({
                    RFID: rfid,
                    reason: "already ClosedCycle"
                });

                continue;
            }


            // ========================================
            // CANNOT CLOSE
            // ========================================

            if (!allExists) {

                notUpdatedTags.push({
                    RFID: rfid,
                    reason: "cannot CloseCycle",
                    RiceMillID: tagData.RiceMillID,
                    FCIID: tagData.FCIID,
                    MSID: tagData.MSID,
                    RationShopID: tagData.RationShopID
                });

                continue;
            }


            // ========================================
            // VALID TAG
            // PUT INTO PROCESS
            // ========================================

            inProcessTags.push(rfid);
        }


        // ============================================
        // NO VALID TAGS
        // ============================================

        if (inProcessTags.length === 0) {

            return res.status(200).json({

                success: false,

                message: "No tags available for CycleClose",

                totalReceivedTags: TAGS.length,

                inProcessTags: [],

                inProcessTagsCount: 0,

                updatedTags: [],

                updatedTagsCount: 0,

                updatedTagsWithSerialNo: [],

                updatedTagsWithSerialNoCount: 0,

                notUpdatedTags: notUpdatedTags,

                notUpdatedTagsCount: notUpdatedTags.length,

                cycleCloseCreated: false,

                CycleCloseID: null,

                cycleClose: null
            });
        }

        // ============================================
        // GENERATE CYCLE CLOSE ID
        // ============================================

        const now = new Date();

        const yy = String(now.getFullYear()).slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, "0");

        const prefix = `CC${yy}${mm}`;


        const lastCycle = await CycleClose.findOne({
            where: {
                CycleCloseID: {
                    [Op.like]: `${prefix}%`
                }
            },
            order: [["CycleCloseID", "DESC"]]
        });


        let sequence = 1;

        if (lastCycle) {

            const lastSequence = parseInt(
                lastCycle.CycleCloseID.slice(-5),
                10
            );

            sequence = lastSequence + 1;
        }


        const CycleCloseID =
            `${prefix}${String(sequence).padStart(5, "0")}`;


        // ============================================
        // UPDATE TAGS
        // ============================================

        if (inProcessTags.length > 0) {

            tagHistoryData = await TagsDatasTable.findAll({
                attributes: [
                    "InternalID1",
                    "TagBoxCode",
                    "UniqueSerialNo",
                    "CycleNo"
                ],
                where: {
                    InternalID1: {
                        [Op.in]: inProcessTags
                    }
                },
                raw: true
            });
        }


        // ============================================
        // BULK UPDATE TAGS
        // ============================================

        if (inProcessTags.length > 0) {

            const [updatedCount] = await TagsDatasTable.update(
                {
                    CycleNo: Sequelize.literal(
                        "COALESCE(CycleNo, 0) + 1"
                    ),

                    RiceMillID: null,
                    RMFCIUan: null,
                    FCIID: null,
                    FCIMSUan: null,
                    MSID: null,
                    RationShopID: null,
                    TagBoxCode: null,

                    DateAssigned: null,
                    DateAssignedFCI: null,
                    DateAssignedMLS: null,
                    DateAssignedRS: null
                },
                {
                    where: {
                        InternalID1: {
                            [Op.in]: inProcessTags
                        }
                    }
                }
            );

            // ========================================
            // UPDATED TAGS
            // ========================================

            updatedTags = [...inProcessTags];

            updatedTagsWithSerialNo = tagHistoryData.map(tag => ({
                InternalID1: tag.InternalID1,
                UniqueSerialNo: tag.UniqueSerialNo
            }));

            // ========================================
            // SAVE TAG HISTORY
            // ========================================

            if (updatedCount > 0) {

                const historyData = tagHistoryData.map(tag => ({
                    LastTagBoxCode: tag.TagBoxCode,
                    UniqueSerialNo: tag.UniqueSerialNo,
                    InternalID1: tag.InternalID1,
                    LastCycleNo: tag.CycleNo,

                    CloseDate: Sequelize.literal(
                        "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                    ),

                    CycleCloseID: CycleCloseID
                }));

                if (historyData.length > 0) {

                    await CycleCloseTagsHistory.bulkCreate(
                        historyData
                    );
                }
            }
        }

        // ============================================
        // ACTUAL UPDATED COUNT
        // ============================================

        const updatedTagsCount = updatedTags.length;


        // ============================================
        // CREATE CYCLE CLOSE
        // ONLY WHEN MORE THAN 1 TAG UPDATED
        // ============================================

        let cycleClose = null;

        if (updatedTagsCount > 1) {

            cycleClose = await CycleClose.create({

                CycleCloseID: CycleCloseID,

                TagsCount: updatedTagsCount,

                RestorePointID: MLSPointID,

                Latitude,
                Longitude,

                CycleCloseDate: Sequelize.literal(
                    "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                ),

                AddedBy: ""
            });
        }


        // ============================================
        // RESPONSE
        // ============================================

        return res.status(200).json({

            success: true,

            message:
                updatedTagsCount > 1
                    ? "Cycle closed successfully"
                    : "Tags processed, but CycleClose was not created because updated tag count is less than 2",

            CycleCloseID:
                updatedTagsCount > 1
                    ? CycleCloseID
                    : null,

            totalReceivedTags: TAGS.length,

            // Tags which passed validation
            inProcessTags: inProcessTags,

            inProcessTagsCount: inProcessTags.length,

            // Successfully updated RFID tags
            updatedTags: updatedTags,

            updatedTagsCount: updatedTagsCount,

            // Successfully updated tags with UniqueSerialNo
            updatedTagsWithSerialNo: updatedTagsWithSerialNo,

            updatedTagsWithSerialNoCount:
                updatedTagsWithSerialNo.length,

            // Not found / already closed / cannot close / failed
            notUpdatedTags: notUpdatedTags,

            notUpdatedTagsCount: notUpdatedTags.length,

            cycleCloseCreated:
                updatedTagsCount > 1,

            cycleClose: cycleClose
        });


    } catch (error) {

        console.error(
            "closeRFIDTags error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


export const validateRFIDs = async (req, res) => {

    try {

        console.log("invoked");

        const { InternalID1 } = req.body;

        if (!Array.isArray(InternalID1) ||
            InternalID1.length === 0) {

            return res.status(400).json({
                success: false,
                message: "InternalID1 list is required"
            });
        }

        if (InternalID1.length > 3000) {

            return res.status(400).json({
                success: false,
                message: "Maximum 3000 RFID allowed"
            });
        }


        /*
         * Remove empty values and duplicates
         */

        const rfidList = [
            ...new Set(
                InternalID1
                    .map(value =>
                        String(value)
                            .trim()
                            .toUpperCase()
                    )
                    .filter(value =>
                        value.length > 0
                    )
            )
        ];


        /*
         * Get matching records from database
         */

        const result =
            await TagsDatasTable.findAll({

                where: {
                    InternalID1: {
                        [Op.in]: rfidList
                    }
                },

                attributes: [
                    "UniqueSerialNo",
                    "InternalID1"
                ]

            });


        /*
         * ---------------------------------------------------------
         * CREATE SET OF DATABASE RFID
         * ---------------------------------------------------------
         */

        const databaseRFIDs =
            new Set(
                result.map(row =>
                    String(row.InternalID1)
                        .trim()
                        .toUpperCase()
                )
            );


        /*
         * ---------------------------------------------------------
         * VALIDATED
         * ---------------------------------------------------------
         */

        const validated =
            result.map(row => ({
                UniqueSerialNo:
                    row.UniqueSerialNo,

                InternalID1:
                    row.InternalID1
            }));


        /*
         * ---------------------------------------------------------
         * INVALID
         * ---------------------------------------------------------
         */

        const invalid =
            rfidList
                .filter(rfid =>
                    !databaseRFIDs.has(rfid)
                )
                .map(rfid => ({
                    InternalID1: rfid
                }));


        /*
         * ---------------------------------------------------------
         * RESPONSE
         * ---------------------------------------------------------
         */

        return res.json({

            success: true,

            scannedCount: rfidList.length,

            validatedCount: validated.length,

            invalidCount: invalid.length,

            validated: validated,

            invalid: invalid

        });


    } catch (error) {

        console.error(
            "validateRFIDs error:",
            error
        );

        return res.status(500).json({

            success: false,

            message: "Internal server error"

        });
    }
}



export const saveValidatedRFIDs = async (req, res) => {

    const transaction = await db.transaction();

    try {

        const { TagBoxCode, RFIDs } = req.body;

        // -----------------------------------------
        // Validate TagBoxCode
        // -----------------------------------------
        if (!TagBoxCode || String(TagBoxCode).trim() === "") {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "TagBoxCode is required"
            });
        }

        // -----------------------------------------
        // Validate RFIDs
        // -----------------------------------------
        if (!Array.isArray(RFIDs) || RFIDs.length === 0) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "RFIDs list is required"
            });
        }

        if (RFIDs.length > 3000) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "Maximum 3000 RFID allowed"
            });
        }

        const tagBoxCode =
            String(TagBoxCode).trim();

        // -----------------------------------------
        // Find TagBox
        // -----------------------------------------
        const tagBox =
            await TagBox.findOne({
                where: {
                    TagBoxCode: tagBoxCode
                },
                transaction,
                lock: transaction.LOCK.UPDATE
            });

        if (!tagBox) {

            await transaction.rollback();

            return res.status(404).json({
                success: false,
                message: "TagBox not found: " + tagBoxCode
            });
        }

        // -----------------------------------------
        // Existing TagsCount
        // -----------------------------------------
        const existingTagsCount =
            Number(tagBox.TagsCount || 0);

        // -----------------------------------------
        // Remove duplicate RFID values
        // -----------------------------------------
        const uniqueRFIDs = [
            ...new Map(
                RFIDs
                    .filter(item =>
                        item &&
                        item.UniqueSerialNo &&
                        item.InternalID1
                    )
                    .map(item => [
                        String(item.InternalID1)
                            .trim()
                            .toUpperCase(),

                        {
                            UniqueSerialNo:
                                String(item.UniqueSerialNo).trim(),

                            InternalID1:
                                String(item.InternalID1)
                                    .trim()
                                    .toUpperCase()
                        }
                    ])
            ).values()
        ];

        if (uniqueRFIDs.length === 0) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "No valid RFID data received"
            });
        }

        // -----------------------------------------
        // Find all RFID records
        // -----------------------------------------
        const internalIDList =
            uniqueRFIDs.map(
                item => item.InternalID1
            );

        const tagDataList =
            await TagsDatasTable.findAll({
                where: {
                    InternalID1: {
                        [Op.in]: internalIDList
                    }
                },
                transaction
            });

        // -----------------------------------------
        // Create database RFID map
        // -----------------------------------------
        const databaseRFIDMap =
            new Map();

        for (const row of tagDataList) {

            const internalID1 =
                String(row.InternalID1)
                    .trim()
                    .toUpperCase();

            databaseRFIDMap.set(
                internalID1,
                row
            );
        }

        // -----------------------------------------
        // Validate RFID records
        // -----------------------------------------
        const validated = [];
        const notFound = [];

        for (const item of uniqueRFIDs) {

            const dbRow =
                databaseRFIDMap.get(
                    item.InternalID1
                );

            if (!dbRow) {

                notFound.push({
                    UniqueSerialNo:
                        item.UniqueSerialNo,

                    InternalID1:
                        item.InternalID1
                });

                continue;
            }

            validated.push({
                UniqueSerialNo:
                    dbRow.UniqueSerialNo,

                InternalID1:
                    dbRow.InternalID1,

                row: dbRow
            });
        }

        // -----------------------------------------
        // Nothing to save
        // -----------------------------------------
        if (validated.length === 0) {

            await transaction.rollback();

            return res.status(404).json({
                success: false,
                message: "No valid RFID found",
                validatedCount: 0,
                notFoundCount: notFound.length,
                notFound: notFound
            });
        }

        // -----------------------------------------
        // Update TagsDatasTable
        // -----------------------------------------
        for (const item of validated) {

            await item.row.update(
                {
                    TagBoxCode: tagBoxCode
                },
                {
                    transaction
                }
            );
        }

        // -----------------------------------------
        // Calculate new TagsCount
        // -----------------------------------------
        const newTagsCount =
            existingTagsCount + validated.length;

        // -----------------------------------------
        // Update TagBoxes table
        // -----------------------------------------
        await tagBox.update(
            {
                TagsCount: newTagsCount,
                TagBoxedDate: new Date()
            },
            {
                transaction
            }
        );

        // -----------------------------------------
        // Commit
        // -----------------------------------------
        await transaction.commit();

        return res.status(200).json({

            success: true,

            message:
                "RFID data saved successfully",

            TagBoxCode:
                tagBoxCode,

            totalReceived:
                RFIDs.length,

            validatedCount:
                validated.length,

            notFoundCount:
                notFound.length,

            existingTagsCount:
                existingTagsCount,

            addedTagsCount:
                validated.length,

            newTagsCount:
                newTagsCount,

            notFound:
                notFound
        });

    } catch (error) {

        // -----------------------------------------
        // Rollback
        // -----------------------------------------
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            console.error(
                "Rollback error:",
                rollbackError
            );
        }

        console.error(
            "saveValidatedRFIDs error:",
            error
        );

        return res.status(500).json({

            success: false,

            message:
                "Internal server error",

            error:
                error.message
        });
    }
};

const MAX_CODES = 500;

// where a tag is now: the furthest stage it has been assigned to
const tagStageOf = (t) => {
    if (String(t.RSAssignedStatus) === "1") return { stage: "FPS", locationCode: t.RationShopID };
    if (String(t.MLSAssignedStatus) === "1") return { stage: "ML", locationCode: t.MSID };
    if (String(t.FCIAssignedStatus) === "1") return { stage: "GD", locationCode: t.FCIID };
    if (String(t.RMAssignedStatus) === "1") return { stage: "RM", locationCode: t.RiceMillID };
    if (String(t.DeptAssignedStatus) === "1") return { stage: "DEPT", locationCode: t.DeptID };
    return { stage: "STORE", locationCode: null };
};

const TAG_STATUS_FIELDS = [
    "UniqueSerialNo", "InternalID1", "TagBoxCode", "Status",
    "DeptID", "RiceMillID", "FCIID", "MSID", "RationShopID",
    "DeptAssignedStatus", "RMAssignedStatus", "FCIAssignedStatus", "MLSAssignedStatus", "RSAssignedStatus",
    "CreatedDate"
];

const tagView = (t) => ({
    uniqueSerialNo: t.UniqueSerialNo,
    internalId: t.InternalID1,
    tagBoxCode: t.TagBoxCode,
    status: t.Status,
    ...tagStageOf(t)
});

// trimmed, unique, non-empty codes from req.body.codes (array) or req.body.code
const readCodes = (body) => {
    const raw = Array.isArray(body && body.codes) ? body.codes : [body && body.code];
    return [...new Set(raw.map((c) => String(c === undefined || c === null ? "" : c).trim().slice(0, 100)).filter(Boolean))];
};

// GET /tagsDatasRoutes/lookupTagStatus/:code
export const lookupTagStatus = async (req, res) => {
    try {
        const code = String(req.params.code || "").trim().slice(0, 100);
        if (!code) {
            return res.status(400).json({ success: false, message: "Enter a QR / serial number or internal ID" });
        }
        const tag = await TagsDatasTable.findOne({
            attributes: TAG_STATUS_FIELDS,
            where: { [Op.or]: [{ UniqueSerialNo: code }, { InternalID1: code }] },
            raw: true
        });
        if (!tag) {
            return res.status(404).json({ success: false, message: "No tag found with this QR / serial number or internal ID" });
        }
        return res.json({ success: true, data: tagView(tag) });
    } catch (error) {
        console.error("lookupTagStatus error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};

// shared by disable (to '0') and enable (to '1')
const setTagsStatus = async (req, res, toStatus) => {
    try {
        const codes = readCodes(req.body);
        if (codes.length === 0) {
            return res.status(400).json({ success: false, message: "No tag codes received" });
        }
        if (codes.length > MAX_CODES) {
            return res.status(400).json({ success: false, message: `At most ${MAX_CODES} tags per request` });
        }

        const tags = await TagsDatasTable.findAll({
            attributes: ["UniqueSerialNo", "InternalID1", "Status"],
            where: { [Op.or]: [{ UniqueSerialNo: { [Op.in]: codes } }, { InternalID1: { [Op.in]: codes } }] },
            raw: true
        });

        // which codes matched no tag
        const known = new Set();
        tags.forEach((t) => { known.add(String(t.UniqueSerialNo)); known.add(String(t.InternalID1)); });
        const notFound = codes.filter((c) => !known.has(c));

        const toChange = tags.filter((t) => String(t.Status) !== toStatus);
        const unchanged = tags.filter((t) => String(t.Status) === toStatus);

        let changed = 0;
        if (toChange.length > 0) {
            const [count] = await TagsDatasTable.update(
                { Status: toStatus },
                {
                    where: {
                        InternalID1: { [Op.in]: toChange.map((t) => t.InternalID1) },
                        Status: { [Op.ne]: toStatus }
                    }
                }
            );
            changed = count;
        }

        const verb = toStatus === "0" ? "disabled" : "enabled";
        return res.json({
            success: true,
            message: `${changed} tag(s) ${verb}` +
                (unchanged.length ? `, ${unchanged.length} already ${verb}` : "") +
                (notFound.length ? `, ${notFound.length} not found` : ""),
            changed,
            alreadyDone: unchanged.map((t) => t.UniqueSerialNo || t.InternalID1),
            notFound
        });
    } catch (error) {
        console.error("setTagsStatus error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};

// POST /tagsDatasRoutes/disableTags   body: { codes: ["AAA5028", "E200..."] }
export const disableTags = (req, res) => setTagsStatus(req, res, "0");

// POST /tagsDatasRoutes/enableTags    body: { codes: [...] }
export const enableTags = (req, res) => setTagsStatus(req, res, "1");

// POST /tagsDatasRoutes/getPaginatedDisabledTags
// Body: DataTables fields (start, length, draw, search.value, order, columns)
//       + optional Stage: STORE | DEPT | RM | GD | ML | FPS
const DISABLED_SORTABLE = ["UniqueSerialNo", "InternalID1", "TagBoxCode", "CreatedDate"];
const NOT_ONE = { [Op.or]: { [Op.ne]: "1", [Op.is]: null } }; // not '1', or empty
const STAGE_WHERE = {
    FPS: { RSAssignedStatus: "1" },
    ML: { MLSAssignedStatus: "1", RSAssignedStatus: NOT_ONE },
    GD: { FCIAssignedStatus: "1", MLSAssignedStatus: NOT_ONE, RSAssignedStatus: NOT_ONE }
};

export const getPaginatedDisabledTags = async (req, res) => {
    try {
        const body = req.body || {};
        const start = Math.max(parseInt(body.start, 10) || 0, 0);
        let length = parseInt(body.length, 10) || 10;
        if (length < 1 || length > 1000) length = 1000;
        const draw = parseInt(body.draw, 10) || 0;
        const search = String((body.search && body.search.value) || "").trim().slice(0, 100);

        const and = [{ Status: "0" }];
        if (search) {
            const like = { [Op.like]: `%${search}%` };
            and.push({ [Op.or]: [{ UniqueSerialNo: like }, { InternalID1: like }, { TagBoxCode: like }] });
        }

        let order = [["UniqueSerialNo", "ASC"]];
        const first = Array.isArray(body.order) ? body.order[0] : null;
        if (first && Array.isArray(body.columns)) {
            const colDef = body.columns[parseInt(first.column, 10)];
            const c = colDef && colDef.data;
            const dir = String(first.dir).toLowerCase() === "desc" ? "DESC" : "ASC";
            if (DISABLED_SORTABLE.includes(c)) order = [[c, dir]];
        }

        // stage filter: done in SQL for FPS / MLS / Godown; for the earlier
        // stages the furthest-stage rule is checked on the page of rows below
        const stage = String(body.Stage || "");
        if (STAGE_WHERE[stage]) and.push(STAGE_WHERE[stage]);

        const where = { [Op.and]: and };
        const needsRowFilter = ["STORE", "DEPT", "RM"].includes(stage);

        const [recordsTotal, recordsFiltered, rows] = await Promise.all([
            TagsDatasTable.count({ where: { Status: "0" } }),
            needsRowFilter ? null : TagsDatasTable.count({ where }),
            TagsDatasTable.findAll({
                attributes: TAG_STATUS_FIELDS,
                where,
                order,
                offset: needsRowFilter ? 0 : start,
                limit: needsRowFilter ? undefined : length,
                raw: true
            })
        ]);

        let data = rows.map((t) => ({ ...t, ...tagStageOf(t) }));
        let filtered = recordsFiltered;
        if (needsRowFilter) {
            data = data.filter((t) => t.stage === stage);
            filtered = data.length;
            data = data.slice(start, start + length);
        }

        return res.json({ draw, recordsTotal, recordsFiltered: filtered, data });
    } catch (error) {
        console.error("getPaginatedDisabledTags error:", error);
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};


/* ============ Tags held by single entities (Total Tags column + modal) ============
 * A tag belongs to an entity when the entity's id column holds the entity's code
 * AND that stage's flag is '1' (same rule as the dashboard).
 * Column names come from this map only, never from request input.
 */
const ENTITY_TAG_COLUMNS = {
    dept: { idColumn: "DeptID", statusColumn: "DeptAssignedStatus", dateColumn: "DateAssignedDEPT" },
    ricemill: { idColumn: "RiceMillID", statusColumn: "RMAssignedStatus", dateColumn: "DateAssignedRM" },
    godown: { idColumn: "FCIID", statusColumn: "FCIAssignedStatus", dateColumn: "DateAssignedFCI" },
    mls: { idColumn: "MSID", statusColumn: "MLSAssignedStatus", dateColumn: "DateAssignedMLS" },
    fps: { idColumn: "RationShopID", statusColumn: "RSAssignedStatus", dateColumn: "DateAssignedRS" },
};
const MAX_ENTITY_IDS = 500;

// -5:30, same as shiftIST used by the other tag APIs (kept separate so this block is self-contained)
const ENTITY_IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shiftEntityIST = (d) => (d ? new Date(new Date(d).getTime() - ENTITY_IST_OFFSET_MS) : d);

// trimmed, unique, non-empty ids from an array or a comma separated string
const readEntityIds = (raw) => {
    const list = Array.isArray(raw) ? raw : String(raw || "").split(",");
    return [...new Set(list.map((v) => String(v === undefined || v === null ? "" : v).trim().slice(0, 30)).filter(Boolean))]
        .slice(0, MAX_ENTITY_IDS);
};

// POST /tagsDatasRoutes/getEntityTagCounts
// body: { entityType: "ricemill" | "godown" | "mls" | "fps", ids: ["209251484", ...] }
// -> { success, data: { "209251484": 20, ... } }   (ids with no tags are left out)
export const getEntityTagCounts = async (req, res) => {
    try {
        const config = ENTITY_TAG_COLUMNS[String((req.body && req.body.entityType) || "").toLowerCase()];
        if (!config) return res.status(400).json({ success: false, message: "Invalid entity type" });

        const ids = readEntityIds(req.body && req.body.ids);
        if (ids.length === 0) return res.json({ success: true, data: {} });

        const rows = await TagsDatasTable.findAll({
            attributes: [config.idColumn, [fn("COUNT", col("SLNo")), "TotalTags"]],
            where: { [config.idColumn]: { [Op.in]: ids }, [config.statusColumn]: "1" },
            group: [config.idColumn],
            raw: true,
        });

        const data = {};
        rows.forEach((r) => { data[String(r[config.idColumn])] = Number(r.TotalTags) || 0; });
        return res.json({ success: true, data });
    } catch (error) {
        console.error("getEntityTagCounts error:", error);
        return res.status(500).json({ success: false, message: "Failed to get tag counts" });
    }
};

// GET /tagsDatasRoutes/getEntityTags/:entityType?ids=209251484&page=1&limit=10&search=
// -> { success, data: [{ SLNo, TagBoxCode, UniqueSerialNo, InternalID1, EPC, Status, DateAssignedXX }],
//      summary: { totalTags, activeTags, inactiveTags }, pagination }
export const getEntityTags = async (req, res) => {
    try {
        const config = ENTITY_TAG_COLUMNS[String(req.params.entityType || "").toLowerCase()];
        if (!config) return res.status(400).json({ success: false, message: "Invalid entity type" });

        const ids = readEntityIds(req.query.ids);
        if (ids.length === 0) return res.status(400).json({ success: false, message: "No entity id received" });

        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        let limit = parseInt(req.query.limit, 10) || 10;
        if (limit < 1 || limit > 100) limit = 100;
        const offset = (page - 1) * limit;
        const search = String(req.query.search || "").trim().slice(0, 100);

        const base = [{ [config.idColumn]: { [Op.in]: ids } }, { [config.statusColumn]: "1" }];
        const and = [...base];
        if (search) {
            const like = { [Op.like]: `%${search}%` };
            and.push({ [Op.or]: [{ TagBoxCode: like }, { UniqueSerialNo: like }, { InternalID1: like }, { EPC: like }] });
        }

        const [{ count, rows }, summaryRows] = await Promise.all([
            TagsDatasTable.findAndCountAll({
                attributes: ["SLNo", "TagBoxCode", "UniqueSerialNo", "InternalID1", "EPC", "Status", config.dateColumn],
                where: { [Op.and]: and },
                order: [["TagBoxCode", "ASC"], ["SLNo", "ASC"]],
                limit,
                offset,
                raw: true,
            }),
            // card counts for the whole entity (not affected by search or paging)
            TagsDatasTable.findAll({
                attributes: [
                    [fn("COUNT", col("SLNo")), "totalTags"],
                    [literal("SUM(CASE WHEN `Status` = '1' THEN 1 ELSE 0 END)"), "activeTags"],
                ],
                where: { [Op.and]: base },
                raw: true,
            }),
        ]);

        const totalTags = Number(summaryRows[0] && summaryRows[0].totalTags) || 0;
        const activeTags = Number(summaryRows[0] && summaryRows[0].activeTags) || 0;

        // only this module's assignment date, with the same IST correction as the other tag APIs
        const data = rows.map((r) => ({ ...r, [config.dateColumn]: shiftEntityIST(r[config.dateColumn]) }));

        return res.json({
            success: true,
            data,
            summary: { totalTags, activeTags, inactiveTags: totalTags - activeTags },
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) },
        });
    } catch (error) {
        console.error("getEntityTags error:", error);
        return res.status(500).json({ success: false, message: "Failed to get tags" });
    }
};

