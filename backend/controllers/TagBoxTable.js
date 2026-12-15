import TagBox from "../models/TagBoxTable.js";
import { Sequelize, Op , literal  } from "sequelize";
import TagsDatasTable from "../models/TagsDataTableModel.js";
import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";
import CycleCloseTagsHistory from "../models/CycleCloseTagsHistoryTable.js";
import Dept from "../models/DeptTableModel.js";
import RiceMillTable from "../models/RiceMillTableModel.js";
import FairPriceShop from "../models/TCSFPSTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";
import MlsPoint from "../models/TCSMLSTableModel.js";

import RiceMill from "../models/TCSRiceMillTableModel.js";
import { db, aesKey, aesOptions } from '../config/database.js';

import SettingsTable from "../models/SettingsTableModel.js";
import { QueryTypes } from "sequelize";

/* ============ Tag box code format (set on the Settings page) ============ */
const BOX_DATE_FORMATS = ["YYMM", "YYYYMM", "YYMMDD", "NONE"];
const DEFAULT_BOX_FORMAT = { BoxPrefix: "B", BoxDateFormat: "YYMM", BoxDigits: 4 };

const readBoxSettings = async (transaction) => {
    const row = await SettingsTable.findOne({ where: { Status: "1" }, raw: true, transaction });
    if (!row) return null;
    const digits = Number(row.BoxDigits);
    return {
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

const nextBoxNumber = async (prefix, digits, transaction) => {
    const rows = await db.query(
        `SELECT MAX(CAST(SUBSTRING(TagBoxCode, :start) AS UNSIGNED)) AS maxNo
         FROM tagboxs
         WHERE TagBoxCode LIKE :like
           AND CHAR_LENGTH(TagBoxCode) = :len
           AND SUBSTRING(TagBoxCode, :start) REGEXP '^[0-9]+$'`,
        {
            replacements: { start: prefix.length + 1, like: `${prefix}%`, len: prefix.length + digits },
            type: QueryTypes.SELECT,
            transaction,
        }
    );
    return (Number(rows[0] && rows[0].maxNo) || 0) + 1;
};


export const getAllTagBoxTable = async (req, res) => {
    try {
        const tagBoxTable = await TagBox.findAll();
        res.json(tagBoxTable);
    } catch (error) {
        res.status(500).json({ message: 'An error occurred while fetching data.', error: error });
    }
}

export const createTagBoxCode = async (req, res) => {
    const transaction = await TagBox.sequelize.transaction();

    try {
        // ============================================
        // BOX CODE FORMAT FROM SETTINGS
        // (same active row as /settingsRoutes/getAllSettings)
        // Format: BoxPrefix + date part + running number
        // Example: B + 2612 + 0001 => B26120001
        // ============================================
        const settings = await SettingsTable.findOne({
            where: {
                Status: '1'
            },
            raw: true,
            transaction
        });

        const boxPrefix =
            settings && settings.BoxPrefix !== undefined && settings.BoxPrefix !== null
                ? String(settings.BoxPrefix).trim().toUpperCase()
                : "B";

        const dateFormat =
            settings && ["YYMM", "YYYYMM", "YYMMDD", "NONE"].includes(settings.BoxDateFormat)
                ? settings.BoxDateFormat
                : "YYMM";

        const digitsSetting = Number(settings && settings.BoxDigits);
        const boxDigits =
            digitsSetting >= 1 && digitsSetting <= 8 ? digitsSetting : 4;

        // ============================================
        // DATE PART
        // YYMM   => 2612     (restarts every month)
        // YYYYMM => 202612   (restarts every month)
        // YYMMDD => 261202   (restarts every day)
        // NONE   => ""       (never restarts)
        // ============================================
        const now = new Date();

        const yyyy = String(now.getFullYear());
        const yy = yyyy.slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");

        const datePart = {
            YYMM: yy + mm,
            YYYYMM: yyyy + mm,
            YYMMDD: yy + mm + dd,
            NONE: ""
        }[dateFormat];

        const prefix = `${boxPrefix}${datePart}`;

        // ============================================
        // GET EXISTING TAG BOXES IN THIS FORMAT
        // "_" in LIKE = exactly one character, so only codes with
        // this prefix AND exactly boxDigits digits after it match
        // ============================================
        const existingBoxes = await TagBox.findAll({
            attributes: ["TagBoxCode"],
            where: {
                TagBoxCode: {
                    [Op.like]: `${prefix}${"_".repeat(boxDigits)}`
                }
            },
            raw: true,
            transaction
        });

        // ============================================
        // GENERATE NEXT TAG BOX CODE
        // next number = highest existing number + 1
        // ============================================
        let nextNumber = 1;

        existingBoxes.forEach((box) => {
            const numberPart = String(box.TagBoxCode).substring(prefix.length);

            if (/^\d+$/.test(numberPart)) {
                const n = parseInt(numberPart, 10);

                if (n >= nextNumber) {
                    nextNumber = n + 1;
                }
            }
        });

        const TagBoxCode =
            `${prefix}${String(nextNumber).padStart(boxDigits, "0")}`;

        // ============================================
        // CREATE TAG BOX
        // OTHER COLUMNS USE DEFAULT VALUES
        // ============================================
        const tagBox = await TagBox.create(
            {
                TagBoxCode: TagBoxCode,
                TagBoxedDate: Sequelize.literal(
                    "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                ),
            },
            {
                transaction
            }
        );

        await transaction.commit();

        return res.status(201).json({
            success: true,
            message: "TagBoxCode created successfully",
            data: tagBox
        });

    } catch (error) {

        await transaction.rollback();

        console.error("createTagBoxCode Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create TagBoxCode",
            error: error.message
        });
    }
};


/*export const createTagBoxCode = async (req, res) => {
    const transaction = await TagBox.sequelize.transaction();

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
        // GET LAST TAG BOX CODE FOR CURRENT MONTH
        // ============================================
        const lastTagBox = await TagBox.findOne({
            where: {
                TagBoxCode: {
                    [Op.like]: `${prefix}%`
                }
            },
            order: [
                ["TagBoxCode", "DESC"]
            ],
            transaction
        });

        // ============================================
        // GENERATE NEXT TAG BOX CODE
        // ============================================
        let nextNumber = 1;

        if (lastTagBox && lastTagBox.TagBoxCode) {
            const lastCode = String(lastTagBox.TagBoxCode);

            const lastNumber = parseInt(
                lastCode.substring(prefix.length),
                10
            );

            if (!isNaN(lastNumber)) {
                nextNumber = lastNumber + 1;
            }
        }

        const TagBoxCode =
            `${prefix}${String(nextNumber).padStart(4, "0")}`;

        // ============================================
        // CREATE TAG BOX
        // OTHER COLUMNS USE DEFAULT VALUES
        // ============================================
        const tagBox = await TagBox.create(
            {
                TagBoxCode: TagBoxCode,
                TagBoxedDate: Sequelize.literal(
                    "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                ),
            },
            {
                transaction
            }
        );

        await transaction.commit();

        return res.status(201).json({
            success: true,
            message: "TagBoxCode created successfully",
            data: tagBox
        });

    } catch (error) {

        await transaction.rollback();

        console.error("createTagBoxCode Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create TagBoxCode",
            error: error.message
        });
    }
};*/

export const getAllCountTagBoxIDs = async (req, res) => {
    try {
        const records = await TagBox.findAll({
            attributes: [
                "TagBoxCode",
                "TagsCount"
            ],
            order: [["TagBoxCode", "ASC"]],
            raw: true
        });

        const data = records.map(row => ({
            TagBoxCode: row.TagBoxCode,
            Count: Number(row.TagsCount)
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
}



export const getAllTagBoxIDs = async (req, res) => {
    try {

        const records = await TagBox.findAll({
            attributes: ["TagBoxCode"],
            where: {
                TagBoxCode: {
                    [Op.ne]: null
                },
                [Op.or]: [
                    { AssignedDeptStatus: "0" },
                    { AssignedDeptStatus: null }
                ]
            },
            group: ["TagBoxCode"],
            order: [["TagBoxCode", "ASC"]]
        });

        const data = records.map(row => row.TagBoxCode);

        // No error — just an empty, valid result. Tell the frontend
        // plainly instead of letting it look like a failure.
        if (data.length === 0) {
            return res.status(200).json({
                success: true,
                data: [],
                message: "No Tag Box IDs available"
            });
        }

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

/*export const getAllTagBoxIDsRM = async (req, res) => {
    try {
        const { AssignedDeptStatus, AssignedRiceMillStatus } = req.query;

        const andConditions = [
            { TagBoxID: { [Op.ne]: null } }
        ];

        if (AssignedDeptStatus !== undefined) {
            andConditions.push(
                AssignedDeptStatus === "0"
                    ? { [Op.or]: [{ AssignedDeptStatus: "0" }, { AssignedDeptStatus: null }] }
                    : { AssignedDeptStatus: String(AssignedDeptStatus) }
            );
        }

        if (AssignedRiceMillStatus !== undefined) {
            andConditions.push(
                AssignedRiceMillStatus === "0"
                    ? { [Op.or]: [{ AssignedRiceMillStatus: "0" }, { AssignedRiceMillStatus: null }] }
                    : { AssignedRiceMillStatus: String(AssignedRiceMillStatus) }
            );
        }

        const records = await TagBox.findAll({
            attributes: ["TagBoxID"],
            where: { [Op.and]: andConditions },
            group: ["TagBoxID"],
            order: [["TagBoxID", "ASC"]]
        });

        const data = records.map(row => row.TagBoxID);

        return res.status(200).json({ success: true, data });

    } catch (error) {
        console.error("getAllTagBoxIDs Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Box IDs",
            error: error.message
        });
    }
};*/


// =====================================================
// POST /tagBoxRoutes/assignTagBoxesToDept
// =====================================================
export const assignTagBoxesToDept = async (req, res) => {
    const t = await db.transaction();

    try {

        const {
            TagBoxCodeList,
            DepartmentID,
            //DateAssignedDEPT
        } = req.body;


        // -----------------------------
        // Validation
        // -----------------------------

        if (!Array.isArray(TagBoxCodeList) || TagBoxCodeList.length === 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: "Select at least one Tag Box"
            });
        }

        if (!DepartmentID) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: "DepartmentID is required"
            });
        }


        // -----------------------------
        // Check TagBoxCodeList
        // -----------------------------

        const tagBoxRecords = await TagBox.findAll({
            where: {
                TagBoxCode: { [Op.in]: TagBoxCodeList }
            },
            transaction: t
        });

        if (tagBoxRecords.length === 0) {

            await t.rollback();

            return res.status(404).json({
                success: false,
                message: `No records found for the selected Tag Box(es)`
            });

        }


        // -----------------------------
        // Look up the Department to validate it exists.
        // -----------------------------

        // the department model is imported as Dept (models/DeptTableModel.js)
        const department = await Dept.findOne({
            where: { DeptID: DepartmentID },
            attributes: ["DeptID"],
            transaction: t
        });

        if (!department) {
            await t.rollback();
            return res.status(404).json({
                success: false,
                message: `No Department found for DepartmentID ${DepartmentID}`
            });
        }


        // -----------------------------
        // Pull every tag under the selected Tag Boxes so we can split
        // them by Status. Status: 1 = active tag (assignable),
        // 0 = inactive tag (skipped). TagBoxCode is included so we
        // can attribute each history row to the correct box.
        // -----------------------------

        const scopedTagRows = await TagsDatasTable.findAll({
            where: {
                TagBoxCode: { [Op.in]: TagBoxCodeList }
            },
            attributes: ["UniqueSerialNo", "InternalID1", "Status", "TagBoxCode"],
            raw: true,
            transaction: t
        });

        const goodTagRows = scopedTagRows.filter(
            (row) => Number(row.Status) === 1
        );

        const badTagRows = scopedTagRows.filter(
            (row) => Number(row.Status) !== 1
        );

        if (goodTagRows.length === 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message:
                    "None of the tags in the selected Tag Box(es) are active — nothing was assigned"
            });
        }

        const goodSerials = goodTagRows.map((row) => row.UniqueSerialNo);


        // -----------------------------
        // Date
        // -----------------------------

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const now = new Date();
        const assignedDateForStorage = new Date(now.getTime() + IST_OFFSET_MS);


        // -----------------------------
        // Tag Box table: the box itself is marked assigned regardless
        // of individual tag Status inside it.
        // -----------------------------

        await TagBox.update(
            {
                DepartmentID,
                AssinedDeptDate: assignedDateForStorage,
                AssignedDeptStatus: "1"
            },
            {
                where: {
                    TagBoxCode: { [Op.in]: TagBoxCodeList }
                },
                transaction: t
            }
        );


        // -----------------------------
        // Active tags (Status = 1): assign to the Department.
        // -----------------------------

        const [updatedCount] = await TagsDatasTable.update(
            {
                DeptID: DepartmentID,
                DateAssignedDEPT: assignedDateForStorage,
                DeptAssignedStatus: 1
            },
            {
                where: {
                    TagBoxCode: { [Op.in]: TagBoxCodeList },
                    UniqueSerialNo: { [Op.in]: goodSerials }
                },
                transaction: t
            }
        );


        // -----------------------------
        // Inactive tags (Status != 1): not assigned, DeptID left
        // untouched, but DeptAssignedStatus reflects 0.
        // -----------------------------

        if (badTagRows.length > 0) {
            await TagsDatasTable.update(
                { DeptAssignedStatus: 0 },
                {
                    where: {
                        TagBoxCode: { [Op.in]: TagBoxCodeList },
                        UniqueSerialNo: {
                            [Op.in]: badTagRows.map((row) => row.UniqueSerialNo)
                        }
                    },
                    transaction: t
                }
            );
        }


        // -----------------------------
        // History — one TagsAssignedHistory row PER ACTIVE TAG assigned
        // (goodTagRows only). Inactive tags are never written here.
        // SlNo is DB-generated (AUTO_INCREMENT) — do not set it here.
        // The tag is received by the department: ToPartyType / ToCode.
        // (The old "Code" / "PartyType" keys are not columns of the table, so
        // Sequelize dropped them and the rows had no party.)
        // tagsassignedhistory dates are real UTC (not the +5:30 storage clock).
        // -----------------------------

        const historyDate = new Date(assignedDateForStorage.getTime() - IST_OFFSET_MS);
        const historyRows = goodTagRows.map((row) => ({
            LoadType: "Assign",
            FromPartyType: null,
            FromCode: null,
            ToPartyType: "DEPT",
            ToCode: DepartmentID,
            TagBoxID: row.TagBoxCode,
            InternalID1: row.InternalID1,
            LoadDateTime: historyDate,
            UnLoadDateTime: historyDate
        }));

        if (historyRows.length > 0) {
            await TagsAssignedHistory.bulkCreate(historyRows, { transaction: t });
        }

        await t.commit();
        // the dashboard caches tag counts for 60 s; clear it so the
        // RFID Distribution Flow shows the new tags at once
        stageTagsCache.data = null;
        stageTagsCache.at = 0;


        // -----------------------------
        // Response — return the REAL time (`now`), not the shifted
        // storage value, so API consumers see the correct instant
        // without needing to know about the storage trick.
        // -----------------------------

        return res.status(200).json({
            success: true,
            message: "Tag Boxes assigned to Department successfully",

            data: {
                TagBoxCodeList,
                DepartmentID,
                TagsAssignedCount: updatedCount,
                SkippedInactiveTagCount: badTagRows.length,
                AssinedDeptDate: now
            }
        });

    } catch (error) {

        if (t && !t.finished) {
            await t.rollback().catch(() => { });
        }

        console.error("assignTagBoxesToDept Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to assign Tag Boxes to Department",
            error: error.message
        });
    }
};


// =====================================================
// POST /tagBoxRoutes/assignTagBoxesToRiceMill
// =====================================================
export const assignTagBoxesToRiceMill = async (req, res) => {
    const t = await db.transaction();

    try {

        const {
            TagBoxCodeList,
            RicemillID
        } = req.body;


        // -----------------------------
        // Validation
        // -----------------------------

        if (!Array.isArray(TagBoxCodeList) || TagBoxCodeList.length === 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: "Select at least one Tag Box"
            });
        }

        if (!RicemillID) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message: "RicemillID is required"
            });
        }


        // -----------------------------
        // Check TagBoxCodeList
        // -----------------------------

        const tagBoxRecords = await TagBox.findAll({
            where: {
                TagBoxCode: { [Op.in]: TagBoxCodeList }
            },
            transaction: t
        });

        if (tagBoxRecords.length === 0) {

            await t.rollback();

            return res.status(404).json({
                success: false,
                message: `No records found for the selected Tag Box(es)`
            });

        }
        if (req.body.DepartmentID) {
            const deptID = String(req.body.DepartmentID);
            const notOwn = tagBoxRecords
                .filter((b) => String(b.DepartmentID || "") !== deptID)
                .map((b) => b.TagBoxCode);
            if (notOwn.length > 0) {
                await t.rollback();
                return res.status(403).json({
                    success: false,
                    message: `These tag boxes are not assigned to your department: ${notOwn.join(", ")}`
                });
            }
        }


        // -----------------------------
        // Look up the Rice Mill to validate it exists.
        // -----------------------------

        const riceMill = await RiceMill.findOne({
            where: { pcc_code: RicemillID },
            attributes: ["pcc_code"],
            transaction: t
        });

        if (!riceMill) {
            await t.rollback();
            return res.status(404).json({
                success: false,
                message: `No Rice Mill found for RicemillID ${RicemillID}`
            });
        }


        // -----------------------------
        // Pull every tag under the selected Tag Boxes so we can split
        // them by Status. Status: 1 = active tag (assignable),
        // 0 = inactive tag (skipped). TagBoxCode is included so we
        // can attribute each history row to the correct box.
        // DeptID = the department the tag comes from (history FromCode).
        // -----------------------------

        const scopedTagRows = await TagsDatasTable.findAll({
            where: {
                TagBoxCode: { [Op.in]: TagBoxCodeList }
            },
            attributes: ["UniqueSerialNo", "InternalID1", "Status", "TagBoxCode", "DeptID"],
            raw: true,
            transaction: t
        });

        const goodTagRows = scopedTagRows.filter(
            (row) => Number(row.Status) === 1
        );

        const badTagRows = scopedTagRows.filter(
            (row) => Number(row.Status) !== 1
        );

        if (goodTagRows.length === 0) {
            await t.rollback();
            return res.status(400).json({
                success: false,
                message:
                    "None of the tags in the selected Tag Box(es) are active — nothing was assigned"
            });
        }

        const goodSerials = goodTagRows.map((row) => row.UniqueSerialNo);


        // -----------------------------
        // Date — same app-level IST-shift-on-write trick as
        // assignTagBoxesToDept. getPaginatedTagBoxes already subtracts
        // 5:30 back off for AssignedRiceMillDate.
        // -----------------------------

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const now = new Date();
        const assignedDateForStorage = new Date(now.getTime() + IST_OFFSET_MS);


        // -----------------------------
        // Tag Box table: the box itself is marked assigned regardless
        // of individual tag Status inside it.
        // -----------------------------

        await TagBox.update(
            {
                RicemillID,
                AssignedRiceMillDate: assignedDateForStorage,
                AssignedRiceMillStatus: "1"
            },
            {
                where: {
                    TagBoxCode: { [Op.in]: TagBoxCodeList }
                },
                transaction: t
            }
        );


        // -----------------------------
        // Active tags (Status = 1): assign to the Rice Mill.
        // -----------------------------

        const [updatedCount] = await TagsDatasTable.update(
            {
                RiceMillID: RicemillID,
                DateAssignedRM: assignedDateForStorage,
                RMAssignedStatus: 1
            },
            {
                where: {
                    TagBoxCode: { [Op.in]: TagBoxCodeList },
                    UniqueSerialNo: { [Op.in]: goodSerials }
                },
                transaction: t
            }
        );


        // -----------------------------
        // Inactive tags (Status != 1): not assigned, RiceMillID left
        // untouched, but RiceMillAssignedStatus reflects 0.
        // -----------------------------

        if (badTagRows.length > 0) {
            await TagsDatasTable.update(
                { RMAssignedStatus: 0 },
                {
                    where: {
                        TagBoxCode: { [Op.in]: TagBoxCodeList },
                        UniqueSerialNo: {
                            [Op.in]: badTagRows.map((row) => row.UniqueSerialNo)
                        }
                    },
                    transaction: t
                }
            );
        }



        // -----------------------------
        // History — one TagsAssignedHistory row PER ACTIVE TAG assigned
        // (goodTagRows only). Inactive tags are never written here.
        // Code holds RicemillID instead of DepartmentID.
        // SlNo is DB-generated (AUTO_INCREMENT) — do not set it here.
        // -----------------------------

        // the tag moves from its department to the rice mill (see the Dept note above)
        const historyDate = new Date(assignedDateForStorage.getTime() - IST_OFFSET_MS);
        const historyRows = goodTagRows.map((row) => ({
            LoadType: "Assign",
            FromPartyType: row.DeptID ? "DEPT" : null,
            FromCode: row.DeptID || null,
            ToPartyType: "RM",
            ToCode: RicemillID,
            TagBoxID: row.TagBoxCode,
            InternalID1: row.InternalID1,
            LoadDateTime: historyDate,
            UnLoadDateTime: historyDate
        }));

        if (historyRows.length > 0) {
            await TagsAssignedHistory.bulkCreate(historyRows, { transaction: t });
        }

        await t.commit();
        // the dashboard caches tag counts for 60 s; clear it so the
        // RFID Distribution Flow shows the new tags at once
        stageTagsCache.data = null;
        stageTagsCache.at = 0;


        // -----------------------------
        // Response — return the REAL time (`now`), not the shifted
        // storage value.
        // -----------------------------

        return res.status(200).json({
            success: true,
            message: "Tag Boxes assigned to Rice Mill successfully",

            data: {
                TagBoxCodeList,
                RicemillID,
                TagsAssignedCount: updatedCount,
                SkippedInactiveTagCount: badTagRows.length,
                AssignedRiceMillDate: now
            }

        });

    } catch (error) {

        if (t && !t.finished) {
            await t.rollback().catch(() => { });
        }

        console.error("assignTagBoxesToRiceMill Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to assign Tag Boxes to Rice Mill",
            error: error.message
        });
    }
};



/*export const getPaginatedTagBoxes = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const { TagBoxID, search } = req.query;

        const andConditions = [];

        // Multi-select Tag Box ID filter — frontend sends a
        // comma-separated string, e.g. "TB001,TB002,TB010"
        if (TagBoxID) {
            const idList = String(TagBoxID)
                .split(",")
                .map((id) => id.trim())
                .filter(Boolean);

            if (idList.length === 1) {
                andConditions.push({ TagBoxID: idList[0] });
            } else if (idList.length > 1) {
                andConditions.push({ TagBoxID: { [Op.in]: idList } });
            }
        }

        // Free-text search from the DataTable search box.
        // Matches against TagBoxID and DepartmentID.
        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { TagBoxID: { [Op.like]: term } },
                    { DepartmentID: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = andConditions.length > 0 ? { [Op.and]: andConditions } : {};

        const { count, rows } = await TagBox.findAndCountAll({
            attributes: [
                "TagBoxID",
                "TagsCount",
                "TagBoxedDate",
                "DepartmentID",
                "AssinedDeptDate",
                "AssignedDeptStatus"
            ],
            where: whereClause,
            order: [["TagBoxedDate", "DESC"]],
            limit,
            offset
        });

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
        console.error("getPaginatedTagBoxes Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Boxes",
            error: error.message
        });
    }
};*/

export const getPaginatedTagBoxes = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const { TagBoxCode, search } = req.query;

        const andConditions = [];

        // Removed: the AssignedDeptStatus exclusion. This listing now
        // returns BOTH assigned and unassigned boxes — the frontend
        // disables the row checkbox once AssignedDeptStatus === "1",
        // so already-assigned boxes are visible but not re-selectable.

        if (TagBoxCode) {
            const idList = String(TagBoxCode)
                .split(",")
                .map((id) => id.trim())
                .filter(Boolean);

            if (idList.length === 1) {
                andConditions.push({ TagBoxCode: idList[0] });
            } else if (idList.length > 1) {
                andConditions.push({ TagBoxCode: { [Op.in]: idList } });
            }
        }

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { TagBoxCode: { [Op.like]: term } },
                    { DepartmentID: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = andConditions.length > 0
            ? { [Op.and]: andConditions }
            : {};

        const { count, rows } = await TagBox.findAndCountAll({
            attributes: [
                "TagBoxCode",
                "TagsCount",
                "TagBoxedDate",
                "DepartmentID",
                "AssinedDeptDate",
                "AssignedDeptStatus"
            ],
            where: whereClause,
            order: [["TagBoxedDate", "DESC"]],
            limit,
            offset
        });

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const data = rows.map((row) => {
            const plain = row.toJSON();
            return {
                ...plain,
                AssinedDeptDate: plain.AssinedDeptDate
                    ? new Date(new Date(plain.AssinedDeptDate).getTime() - IST_OFFSET_MS)
                    : plain.AssinedDeptDate,
            };
        });

        return res.status(200).json({
            success: true,
            data,
            pagination: {
                totalRecords: count,
                currentPage: page,
                totalPages: Math.ceil(count / limit)
            }
        });

    } catch (error) {
        console.error("getPaginatedTagBoxes Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Boxes",
            error: error.message
        });
    }
};

// -----------------------------
// getAllTagBoxIDs — now reads eligibility params from query string
// instead of hardcoding one WHERE, so both the Dept page and this
// Rice Mill page can share the route.
// -----------------------------
export const getAllTagBoxIDsRM = async (req, res) => {
    try {
        const { AssignedDeptStatus, AssignedRiceMillStatus } = req.query;

        const andConditions = [
            { TagBoxCode: { [Op.ne]: null } }
        ];

        if (AssignedDeptStatus !== undefined) {
            andConditions.push(
                AssignedDeptStatus === "0"
                    ? { [Op.or]: [{ AssignedDeptStatus: "0" }, { AssignedDeptStatus: null }] }
                    : { AssignedDeptStatus: String(AssignedDeptStatus) }
            );
        }

        if (AssignedRiceMillStatus !== undefined) {
            andConditions.push(
                AssignedRiceMillStatus === "0"
                    ? { [Op.or]: [{ AssignedRiceMillStatus: "0" }, { AssignedRiceMillStatus: null }] }
                    : { AssignedRiceMillStatus: String(AssignedRiceMillStatus) }
            );
        }

        const records = await TagBox.findAll({
            attributes: ["TagBoxCode"],
            where: { [Op.and]: andConditions },
            group: ["TagBoxCode"],
            order: [["TagBoxCode", "ASC"]]
        });

        const data = records.map(row => row.TagBoxCode);

        if (data.length === 0) {
            return res.status(200).json({
                success: true,
                data: [],
                message: "No Tag Box codes available"
            });
        }

        return res.status(200).json({ success: true, data });

    } catch (error) {
        console.error("getAllTagBoxIDsRM Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Box IDs",
            error: error.message
        });
    }
};


// -----------------------------
// getPaginatedTagBoxes — same query-param eligibility filter as above,
// plus RicemillID / AssignedRiceMillDate / AssignedRiceMillStatus added
// to attributes, plus the IST-offset undo extended to AssignedRiceMillDate.
// -----------------------------
export const getPaginatedTagBoxesRM = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const { TagBoxCode, search, AssignedDeptStatus, AssignedRiceMillStatus } = req.query;

        const andConditions = [];
        if (req.query.DepartmentID) {
            andConditions.push({ DepartmentID: String(req.query.DepartmentID) });
        }

        if (TagBoxCode) {
            const idList = String(TagBoxCode).split(",").map(id => id.trim()).filter(Boolean);
            if (idList.length === 1) andConditions.push({ TagBoxCode: idList[0] });
            else if (idList.length > 1) andConditions.push({ TagBoxCode: { [Op.in]: idList } });
        }

        if (AssignedDeptStatus !== undefined) {
            andConditions.push(
                AssignedDeptStatus === "0"
                    ? { [Op.or]: [{ AssignedDeptStatus: "0" }, { AssignedDeptStatus: null }] }
                    : { AssignedDeptStatus: String(AssignedDeptStatus) }
            );
        }

        /*if (AssignedRiceMillStatus !== undefined) {
            andConditions.push(
                AssignedRiceMillStatus === "0"
                    ? { [Op.or]: [{ AssignedRiceMillStatus: "0" }, { AssignedRiceMillStatus: null }] }
                    : { AssignedRiceMillStatus: String(AssignedRiceMillStatus) }
            );
        }*/

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { TagBoxCode: { [Op.like]: term } },
                    { DepartmentID: { [Op.like]: term } },
                    { RicemillID: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = andConditions.length > 0 ? { [Op.and]: andConditions } : {};

        const { count, rows } = await TagBox.findAndCountAll({
            attributes: [
                "TagBoxCode",
                "TagsCount",
                "TagBoxedDate",
                "DepartmentID",
                "AssinedDeptDate",
                "AssignedDeptStatus",
                "RicemillID",
                "AssignedRiceMillDate",
                "AssignedRiceMillStatus"
            ],
            where: whereClause,
            order: [["TagBoxedDate", "DESC"]],
            limit,
            offset
        });

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const data = rows.map((row) => {
            const plain = row.toJSON();
            return {
                ...plain,
                AssinedDeptDate: plain.AssinedDeptDate
                    ? new Date(new Date(plain.AssinedDeptDate).getTime() - IST_OFFSET_MS)
                    : plain.AssinedDeptDate,
                AssignedRiceMillDate: plain.AssignedRiceMillDate
                    ? new Date(new Date(plain.AssignedRiceMillDate).getTime() - IST_OFFSET_MS)
                    : plain.AssignedRiceMillDate,
            };
        });

        return res.status(200).json({
            success: true,
            data,
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) }
        });

    } catch (error) {
        console.error("getPaginatedTagBoxes Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to get Tag Boxes",
            error: error.message
        });
    }
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shiftIST = (d) => (d ? new Date(new Date(d).getTime() - IST_OFFSET_MS) : d);

// tagboxs has ONE ROW PER BOX and TagsCount is a STRING column,
// so "number of tags" = SUM of TagsCount (cast to integer), not COUNT(rows).
const TAGS_INT = "CAST(TagsCount AS UNSIGNED)";
const toNum = (v) => Number(v) || 0;

/* ============ 3. Godown (FCI) dashboard ============ */
export const getPaginatedGodowns = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const { FCIID, search } = req.query;

        const andConditions = [{ FCIAssignedStatus: "1" }];

        if (FCIID) {
            const idList = String(FCIID).split(",").map(id => id.trim()).filter(Boolean);
            if (idList.length === 1) andConditions.push({ FCIID: idList[0] });
            else if (idList.length > 1) andConditions.push({ FCIID: { [Op.in]: idList } });
        }

        // UniqueSerialNo is a per-tag column and doesn't exist in tagboxs, so it's dropped from search.
        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            andConditions.push({
                [Op.or]: [
                    { FCIID: { [Op.like]: term } },
                    { TagBoxCode: { [Op.like]: term } },
                ],
            });
        }

        const whereClause = { [Op.and]: andConditions };
        const totalGroups = await TagBox.count({ where: whereClause, distinct: true, col: "FCIID" });

        const rows = await TagBox.findAll({
            attributes: [
                "FCIID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [literal(`SUM(${TAGS_INT})`), "TotalTagsAssigned"],
                [fn("MIN", col("DateAssignedFCI")), "FirstAssignedDate"],
                [fn("MAX", col("DateAssignedFCI")), "LastAssignedDate"],
                [literal(`SUM(CASE WHEN MLSAssignedStatus = '1' THEN ${TAGS_INT} ELSE 0 END)`), "ForwardedToMLS"],
                [literal(`SUM(CASE WHEN MLSAssignedStatus IS NULL OR MLSAssignedStatus != '1' THEN ${TAGS_INT} ELSE 0 END)`), "PendingAtGodown"],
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
            return {
                ...plain,
                TotalTagsAssigned: toNum(plain.TotalTagsAssigned),
                ForwardedToMLS: toNum(plain.ForwardedToMLS),
                PendingAtGodown: toNum(plain.PendingAtGodown),
                FirstAssignedDate: shiftIST(plain.FirstAssignedDate),
                LastAssignedDate: shiftIST(plain.LastAssignedDate),
            };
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
        const totalGroups = await TagBox.count({ where: whereClause, distinct: true, col: "MSID" });

        const rows = await TagBox.findAll({
            attributes: [
                "MSID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [literal(`SUM(${TAGS_INT})`), "TotalTagsAssigned"],
                [fn("MIN", col("DateAssignedMLS")), "FirstAssignedDate"],
                [fn("MAX", col("DateAssignedMLS")), "LastAssignedDate"],
                [literal(`SUM(CASE WHEN RSAssignedStatus = '1' THEN ${TAGS_INT} ELSE 0 END)`), "ForwardedToFPS"],
                [literal(`SUM(CASE WHEN RSAssignedStatus IS NULL OR RSAssignedStatus != '1' THEN ${TAGS_INT} ELSE 0 END)`), "PendingAtMLS"],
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
            return {
                ...plain,
                TotalTagsAssigned: toNum(plain.TotalTagsAssigned),
                ForwardedToFPS: toNum(plain.ForwardedToFPS),
                PendingAtMLS: toNum(plain.PendingAtMLS),
                FirstAssignedDate: shiftIST(plain.FirstAssignedDate),
                LastAssignedDate: shiftIST(plain.LastAssignedDate),
            };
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
        const totalGroups = await TagBox.count({ where: whereClause, distinct: true, col: "RationShopID" });

        const rows = await TagBox.findAll({
            attributes: [
                "RationShopID",
                [fn("COUNT", fn("DISTINCT", col("TagBoxCode"))), "TagBoxesAssigned"],
                [literal(`SUM(${TAGS_INT})`), "TotalTagsAssigned"],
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
            return {
                ...plain,
                TotalTagsAssigned: toNum(plain.TotalTagsAssigned),
                FirstAssignedDate: shiftIST(plain.FirstAssignedDate),
                LastAssignedDate: shiftIST(plain.LastAssignedDate),
            };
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

/* ============ 6. Tag Box dropdown for a selected entity ============ */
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

        // tagboxs is already one row per box, so no GROUP BY is needed.
        // Each branch returns the current stage's assignment info AND the previous stage's,
        // aliased to the same key names the existing frontends already expect.
        // Chain: RiceMill -> Godown (FCI) -> MLS -> Ration Shop (FPS)
        let stageAttributes = [];
        let dateFields = [];

        if (entityType === "godown") {
            // current: Godown/FCI, previous: RiceMill
            stageAttributes = [
                ["DateAssignedFCI", "DateAssignedGodown"],
                "FCIAssignedStatus",
                "RicemillID",
                "AssignedRiceMillDate",
                ["AssignedRiceMillStatus", "RMAssignedStatus"],
            ];
            dateFields = ["DateAssignedGodown", "AssignedRiceMillDate"];
        } else if (entityType === "mls") {
            // current: MLS, previous: Godown/FCI
            stageAttributes = [
                "DateAssignedMLS",
                "MLSAssignedStatus",
                "FCIID",
                "DateAssignedFCI",
                "FCIAssignedStatus",
            ];
            dateFields = ["DateAssignedMLS", "DateAssignedFCI"];
        } else if (entityType === "fps") {
            // current: Ration Shop (FPS), previous: MLS
            stageAttributes = [
                "DateAssignedRS",
                "RSAssignedStatus",
                "MSID",
                "DateAssignedMLS",
                "MLSAssignedStatus",
            ];
            dateFields = ["DateAssignedRS", "DateAssignedMLS"];
        }

        const { count, rows } = await TagBox.findAndCountAll({
            attributes: [
                "TagBoxCode",
                "TagsCount",
                "TagBoxedDate",
                ...stageAttributes,
            ],
            where: whereClause,
            order: [["TagBoxCode", "ASC"]],
            limit,
            offset,
        });

        const data = rows.map((row) => {
            const plain = row.toJSON();
            const shifted = {
                ...plain,
                TagsCount: toNum(plain.TagsCount),
                TagBoxedDate: shiftIST(plain.TagBoxedDate),
            };
            dateFields.forEach((f) => {
                shifted[f] = shiftIST(plain[f]);
            });
            return shifted;
        });

        return res.status(200).json({
            success: true,
            data,
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) },
        });
    } catch (error) {
        console.error("getTagBoxesForEntity Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get Tag Boxes", error: error.message });
    }
};

/* ============ 7. Tags detail table for a selected box, within an entity ============ */
// NOTE: this one stays on TagsDatasTable. It lists individual tags (SLNo, EPC,
// InternalID1, UniqueSerialNo, CycleNo), which tagboxs does not have.
// It only runs after a box is selected (entity + TagBoxCode filter), so it is
// fast as long as tagsdatas is indexed on TagBoxCode / the entity column.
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
                "SLNo", "InternalID1", "EPC", "UniqueSerialNo", "CycleNo",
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

/* ============ 8. Main dashboard summary cards ============ */
const TAGBOX_TABLE = "tagboxs";

/*
 * Sector counts (rice mill / godown / MLS / FPS):
 *   total      = rows in the sector's master table
 *   assigned   = master rows that hold at least one tag box in tagboxs
 *                (idColumn matches one of the master's matchColumns, and statusColumn = '1')
 *   unassigned = total - assigned
 *
 * matchColumns: which master column(s) the tagboxs id refers to. The master tables
 * have both pcc_code and user_id, and it isn't clear which one tagboxs stores,
 * so both are tried. Once you confirm which one it is, keep only that one.
 * masterWhere: add a filter if a master table has an active / soft-delete flag.
 */
const SECTORS = {
    dept: {
        master: Dept,
        masterWhere: {},
        matchColumns: ["DeptID"],
        idColumn: "DepartmentID",
        statusColumn: "AssignedDeptStatus",
    },
    ricemill: {
        master: RiceMill,
        masterWhere: {},
        matchColumns: ["pcc_code", "user_id"],
        idColumn: "RicemillID",
        statusColumn: "AssignedRiceMillStatus",
    },
    godown: {
        master: Godown,
        masterWhere: {},
        matchColumns: ["pcc_code", "user_id"],
        idColumn: "FCIID",
        statusColumn: "FCIAssignedStatus",
    },
    mls: {
        master: MlsPoint,
        masterWhere: {},
        matchColumns: ["pcc_code", "user_id"],
        idColumn: "MSID",
        statusColumn: "MLSAssignedStatus",
    },
    fps: {
        master: FairPriceShop,
        masterWhere: {},
        matchColumns: ["pcc_code", "user_id"],
        idColumn: "RationShopID",
        statusColumn: "RSAssignedStatus",
    },
};

const buildSectorSummary = async (key) => {
    const { master, masterWhere, matchColumns, idColumn, statusColumn } = SECTORS[key];

    // Column/table names come from the constants above, never from request input.
    const assignedIds = literal(
        `(SELECT DISTINCT \`${idColumn}\` FROM \`${TAGBOX_TABLE}\` ` +
        `WHERE \`${statusColumn}\` = '1' AND \`${idColumn}\` IS NOT NULL AND \`${idColumn}\` <> '')`
    );

    const conditions = [];
    if (masterWhere && Object.keys(masterWhere).length) conditions.push(masterWhere);

    const [total, assigned] = await Promise.all([
        master.count({ where: masterWhere }),
        master.count({
            where: {
                [Op.and]: [
                    ...conditions,
                    { [Op.or]: matchColumns.map((c) => ({ [c]: { [Op.in]: assignedIds } })) },
                ],
            },
        }),
    ]);

    return { total, assigned, unassigned: Math.max(total - assigned, 0) };
};

/*
 * Per-stage counts. Chain: Dept -> Rice Mill -> Godown -> MLS -> Fair Price Shop.
 * "Assigned to X" means that stage's status flag is '1'. It is cumulative: a box or
 * tag that has already moved on to the godown still counts as assigned to the rice mill.
 *
 * The dashboard (getDashboardSummary) reads both numbers from tagboxs:
 *   boxes = boxes whose stage flag is '1'
 *   tags  = sum of those boxes' TagsCount
 * (countStageFromBoxes). countStageFromTags / getStageTagCounts count from tagsdata
 * instead and are kept, unused, in case you want to switch back.
 *
 * The two tables name the same flags differently, hence two maps.
 */
const STAGE_BOX_STATUS_COLUMNS = {
    dept: "AssignedDeptStatus",
    ricemill: "AssignedRiceMillStatus",
    godown: "FCIAssignedStatus",
    mls: "MLSAssignedStatus",
    fps: "RSAssignedStatus",
};

const STAGE_TAG_STATUS_COLUMNS = {
    dept: "DeptAssignedStatus",
    ricemill: "RMAssignedStatus",
    godown: "FCIAssignedStatus",
    mls: "MLSAssignedStatus",
    fps: "RSAssignedStatus",
};

// One pass over the table, one conditional SUM per stage.
const countByStage = async (model, statusColumns) => {
    const attributes = Object.entries(statusColumns).map(([key, column]) => [
        literal(`SUM(CASE WHEN \`${column}\` = '1' THEN 1 ELSE 0 END)`),
        key,
    ]);
    const rows = await model.findAll({ attributes, raw: true });
    const row = rows[0] || {};
    const result = {};
    Object.keys(statusColumns).forEach((key) => { result[key] = toNum(row[key]); });
    return result;
};

// Tags AND boxes per stage, both from tagsdata, in one pass:
//   tags  = tags whose stage flag is '1'
//   boxes = distinct TagBoxCode among those tags
// The box flags in tagboxs are not used for this: the Godown / MLS / FPS
// assignments only flag the tags (tagsdata), never the box rows, so counting
// tagboxs gave 0 boxes for those stages. Counting boxes from the tags keeps
// both numbers in step for every stage.
const countStageFromTags = async () => {
    const attributes = [];
    Object.entries(STAGE_TAG_STATUS_COLUMNS).forEach(([key, column]) => {
        attributes.push([literal(`SUM(CASE WHEN \`${column}\` = '1' THEN 1 ELSE 0 END)`), `${key}_tags`]);
        attributes.push([
            literal(`COUNT(DISTINCT CASE WHEN \`${column}\` = '1' AND \`TagBoxCode\` IS NOT NULL AND \`TagBoxCode\` <> '' THEN \`TagBoxCode\` END)`),
            `${key}_boxes`,
        ]);
    });
    const rows = await TagsDatasTable.findAll({ attributes, raw: true });
    const row = rows[0] || {};
    const tags = {};
    const boxes = {};
    Object.keys(STAGE_TAG_STATUS_COLUMNS).forEach((key) => {
        tags[key] = toNum(row[`${key}_tags`]);
        boxes[key] = toNum(row[`${key}_boxes`]);
    });
    return { tags, boxes };
};

// Boxes AND tags per stage from tagboxs, in one pass (used by the dashboard):
//   boxes = boxes whose stage flag is '1'
//   tags  = sum of TagsCount of those boxes
// tagboxs has one row per box (small table), so this is read live, no cache.
const countStageFromBoxes = async () => {
    const attributes = [];
    Object.entries(STAGE_BOX_STATUS_COLUMNS).forEach(([key, column]) => {
        attributes.push([literal(`SUM(CASE WHEN \`${column}\` = '1' THEN 1 ELSE 0 END)`), `${key}_boxes`]);
        attributes.push([
            literal(`SUM(CASE WHEN \`${column}\` = '1' THEN COALESCE(CAST(\`TagsCount\` AS UNSIGNED), 0) ELSE 0 END)`),
            `${key}_tags`,
        ]);
    });
    const rows = await TagBox.findAll({ attributes, raw: true });
    const row = rows[0] || {};
    const boxes = {};
    const tags = {};
    Object.keys(STAGE_BOX_STATUS_COLUMNS).forEach((key) => {
        boxes[key] = toNum(row[`${key}_boxes`]);
        tags[key] = toNum(row[`${key}_tags`]);
    });
    return { boxes, tags };
};

// The count scans the big tagsdata table, so cache it briefly. Repeated dashboard
// loads (and simultaneous ones) then share one scan instead of each hitting the database.
// Department / Rice Mill assignments clear it at once (see assignTagBoxesTo...);
// Godown / MLS / FPS assignments (mobile app) show within 15 s.
const STAGE_TAGS_TTL_MS = 15 * 1000;
const stageTagsCache = { data: null, at: 0, pending: null };

const getStageTagCounts = async () => {
    if (stageTagsCache.data && Date.now() - stageTagsCache.at < STAGE_TAGS_TTL_MS) {
        return stageTagsCache.data;
    }
    if (!stageTagsCache.pending) {
        stageTagsCache.pending = countStageFromTags()
            .then((data) => {
                stageTagsCache.data = data;
                stageTagsCache.at = Date.now();
                return data;
            })
            .finally(() => { stageTagsCache.pending = null; });
    }
    return stageTagsCache.pending;
};

/* GET /getDashboardSummary  ->  sector counts + per-stage tag box / tag counts (main dashboard) */
export const getDashboardSummary = async (req, res) => {
    try {
        const keys = Object.keys(SECTORS);

        // If only the stage counts fail (e.g. a timeout on the big table), still return everything
        // else, with those counts as null so the page shows a dash instead of a wrong number.
        // boxes and tags both come from tagboxs (flags + TagsCount)
        const stageCountsPromise = countStageFromBoxes().catch((error) => {
            console.error("getDashboardSummary tag counts Error:", error);
            return null;
        });

        const [sectorResults, stageCounts] = await Promise.all([
            Promise.all(keys.map(buildSectorSummary)),
            stageCountsPromise,
        ]);

        const data = {};
        keys.forEach((k, i) => { data[k] = sectorResults[i]; });

        // same response shape as before: { dept: { boxes, tags }, ricemill: ..., ... }
        data.stageAssignments = {};
        Object.keys(STAGE_BOX_STATUS_COLUMNS).forEach((key) => {
            data.stageAssignments[key] = {
                boxes: stageCounts ? stageCounts.boxes[key] : null,
                tags: stageCounts ? stageCounts.tags[key] : null,
            };
        });

        data.partial = stageCounts === null;
        data.asOf = new Date().toISOString();

        return res.status(200).json({ success: true, data });
    } catch (error) {
        // Full detail stays in the server log; the client gets a generic message.
        console.error("getDashboardSummary Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get dashboard summary" });
    }
};

/* GET /getSectorSummary/:sector  ->  one sector: ricemill | godown | mls | fps */
export const getSectorSummary = async (req, res) => {
    try {
        const key = String(req.params.sector || "").toLowerCase();
        if (!SECTORS[key]) {
            return res.status(400).json({ success: false, message: "Invalid sector. Use ricemill, godown, mls or fps" });
        }
        const summary = await buildSectorSummary(key);
        return res.status(200).json({ success: true, data: { sector: key, ...summary } });
    } catch (error) {
        console.error("getSectorSummary Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get sector summary" });
    }
};



export const getAvailableTagBoxTable = async (req, res) => {
    try {

        const tagBoxTable = await TagBox.findAll({
            where: {
                AssignedRiceMillStatus: "0"
            },
            order: [["TagsCount", "DESC"]]
        });

        return res.status(200).json({
            success: true,
            data: tagBoxTable
        });

    } catch (error) {

        console.error("Error fetching available TagBox:", error);

        return res.status(500).json({
            success: false,
            message: "An error occurred while fetching data.",
            error: error.message
        });
    }
};


export const getAssignedTagBoxTable = async (req, res) => {
    try {
        const tagBoxTable = await TagBox.findAll({
            where: {
                AssignedRiceMillStatus: "1"
            },
            order: [["AssignedRiceMillDate", "ASC"]]
        });
        res.json(tagBoxTable);
    } catch (error) {
        res.status(500).json({ message: 'An error occurred while fetching data.', error: error });
    }
}

export const getRMAssignedTagBoxTable = async (req, res) => {
    try {
        const ricemillID = req.params.ricemillID;
        const tagBoxTable = await TagBox.findAll({
            where: {
                RicemillID: ricemillID,
                AssignedRiceMillStatus: "1"
            },
            order: [["AssignedRiceMillDate", "ASC"]]
        });
        res.json(tagBoxTable);
    } catch (error) {
        res.status(500).json({ message: 'An error occurred while fetching data.', error: error });
    }
}

export const assignTagBoxesToRiceMill1 = async (req, res) => {
    try {

        const { tagBoxIDs, riceMillID } = req.body;

        // ============================================
        // VALIDATION
        // ============================================

        if (!riceMillID) {
            return res.status(400).json({
                success: false,
                message: "Rice Mill ID is required"
            });
        }

        if (!Array.isArray(tagBoxIDs) || tagBoxIDs.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one Tag Box must be selected"
            });
        }

        // ============================================
        // UPDATE
        // ============================================

        const [updatedCount] = await TagBox.update(
            {
                RicemillID: riceMillID,
                AssignedRiceMillDate: Sequelize.literal(
                    "CONVERT_TZ(NOW(), '+00:00', '+05:30')"
                ),
                AssignedRiceMillStatus: "1"
            },
            {
                where: {
                    TagBoxID: tagBoxIDs
                }
            }
        );

        return res.status(200).json({
            success: true,
            message: "Tag Boxes assigned successfully",
            updatedCount: updatedCount
        });

    } catch (error) {

        console.error(
            "Error assigning Tag Boxes:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "An error occurred while assigning Tag Boxes",
            error: error.message
        });
    }
};


export const updateUserSelected = async (req, res) => {

    try {

        const { TagBoxCode, UserSelected } = req.body;
        console.log('UserSelected', UserSelected)
        // -----------------------------------------
        // Validate TagBoxCode
        // -----------------------------------------
        if (!TagBoxCode || String(TagBoxCode).trim() === "") {

            return res.status(400).json({
                success: false,
                message: "TagBoxCode is required"
            });
        }


        // -----------------------------------------
        // Update
        // -----------------------------------------
        const [updatedRows] = await TagBox.update(
            {
                UserSelected: UserSelected
            },
            {
                where: {
                    TagBoxCode: String(TagBoxCode).trim()
                }
            }
        );

        // -----------------------------------------
        // TagBox not found
        // -----------------------------------------
        if (updatedRows === 0) {

            return res.status(404).json({
                success: false,
                message: "TagBoxCode not found"
            });
        }

        return res.json({
            success: true,
            message: "UserSelected updated successfully",
            TagBoxCode: TagBoxCode,
            UserSelected: UserSelected
        });

    } catch (error) {

        console.error(
            "updateUserSelected error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "An error occurred while updating UserSelected.",
            error: error.message
        });
    }
};

const TBX_DATE_COLS = [
    "TagBoxedDate",
    "AssinedDeptDate",
    "AssignedRiceMillDate",
    "DateAssignedFCI",
    "DateAssignedMLS",
    "DateAssignedRS",
];
const TBX_TEXT_COLS = [
    "TagBoxCode",
    "TagsCount",
    "DepartmentID",
    "AssignedDeptStatus",
    "RicemillID",
    "AssignedRiceMillStatus",
    "FCIID",
    "FCIAssignedStatus",
    "MSID",
    "MLSAssignedStatus",
    "RationShopID",
    "RSAssignedStatus",
    "UserSelected",
];

const tbxIsOn = (col) => ({ [col]: "1" });
const tbxIsOff = (col) => ({ [Op.or]: [{ [col]: { [Op.ne]: "1" } }, { [col]: null }] });

// the furthest stage reached decides where the box is now
const TBX_STAGE_WHERE = {
    fps: [tbxIsOn("RSAssignedStatus")],
    mls: [tbxIsOn("MLSAssignedStatus"), tbxIsOff("RSAssignedStatus")],
    godown: [tbxIsOn("FCIAssignedStatus"), tbxIsOff("MLSAssignedStatus"), tbxIsOff("RSAssignedStatus")],
    ricemill: [tbxIsOn("AssignedRiceMillStatus"), tbxIsOff("FCIAssignedStatus"), tbxIsOff("MLSAssignedStatus"), tbxIsOff("RSAssignedStatus")],
    dept: [tbxIsOn("AssignedDeptStatus"), tbxIsOff("AssignedRiceMillStatus"), tbxIsOff("FCIAssignedStatus"), tbxIsOff("MLSAssignedStatus"), tbxIsOff("RSAssignedStatus")],
    store: [tbxIsOff("AssignedDeptStatus")],
};

export const getTagBoxesAll = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 5000);
        const offset = (page - 1) * limit;
        const search = String(req.query.search || "").trim();
        const stage = String(req.query.stage || "").trim().toLowerCase();

        const and = [];
        if (TBX_STAGE_WHERE[stage]) and.push(...TBX_STAGE_WHERE[stage]);
        if (search) {
            const term = `%${search}%`;
            and.push({
                [Op.or]: ["TagBoxCode", "DepartmentID", "RicemillID", "FCIID", "MSID", "RationShopID"].map((c) => ({
                    [c]: { [Op.like]: term },
                })),
            });
        }

        const { count, rows } = await TagBox.findAndCountAll({
            attributes: [
                ...TBX_TEXT_COLS,
                ...TBX_DATE_COLS.map((c) => [
                    Sequelize.fn("DATE_FORMAT", Sequelize.col(c), "%Y-%m-%d %H:%i:%s"),
                    c,
                ]),
            ],
            where: and.length ? { [Op.and]: and } : {},
            order: [[Sequelize.col("TagBoxedDate"), "DESC"], ["TagBoxCode", "DESC"]],
            limit,
            offset,
            raw: true,
        });

        return res.status(200).json({
            success: true,
            data: rows,
            pagination: { totalRecords: count, currentPage: page, totalPages: Math.ceil(count / limit) },
        });
    } catch (error) {
        console.error("getTagBoxesAll Error:", error);
        return res.status(500).json({ success: false, message: "Failed to get Tag Boxes", error: error.message });
    }
};
