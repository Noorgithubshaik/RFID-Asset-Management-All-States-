import axios from "axios";
import MillPendingUANno from "../models/TCSMillPendingUANno.js";
import { ensureCmrTables, prepareCmrChildTable, insertCmrChildRows } from "./CmrChildTables.js";

import { db } from "../config/database.js"

// Get Bearer Token
async function getBearerToken() {
    const loginResponse = await axios.post(
        "https://stagepps.ap.gov.in/apcsws/login/auth.apcsws",
        {},
        {
            params: {
                username: "CALON@apcssm",
                password: "3d0c0de9807614f47737d036186f1e7fe7e2b30a483b8c3ec8e155242e30c6f0d1fe25fd85b8f1466bfae4330c363f387aa9af48a3135a7d2c9a5470291c06fc"
            },
            headers: {
                "Content-Type": "application/json"
            }
        }
    );

    return loginResponse.data;
}



// Get Pending UAN Details
import { Op } from "sequelize";

/*export const getPendingUans = async (req, res) => {

    console.log("*******************");
    console.log("Called Pending Uans");
    console.log("*******************");

    try {

        // 1. Get request parameters
        const requestedSeason = String(req.params?.season || "").trim();
        const requestedMillerId = String(req.params?.millerId || "").trim();

        if (!requestedSeason || !requestedMillerId) {
            return res.status(400).json({
                success: false,
                message: "season and millerId are required"
            });
        }

        // 2. Get Bearer Token
        let token;

        try {

            console.log("STEP 1: Calling APSCSCL Login API");

            token = await getBearerToken();

            if (!token) {
                throw new Error("Bearer token is empty");
            }

            console.log("STEP 1 SUCCESS: Bearer token received");

        } catch (error) {

            console.error("LOGIN API FAILED:", {
                status: error.response?.status,
                url: error.config?.url,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({
                success: false,
                step: "LOGIN_API",
                message: "Unable to get APSCSCL bearer token",
                status: error.response?.status || null,
                error: error.response?.data || error.message
            });

        }

        // 3. Call APSCSCL UAN API
        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL UAN API");

            apiResponse = await axios.post(
                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/loaduandtlsbymillerlogin.apcsws",
                {
                    seasonId: requestedSeason,
                    millerId: requestedMillerId
                },
                {
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    timeout: 30000
                }
            );

            console.log(
                "STEP 2 SUCCESS: APSCSCL UAN API Status:",
                apiResponse.status
            );

        } catch (error) {

            console.error("UAN API FAILED:", {
                status: error.response?.status,
                url: error.config?.url,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({
                success: false,
                step: "UAN_API",
                message: "APSCSCL UAN API request failed",
                status: error.response?.status || null,
                error: error.response?.data || error.message
            });

        }

        const result = apiResponse.data;

        // 4. Validate API Response
        if (String(result?.statuscode) !== "200") {

            return res.status(502).json({
                success: false,
                message: result?.Message || "APSCSCL returned an error",
                response: result
            });

        }

        // 5. Parse Response Data
        let respData = result.respData;

        if (typeof respData === "string") {
            respData = JSON.parse(respData);
        }

        if (!respData || typeof respData !== "object") {

            return res.status(502).json({
                success: false,
                message: "Invalid APSCSCL response data"
            });

        }

        // 6. Get Season and Miller ID from APSCSCL Response
        const season = String(
            respData.season || requestedSeason
        ).trim();

        const millerId = String(
            respData.miller_id || requestedMillerId
        ).trim();

        // 7. Get APSCSCL UAN Details
        let uanDetails = respData.uan_details || [];

        if (!Array.isArray(uanDetails)) {
            uanDetails = [uanDetails];
        }

        // 8. Filter Valid UAN Records
        uanDetails = uanDetails.filter(item =>
            item &&
            item.uan_number != null &&
            String(item.uan_number).trim() !== ""
        );

        const totalFetched = uanDetails.length;

        // 9. Get Existing UAN Numbers from Database
        const existingRecords = await MillPendingUANno.findAll({

            attributes: ["uan_number"],

            where: {
                miller_id: millerId,
                season: season
            },

            raw: true

        });

        const existingUanNumbers = new Set(
            existingRecords.map(item =>
                String(item.uan_number).trim()
            )
        );

        // 10. Prepare New Records
        const newRecords = [];
        const skippedRecords = [];

        const serviceDateTime = result.serviceDateTime
            ? new Date(result.serviceDateTime.replace(" ", "T"))
            : new Date();

        for (const item of uanDetails) {

            const uanNumber = String(item.uan_number).trim();

            // Check whether UAN already exists
            if (existingUanNumbers.has(uanNumber)) {

                skippedRecords.push(uanNumber);

                continue;

            }

            // Prevent duplicate UAN numbers in the same API response
            existingUanNumbers.add(uanNumber);

            newRecords.push({

                miller_id: millerId,

                season: season,

                uan_number: uanNumber,

                created_date: item.created_date
                    ? new Date(item.created_date.replace(" ", "T"))
                    : null,

                serviceDateTime: serviceDateTime,

                total: totalFetched,

                status: "0"

            });

        }

        // 11. Insert Only New Records
        let insertedRecords = [];

        if (newRecords.length > 0) {

            console.log(
                "NEW UAN RECORDS TO INSERT:",
                newRecords.length
            );

            insertedRecords = await MillPendingUANno.bulkCreate(
                newRecords,
                {
                    validate: true,
                    returning: true
                }
            );

        }

        // 12. Return All Records Where status = "0"
        const pendingRecords = await MillPendingUANno.findAll({

            where: {
                miller_id: millerId,
                season: requestedSeason,
                status: "0"
            },

            order: [["slno", "DESC"]],

            raw: true

        });

        // 13. Final Response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN details fetched and saved successfully"
                : "No pending UAN records found",

            season,

            millerId,

            totalFetched,

            inserted: insertedRecords.length,

            skipped: skippedRecords.length,

            skippedUanNumbers: skippedRecords,

            returned: pendingRecords.length,

            data: pendingRecords

        });

    } catch (error) {

        console.error("getPendingUans ERROR:", {
            message: error.message,
            status: error.response?.status,
            response: error.response?.data,
            stack: error.stack
        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }

};*/

export const getPendingUans = async (req, res) => {

    console.log("*******************");
    console.log("Called Pending Uans");
    console.log("*******************");

    try {

        // 1. Get request parameters
        const requestedSeason = String(req.params?.season || "").trim();
        const requestedMillerId = String(req.params?.millerId || "").trim();

        if (!requestedSeason || !requestedMillerId) {
            return res.status(400).json({
                success: false,
                message: "season and millerId are required"
            });
        }

        // 2. Get Bearer Token
        let token;

        try {

            console.log("STEP 1: Calling APSCSCL Login API");

            token = await getBearerToken();

            if (!token) {
                throw new Error("Bearer token is empty");
            }

            console.log("STEP 1 SUCCESS: Bearer token received");

        } catch (error) {

            console.error("LOGIN API FAILED:", {
                status: error.response?.status,
                url: error.config?.url,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({
                success: false,
                step: "LOGIN_API",
                message: "Unable to get APSCSCL bearer token",
                status: error.response?.status || null,
                error: error.response?.data || error.message
            });

        }

        // 3. Call APSCSCL UAN API
        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL UAN API");

            apiResponse = await axios.post(
                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/loaduandtlsbymillerlogin.apcsws",
                {
                    seasonId: requestedSeason,
                    millerId: requestedMillerId
                },
                {
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    timeout: 30000
                }
            );

            console.log(
                "STEP 2 SUCCESS: APSCSCL UAN API Status:",
                apiResponse.status
            );

        } catch (error) {

            console.error("UAN API FAILED:", {
                status: error.response?.status,
                url: error.config?.url,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({
                success: false,
                step: "UAN_API",
                message: "APSCSCL UAN API request failed",
                status: error.response?.status || null,
                error: error.response?.data || error.message
            });

        }

        const result = apiResponse.data;

        // 4. Validate API Response
        if (String(result?.statuscode) !== "200") {

            return res.status(502).json({
                success: false,
                message: result?.Message || "APSCSCL returned an error",
                response: result
            });

        }

        // 5. Parse Response Data
        let respData = result.respData;

        if (typeof respData === "string") {

            try {
                respData = JSON.parse(respData);
            } catch (error) {
                return res.status(502).json({
                    success: false,
                    message: "Unable to parse APSCSCL respData"
                });
            }

        }

        if (!respData || typeof respData !== "object") {

            return res.status(502).json({
                success: false,
                message: "Invalid APSCSCL response data"
            });

        }

        // 6. Get Season and Miller ID from APSCSCL Response
        const season = String(
            respData.season || requestedSeason
        ).trim();

        const millerId = String(
            respData.miller_id || requestedMillerId
        ).trim();

        // 7. Get APSCSCL UAN Details
        let uanDetails = respData.uan_details || [];

        if (!Array.isArray(uanDetails)) {
            uanDetails = [uanDetails];
        }

        // 8. Filter Valid UAN Records
        uanDetails = uanDetails.filter(item =>
            item &&
            item.uan_number != null &&
            String(item.uan_number).trim() !== ""
        );

        const totalFetched = uanDetails.length;

        // 9. Get Existing UAN Numbers from Database
        const existingRecords = await MillPendingUANno.findAll({

            attributes: ["uan_number"],

            where: {
                miller_id: millerId,
                season: season
            },

            raw: true

        });

        const existingUanNumbers = new Set(
            existingRecords.map(item =>
                String(item.uan_number).trim()
            )
        );

        // 10. Prepare New Records
        const newRecords = [];
        const skippedRecords = [];

        const serviceDateTime = result.serviceDateTime
            ? new Date(result.serviceDateTime.replace(" ", "T"))
            : new Date();

        for (const item of uanDetails) {

            const uanNumber = String(item.uan_number).trim();

            // Check whether UAN already exists
            if (existingUanNumbers.has(uanNumber)) {

                skippedRecords.push(uanNumber);

                continue;

            }

            // Prevent duplicate UAN numbers in the same API response
            existingUanNumbers.add(uanNumber);

            newRecords.push({

                miller_id: millerId,

                season: season,

                uan_number: uanNumber,

                created_date: item.created_date
                    ? new Date(item.created_date.replace(" ", "T"))
                    : null,

                serviceDateTime: serviceDateTime,

                total: totalFetched,

                status: "0"

            });

        }

        // 11. Insert Only New Records
        let insertedRecords = [];

        if (newRecords.length > 0) {

            console.log(
                "NEW UAN RECORDS TO INSERT:",
                newRecords.length
            );

            insertedRecords = await MillPendingUANno.bulkCreate(
                newRecords,
                {
                    validate: true,
                    returning: true
                }
            );

        }

        // 12. One child table per UAN: rm_<miller_id>_uan<uan_number>_<ddmmyy>
        //     (columns of tagsassignedhistory). UANs that already have a table are skipped.
        //     A failure here is reported in "cmrTables" and does not stop this API.
        const cmrTables = await ensureCmrTables("mill", { season, miller_id: millerId });

        // 13. Return All Records Where status = "0"
        const pendingRecords = await MillPendingUANno.findAll({

            where: {
                miller_id: millerId,
                season: requestedSeason,
                status: "0"
            },

            order: [["slno", "DESC"]],

            raw: true

        });

        // 14. Final Response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN details fetched and saved successfully"
                : "No pending UAN records found",

            season,

            millerId,

            totalFetched,

            inserted: insertedRecords.length,

            skipped: skippedRecords.length,

            skippedUanNumbers: skippedRecords,

            returned: pendingRecords.length,

            cmrTables: {
                created: cmrTables.created.length,
                createdTables: cmrTables.created,
                alreadyExisting: cmrTables.existing,
                notCreated: cmrTables.skipped,
                error: cmrTables.error || null
            },

            data: pendingRecords

        });

    } catch (error) {

        console.error("getPendingUans ERROR:", {
            message: error.message,
            status: error.response?.status,
            response: error.response?.data,
            stack: error.stack
        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }

};



export const getAllLocalUans = async (req, res) => {
    try {

        // 1. Get request parameters
        const season = String(req.params?.season || "").trim();
        const millerId = String(req.params?.millerId || "").trim();

        if (!season || !millerId) {
            return res.status(400).json({
                success: false,
                message: "season and millerId are required"
            });
        }

        // 2. Fetch all UAN records from local database
        const uanRecords = await MillPendingUANno.findAll({

            where: {
                miller_id: millerId,
                season: season
            },

            attributes: [
                "slno",
                "miller_id",
                "created_date",
                "serviceDateTime",
                "season",
                "uan_number",
                "total",
                "status"
            ],

            order: [
                ["slno", "DESC"]
            ],

            raw: true

        });

        // 3. Add readable status
        const data = uanRecords.map(item => ({
            ...item,

            statusText:
                String(item.status) === "1"
                    ? "Completed"
                    : String(item.status) === "0"
                        ? "Incomplete"
                        : "Unknown"
        }));

        // 4. Calculate counts
        const totalRecords = data.length;

        const completedRecords = data.filter(
            item => String(item.status) === "1"
        ).length;

        const incompleteRecords = data.filter(
            item => String(item.status) === "0"
        ).length;

        // 5. Return response
        return res.status(200).json({

            success: true,

            message: totalRecords > 0
                ? "UAN records fetched successfully"
                : "No UAN records found",

            season,
            millerId,

            totalRecords,
            completedRecords,
            incompleteRecords,

            data

        });

    } catch (error) {

        console.error("getAllLocalUans ERROR:", {
            message: error.message,
            stack: error.stack
        });

        return res.status(500).json({

            success: false,
            message: error.message || "Internal Server Error"

        });
    }
};


// Push RFID Tags Against UAN


import UniqueSerialTable from "../models/UniqueSerialTableModel.js";
import TagsDatasTable from "../models/TagsDataTableModel.js";

// Push RFID Tags Against UAN

// Push RFID Tags Against UAN
export const pushTagsAgainstUan1 = async (req, res) => {

    try {

        // -------------------------------------------------
        // 1. GET REQUEST PARAMETERS
        // -------------------------------------------------

        const {
            miller_id,
            uan_number,
            season,
            rfid_data
        } = req.body;


        // -------------------------------------------------
        // 2. VALIDATE MAIN REQUEST FIELDS
        // -------------------------------------------------

        const missingRequestFields = [];

        if (!miller_id || !String(miller_id).trim()) {
            missingRequestFields.push("miller_id");
        }

        if (!uan_number || !String(uan_number).trim()) {
            missingRequestFields.push("uan_number");
        }

        if (!season || !String(season).trim()) {
            missingRequestFields.push("season");
        }

        if (missingRequestFields.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Required request fields are missing",
                missingFields: missingRequestFields
            });

        }


        // -------------------------------------------------
        // 3. VALIDATE RFID ARRAY
        // -------------------------------------------------

        if (!Array.isArray(rfid_data) || rfid_data.length === 0) {

            return res.status(400).json({
                success: false,
                message: "rfid_data must be a non-empty array",
                missingFields: ["rfid_data"]
            });

        }


        // -------------------------------------------------
        // 4. VALIDATE INDIVIDUAL RFID INPUT FIELDS
        // -------------------------------------------------

        const inputErrors = [];

        rfid_data.forEach((item, index) => {

            if (
                !item ||
                typeof item !== "object" ||
                Array.isArray(item)
            ) {

                inputErrors.push({
                    recordIndex: index,
                    message: "RFID record is empty or invalid"
                });

                return;
            }

            const missingFields = [];

            if (!item.extrfid || !String(item.extrfid).trim()) {
                missingFields.push("extrfid");
            }

            if (!item.intrfid || !String(item.intrfid).trim()) {
                missingFields.push("intrfid");
            }

            if (missingFields.length > 0) {

                inputErrors.push({
                    recordIndex: index,
                    missingFields
                });

            }

        });


        if (inputErrors.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Missing RFID input fields",
                totalRecords: rfid_data.length,
                invalidRecords: inputErrors.length,
                errors: inputErrors
            });

        }


        // -------------------------------------------------
        // 5. COLLECT EXTERNAL RFID NUMBERS
        // -------------------------------------------------

        const uniqueSerialNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.extrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 6. FETCH EXTERNAL RFID DETAILS
        //    FROM UniqueSerialTable
        // -------------------------------------------------

        const uniqueSerialRecords = await UniqueSerialTable.findAll({

            where: {
                UniqueSerialNo: {
                    [Op.in]: uniqueSerialNumbers
                }
            },

            attributes: [
                "UniqueSerialNo",
                "CSNo",
                "SeasonURfid"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 7. CREATE EXTERNAL RFID LOOKUP MAP
        // -------------------------------------------------

        const uniqueSerialMap = new Map(

            uniqueSerialRecords.map(item => [

                String(item.UniqueSerialNo).trim(),

                item

            ])

        );


        // -------------------------------------------------
        // 8. COLLECT INTERNAL RFID NUMBERS
        // -------------------------------------------------

        const internalRfidNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.intrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 9. FETCH INTERNAL RFID DETAILS
        //    FROM TagsDatasTable
        //    Actual model field: InternalID1
        // -------------------------------------------------

        const internalRfidRecords = await TagsDatasTable.findAll({

            where: {
                InternalID1: {
                    [Op.in]: internalRfidNumbers
                }
            },

            attributes: [
                "InternalID1"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 10. CREATE INTERNAL RFID LOOKUP SET
        // -------------------------------------------------

        const internalRfidSet = new Set(

            internalRfidRecords.map(item =>
                String(item.InternalID1).trim()
            )

        );


        // -------------------------------------------------
        // 11. VALIDATE EVERY RFID RECORD
        // -------------------------------------------------

        const databaseErrors = [];

        const preparedRfidData = [];

        rfid_data.forEach((item, index) => {

            const extrfid = String(item.extrfid).trim();

            const intrfid = String(item.intrfid).trim();

            const uniqueRecord = uniqueSerialMap.get(extrfid);

            const missingFields = [];


            // ---------------------------------------------
            // CHECK EXTERNAL RFID
            // ---------------------------------------------

            if (!uniqueRecord) {

                missingFields.push({

                    field: "extrfid",

                    value: extrfid,

                    message: "UniqueSerialNo not found in UniqueSerialTable"

                });

            } else {

                if (
                    !uniqueRecord.CSNo ||
                    !String(uniqueRecord.CSNo).trim()
                ) {

                    missingFields.push({

                        field: "csno",

                        message: "CSNo is missing in UniqueSerialTable"

                    });

                }

                if (
                    !uniqueRecord.SeasonURfid ||
                    !String(uniqueRecord.SeasonURfid).trim()
                ) {

                    missingFields.push({

                        field: "seasonurfid",

                        message: "SeasonURfid is missing in UniqueSerialTable"

                    });

                }

            }


            // ---------------------------------------------
            // CHECK INTERNAL RFID
            // ---------------------------------------------

            if (!internalRfidSet.has(intrfid)) {

                missingFields.push({

                    field: "intrfid",

                    value: intrfid,

                    message: "InternalID1 not found in TagsDatasTable"

                });

            }


            // ---------------------------------------------
            // COLLECT VALIDATION ERRORS
            // ---------------------------------------------

            if (missingFields.length > 0) {

                databaseErrors.push({

                    recordIndex: index,

                    extrfid,

                    intrfid,

                    missingFields

                });

            } else {

                // -----------------------------------------
                // PREPARE APSCSCL RFID DATA
                // -----------------------------------------

                preparedRfidData.push({

                    extrfid: extrfid,

                    intrfid: intrfid,

                    csno: uniqueRecord.CSNo,

                    seasonurfid: uniqueRecord.SeasonURfid

                });

            }

        });


        // -------------------------------------------------
        // 12. RETURN DATABASE VALIDATION ERRORS
        // -------------------------------------------------

        if (databaseErrors.length > 0) {

            return res.status(400).json({

                success: false,

                message: "RFID database validation failed",

                totalRecords: rfid_data.length,

                invalidRecords: databaseErrors.length,

                validRecords: preparedRfidData.length,

                errors: databaseErrors

            });

        }


        // -------------------------------------------------
        // 13. GET APSCSCL BEARER TOKEN
        // -------------------------------------------------

        let token;

        try {

            console.log("STEP 1: Calling APSCSCL Login API");

            token = await getBearerToken();

            if (!token) {

                throw new Error("Bearer token is empty");

            }

            console.log("STEP 1 SUCCESS: Bearer token received");

        } catch (error) {

            console.error("LOGIN API FAILED:", {

                status: error.response?.status,

                response: error.response?.data,

                message: error.message

            });

            return res.status(502).json({

                success: false,

                step: "LOGIN_API",

                message: "Unable to get APSCSCL bearer token",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 14. PREPARE APSCSCL REQUEST PAYLOAD
        // -------------------------------------------------

        const requestData = {

            miller_id: String(miller_id).trim(),

            uan_number: String(uan_number).trim(),

            season: String(season).trim(),

            rfid_data: preparedRfidData

        };


        // -------------------------------------------------
        // 15. LOG APSCSCL REQUEST DATA
        // -------------------------------------------------

        console.log("\n========== APSCSCL PUSH TAGS REQUEST ==========");

        console.log(
            "API URL:",
            "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtagsagainstuanatmill.apcsws"
        );

        console.log("REQUEST HEADERS:", {

            "Content-Type": "application/json",

            "Authorization": "Bearer [TOKEN HIDDEN]"

        });

        console.log("REQUEST DATA:");

        console.log(JSON.stringify(requestData, null, 4));

        console.log(
            "TOTAL RFID RECORDS:",
            requestData.rfid_data.length
        );

        console.log("========== END REQUEST ==========\n");


        // -------------------------------------------------
        // 16. CALL APSCSCL PUSH TAGS API
        // -------------------------------------------------

        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL Push Tags API");

            apiResponse = await axios.post(

                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtagsagainstuanatmill.apcsws",

                requestData,

                {

                    headers: {

                        "Content-Type": "application/json",

                        "Authorization": `Bearer ${token}`

                    },

                    timeout: 30000

                }

            );


            console.log(
                "STEP 2 SUCCESS: APSCSCL HTTP STATUS:",
                apiResponse.status
            );


        } catch (error) {

            console.error("PUSH TAGS API FAILED:", {

                status: error.response?.status,

                response: error.response?.data,

                message: error.message

            });

            return res.status(502).json({

                success: false,

                step: "PUSH_TAGS_API",

                message: "APSCSCL Push Tags API request failed",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 17. LOG APSCSCL RESPONSE
        // -------------------------------------------------

        const result = apiResponse.data;

        console.log("\n========== APSCSCL PUSH TAGS RESPONSE ==========");

        console.log(JSON.stringify(result, null, 4));

        console.log("========== END RESPONSE ==========\n");


        // -------------------------------------------------
        // 18. VALIDATE APSCSCL RESPONSE
        // -------------------------------------------------

        const statusCode = String(result?.statuscode || "");

        const responseCode = String(result?.respData?.respcode || "");

        const responseStatus = String(
            result?.respData?.status || ""
        ).toUpperCase();

        const insertedRows = Number(
            result?.respData?.inserted_rows || 0
        );

        const totalRecords = Number(
            result?.respData?.total_records || 0
        );


        const isSuccess =
            statusCode === "200" &&
            responseCode === "200" &&
            responseStatus === "SUCCESS";


        // -------------------------------------------------
        // 19. HANDLE APSCSCL FAILURE
        // -------------------------------------------------

        if (!isSuccess) {

            return res.status(502).json({

                success: false,

                message:
                    result?.Message ||
                    "APSCSCL rejected the RFID data",

                miller_id: requestData.miller_id,

                uan_number: requestData.uan_number,

                season: requestData.season,

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 20. FINAL SUCCESS RESPONSE
        // -------------------------------------------------

        return res.status(200).json({

            success: true,

            message: result?.Message ||
                "RFID tags submitted successfully",

            miller_id: requestData.miller_id,

            uan_number: requestData.uan_number,

            season: requestData.season,

            totalSubmitted: requestData.rfid_data.length,

            insertedRecords: insertedRows,

            totalRecordsReceivedByAPSCSCL: totalRecords,

            allRecordsInserted:
                insertedRows === requestData.rfid_data.length,

            submittedData: requestData.rfid_data,

            apscsclResponse: result

        });


    } catch (error) {

        // -------------------------------------------------
        // 21. GENERAL ERROR HANDLING
        // -------------------------------------------------

        console.error("pushTagsAgainstUan ERROR:", {

            message: error.message,

            stack: error.stack

        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }

};

// =====================================================
// PUSH RFID TAGS AGAINST UAN
// =====================================================

import TagsAssignedHistory from "../models/TagsAssignedHistoryModel.js";

/*export const pushTagsAgainstUan = async (req, res) => {

    try {

        // -------------------------------------------------
        // 1. GET REQUEST PARAMETERS
        // -------------------------------------------------

        const {
            miller_id,
            uan_number,
            season,
            rfid_data
        } = req.body;


        // -------------------------------------------------
        // 2. VALIDATE MAIN REQUEST FIELDS
        // -------------------------------------------------

        const missingRequestFields = [];

        if (!miller_id || !String(miller_id).trim()) {
            missingRequestFields.push("miller_id");
        }

        if (!uan_number || !String(uan_number).trim()) {
            missingRequestFields.push("uan_number");
        }

        if (!season || !String(season).trim()) {
            missingRequestFields.push("season");
        }

        if (missingRequestFields.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Required request fields are missing",
                missingFields: missingRequestFields
            });

        }


        // -------------------------------------------------
        // 3. VALIDATE RFID ARRAY
        // -------------------------------------------------

        if (!Array.isArray(rfid_data) || rfid_data.length === 0) {

            return res.status(400).json({
                success: false,
                message: "rfid_data must be a non-empty array",
                missingFields: ["rfid_data"]
            });

        }


        // -------------------------------------------------
        // 4. VALIDATE INDIVIDUAL RFID RECORDS
        // -------------------------------------------------

        const inputErrors = [];

        rfid_data.forEach((item, index) => {

            if (
                !item ||
                typeof item !== "object" ||
                Array.isArray(item)
            ) {

                inputErrors.push({
                    recordIndex: index,
                    message: "RFID record is empty or invalid"
                });

                return;
            }

            const missingFields = [];

            if (!item.extrfid || !String(item.extrfid).trim()) {
                missingFields.push("extrfid");
            }

            if (!item.intrfid || !String(item.intrfid).trim()) {
                missingFields.push("intrfid");
            }

            if (missingFields.length > 0) {

                inputErrors.push({
                    recordIndex: index,
                    missingFields
                });

            }

        });


        if (inputErrors.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Missing RFID input fields",
                totalRecords: rfid_data.length,
                invalidRecords: inputErrors.length,
                errors: inputErrors
            });

        }


        // -------------------------------------------------
        // 5. COLLECT EXTERNAL RFID NUMBERS
        // -------------------------------------------------

        const uniqueSerialNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.extrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 6. FETCH EXTERNAL RFID DETAILS
        // -------------------------------------------------

        const uniqueSerialRecords = await UniqueSerialTable.findAll({

            where: {
                UniqueSerialNo: {
                    [Op.in]: uniqueSerialNumbers
                }
            },

            attributes: [
                "UniqueSerialNo",
                "CSNo",
                "SeasonURfid"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 7. CREATE EXTERNAL RFID LOOKUP MAP
        // -------------------------------------------------

        const uniqueSerialMap = new Map(

            uniqueSerialRecords.map(item => [

                String(item.UniqueSerialNo).trim(),

                item

            ])

        );


        // -------------------------------------------------
        // 8. COLLECT INTERNAL RFID NUMBERS
        // -------------------------------------------------

        const internalRfidNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.intrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 9. FETCH INTERNAL RFID DETAILS
        //    InternalID1 IS THE RFID COLUMN
        // -------------------------------------------------

        const internalRfidRecords = await TagsDatasTable.findAll({

            where: {
                InternalID1: {
                    [Op.in]: internalRfidNumbers
                }
            },

            attributes: [
                "InternalID1"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 10. CREATE INTERNAL RFID LOOKUP SET
        // -------------------------------------------------

        const internalRfidSet = new Set(

            internalRfidRecords.map(item =>
                String(item.InternalID1).trim()
            )

        );


        // -------------------------------------------------
        // 11. VALIDATE EVERY RFID RECORD
        // -------------------------------------------------

        const databaseErrors = [];

        const preparedRfidData = [];

        rfid_data.forEach((item, index) => {

            const extrfid = String(item.extrfid).trim();

            const intrfid = String(item.intrfid).trim();

            const uniqueRecord = uniqueSerialMap.get(extrfid);

            const missingFields = [];


            // Check external RFID

            if (!uniqueRecord) {

                missingFields.push({
                    field: "extrfid",
                    value: extrfid,
                    message: "UniqueSerialNo not found in UniqueSerialTable"
                });

            } else {

                if (
                    !uniqueRecord.CSNo ||
                    !String(uniqueRecord.CSNo).trim()
                ) {

                    missingFields.push({
                        field: "csno",
                        message: "CSNo is missing in UniqueSerialTable"
                    });

                }

                if (
                    !uniqueRecord.SeasonURfid ||
                    !String(uniqueRecord.SeasonURfid).trim()
                ) {

                    missingFields.push({
                        field: "seasonurfid",
                        message: "SeasonURfid is missing in UniqueSerialTable"
                    });

                }

            }


            // Check internal RFID

            if (!internalRfidSet.has(intrfid)) {

                missingFields.push({
                    field: "intrfid",
                    value: intrfid,
                    message: "InternalID1 not found in TagsDatasTable"
                });

            }


            if (missingFields.length > 0) {

                databaseErrors.push({
                    recordIndex: index,
                    extrfid,
                    intrfid,
                    missingFields
                });

            } else {

                preparedRfidData.push({

                    extrfid,

                    intrfid,

                    csno: uniqueRecord.CSNo,

                    seasonurfid: uniqueRecord.SeasonURfid

                });

            }

        });


        // -------------------------------------------------
        // 12. RETURN DATABASE VALIDATION ERRORS
        // -------------------------------------------------

        if (databaseErrors.length > 0) {

            return res.status(400).json({

                success: false,

                message: "RFID database validation failed",

                totalRecords: rfid_data.length,

                invalidRecords: databaseErrors.length,

                validRecords: preparedRfidData.length,

                errors: databaseErrors

            });

        }


        // -------------------------------------------------
        // 13. GET APSCSCL BEARER TOKEN
        // -------------------------------------------------

        let token;

        try {

            console.log("STEP 1: Calling APSCSCL Login API");

            token = await getBearerToken();

            if (!token) {
                throw new Error("Bearer token is empty");
            }

            console.log("STEP 1 SUCCESS: Bearer token received");

        } catch (error) {

            console.error("LOGIN API FAILED:", {
                status: error.response?.status,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({

                success: false,

                step: "LOGIN_API",

                message: "Unable to get APSCSCL bearer token",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 14. PREPARE APSCSCL REQUEST PAYLOAD
        // -------------------------------------------------

        const requestData = {

            miller_id: String(miller_id).trim(),

            uan_number: String(uan_number).trim(),

            season: String(season).trim(),

            rfid_data: preparedRfidData

        };


        // -------------------------------------------------
        // 15. LOG REQUEST DATA
        // -------------------------------------------------

        console.log("\n========== APSCSCL PUSH TAGS REQUEST ==========");

        //console.log("API URL:", PUSH_TAGS_URL);

        console.log("REQUEST HEADERS:", {
            "Content-Type": "application/json",
            "Authorization": "Bearer [TOKEN HIDDEN]"
        });

        console.log("REQUEST DATA:");

        console.log(JSON.stringify(requestData, null, 4));

        console.log(
            "TOTAL RFID RECORDS:",
            requestData.rfid_data.length
        );

        console.log("========== END REQUEST ==========\n");


        // -------------------------------------------------
        // 16. CALL APSCSCL PUSH TAGS API
        // -------------------------------------------------

        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL Push Tags API");

            apiResponse = await axios.post(

                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtagsagainstuanatmill.apcsws",

                requestData,

                {

                    headers: {

                        "Content-Type": "application/json",

                        "Authorization": `Bearer ${token}`

                    },

                    timeout: 30000

                }

            );

            console.log(
                "STEP 2 SUCCESS: APSCSCL HTTP STATUS:",
                apiResponse.status
            );

        } catch (error) {

            console.error("PUSH TAGS API FAILED:", {

                status: error.response?.status,

                response: error.response?.data,

                message: error.message

            });

            return res.status(502).json({

                success: false,

                step: "PUSH_TAGS_API",

                message: "APSCSCL Push Tags API request failed",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 17. LOG APSCSCL RESPONSE
        // -------------------------------------------------

        const result = apiResponse.data;

        console.log("\n========== APSCSCL PUSH TAGS RESPONSE ==========");

        console.log(JSON.stringify(result, null, 4));

        console.log("========== END RESPONSE ==========\n");


        // -------------------------------------------------
        // 18. VALIDATE APSCSCL RESPONSE
        // -------------------------------------------------

        const statusCode = String(result?.statuscode || "");

        const responseCode = String(result?.respData?.respcode || "");

        const responseStatus = String(
            result?.respData?.status || ""
        ).toUpperCase();

        const insertedRows = Number(
            result?.respData?.inserted_rows
        );

        const totalRecords = Number(
            result?.respData?.total_records
        );

        const isSuccess =
            statusCode === "200" &&
            responseCode === "200" &&
            responseStatus === "SUCCESS" &&
            Number.isFinite(insertedRows) &&
            Number.isFinite(totalRecords);


        if (!isSuccess) {

            return res.status(502).json({

                success: false,

                message:
                    result?.Message ||
                    "APSCSCL rejected the RFID data",

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 19. CHECK ALL RECORDS WERE INSERTED
        // -------------------------------------------------

        if (
            insertedRows !== requestData.rfid_data.length ||
            totalRecords !== requestData.rfid_data.length
        ) {

            return res.status(502).json({

                success: false,

                message: "APSCSCL did not confirm insertion of all submitted RFID records. Local history and UAN status were not updated.",

                totalSubmitted: requestData.rfid_data.length,

                insertedRecords: insertedRows,

                totalRecordsReceivedByAPSCSCL: totalRecords,

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 20. PREPARE SERVICE DATE TIME
        // -------------------------------------------------

        const serviceDateTime = result?.serviceDateTime
            ? new Date(
                String(result.serviceDateTime).replace(" ", "T")
            )
            : new Date();

        if (Number.isNaN(serviceDateTime.getTime())) {

            return res.status(502).json({

                success: false,

                message: "APSCSCL returned an invalid serviceDateTime",

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 21. SAVE HISTORY AND UPDATE UAN STATUS
        //     BOTH OPERATIONS USE ONE TRANSACTION
        // -------------------------------------------------

        const transaction = await db.transaction();

        let historyInsertedCount = 0;

        let updatedUanCount = 0;

        try {

            console.log("STEP 3: Inserting RFID history records");


            // Insert RFID history records.
            // InternalID1 is the RFID column.
            // Other history fields are left NULL because
            // their source values have not been provided.

            const historyData = requestData.rfid_data.map(item => ({

                InternalID1: item.intrfid,

                Season: requestData.season,

                FromPartyType: "RM",

                ToPartyType: "GD",

                FromCode: requestData.miller_id,

                LoadDateTime: new Date()

            }));


            const historyRecords = await TagsAssignedHistory.bulkCreate(

                historyData,

                {
                    transaction
                }

            );

            historyInsertedCount = historyRecords.length;


            console.log(
                "STEP 3 SUCCESS: HISTORY RECORDS INSERTED:",
                historyInsertedCount
            );


            // Update the matching UAN record.

            const [updatedRows] = await MillPendingUANno.update(

                {

                    total: insertedRows,

                    serviceDateTime: serviceDateTime,

                    status: "1"

                },

                {

                    where: {

                        miller_id: requestData.miller_id,

                        season: requestData.season,

                        uan_number: requestData.uan_number

                    },

                    transaction

                }

            );

            updatedUanCount = updatedRows;


            if (updatedRows === 0) {

                throw new Error(
                    "Matching UAN record not found. UAN status was not updated."
                );

            }


            console.log(
                "STEP 4 SUCCESS: UAN RECORD UPDATED:",
                updatedRows
            );


            // Commit both local database operations.

            await transaction.commit();

            console.log(
                "STEP 5 SUCCESS: DATABASE TRANSACTION COMMITTED"
            );


        } catch (dbError) {

            await transaction.rollback();

            console.error("LOCAL DATABASE UPDATE FAILED:", {

                message: dbError.message,

                stack: dbError.stack

            });

            return res.status(500).json({

                success: false,

                message: "APSCSCL accepted the RFID data, but local database history/UAN update failed.",

                apscsclInsertedRecords: insertedRows,

                historyInsertedCount: historyInsertedCount,

                uanUpdatedCount: updatedUanCount,

                localDatabaseError: dbError.message,

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 22. FINAL SUCCESS RESPONSE
        // -------------------------------------------------

        return res.status(200).json({

            success: true,

            message: "RFID tags submitted successfully. History inserted and UAN status updated.",

            miller_id: requestData.miller_id,

            uan_number: requestData.uan_number,

            season: requestData.season,

            totalSubmitted: requestData.rfid_data.length,

            insertedRecords: insertedRows,

            totalRecordsReceivedByAPSCSCL: totalRecords,

            historyInsertedRecords: historyInsertedCount,

            uanUpdatedRecords: updatedUanCount,

            uanStatus: "1",

            allRecordsInserted:
                insertedRows === requestData.rfid_data.length,

            submittedData: requestData.rfid_data,

            apscsclResponse: result

        });


    } catch (error) {

        console.error("pushTagsAgainstUan ERROR:", {

            message: error.message,

            stack: error.stack

        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }

};*/

export const pushTagsAgainstUan = async (req, res) => {

    try {

        // -------------------------------------------------
        // 1. GET REQUEST PARAMETERS
        // -------------------------------------------------

        const {
            miller_id,
            uan_number,
            season,
            rfid_data
        } = req.body;


        // -------------------------------------------------
        // 2. VALIDATE MAIN REQUEST FIELDS
        // -------------------------------------------------

        const missingRequestFields = [];

        if (!miller_id || !String(miller_id).trim()) {
            missingRequestFields.push("miller_id");
        }

        if (!uan_number || !String(uan_number).trim()) {
            missingRequestFields.push("uan_number");
        }

        if (!season || !String(season).trim()) {
            missingRequestFields.push("season");
        }

        if (missingRequestFields.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Required request fields are missing",
                missingFields: missingRequestFields
            });

        }


        // -------------------------------------------------
        // 3. VALIDATE RFID ARRAY
        // -------------------------------------------------

        if (!Array.isArray(rfid_data) || rfid_data.length === 0) {

            return res.status(400).json({
                success: false,
                message: "rfid_data must be a non-empty array",
                missingFields: ["rfid_data"]
            });

        }


        // -------------------------------------------------
        // 4. VALIDATE INDIVIDUAL RFID RECORDS
        // -------------------------------------------------

        const inputErrors = [];

        rfid_data.forEach((item, index) => {

            if (
                !item ||
                typeof item !== "object" ||
                Array.isArray(item)
            ) {

                inputErrors.push({
                    recordIndex: index,
                    message: "RFID record is empty or invalid"
                });

                return;
            }

            const missingFields = [];

            if (!item.extrfid || !String(item.extrfid).trim()) {
                missingFields.push("extrfid");
            }

            if (!item.intrfid || !String(item.intrfid).trim()) {
                missingFields.push("intrfid");
            }

            if (missingFields.length > 0) {

                inputErrors.push({
                    recordIndex: index,
                    missingFields
                });

            }

        });


        if (inputErrors.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Missing RFID input fields",
                totalRecords: rfid_data.length,
                invalidRecords: inputErrors.length,
                errors: inputErrors
            });

        }


        // -------------------------------------------------
        // 5. COLLECT EXTERNAL RFID NUMBERS
        // -------------------------------------------------

        const uniqueSerialNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.extrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 6. FETCH EXTERNAL RFID DETAILS
        // -------------------------------------------------

        const uniqueSerialRecords = await UniqueSerialTable.findAll({

            where: {
                UniqueSerialNo: {
                    [Op.in]: uniqueSerialNumbers
                }
            },

            attributes: [
                "UniqueSerialNo",
                "CSNo",
                "SeasonURfid"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 7. CREATE EXTERNAL RFID LOOKUP MAP
        // -------------------------------------------------

        const uniqueSerialMap = new Map(

            uniqueSerialRecords.map(item => [

                String(item.UniqueSerialNo).trim(),

                item

            ])

        );


        // -------------------------------------------------
        // 8. COLLECT INTERNAL RFID NUMBERS
        // -------------------------------------------------

        const internalRfidNumbers = [
            ...new Set(
                rfid_data.map(item =>
                    String(item.intrfid).trim()
                )
            )
        ];


        // -------------------------------------------------
        // 9. FETCH INTERNAL RFID DETAILS
        //    InternalID1 IS THE RFID COLUMN
        // -------------------------------------------------

        const internalRfidRecords = await TagsDatasTable.findAll({

            where: {
                InternalID1: {
                    [Op.in]: internalRfidNumbers
                }
            },

            attributes: [
                "InternalID1"
            ],

            raw: true

        });


        // -------------------------------------------------
        // 10. CREATE INTERNAL RFID LOOKUP SET
        // -------------------------------------------------

        const internalRfidSet = new Set(

            internalRfidRecords.map(item =>
                String(item.InternalID1).trim()
            )

        );


        // -------------------------------------------------
        // 11. VALIDATE EVERY RFID RECORD
        // -------------------------------------------------

        const databaseErrors = [];

        const preparedRfidData = [];

        rfid_data.forEach((item, index) => {

            const extrfid = String(item.extrfid).trim();

            const intrfid = String(item.intrfid).trim();

            const uniqueRecord = uniqueSerialMap.get(extrfid);

            const missingFields = [];


            // Check external RFID

            if (!uniqueRecord) {

                missingFields.push({
                    field: "extrfid",
                    value: extrfid,
                    message: "UniqueSerialNo not found in UniqueSerialTable"
                });

            } else {

                if (
                    !uniqueRecord.CSNo ||
                    !String(uniqueRecord.CSNo).trim()
                ) {

                    missingFields.push({
                        field: "csno",
                        message: "CSNo is missing in UniqueSerialTable"
                    });

                }

                if (
                    !uniqueRecord.SeasonURfid ||
                    !String(uniqueRecord.SeasonURfid).trim()
                ) {

                    missingFields.push({
                        field: "seasonurfid",
                        message: "SeasonURfid is missing in UniqueSerialTable"
                    });

                }

            }


            // Check internal RFID

            if (!internalRfidSet.has(intrfid)) {

                missingFields.push({
                    field: "intrfid",
                    value: intrfid,
                    message: "InternalID1 not found in TagsDatasTable"
                });

            }


            if (missingFields.length > 0) {

                databaseErrors.push({
                    recordIndex: index,
                    extrfid,
                    intrfid,
                    missingFields
                });

            } else {

                preparedRfidData.push({

                    extrfid,

                    intrfid,

                    csno: uniqueRecord.CSNo,

                    seasonurfid: uniqueRecord.SeasonURfid

                });

            }

        });


        // -------------------------------------------------
        // 12. RETURN DATABASE VALIDATION ERRORS
        // -------------------------------------------------

        if (databaseErrors.length > 0) {

            return res.status(400).json({

                success: false,

                message: "RFID database validation failed",

                totalRecords: rfid_data.length,

                invalidRecords: databaseErrors.length,

                validRecords: preparedRfidData.length,

                errors: databaseErrors

            });

        }


        // -------------------------------------------------
        // 13. GET APSCSCL BEARER TOKEN
        // -------------------------------------------------

        let token;

        try {

            console.log("STEP 1: Calling APSCSCL Login API");

            token = await getBearerToken();

            if (!token) {
                throw new Error("Bearer token is empty");
            }

            console.log("STEP 1 SUCCESS: Bearer token received");

        } catch (error) {

            console.error("LOGIN API FAILED:", {
                status: error.response?.status,
                response: error.response?.data,
                message: error.message
            });

            return res.status(502).json({

                success: false,

                step: "LOGIN_API",

                message: "Unable to get APSCSCL bearer token",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 14. PREPARE APSCSCL REQUEST PAYLOAD
        // -------------------------------------------------

        const requestData = {

            miller_id: String(miller_id).trim(),

            uan_number: String(uan_number).trim(),

            season: String(season).trim(),

            rfid_data: preparedRfidData

        };


        // -------------------------------------------------
        // 15. LOG REQUEST DATA
        // -------------------------------------------------

        console.log("\n========== APSCSCL PUSH TAGS REQUEST ==========");

        //console.log("API URL:", PUSH_TAGS_URL);

        console.log("REQUEST HEADERS:", {
            "Content-Type": "application/json",
            "Authorization": "Bearer [TOKEN HIDDEN]"
        });

        console.log("REQUEST DATA:");

        console.log(JSON.stringify(requestData, null, 4));

        console.log(
            "TOTAL RFID RECORDS:",
            requestData.rfid_data.length
        );

        console.log("========== END REQUEST ==========\n");


        // -------------------------------------------------
        // 16. CALL APSCSCL PUSH TAGS API
        // -------------------------------------------------

        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL Push Tags API");

            apiResponse = await axios.post(

                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtagsagainstuanatmill.apcsws",

                requestData,

                {

                    headers: {

                        "Content-Type": "application/json",

                        "Authorization": `Bearer ${token}`

                    },

                    timeout: 30000

                }

            );

            console.log(
                "STEP 2 SUCCESS: APSCSCL HTTP STATUS:",
                apiResponse.status
            );

        } catch (error) {

            console.error("PUSH TAGS API FAILED:", {

                status: error.response?.status,

                response: error.response?.data,

                message: error.message

            });

            return res.status(502).json({

                success: false,

                step: "PUSH_TAGS_API",

                message: "APSCSCL Push Tags API request failed",

                status: error.response?.status || null,

                error: error.response?.data || error.message

            });

        }


        // -------------------------------------------------
        // 17. LOG APSCSCL RESPONSE
        // -------------------------------------------------

        const result = apiResponse.data;

        console.log("\n========== APSCSCL PUSH TAGS RESPONSE ==========");

        console.log(JSON.stringify(result, null, 4));

        console.log("========== END RESPONSE ==========\n");


        // -------------------------------------------------
        // 18. VALIDATE APSCSCL RESPONSE
        // -------------------------------------------------

        const statusCode = String(result?.statuscode || "");

        const responseCode = String(result?.respData?.respcode || "");

        const responseStatus = String(
            result?.respData?.status || ""
        ).toUpperCase();

        const insertedRows = Number(
            result?.respData?.inserted_rows
        );

        const totalRecords = Number(
            result?.respData?.total_records
        );

        const isSuccess =
            statusCode === "200" &&
            responseCode === "200" &&
            responseStatus === "SUCCESS" &&
            Number.isFinite(insertedRows) &&
            Number.isFinite(totalRecords);


        if (!isSuccess) {

            return res.status(502).json({

                success: false,

                message:
                    result?.Message ||
                    "APSCSCL rejected the RFID data",

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 19. CHECK ALL RECORDS WERE INSERTED
        // -------------------------------------------------

        if (
            insertedRows !== requestData.rfid_data.length ||
            totalRecords !== requestData.rfid_data.length
        ) {

            return res.status(502).json({

                success: false,

                message: "APSCSCL did not confirm insertion of all submitted RFID records. Local history and UAN status were not updated.",

                totalSubmitted: requestData.rfid_data.length,

                insertedRecords: insertedRows,

                totalRecordsReceivedByAPSCSCL: totalRecords,

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 20. PREPARE SERVICE DATE TIME
        // -------------------------------------------------

        const serviceDateTime = result?.serviceDateTime
            ? new Date(
                String(result.serviceDateTime).replace(" ", "T")
            )
            : new Date();

        if (Number.isNaN(serviceDateTime.getTime())) {

            return res.status(502).json({

                success: false,

                message: "APSCSCL returned an invalid serviceDateTime",

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 21a. [CMR CHILD TABLE] CHILD TABLE OF THIS UAN
        //      rm_<miller_id>_uan<uan_number>_<ddmmyy>
        //      (found, or created when missing). Done BEFORE the
        //      transaction: CREATE TABLE ends an open MySQL transaction.
        // -------------------------------------------------

        const cmrChild = await prepareCmrChildTable(

            "mill",

            requestData.miller_id,

            requestData.uan_number

        );

        let cmrChildResult = { inserted: 0, alreadyThere: 0 };


        // -------------------------------------------------
        // 21. SAVE HISTORY AND UPDATE UAN STATUS
        //     BOTH OPERATIONS USE ONE TRANSACTION
        //     (+ the CMR child table rows, same transaction)
        // -------------------------------------------------

        const transaction = await db.transaction();

        let historyInsertedCount = 0;

        let updatedUanCount = 0;

        try {

            console.log("STEP 3: Inserting RFID history records");


            // Insert RFID history records.
            // InternalID1 is the RFID column.
            // Other history fields are left NULL because
            // their source values have not been provided.

            const historyData = requestData.rfid_data.map(item => ({

                InternalID1: item.intrfid,

                Season: requestData.season,

                FromPartyType: "RM",

                ToPartyType: "GD",

                FromCode: requestData.miller_id,

                LoadDateTime: new Date()

            }));


            const historyRecords = await TagsAssignedHistory.bulkCreate(

                historyData,

                {
                    transaction
                }

            );

            historyInsertedCount = historyRecords.length;


            console.log(
                "STEP 3 SUCCESS: HISTORY RECORDS INSERTED:",
                historyInsertedCount
            );


            // [CMR CHILD TABLE] the same tags in the UAN's child table
            // (UanNo, MillerID, InternalID1, UniqueSerialNo).
            // Tags already in that table are not added twice.

            cmrChildResult = await insertCmrChildRows(

                cmrChild,

                requestData.rfid_data.map(item => ({

                    InternalID1: item.intrfid,

                    UniqueSerialNo: item.extrfid

                })),

                transaction

            );

            console.log(
                "STEP 3b SUCCESS: CMR CHILD TABLE RECORDS INSERTED:",
                cmrChildResult.inserted,
                cmrChild.table
                    ? `(${cmrChild.table})`
                    : `(no child table: ${cmrChild.error})`
            );


            // Update the matching UAN record.

            const [updatedRows] = await MillPendingUANno.update(

                {

                    total: insertedRows,

                    serviceDateTime: serviceDateTime,

                    status: "1"

                },

                {

                    where: {

                        miller_id: requestData.miller_id,

                        season: requestData.season,

                        uan_number: requestData.uan_number

                    },

                    transaction

                }

            );

            updatedUanCount = updatedRows;


            if (updatedRows === 0) {

                throw new Error(
                    "Matching UAN record not found. UAN status was not updated."
                );

            }


            console.log(
                "STEP 4 SUCCESS: UAN RECORD UPDATED:",
                updatedRows
            );


            // Commit both local database operations.

            await transaction.commit();

            console.log(
                "STEP 5 SUCCESS: DATABASE TRANSACTION COMMITTED"
            );


        } catch (dbError) {

            await transaction.rollback();

            console.error("LOCAL DATABASE UPDATE FAILED:", {

                message: dbError.message,

                stack: dbError.stack

            });

            return res.status(500).json({

                success: false,

                message: "APSCSCL accepted the RFID data, but local database history/UAN update failed.",

                apscsclInsertedRecords: insertedRows,

                historyInsertedCount: historyInsertedCount,

                uanUpdatedCount: updatedUanCount,

                localDatabaseError: dbError.message,

                apscsclResponse: result

            });

        }


        // -------------------------------------------------
        // 22. FINAL SUCCESS RESPONSE
        // -------------------------------------------------

        return res.status(200).json({

            success: true,

            message: "RFID tags submitted successfully. History inserted and UAN status updated.",

            miller_id: requestData.miller_id,

            uan_number: requestData.uan_number,

            season: requestData.season,

            totalSubmitted: requestData.rfid_data.length,

            insertedRecords: insertedRows,

            totalRecordsReceivedByAPSCSCL: totalRecords,

            historyInsertedRecords: historyInsertedCount,

            uanUpdatedRecords: updatedUanCount,

            uanStatus: "1",

            // [CMR CHILD TABLE]
            cmrChildTable: {

                table: cmrChild.table,

                created: cmrChild.created,

                insertedRecords: cmrChildResult.inserted,

                alreadyThere: cmrChildResult.alreadyThere,

                error: cmrChild.error || null

            },

            allRecordsInserted:
                insertedRows === requestData.rfid_data.length,

            submittedData: requestData.rfid_data,

            apscsclResponse: result

        });


    } catch (error) {

        console.error("pushTagsAgainstUan ERROR:", {

            message: error.message,

            stack: error.stack

        });

        return res.status(500).json({

            success: false,

            message: error.message || "Internal Server Error"

        });

    }

};
