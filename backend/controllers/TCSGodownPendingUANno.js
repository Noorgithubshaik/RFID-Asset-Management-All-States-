import axios from "axios";
import GodownPendingUANno from "../models/TCSGodownPendingUANno.js";
import { ensureCmrTables } from "./CmrChildTables.js";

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
        const requestedGodownId = String(req.params?.godownId || "").trim();

        if (!requestedSeason || !requestedGodownId) {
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
                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/getpendtruckforscanatgodown.apcsws",
                {
                    seasonId: requestedSeason,
                    godownId: requestedGodownId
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

        // 4. Validate API response
        if (String(result?.statuscode) !== "200") {

            return res.status(502).json({
                success: false,
                message: result?.Message || "APSCSCL returned an error",
                response: result
            });

        }

        // 5. Parse respData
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

        if (!Array.isArray(respData)) {

            return res.status(502).json({
                success: false,
                message: "Invalid APSCSCL response. Expected respData array."
            });

        }

        // 6. Prepare season and godown details
        const season = requestedSeason;
        const godownId = requestedGodownId;

        // 7. Get service date time
        const serviceDateTime = result.serviceDateTime
            ? new Date(result.serviceDateTime.replace(" ", "T"))
            : new Date();

        // 8. Filter valid records
        const truckDetails = respData.filter(item =>
            item &&
            item.uan_no != null &&
            String(item.uan_no).trim() !== ""
        );

        const totalFetched = truckDetails.length;

        // 9. Get existing UAN numbers
        const existingRecords = await GodownPendingUANno.findAll({

            attributes: ["uan_number"],

            where: {
                godownId: godownId,
                season: season
            },

            raw: true

        });

        const existingUanNumbers = new Set(
            existingRecords.map(item =>
                String(item.uan_number).trim()
            )
        );

        // 10. Prepare records for insertion
        const newRecords = [];
        const skippedRecords = [];

        for (const item of truckDetails) {

            const uanNumber = String(item.uan_no).trim();

            // Avoid duplicate UAN records
            if (existingUanNumbers.has(uanNumber)) {

                skippedRecords.push(uanNumber);
                continue;

            }

            // Prevent duplicates in the same API response
            existingUanNumbers.add(uanNumber);

            newRecords.push({

                godownId: godownId,

                truck_gen_date: item.truck_gen_date
                    ? new Date(item.truck_gen_date.replace(" ", "T"))
                    : null,

                serviceDateTime: serviceDateTime,

                vehicle_no: item.vehicle_no
                    ? String(item.vehicle_no).trim()
                    : null,

                cmr_transid: item.cmr_transid
                    ? String(item.cmr_transid).trim()
                    : null,

                season: season,

                uan_number: uanNumber,

                no_bags: item.no_bags != null
                    ? Number(item.no_bags)
                    : null,

                miller_id: item.miller_id
                    ? String(item.miller_id).trim()
                    : null,

                status: "0"

            });

        }

        // 11. Insert only new records
        let insertedRecords = [];

        if (newRecords.length > 0) {

            console.log(
                "NEW TRUCK RECORDS TO INSERT:",
                newRecords.length
            );

            insertedRecords = await GodownPendingUANno.bulkCreate(
                newRecords,
                {
                    validate: true,
                    returning: true
                }
            );

        }

        // 12. Return all pending records
        const pendingRecords = await GodownPendingUANno.findAll({

            where: {
                godownId: godownId,
                season: season,
                status: "0"
            },

            order: [["slno", "DESC"]],

            raw: true

        });

        // 13. Final response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN details fetched and saved successfully"
                : "No pending UAN records found",

            season,

            godownId,

            totalFetched,

            inserted: insertedRecords.length,

            skipped: skippedRecords.length,

            skippedUanNumbers: skippedRecords,

            returned: pendingRecords.length,

            data: pendingRecords

        });

    } catch (error) {

        console.error("getPendingUans1 ERROR:", {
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
        const requestedGodownId = String(req.params?.godownId || "").trim();

        if (!requestedSeason || !requestedGodownId) {
            return res.status(400).json({
                success: false,
                message: "season and godownId are required"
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
                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/getpendtruckforscanatgodown.apcsws",
                {
                    seasonId: requestedSeason,
                    godownId: requestedGodownId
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

        // 4. Validate API response
        if (String(result?.statuscode) !== "200") {

            return res.status(502).json({
                success: false,
                message: result?.Message || "APSCSCL returned an error",
                response: result
            });

        }

        // 5. Parse respData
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

        if (!Array.isArray(respData)) {

            return res.status(502).json({
                success: false,
                message: "Invalid APSCSCL response. Expected respData array."
            });

        }

        // 6. Prepare season and godown details
        const season = requestedSeason;
        const godownId = requestedGodownId;

        // 7. Get service date time
        const serviceDateTime = result.serviceDateTime
            ? new Date(result.serviceDateTime.replace(" ", "T"))
            : new Date();

        // 8. Filter valid records
        const truckDetails = respData.filter(item =>
            item &&
            item.uan_no != null &&
            String(item.uan_no).trim() !== ""
        );

        const totalFetched = truckDetails.length;

        // 9. Get existing UAN numbers
        const existingRecords = await GodownPendingUANno.findAll({

            attributes: ["uan_number"],

            where: {
                godownId: godownId,
                season: season
            },

            raw: true

        });

        const existingUanNumbers = new Set(
            existingRecords.map(item =>
                String(item.uan_number).trim()
            )
        );

        // 10. Prepare records for insertion
        const newRecords = [];
        const skippedRecords = [];

        for (const item of truckDetails) {

            const uanNumber = String(item.uan_no).trim();

            // Avoid duplicate UAN records
            if (existingUanNumbers.has(uanNumber)) {

                skippedRecords.push(uanNumber);
                continue;

            }

            // Prevent duplicates in the same API response
            existingUanNumbers.add(uanNumber);

            newRecords.push({

                godownId: godownId,

                truck_gen_date: item.truck_gen_date
                    ? new Date(item.truck_gen_date.replace(" ", "T"))
                    : null,

                serviceDateTime: serviceDateTime,

                vehicle_no: item.vehicle_no
                    ? String(item.vehicle_no).trim()
                    : null,

                cmr_transid: item.cmr_transid
                    ? String(item.cmr_transid).trim()
                    : null,

                season: season,

                uan_number: uanNumber,

                no_bags: item.no_bags != null
                    ? Number(item.no_bags)
                    : null,

                miller_id: item.miller_id
                    ? String(item.miller_id).trim()
                    : null,

                status: "0"

            });

        }

        // 11. Insert only new records
        let insertedRecords = [];

        if (newRecords.length > 0) {

            console.log(
                "NEW TRUCK RECORDS TO INSERT:",
                newRecords.length
            );

            insertedRecords = await GodownPendingUANno.bulkCreate(
                newRecords,
                {
                    validate: true,
                    returning: true
                }
            );

        }

        // 12. One child table per CMR: rm_<miller_id>_<cmr_transid>_<ddmmyy>
        //     (columns of tagsassignedhistory). CMRs that already have a table are skipped.
        //     A failure here is reported in "cmrTables" and does not stop this API.
        const cmrTables = await ensureCmrTables("godown", { season, godownId });

        // 13. Return all pending records
        const pendingRecords = await GodownPendingUANno.findAll({

            where: {
                godownId: godownId,
                season: season,
                status: "0"
            },

            order: [["slno", "DESC"]],

            raw: true

        });

        // 14. Final response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN details fetched and saved successfully"
                : "No pending UAN records found",

            season,

            godownId,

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


export const getPendingUans1 = async (req, res) => {

    console.log("*******************");
    console.log("Called Pending Uans");
    console.log("*******************");

    try {

        // 1. Get request parameters
        const requestedSeason = String(req.params?.season || "").trim();
        const requestedGodownId = String(req.params?.godownId || "").trim();

        if (!requestedSeason || !requestedGodownId) {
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

        /*try {

            console.log("STEP 2: Calling APSCSCL UAN API");

            apiResponse = await axios.post(
                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/getpendtruckforscanatgodown.apcsws",
                {
                    seasonId: requestedSeason,
                    godownId: requestedGodownId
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

        }*/

        /*const result = apiResponse.data;

        // 4. Validate API response
        if (String(result?.statuscode) !== "200") {

            return res.status(502).json({
                success: false,
                message: result?.Message || "APSCSCL returned an error",
                response: result
            });

        }

        // 5. Parse respData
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

        if (!Array.isArray(respData)) {

            return res.status(502).json({
                success: false,
                message: "Invalid APSCSCL response. Expected respData array."
            });

        }

        // 6. Prepare season and godown details
        const season = requestedSeason;
        const godownId = requestedGodownId;

        // 7. Get service date time
        const serviceDateTime = result.serviceDateTime
            ? new Date(result.serviceDateTime.replace(" ", "T"))
            : new Date();

        // 8. Filter valid records
        const truckDetails = respData.filter(item =>
            item &&
            item.uan_no != null &&
            String(item.uan_no).trim() !== ""
        );

        const totalFetched = truckDetails.length;

        // 9. Get existing UAN numbers
        const existingRecords = await GodownPendingUANno.findAll({

            attributes: ["uan_number"],

            where: {
                godownId: godownId,
                season: season
            },

            raw: true

        });

        const existingUanNumbers = new Set(
            existingRecords.map(item =>
                String(item.uan_number).trim()
            )
        );

        // 10. Prepare records for insertion
        const newRecords = [];
        const skippedRecords = [];

        for (const item of truckDetails) {

            const uanNumber = String(item.uan_no).trim();

            // Avoid duplicate UAN records
            if (existingUanNumbers.has(uanNumber)) {

                skippedRecords.push(uanNumber);
                continue;

            }

            // Prevent duplicates in the same API response
            existingUanNumbers.add(uanNumber);

            newRecords.push({

                godownId: godownId,

                truck_gen_date: item.truck_gen_date
                    ? new Date(item.truck_gen_date.replace(" ", "T"))
                    : null,

                serviceDateTime: serviceDateTime,

                vehicle_no: item.vehicle_no
                    ? String(item.vehicle_no).trim()
                    : null,

                cmr_transid: item.cmr_transid
                    ? String(item.cmr_transid).trim()
                    : null,

                season: season,

                uan_number: uanNumber,

                no_bags: item.no_bags != null
                    ? Number(item.no_bags)
                    : null,

                miller_id: item.miller_id
                    ? String(item.miller_id).trim()
                    : null,

                status: "0"

            });

        }

        // 11. Insert only new records
        let insertedRecords = [];

        if (newRecords.length > 0) {

            console.log(
                "NEW TRUCK RECORDS TO INSERT:",
                newRecords.length
            );

            insertedRecords = await GodownPendingUANno.bulkCreate(
                newRecords,
                {
                    validate: true,
                    returning: true
                }
            );

        }*/

        // 12. Return all pending records
        const pendingRecords = await GodownPendingUANno.findAll({

            where: {
                godownId: requestedGodownId,
                season: requestedSeason,
                status: "0"
            },

            order: [["slno", "DESC"]],

            raw: true

        });

        // 13. Final response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN details fetched and saved successfully"
                : "No pending UAN records found",

            requestedSeason,

            requestedGodownId,

            //totalFetched,

            //inserted: insertedRecords.length,

            //skipped: skippedRecords.length,

            //skippedUanNumbers: skippedRecords,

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

};



export const getAllLocalUans = async (req, res) => {
    try {

        // 1. Get request parameters
        const season = String(req.params?.season || "").trim();
        const millerId = String(req.params?.godownId || "").trim();

        if (!season || !millerId) {
            return res.status(400).json({
                success: false,
                message: "season and godownid are required"
            });
        }

        // 2. Fetch all UAN records from local database
        const uanRecords = await GodownPendingUANno.findAll({

            where: {
                godownId: millerId,
                season: season
            },

            attributes: [
                "slno",
                "miller_id",
                "truck_gen_date",
                "serviceDateTime",
                "season",
                "uan_number",
                "no_bags",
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

export const pushTagsAgainstUan = async (req, res) => {

    try {

        // =====================================================
        // 1. GET REQUEST PARAMETERS
        // =====================================================

        const {
            miller_id,
            uan,
            season,
            cak_transid,
            rfid_data
        } = req.body;


        // =====================================================
        // 2. VALIDATE MAIN REQUEST FIELDS
        // =====================================================

        const missingRequestFields = [];

        if (!miller_id || !String(miller_id).trim()) {
            missingRequestFields.push("miller_id");
        }

        if (!uan || !String(uan).trim()) {
            missingRequestFields.push("uan");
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


        // =====================================================
        // 3. VALIDATE RFID ARRAY
        // =====================================================

        if (!Array.isArray(rfid_data) || rfid_data.length === 0) {

            return res.status(400).json({
                success: false,
                message: "rfid_data must be a non-empty array",
                missingFields: ["rfid_data"]
            });

        }


        // =====================================================
        // 4. FETCH PENDING UAN DETAILS
        //    FROM GodownPendingUANno
        // =====================================================

        const pendingUan = await GodownPendingUANno.findOne({

            where: {
                miller_id: String(miller_id).trim(),
                uan_number: String(uan).trim(),
                season: String(season).trim(),
                status: "0"
            },

            attributes: [
                "slno",
                "godownId",
                "truck_gen_date",
                "serviceDateTime",
                "vehicle_no",
                "cmr_transid",
                "season",
                "uan_number",
                "no_bags",
                "miller_id",
                "status"
            ],

            raw: true

        });


        if (!pendingUan) {

            return res.status(404).json({
                success: false,
                message: "Pending UAN record not found",
                miller_id,
                uan,
                season
            });

        }


        // =====================================================
        // 5. VALIDATE PENDING UAN DETAILS
        // =====================================================

        const pendingErrors = [];

        if (!pendingUan.vehicle_no) {
            pendingErrors.push("vehicle_no");
        }

        if (!pendingUan.cmr_transid) {
            pendingErrors.push("cmr_transid");
        }

        if (
            pendingUan.no_bags === null ||
            pendingUan.no_bags === undefined ||
            Number(pendingUan.no_bags) <= 0
        ) {
            pendingErrors.push("no_bags");
        }

        if (pendingErrors.length > 0) {

            return res.status(400).json({
                success: false,
                message: "Required data missing in GodownPendingUANno",
                missingFields: pendingErrors,
                pendingUan
            });

        }


        // =====================================================
        // 6. VALIDATE INDIVIDUAL RFID INPUT FIELDS
        // =====================================================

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


        // =====================================================
        // 7. NORMALIZE RFID VALUES
        // =====================================================

        const normalizedRfidData = rfid_data.map(item => ({
            extrfid: String(item.extrfid).trim(),
            intrfid: String(item.intrfid).trim()
        }));


        // =====================================================
        // 8. CHECK DUPLICATE RFID VALUES
        // =====================================================

        const externalIds = normalizedRfidData.map(item => item.extrfid);
        const internalIds = normalizedRfidData.map(item => item.intrfid);

        if (
            new Set(externalIds).size !== externalIds.length ||
            new Set(internalIds).size !== internalIds.length
        ) {

            return res.status(400).json({
                success: false,
                message: "Duplicate external or internal RFID values found"
            });

        }


        // =====================================================
        // 9. FETCH EXTERNAL RFID DETAILS
        //    FROM UniqueSerialTable
        // =====================================================

        const uniqueSerialNumbers = [
            ...new Set(externalIds)
        ];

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


        // =====================================================
        // 10. CREATE EXTERNAL RFID LOOKUP MAP
        // =====================================================

        const uniqueSerialMap = new Map(

            uniqueSerialRecords.map(item => [

                String(item.UniqueSerialNo).trim(),

                item

            ])

        );


        // =====================================================
        // 11. FETCH INTERNAL RFID DETAILS
        //     FROM TagsDatasTable
        //     DATABASE FIELD: InternalID1
        // =====================================================

        const internalRfidRecords = await TagsDatasTable.findAll({

            where: {
                InternalID1: {
                    [Op.in]: [...new Set(internalIds)]
                }
            },

            attributes: [
                "InternalID1"
            ],

            raw: true

        });


        // =====================================================
        // 12. CREATE INTERNAL RFID LOOKUP SET
        // =====================================================

        const internalRfidSet = new Set(

            internalRfidRecords.map(item =>
                String(item.InternalID1).trim()
            )

        );


        // =====================================================
        // 13. VALIDATE EVERY RFID RECORD
        // =====================================================

        const databaseErrors = [];

        const preparedRfidData = [];

        normalizedRfidData.forEach((item, index) => {

            const extrfid = item.extrfid;

            const intrfid = item.intrfid;

            const uniqueRecord = uniqueSerialMap.get(extrfid);

            const errors = [];


            // ---------------------------------------------
            // CHECK EXTERNAL RFID
            // ---------------------------------------------

            if (!uniqueRecord) {

                errors.push({

                    field: "extrfid",

                    value: extrfid,

                    message: "UniqueSerialNo not found in UniqueSerialTable"

                });

            } else {

                if (
                    !uniqueRecord.CSNo ||
                    !String(uniqueRecord.CSNo).trim()
                ) {

                    errors.push({

                        field: "CSNo",

                        message: "CSNo is missing in UniqueSerialTable"

                    });

                }

                if (
                    !uniqueRecord.SeasonURfid ||
                    !String(uniqueRecord.SeasonURfid).trim()
                ) {

                    errors.push({

                        field: "SeasonURfid",

                        message: "SeasonURfid is missing in UniqueSerialTable"

                    });

                }

            }


            // ---------------------------------------------
            // CHECK INTERNAL RFID
            // ---------------------------------------------

            if (!internalRfidSet.has(intrfid)) {

                errors.push({

                    field: "intrfid",

                    value: intrfid,

                    message: "InternalID1 not found in TagsDatasTable"

                });

            }


            // ---------------------------------------------
            // COLLECT VALIDATION ERRORS
            // ---------------------------------------------

            if (errors.length > 0) {

                databaseErrors.push({

                    recordIndex: index,

                    extrfid,

                    intrfid,

                    errors

                });

            } else {

                // -----------------------------------------
                // PREPARE APSCSCL RFID DATA
                // VALUES ARE TAKEN FROM DATABASE
                // -----------------------------------------

                preparedRfidData.push({

                    extrfid: extrfid,

                    intrfid: intrfid,

                    csno: uniqueRecord.CSNo,

                    seasonurfid: uniqueRecord.SeasonURfid

                });

            }

        });


        // =====================================================
        // 14. LOG DATABASE VALIDATION
        // =====================================================

        console.log("\n========== RFID DATABASE VALIDATION ==========");

        console.log("TOTAL INPUT RECORDS:", rfid_data.length);

        console.log("EXTERNAL RFID RECORDS FOUND:", uniqueSerialRecords.length);

        console.log("INTERNAL RFID RECORDS FOUND:", internalRfidRecords.length);

        console.log("PREPARED VALID RECORDS:", preparedRfidData.length);

        console.log("DATABASE ERRORS:", JSON.stringify(databaseErrors, null, 4));

        console.log("===============================================\n");


        // =====================================================
        // 15. RETURN DATABASE VALIDATION ERRORS
        // =====================================================

        if (databaseErrors.length > 0) {

            return res.status(400).json({

                success: false,

                message: "RFID database validation failed",

                totalRecords: rfid_data.length,

                externalRecordsFound: uniqueSerialRecords.length,

                internalRecordsFound: internalRfidRecords.length,

                invalidRecords: databaseErrors.length,

                validRecords: preparedRfidData.length,

                errors: databaseErrors

            });

        }


        // =====================================================
        // 16. GET APSCSCL BEARER TOKEN
        // =====================================================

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


        // =====================================================
        // 17. PREPARE REQUIRED APSCSCL JSON FORMAT
        // =====================================================

        const requestData = {

            miller_id: String(pendingUan.miller_id).trim(),

            uan: String(pendingUan.uan_number).trim(),

            vehicle_no: String(pendingUan.vehicle_no).trim(),

            cmr_transid: String(pendingUan.cmr_transid).trim(),

            cak_transid: String(cak_transid).trim(),

            season: String(pendingUan.season).trim(),

            noofbags: Number(pendingUan.no_bags),

            rfid_data: preparedRfidData

        };


        // =====================================================
        // 18. LOG APSCSCL REQUEST
        // =====================================================

        console.log("\n========== APSCSCL PUSH TAGS REQUEST ==========");

        console.log(
            "API URL:",
            "https://stagepps.ap.gov.in/apcsws/rfidapiservice/getpendtruckforscanatgodown.apcsws"
        );

        console.log("REQUEST DATA:");

        console.log(JSON.stringify(requestData, null, 4));

        console.log("TOTAL RFID RECORDS:", requestData.rfid_data.length);

        console.log("========== END REQUEST ==========\n");


        // =====================================================
        // 19. CALL APSCSCL PUSH TAGS API
        // =====================================================

        let apiResponse;

        try {

            console.log("STEP 2: Calling APSCSCL Push Tags API");

            apiResponse = await axios.post(

                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtaggedrfidagaisnttruckatgodown.apcsws",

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


        // =====================================================
        // 20. LOG APSCSCL RESPONSE
        // =====================================================

        const result = apiResponse.data;

        console.log("\n========== APSCSCL PUSH TAGS RESPONSE ==========");

        console.log(JSON.stringify(result, null, 4));

        console.log("========== END RESPONSE ==========\n");


        // =====================================================
        // 21. VALIDATE APSCSCL RESPONSE
        // =====================================================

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


        // =====================================================
        // 22. HANDLE APSCSCL FAILURE
        // =====================================================

        if (!isSuccess) {

            return res.status(502).json({

                success: false,

                message:
                    result?.Message ||
                    "APSCSCL rejected the RFID data",

                miller_id: requestData.miller_id,

                uan: requestData.uan,

                season: requestData.season,

                apscsclResponse: result

            });

        }


        // =====================================================
        // 23. VERIFY INSERTED RECORD COUNT
        // =====================================================

        if (
            insertedRows !== preparedRfidData.length ||
            totalRecords !== preparedRfidData.length
        ) {

            return res.status(502).json({

                success: false,

                message: "APSCSCL did not confirm insertion of all RFID records",

                totalSubmitted: preparedRfidData.length,

                insertedRecords: insertedRows,

                totalRecordsReceivedByAPSCSCL: totalRecords,

                apscsclResponse: result

            });

        }


        // =====================================================
        // 24. UPDATE GODOWN PENDING UAN STATUS
        // =====================================================

        const serviceDateTime = result?.serviceDateTime
            ? new Date(String(result.serviceDateTime).replace(" ", "T"))
            : new Date();

        if (Number.isNaN(serviceDateTime.getTime())) {

            return res.status(502).json({

                success: false,

                message: "Invalid serviceDateTime received from APSCSCL",

                apscsclResponse: result

            });

        }


        const [updatedUanCount] = await GodownPendingUANno.update(

            {

                serviceDateTime: serviceDateTime,

                status: "1"

            },

            {

                where: {

                    slno: pendingUan.slno,

                    miller_id: requestData.miller_id,

                    uan_number: requestData.uan,

                    season: requestData.season,

                    status: "0"

                }

            }

        );


        if (updatedUanCount === 0) {

            return res.status(500).json({

                success: false,

                message: "APSCSCL accepted RFID data, but local GodownPendingUANno status update failed",

                apscsclInsertedRecords: insertedRows,

                uanUpdatedRecords: 0,

                apscsclResponse: result

            });

        }


        // =====================================================
        // 25. FINAL SUCCESS RESPONSE
        // =====================================================

        return res.status(200).json({

            success: true,

            message: result?.Message ||
                "RFID tags submitted successfully",

            miller_id: requestData.miller_id,

            uan: requestData.uan,

            vehicle_no: requestData.vehicle_no,

            cmr_transid: requestData.cmr_transid,

            cak_transid: requestData.cak_transid,

            season: requestData.season,

            noofbags: requestData.noofbags,

            totalSubmitted: requestData.rfid_data.length,

            insertedRecords: insertedRows,

            totalRecordsReceivedByAPSCSCL: totalRecords,

            uanUpdatedRecords: updatedUanCount,

            uanStatus: "1",

            allRecordsInserted:
                insertedRows === requestData.rfid_data.length,

            submittedData: requestData.rfid_data,

            apscsclResponse: result

        });


    } catch (error) {

        // =====================================================
        // 26. GENERAL ERROR HANDLING
        // =====================================================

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
            //const intrfid = "";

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
                    //csno: "",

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

                "https://stagepps.ap.gov.in/apcsws/rfidapiservice/pushtaggedrfidagaisnttruckatgodown.apcsws",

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

            const [updatedRows] = await GodownPendingUANno.update(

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

};


export const pushTagsAgainstUan2 = async (req, res) => {
    try {
        // -------------------------------------------------
        // 1. GET REQUEST PARAMETERS
        // -------------------------------------------------
        console.log(req.body)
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
        // 5. NORMALIZE RFID NUMBERS
        // -------------------------------------------------

        const normalizedRfidData = rfid_data.map(item => ({
            extrfid: String(item.extrfid).trim(),
            intrfid: String(item.intrfid).trim()
        }));

        const uniqueSerialNumbers = [
            ...new Set(normalizedRfidData.map(item => item.extrfid))
        ];

        const internalRfidNumbers = [
            ...new Set(normalizedRfidData.map(item => item.intrfid))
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

        const uniqueSerialMap = new Map(
            uniqueSerialRecords.map(item => [
                String(item.UniqueSerialNo).trim(),
                item
            ])
        );

        // -------------------------------------------------
        // 7. FETCH INTERNAL RFID DETAILS
        // -------------------------------------------------

        const internalRfidRecords = await TagsDatasTable.findAll({
            where: {
                InternalID1: {
                    [Op.in]: internalRfidNumbers
                }
            },
            attributes: ["InternalID1"],
            raw: true
        });

        const internalRfidSet = new Set(
            internalRfidRecords.map(item =>
                String(item.InternalID1).trim()
            )
        );

        // -------------------------------------------------
        // 8. VALIDATE RFID RECORDS AGAINST DATABASE
        // -------------------------------------------------

        const databaseErrors = [];
        const preparedRfidData = [];

        normalizedRfidData.forEach((item, index) => {
            const { extrfid, intrfid } = item;

            const uniqueRecord = uniqueSerialMap.get(extrfid);
            const missingFields = [];

            // Validate external RFID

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

            // Validate internal RFID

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

        console.log("========== RFID DATABASE VALIDATION ==========");

        console.log("TOTAL INPUT RECORDS:", rfid_data.length);

        console.log("EXTERNAL RFID RECORDS FOUND:", uniqueSerialRecords.length);

        console.log("INTERNAL RFID RECORDS FOUND:", internalRfidRecords.length);

        console.log("PREPARED VALID RECORDS:", preparedRfidData.length);

        console.log("DATABASE VALIDATION ERRORS:");

        console.log(JSON.stringify(databaseErrors, null, 4));

        console.log("===============================================");

        if (databaseErrors.length > 0) {
            return res.status(400).json({
                success: false,
                message: "RFID database validation failed",

                totalRecords: rfid_data.length,
                invalidRecords: databaseErrors.length,
                validRecords: preparedRfidData.length,

                errors: databaseErrors,

                summary: {
                    externalRfidFound: uniqueSerialRecords.length,
                    internalRfidFound: internalRfidRecords.length,
                    externalRfidRequested: uniqueSerialNumbers.length,
                    internalRfidRequested: internalRfidNumbers.length
                }
            });
        }

        // -------------------------------------------------
        // 9. PREPARE LOCAL SERVICE DATE TIME
        // -------------------------------------------------

        const serviceDateTime = new Date();

        const requestData = {
            miller_id: String(miller_id).trim(),
            uan_number: String(uan_number).trim(),
            season: String(season).trim(),
            rfid_data: preparedRfidData
        };

        // -------------------------------------------------
        // 10. START DATABASE TRANSACTION
        // -------------------------------------------------

        const transaction = await db.transaction();

        let historyInsertedCount = 0;
        let updatedUanCount = 0;

        try {
            console.log("STEP 1: Inserting RFID history records");

            // -------------------------------------------------
            // 11. INSERT RFID HISTORY
            // -------------------------------------------------

            const historyData = requestData.rfid_data.map(item => ({
                InternalID1: item.intrfid,
                Season: requestData.season,
                FromPartyType: "GD",
                ToPartyType: "ML",
                FromCode: requestData.miller_id,
                LoadDateTime: serviceDateTime
            }));

            const historyRecords = await TagsAssignedHistory.bulkCreate(
                historyData,
                {
                    transaction
                }
            );

            historyInsertedCount = historyRecords.length;

            console.log(
                "STEP 1 SUCCESS: HISTORY RECORDS INSERTED:",
                historyInsertedCount
            );

            // -------------------------------------------------
            // 12. UPDATE MATCHING UAN RECORD
            // -------------------------------------------------

            const [updatedRows] = await GodownPendingUANno.update(
                {
                    no_bags: requestData.rfid_data.length,
                    serviceDateTime: serviceDateTime,
                    status: "1"
                },
                {
                    where: {
                        godownId: requestData.miller_id,
                        season: requestData.season,
                        uan_number: requestData.uan_number
                    },
                    transaction
                }
            );

            updatedUanCount = updatedRows;

            if (updatedRows === 0) {
                throw new Error(
                    "Matching UAN record not found. Check godownId, season and uan_number."
                );
            }

            console.log(
                "STEP 2 SUCCESS: UAN RECORD UPDATED:",
                updatedRows
            );

            // -------------------------------------------------
            // 13. COMMIT TRANSACTION
            // -------------------------------------------------

            await transaction.commit();

            console.log("STEP 3 SUCCESS: DATABASE TRANSACTION COMMITTED");

        } catch (dbError) {
            await transaction.rollback();

            console.error("LOCAL DATABASE UPDATE FAILED:", {
                message: dbError.message,
                stack: dbError.stack
            });

            return res.status(500).json({
                success: false,
                message: "Local database history/UAN update failed.",
                historyInsertedCount,
                uanUpdatedCount: updatedUanCount,
                localDatabaseError: dbError.message
            });
        }

        // -------------------------------------------------
        // 14. FINAL SUCCESS RESPONSE
        // -------------------------------------------------

        return res.status(200).json({
            success: true,
            message: "RFID tags submitted successfully. Local history inserted and UAN status updated.",

            miller_id: requestData.miller_id,
            uan_number: requestData.uan_number,
            season: requestData.season,

            totalSubmitted: requestData.rfid_data.length,
            insertedRecords: requestData.rfid_data.length,

            historyInsertedRecords: historyInsertedCount,
            uanUpdatedRecords: updatedUanCount,

            uanStatus: "1",
            serviceDateTime,

            allRecordsInserted:
                historyInsertedCount === requestData.rfid_data.length,

            submittedData: requestData.rfid_data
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
