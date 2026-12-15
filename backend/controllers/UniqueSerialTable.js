import UniqueSerialTable from "../models/UniqueSerialTableModel.js";


import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";
import fns from 'date-fns';
import { db, aesKey, aesOptions } from '../config/database.js';
import multer from 'multer';
import geolib from 'geolib';
import CryptoJS from "crypto-js";

export const getPaginatedTags1 = async (req, res) => {
    try {
        const { start = 0, length = 10, draw = 0, search = {} } = req.body;
        const searchValue = search.value.trim() || "";
        const offset = parseInt(start, 10);
        const limit = parseInt(length, 10);
        /** 🔹 Base condition (ACTIVE DISPATCH ONLY) */
        let whereClause = {
        };
        /** 🔹 Global search */
        if (searchValue) {
            whereClause = {
                [Op.or]: [
                    { UniqueSerialNo: { [Op.like]: `%${searchValue}%` } },
                    { DateCreated: { [Op.like]: `%${searchValue}%` } }
                ]
            };
        }

        /** 🔹 Total active records (no search) */
        const recordsTotal = await UniqueSerialTable.count({
            where: whereClause
        });
        /** 🔹 Paginated + ordered data */
        const { count: recordsFiltered, rows } =
            await UniqueSerialTable.findAndCountAll({
                where: whereClause,
                offset,
                raw: true,
                limit,
                order: [
                    // 1️⃣ Today's dispatch first
                    //[
                    //    Sequelize.literal(`
                    //    CASE 
                    //        WHEN DATE(DateAssigned) = CURDATE() THEN 0 
                    //        ELSE 1 
                    //    END
                    //`),
                    //    'ASC'
                    //],
                    // 2️⃣ Latest dispatch on top
                    ['UniqueSerialNo', 'ASC']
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

export const getPaginatedTags = async (req, res) => {
    try {
        const { start = 0, length = 10, draw = 0, search = {} } = req.body;
        const searchValue = search.value.trim() || "";
        const offset = parseInt(start, 10);
        const limit = parseInt(length, 10);

        /** 🔹 Base condition (ACTIVE DISPATCH ONLY) */
        let whereClause = {};

        /** 🔹 Global search */
        if (searchValue) {
            whereClause = {
                [Op.or]: [
                    { UniqueSerialNo: { [Op.like]: `%${searchValue}%` } },
                    { DateCreated: { [Op.like]: `%${searchValue}%` } }
                ]
            };
        }

        /** 🔹 Total active records (no search) */
        const recordsTotal = await UniqueSerialTable.count({
            where: whereClause
        });

        /** 🔹 Paginated + ordered data */
        const { count: recordsFiltered, rows } =
            await UniqueSerialTable.findAndCountAll({
                where: whereClause,
                offset,
                raw: true,
                limit,
                order: [
                    ['UniqueSerialNo', 'ASC']
                ]
            });

        /** 🔹 Adjust DateCreated by IST offset (same as getAllFromToPaginatedTags) */
        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
        const data = rows.map((row) => ({
            ...row,
            DateCreated: row.DateCreated
                ? new Date(new Date(row.DateCreated).getTime() - IST_OFFSET_MS)
                : row.DateCreated,
        }));

        /** 🔹 DataTables response */
        return res.json({
            draw: Number(draw),
            recordsTotal,
            recordsFiltered: searchValue ? recordsFiltered : recordsTotal,
            data
        });
    } catch (error) {
        console.error("getPaginatedTags error:", error);
        return res.status(500).json({
            message: "Internal Server Error"
        });
    }
};

export const getUniqueSerialByNumber = async (req, res) => {
    try {
        const uniqueSerialNo = String(req.params.uniqueSerialNo || "").trim();

        if (!uniqueSerialNo) {
            return res.status(400).json({
                success: false,
                message: "UniqueSerialNo is required"
            });
        }

        const record = await UniqueSerialTable.findOne({
            where: {
                UniqueSerialNo: uniqueSerialNo
            },
            raw: true
        });

        if (!record) {
            return res.status(404).json({
                success: false,
                message: "No record found for the given UniqueSerialNo",
                data: null
            });
        }

        // Adjust DateCreated by IST offset, if required
        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const data = {
            ...record,
            DateCreated: record.DateCreated
                ? new Date(
                    new Date(record.DateCreated).getTime() - IST_OFFSET_MS
                )
                : record.DateCreated
        };

        return res.status(200).json({
            success: true,
            message: "Record fetched successfully",
            data
        });

    } catch (error) {
        console.error("getUniqueSerialByNumber error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

/*export const createUniqueSerial = async (req, res) => {
    try {
        const {Year, Type, MaxNos} = req.body;

        console.log(MaxNos,'MaxNos');

        const prefix = "AP";
        const yy = Year.toString().slice(-2);

        // ✅ Get last number for this year + type
        const lastRecord = await UniqueSerialTable.findOne({
            where: {
                UniqueSerialNo: {
                    [Op.like]: `${prefix}${yy}${Type}%`
                }
            },
            order: [["UniqueSerialNo", "DESC"]]
        });

        let lastNumber = 0;

        if (lastRecord) {
            const lastSerial = lastRecord.UniqueSerialNo;
            lastNumber = parseInt(lastSerial.substring(5)); // extract numeric part
        }

        // ✅ Generate new serials
        const records = [];

        for (let i = 1; i <= MaxNos; i++) {
            const nextNo = lastNumber + i;

            const running = nextNo.toString().padStart(9, "0");

            const serial = `${prefix}${yy}${Type}${running}`;

            records.push({
                UniqueSerialNo: serial,
                DateCreated: new Date()
            });
        }

        // ✅ Bulk insert
        await UniqueSerialTable.bulkCreate(records);

        res.json({
            message: "Created",
            count: records.length,
            data: records
        });

    } catch (error) {
        res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};*/

/*export const createUniqueSerial = async (req, res) => {
    //format AP-YY-Season
    try {
        const { Year, Type, MaxNos, ToNos } = req.body; // MaxNos = From, ToNos = To

        const prefix = "AP";
        const yy = Year.toString().slice(-2);

        // Extract numeric parts from the From/To serials sent by the frontend
        const fromSerial = String(MaxNos);
        const toSerial = String(ToNos);

        const expectedPrefix = `${prefix}${yy}${Type}`;

        if (!fromSerial.startsWith(expectedPrefix) || !toSerial.startsWith(expectedPrefix)) {
            return res.status(400).json({
                message: `From/To serials must start with ${expectedPrefix}`
            });
        }

        const fromNum = parseInt(fromSerial.substring(expectedPrefix.length), 10);
        const toNum = parseInt(toSerial.substring(expectedPrefix.length), 10);

        if (!Number.isInteger(fromNum) || !Number.isInteger(toNum) || toNum < fromNum) {
            return res.status(400).json({
                message: "Invalid From/To serial range"
            });
        }

        // ✅ IST-adjusted timestamp
        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
        const now = new Date();
        const assignedDateForStorage = new Date(now.getTime() + IST_OFFSET_MS);

        // ✅ Generate every serial in the inclusive range
        const records = [];
        for (let n = fromNum; n <= toNum; n++) {
            const running = n.toString().padStart(9, "0");
            const serial = `${expectedPrefix}${running}`;
            records.push({
                UniqueSerialNo: serial,
                DateCreated: assignedDateForStorage
            });
        }

        // ✅ Bulk insert, ignore duplicates so re-generation of an existing range doesn't crash
        await UniqueSerialTable.bulkCreate(records, { ignoreDuplicates: true });

        res.json({
            message: "Created",
            count: records.length,
            data: records
        });

    } catch (error) {
        res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};*/


export const createUniqueSerial1 = async (req, res) => {
    try {
        const { MaxNos, ToNos } = req.body; // From and To

        const prefix = "APRFID-";

        const fromNum = Number(MaxNos);
        const toNum = Number(ToNos);

        // Validate range
        if (
            !Number.isSafeInteger(fromNum) ||
            !Number.isSafeInteger(toNum) ||
            fromNum < 1 ||
            toNum < fromNum
        ) {
            return res.status(400).json({
                message: "Invalid From/To serial range"
            });
        }

        // IST timestamp
        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
        const now = new Date();
        const assignedDateForStorage = new Date(
            now.getTime() + IST_OFFSET_MS
        );

        // Generate serial numbers
        const records = [];

        for (let n = fromNum; n <= toNum; n++) {
            const serial = `${prefix}${n.toString().padStart(8, "0")}`;

            records.push({
                UniqueSerialNo: serial,
                DateCreated: assignedDateForStorage
            });
        }

        // Bulk insert
        await UniqueSerialTable.bulkCreate(records, {
            ignoreDuplicates: true
        });

        return res.json({
            message: "Created",
            count: records.length,
            data: records
        });

    } catch (error) {
        return res.status(500).json({
            message: "Internal server error",
            error: error.message
        });
    }
};


/*export const createUniqueSerial = async (req, res) => {
    try {
        const { MaxNos, ToNos } = req.body;

        const prefix = "APRFID-";

        // Convert input values to numbers
        const fromNum = Number(String(MaxNos).trim());
        const toNum = Number(String(ToNos).trim());

        // Validate range
        if (
            !Number.isSafeInteger(fromNum) ||
            !Number.isSafeInteger(toNum) ||
            fromNum < 1 ||
            toNum < fromNum
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid From/To serial range"
            });
        }

        // Prevent excessively large requests
        const totalCount = toNum - fromNum + 1;

        if (totalCount > 10000) {
            return res.status(400).json({
                success: false,
                message: "Maximum 10000 serial numbers allowed per request"
            });
        }

        // Generate serial numbers
        const records = [];

        for (let n = fromNum; n <= toNum; n++) {
            records.push({
                UniqueSerialNo: `${prefix}${String(n).padStart(8, "0")}`,
                DateCreated: new Date()
            });
        }

        // Check existing serial numbers
        const existingRecords = await UniqueSerialTable.findAll({
            attributes: ["UniqueSerialNo"],
            where: {
                UniqueSerialNo: records.map(r => r.UniqueSerialNo)
            },
            raw: true
        });

        const existingSet = new Set(
            existingRecords.map(r => r.UniqueSerialNo)
        );

        // Filter only new records
        const newRecords = records.filter(
            r => !existingSet.has(r.UniqueSerialNo)
        );

        // Insert new records
        if (newRecords.length > 0) {
            await UniqueSerialTable.bulkCreate(newRecords);
        }

        return res.status(200).json({
            success: true,
            message: "Serial number generation completed",
            requestedFrom: fromNum,
            requestedTo: toNum,
            requestedCount: totalCount,
            insertedCount: newRecords.length,
            alreadyExistsCount: existingRecords.length,
            data: newRecords
        });

    } catch (error) {
        console.error("createUniqueSerial ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};*/



/*export const getAllFromToPaginatedTags = async (req, res) => {
    const {fromUnique, toUnique} = req.params;
    try {
        const vehicleTable = await UniqueSerialTable.findAll({
            where: {
                UniqueSerialNo: {
                    [Op.between]: [fromUnique, toUnique]
                }
            }
        });
        return res.json(vehicleTable);
    } catch (error) {
        console.error('getAllFromToPaginatedTags error:', error);
        return res.status(500).json({message: error.message});
    }
};*/

export const getAllFromToPaginatedTags = async (req, res) => {
    const { fromUnique, toUnique } = req.params;
    try {
        const rows = await UniqueSerialTable.findAll({
            where: {
                UniqueSerialNo: {
                    [Op.between]: [fromUnique, toUnique]
                }
            }
        });

        const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

        const data = rows.map((row) => {
            const plain = row.toJSON();
            return {
                ...plain,
                DateCreated: plain.DateCreated
                    ? new Date(new Date(plain.DateCreated).getTime() - IST_OFFSET_MS)
                    : plain.DateCreated,
            };
        });

        return res.json(data);
    } catch (error) {
        console.error('getAllFromToPaginatedTags error:', error);
        return res.status(500).json({ message: error.message });
    }
};


//import UniqueSerialTable from "../models/UniqueSerialTableModel.js";
import TagsDatasTable from "../models/TagsDataTableModel.js";
import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";

export const getTagDetailsByUniqueSerialNo = async (req, res) => {
    try {

        // 1. Get UniqueSerialNo
        const uniqueSerialNo = String(
            req.params?.uniqueSerialNo || ""
        ).trim();

        if (!uniqueSerialNo) {
            return res.status(400).json({
                success: false,
                message: "UniqueSerialNo is required"
            });
        }

        // 2. Find UniqueSerialNo record
        const uniqueSerialRecord = await UniqueSerialTable.findOne({

            where: {
                UniqueSerialNo: uniqueSerialNo
            },

            raw: true

        });

        if (!uniqueSerialRecord) {
            return res.status(404).json({
                success: false,
                message: "UniqueSerialNo not found",
                UniqueSerialNo: uniqueSerialNo
            });
        }

        // 3. Find corresponding TagsData record
        const tagsData = await TagsDatasTable.findAll({

            where: {
                UniqueSerialNo: uniqueSerialNo
            },

            raw: true

        });

        if (!tagsData || tagsData.length === 0) {
            return res.status(404).json({
                success: false,
                message: "UniqueSerialNo found, but no TagsData record exists",
                UniqueSerialNo: uniqueSerialNo,
                UniqueSerialData: uniqueSerialRecord
            });
        }

        // 4. Get InternalID1 values from TagsData
        const internalIDs = [
            ...new Set(
                tagsData
                    .map(item => String(item.InternalID1 || "").trim())
                    .filter(Boolean)
            )
        ];

        // 5. Find assignment history using InternalID1
        let assignmentHistory = [];

        if (internalIDs.length > 0) {

            assignmentHistory = await TagsAssignedHistory.findAll({

                where: {
                    InternalID1: internalIDs
                },

                order: [
                    ["SlNo", "DESC"]
                ],

                raw: true

            });

        }

        // 6. Attach history to corresponding TagsData records
        const tagsWithHistory = tagsData.map(tag => {

            const tagHistory = assignmentHistory.filter(
                history =>
                    String(history.InternalID1) ===
                    String(tag.InternalID1)
            );

            return {
                ...tag,
                AssignmentHistory: tagHistory
            };

        });

        // 7. Final response
        return res.status(200).json({

            success: true,

            message: "Tag details fetched successfully",

            UniqueSerialNo: uniqueSerialNo,

            UniqueSerialData: uniqueSerialRecord,

            TagsDataCount: tagsData.length,

            HistoryCount: assignmentHistory.length,

            data: tagsWithHistory

        });

    } catch (error) {

        console.error("getTagDetailsByUniqueSerialNo ERROR:", {
            message: error.message,
            stack: error.stack
        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }
};


/* =====================================================================
 * controllers/UniqueSerialTable.js
 *
 * 1. DELETE your current `export const createUniqueSerial = ...` (the active one,
 *    not the commented-out copies) and any earlier paste of this block, then paste
 *    everything below at the END of the file.
 * 2. Needs, already imported in this file:
 *      UniqueSerialTable  (../models/UniqueSerialTableModel.js)
 *      TagsDatasTable     (../models/TagsDataTableModel.js)
 *      { Op, QueryTypes } from "sequelize"
 *      { db }             from '../config/database.js'
 * 3. Run backend/paste_ready/uniqueserial_settings.sql once.
 *
 * Serial format: every save from the page INSERTS a new row in
 * uniqueserialsettings and makes it the active one (IsActive = '1').
 * All Generates use the active row until the format is changed again.
 * ===================================================================== */

const SETTINGS_TABLE = "settings";
const MAX_PER_REQUEST = 10000;
const IST_OFFSET_MS_US = 5.5 * 60 * 60 * 1000;
const shiftUS = (d) => (d ? new Date(new Date(d).getTime() - IST_OFFSET_MS_US) : d);
const COPY_COLUMNS = "MaxCount, BoxPrefix, BoxDateFormat, BoxDigits, ImageDashboard, LoginRequired";
// Prefixes may only use A-Z, 0-9, "-" and "/" (no % or _, so they are safe inside LIKE).
const PREFIX_RE = /^[A-Z0-9][A-Z0-9/-]{0,19}$/;
const CSNO_RE = /^[A-Za-z0-9][A-Za-z0-9/._-]{0,99}$/;
const COLUMN_MAX = 32; // UniqueSerialNo and SeasonURfid are varchar(32)

const pad = (n, digits) => String(n).padStart(digits, "0");
const toInt = (v) => {
    const s = String(v === undefined || v === null ? "" : v).trim();
    return /^\d{1,15}$/.test(s) ? Number(s) : NaN;
};

const SETTINGS_COLUMNS =
    "SlNo, SerialPrefix, SerialDigits, SerialStartNo, CSNo, SeasonPrefix, SeasonDigits, SeasonStartNo, SeasonEndNo, " +
    "Status AS IsActive, SerialUpdatedBy AS CreatedBy, SerialUpdatedOn AS CreatedOn";

const HAS_SERIAL = "SerialPrefix IS NOT NULL AND SerialPrefix <> '' AND SerialDigits > 0";



const toSettings = (r) => {
    const s = {
        SlNo: Number(r.SlNo),
        SerialPrefix: r.SerialPrefix,
        SerialDigits: Number(r.SerialDigits),
        SerialStartNo: Number(r.SerialStartNo) || 1,
        CSNo: r.CSNo,
        SeasonPrefix: r.SeasonPrefix,
        SeasonDigits: Number(r.SeasonDigits),
        SeasonStartNo: Number(r.SeasonStartNo) || 1,
        SeasonEndNo: Number(r.SeasonEndNo) || 0, // 0 = no range given (older records)
        IsActive: String(r.IsActive),
        CreatedBy: r.CreatedBy,
        CreatedOn: shiftUS(r.CreatedOn),
    };
    // the Season URFID range as the government gives it, e.g. AP26K000301001 to AP26K000304500
    s.SeasonFrom = `${s.SeasonPrefix}${pad(s.SeasonStartNo, s.SeasonDigits)}`;
    s.SeasonTo = s.SeasonEndNo > 0 ? `${s.SeasonPrefix}${pad(s.SeasonEndNo, s.SeasonDigits)}` : null;
    return s;
};

// "AP26K000301001" -> { prefix: "AP26K", digits: 9, number: 301001 }
// The number is the run of digits at the end; everything before it is the prefix.
const splitUrfid = (value) => {
    const v = String(value || "").trim().toUpperCase();
    const m = v.match(/^([A-Z0-9/-]*?[A-Z/-])?(\d+)$/);
    if (!m || v.length > COLUMN_MAX) return null;
    return { prefix: m[1] || "", digits: m[2].length, number: Number(m[2]) };
};

// the format in use = newest active row (null until the first format is saved)
const readSettings = async (transaction) => {
    const rows = await db.query(
        `SELECT ${SETTINGS_COLUMNS} FROM \`${SETTINGS_TABLE}\`
        WHERE Status = '1' AND ${HAS_SERIAL} ORDER BY SlNo DESC LIMIT 1`,
        { type: QueryTypes.SELECT, transaction }
    );
    return rows.length ? toSettings(rows[0]) : null;
};

// Highest running number already used for prefix + digits in a column (0 if none).
// `column` is "UniqueSerialNo" or "SeasonURfid" only, never from the request.
const maxNumberFor = async (column, prefix, digits, transaction) => {
    const rows = await db.query(
        `SELECT MAX(CAST(SUBSTRING(\`${column}\`, :start) AS UNSIGNED)) AS maxNo
         FROM uniqueserial
         WHERE \`${column}\` LIKE :like
           AND CHAR_LENGTH(\`${column}\`) = :len
           AND SUBSTRING(\`${column}\`, :start) REGEXP '^[0-9]+$'`,
        {
            replacements: { start: prefix.length + 1, like: `${prefix}%`, len: prefix.length + digits },
            type: QueryTypes.SELECT,
            transaction,
        }
    );
    return Number(rows[0] && rows[0].maxNo) || 0;
};

// next number to use: after the highest one already generated, but never below the start number
const nextSerialNoFor = async (s, transaction) =>
    Math.max((await maxNumberFor("UniqueSerialNo", s.SerialPrefix, s.SerialDigits, transaction)) + 1, s.SerialStartNo);

// Season URFID: only numbers inside the given range [SeasonStartNo, SeasonEndNo] count.
// Returns { next, remaining, exhausted }. next = after the highest one used in the range.
const seasonStateFor = async (s, transaction) => {
    if (!(s.SeasonEndNo >= s.SeasonStartNo)) return { next: null, remaining: 0, exhausted: true, noRange: true };
    const rows = await db.query(
        `SELECT MAX(CAST(SUBSTRING(SeasonURfid, :start) AS UNSIGNED)) AS maxNo
         FROM uniqueserial
         WHERE SeasonURfid LIKE :like
           AND CHAR_LENGTH(SeasonURfid) = :len
           AND SUBSTRING(SeasonURfid, :start) REGEXP '^[0-9]+$'
           AND CAST(SUBSTRING(SeasonURfid, :start) AS UNSIGNED) BETWEEN :from AND :to`,
        {
            replacements: {
                start: s.SeasonPrefix.length + 1,
                like: `${s.SeasonPrefix}%`,
                len: s.SeasonPrefix.length + s.SeasonDigits,
                from: s.SeasonStartNo,
                to: s.SeasonEndNo,
            },
            type: QueryTypes.SELECT,
            transaction,
        }
    );
    const maxUsed = Number(rows[0] && rows[0].maxNo) || 0;
    const next = maxUsed >= s.SeasonStartNo ? maxUsed + 1 : s.SeasonStartNo;
    const remaining = Math.max(s.SeasonEndNo - next + 1, 0);
    return { next, remaining, exhausted: remaining === 0, noRange: false };
};

const validateSettings = (body) => {
    const optionalStart = (v) => (String(v === undefined || v === null ? "" : v).trim() === "" ? 1 : toInt(v));
    const s = {
        SerialPrefix: String(body.SerialPrefix || "").trim().toUpperCase(),
        SerialDigits: toInt(body.SerialDigits),
        SerialStartNo: optionalStart(body.SerialStartNo),
        CSNo: String(body.CSNo || "").trim(),
    };

    // Season URFID range exactly as given, e.g. SeasonFrom AP26K000301001, SeasonTo AP26K000304500
    const sf = splitUrfid(body.SeasonFrom);
    const st = splitUrfid(body.SeasonTo);
    if (!sf) return { error: "Enter the Season URFID From (e.g. AP26K000301001)" };
    if (!st) return { error: "Enter the Season URFID To (e.g. AP26K000304500)" };
    if (sf.prefix !== st.prefix || sf.digits !== st.digits) {
        return { error: "Season URFID From and To must have the same format (same letters and same length)" };
    }
    if (st.number < sf.number) return { error: "Season URFID To must be greater than or equal to From" };
    s.SeasonPrefix = sf.prefix;
    s.SeasonDigits = sf.digits;
    s.SeasonStartNo = sf.number;
    s.SeasonEndNo = st.number;

    if (!PREFIX_RE.test(s.SerialPrefix)) return { error: "Serial prefix: 1-20 characters, only A-Z, 0-9, - and /" };
    if (!(s.SerialDigits >= 1 && s.SerialDigits <= 12)) return { error: "Serial digits must be between 1 and 12" };
    if (s.SerialPrefix.length + s.SerialDigits > COLUMN_MAX) return { error: `Serial prefix + digits must be at most ${COLUMN_MAX} characters` };
    if (!(s.SerialStartNo >= 1) || String(s.SerialStartNo).length > s.SerialDigits) {
        return { error: `Serial start number must be 1 or more and fit in ${s.SerialDigits || "the"} digits` };
    }
    if (!CSNO_RE.test(s.CSNo)) return { error: "CS No: 1-100 characters, only letters, numbers, / . _ -" };
    if (s.SeasonPrefix.length > 20) return { error: "Season URFID letters part is too long (max 20 characters)" };
    if (s.SeasonDigits > 15) return { error: "Season URFID number part is too long (max 15 digits)" };
    return { settings: s };
};

/* GET /uniqueSerialRoutes/getSerialSettings
 * -> { success, data: { settings | null, lastSerial, nextSerialNo, nextSeasonNo } }
 * settings is null until the first format is saved from the page. */
export const getSerialSettings = async (req, res) => {
    try {
        const settings = await readSettings();
        if (!settings) {
            return res.json({ success: true, data: { settings: null, lastSerial: null, nextSerialNo: null, season: null } });
        }

        const [lastSerialNo, season] = await Promise.all([
            maxNumberFor("UniqueSerialNo", settings.SerialPrefix, settings.SerialDigits),
            seasonStateFor(settings),
        ]);

        let lastSerial = null;
        if (lastSerialNo > 0) {
            const row = await UniqueSerialTable.findOne({
                where: { UniqueSerialNo: `${settings.SerialPrefix}${pad(lastSerialNo, settings.SerialDigits)}` },
                raw: true,
            });
            if (row) lastSerial = { ...row, DateCreated: shiftUS(row.DateCreated), number: lastSerialNo };
        }

        return res.json({
            success: true,
            data: {
                settings,
                lastSerial,
                nextSerialNo: Math.max(lastSerialNo + 1, settings.SerialStartNo),
                // { next, nextText, remaining, exhausted, noRange }
                season: {
                    ...season,
                    nextText: season.next && !season.exhausted
                        ? `${settings.SeasonPrefix}${pad(season.next, settings.SeasonDigits)}`
                        : null,
                },
            },
        });
    } catch (error) {
        console.error("getSerialSettings ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to read serial settings" });
    }
};

/* POST /uniqueSerialRoutes/saveSerialSettings
 * body: { SerialPrefix, SerialDigits, SerialStartNo?, CSNo, SeasonFrom, SeasonTo, UserName }
 * Updates the active settings row (Status = '1') with the new serial format.
 * The previous values are kept as a history copy (Status = '0').
 * All other settings (tag box, login switches, session timeout ...) stay in the active row. */
export const saveSerialSettings = async (req, res) => {
    const { settings, error } = validateSettings(req.body || {});
    if (error) return res.status(400).json({ success: false, message: error });

    const userName = String((req.body && req.body.UserName) || "").trim().slice(0, 100) || null;

    const t = await db.transaction();
    try {
        const active = await db.query(
            `SELECT SlNo, SerialPrefix FROM \`${SETTINGS_TABLE}\` WHERE Status = '1' ORDER BY SlNo DESC LIMIT 1 FOR UPDATE`,
            { type: QueryTypes.SELECT, transaction: t }
        );
        if (!active.length) {
            await t.rollback();
            return res.status(404).json({ success: false, message: "No active settings row (settings.Status = '1')" });
        }
        const activeId = active[0].SlNo;

        // 1. history: copy the current serial format as an old row (only if one was set)
        if (active[0].SerialPrefix) {
            const cols = (await db.query(`SHOW COLUMNS FROM \`${SETTINGS_TABLE}\``, { type: QueryTypes.SELECT, transaction: t }))
                .map((c) => c.Field)
                .filter((c) => c !== "SlNo" && c !== "Status" && c !== "TokenSecret");
            const list = cols.map((c) => `\`${c}\``).join(", ");
            await db.query(
                `INSERT INTO \`${SETTINGS_TABLE}\` (${list}, Status)
                 SELECT ${list}, '0' FROM \`${SETTINGS_TABLE}\` WHERE SlNo = :activeId`,
                { replacements: { activeId }, type: QueryTypes.INSERT, transaction: t }
            );
        }

        // 2. the active row gets the new serial format (same row, other settings untouched)
        await db.query(
            `UPDATE \`${SETTINGS_TABLE}\`
             SET SerialPrefix = :SerialPrefix, SerialDigits = :SerialDigits, SerialStartNo = :SerialStartNo,
                 CSNo = :CSNo, SeasonPrefix = :SeasonPrefix, SeasonDigits = :SeasonDigits,
                 SeasonStartNo = :SeasonStartNo, SeasonEndNo = :SeasonEndNo,
                 SerialUpdatedBy = :UpdatedBy, SerialUpdatedOn = NOW()
             WHERE SlNo = :activeId`,
            { replacements: { ...settings, UpdatedBy: userName, activeId }, type: QueryTypes.UPDATE, transaction: t }
        );
        const saved = await readSettings(t);
        await t.commit();

        return res.json({ success: true, message: "Serial format saved", data: saved });
    } catch (err) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        console.error("saveSerialSettings ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to save serial settings" });
    }
};
/* GET /uniqueSerialRoutes/getSerialSettingsHistory  -> every saved format, newest first */
export const getSerialSettingsHistory = async (req, res) => {
    try {
        const rows = await db.query(
            `SELECT ${SETTINGS_COLUMNS} FROM \`${SETTINGS_TABLE}\`
             WHERE ${HAS_SERIAL}
             ORDER BY SerialUpdatedOn DESC, SlNo DESC LIMIT 200`,
            { type: QueryTypes.SELECT }
        );
        return res.json({ success: true, data: rows.map(toSettings) });
    } catch (error) {
        console.error("getSerialSettingsHistory ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to read serial format history" });
    }
};

/* POST /uniqueSerialRoutes/createUniqueSerial
 * body: { FromNo, ToNo }   (MaxNos / ToNos still accepted)
 *
 * Creates <SerialPrefix><FromNo..ToNo> in the saved format. Every new serial gets
 * the saved CSNo and the next Season URFID from the government range
 * (SeasonFrom .. SeasonTo), one after another. Nothing is created when the range
 * does not have enough Season URFIDs left; then the range must be changed.
 * Serials that already exist are skipped (they keep their CSNo / Season URFID). */
export const createUniqueSerial = async (req, res) => {
    const body = req.body || {};
    const fromNum = toInt(body.FromNo !== undefined ? body.FromNo : body.MaxNos);
    const toNum = toInt(body.ToNo !== undefined ? body.ToNo : body.ToNos);

    if (!(fromNum >= 1) || !(toNum >= fromNum)) {
        return res.status(400).json({ success: false, message: "Invalid From/To serial range" });
    }
    const totalCount = toNum - fromNum + 1;
    if (totalCount > MAX_PER_REQUEST) {
        return res.status(400).json({ success: false, message: `Maximum ${MAX_PER_REQUEST} serial numbers allowed per request` });
    }

    const t = await db.transaction();
    try {
        const settings = await readSettings(t);
        if (!settings) {
            await t.rollback();
            return res.status(400).json({ success: false, message: "No serial format set. Enter the serial format first" });
        }
        const { SerialPrefix, SerialDigits, CSNo, SeasonPrefix, SeasonDigits } = settings;

        if (String(toNum).length > SerialDigits) {
            await t.rollback();
            return res.status(400).json({ success: false, message: `To number has more than ${SerialDigits} digits` });
        }

        const serialOf = (n) => `${SerialPrefix}${pad(n, SerialDigits)}`;
        const wanted = [];
        for (let n = fromNum; n <= toNum; n++) wanted.push(serialOf(n));

        const existing = await UniqueSerialTable.findAll({
            attributes: ["UniqueSerialNo"],
            where: { UniqueSerialNo: { [Op.in]: wanted } },
            raw: true,
            transaction: t,
        });
        const existingSet = new Set(existing.map((r) => String(r.UniqueSerialNo).toUpperCase()));
        const toCreate = wanted.filter((s) => !existingSet.has(s.toUpperCase()));

        if (toCreate.length === 0) {
            await t.rollback();
            return res.json({
                success: true,
                message: "All serial numbers in this range already exist",
                requestedFrom: serialOf(fromNum), requestedTo: serialOf(toNum),
                requestedCount: totalCount, insertedCount: 0, alreadyExistsCount: existing.length,
                CSNo, data: [],
            });
        }

        const season = await seasonStateFor(settings, t);
        if (season.noRange || season.exhausted) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                seasonExhausted: true,
                message: season.noRange
                    ? "No Season URFID range is set. Change the Season URFID range (From - To) first."
                    : `All Season URFIDs from ${settings.SeasonFrom} to ${settings.SeasonTo} are used. Change the Season URFID range to generate more serial numbers.`,
            });
        }
        if (toCreate.length > season.remaining) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                message: `Only ${season.remaining} Season URFID(s) left in ${settings.SeasonFrom} to ${settings.SeasonTo}, ` +
                    `but ${toCreate.length} new serial numbers were requested. Generate ${season.remaining} or fewer, or change the Season URFID range.`,
                seasonRemaining: season.remaining,
            });
        }
        const seasonStart = season.next;

        const seasonOf = (n) => `${SeasonPrefix}${pad(n, SeasonDigits)}`;
        const seasonList = toCreate.map((_, i) => seasonOf(seasonStart + i));

        // Season URFID is unique: refuse the whole request if any of them is taken
        const seasonTaken = await UniqueSerialTable.findAll({
            attributes: ["SeasonURfid", "UniqueSerialNo"],
            where: { SeasonURfid: { [Op.in]: seasonList } },
            raw: true,
            transaction: t,
        });
        if (seasonTaken.length > 0) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                message: `Season URFID ${seasonTaken[0].SeasonURfid} is already used (by ${seasonTaken[0].UniqueSerialNo}). ` +
                    `${seasonTaken.length} Season URFID(s) needed for this request are taken. Check the Season URFID range.`,
            });
        }

        const now = new Date();
        const records = toCreate.map((serial, i) => ({
            UniqueSerialNo: serial,     // SLNo is AUTO_INCREMENT, filled in by MySQL
            CSNo,
            SeasonURfid: seasonList[i],
            DateCreated: now,
        }));
        await UniqueSerialTable.bulkCreate(records, { transaction: t });
        await t.commit();

        return res.status(200).json({
            success: true,
            message: "Serial number generation completed",
            requestedFrom: serialOf(fromNum),
            requestedTo: serialOf(toNum),
            requestedCount: totalCount,
            insertedCount: records.length,
            alreadyExistsCount: existing.length,
            CSNo,
            seasonFrom: seasonList[0],
            seasonTo: seasonList[seasonList.length - 1],
            data: records,
        });
    } catch (error) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        if (error && error.name === "SequelizeUniqueConstraintError") {
            return res.status(409).json({
                success: false,
                message: "Some serial numbers or Season URFIDs were created at the same time by someone else. Refresh and try again.",
            });
        }
        console.error("createUniqueSerial ERROR:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

/* POST /uniqueSerialRoutes/deleteUniqueSerials
 * body: { serials: ["APRFID-00000005", ...] }          one or more serials
 *    or { FromSerial: "APRFID-00000001", ToSerial: "APRFID-00000100" }   a range
 *
 * Serials already used on an RFID tag (tagsdata.UniqueSerialNo) are NOT deleted. */
export const deleteUniqueSerials = async (req, res) => {
    const body = req.body || {};
    let list = [];

    if (Array.isArray(body.serials)) {
        list = [...new Set(body.serials.map((s) => String(s === undefined || s === null ? "" : s).trim()).filter(Boolean))];
        if (list.some((s) => s.length > COLUMN_MAX)) {
            return res.status(400).json({ success: false, message: "Invalid serial number" });
        }
    } else {
        const from = String(body.FromSerial || "").trim().toUpperCase();
        const to = String(body.ToSerial || "").trim().toUpperCase();
        const mf = from.match(/^(.*?)(\d+)$/);
        const mt = to.match(/^(.*?)(\d+)$/);
        if (!mf || !mt || mf[1] !== mt[1] || mf[2].length !== mt[2].length || from.length > COLUMN_MAX) {
            return res.status(400).json({ success: false, message: "From and To must be serials in the same format (e.g. APRFID-00000001 to APRFID-00000100)" });
        }
        const prefix = mf[1];
        const digits = mf[2].length;
        const a = Number(mf[2]);
        const b = Number(mt[2]);
        if (b < a) return res.status(400).json({ success: false, message: "To must be greater than or equal to From" });
        if (b - a + 1 > MAX_PER_REQUEST) {
            return res.status(400).json({ success: false, message: `Maximum ${MAX_PER_REQUEST} serial numbers per delete` });
        }
        for (let n = a; n <= b; n++) list.push(`${prefix}${pad(n, digits)}`);
    }

    if (list.length === 0) return res.status(400).json({ success: false, message: "No serial numbers received" });
    if (list.length > MAX_PER_REQUEST) {
        return res.status(400).json({ success: false, message: `Maximum ${MAX_PER_REQUEST} serial numbers per delete` });
    }

    const t = await db.transaction();
    try {
        const found = await UniqueSerialTable.findAll({
            attributes: ["UniqueSerialNo"],
            where: { UniqueSerialNo: { [Op.in]: list } },
            raw: true,
            transaction: t,
        });
        const foundList = found.map((r) => r.UniqueSerialNo);

        let usedList = [];
        if (foundList.length > 0) {
            const used = await TagsDatasTable.findAll({
                attributes: ["UniqueSerialNo"],
                where: { UniqueSerialNo: { [Op.in]: foundList } },
                group: ["UniqueSerialNo"],
                raw: true,
                transaction: t,
            });
            usedList = used.map((r) => r.UniqueSerialNo);
        }
        const usedSet = new Set(usedList.map((s) => String(s).toUpperCase()));
        const toDelete = foundList.filter((s) => !usedSet.has(String(s).toUpperCase()));

        let deletedCount = 0;
        if (toDelete.length > 0) {
            deletedCount = await UniqueSerialTable.destroy({
                where: { UniqueSerialNo: { [Op.in]: toDelete } },
                transaction: t,
            });
        }
        await t.commit();

        const notFoundCount = list.length - foundList.length;
        let message = `${deletedCount} serial number(s) deleted`;
        if (usedList.length) message += `, ${usedList.length} not deleted because they are already used on RFID tags`;
        if (notFoundCount) message += `, ${notFoundCount} not found`;

        return res.json({
            success: true,
            message,
            deletedCount,
            deleted: toDelete,
            usedCount: usedList.length,
            used: usedList.slice(0, 50),
            notFoundCount,
        });
    } catch (error) {
        try { await t.rollback(); } catch (e) { /* already finished */ }
        console.error("deleteUniqueSerials ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to delete serial numbers" });
    }
};
