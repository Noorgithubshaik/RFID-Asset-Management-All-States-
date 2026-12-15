import FairPriceShop from "../models/FairPriceShopTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";
import TagsDataTable from "../models/TagsDataTableModel.js";

import axios from "axios";
import qs from "qs";
import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";

// Verify Rice Mill
export const verifyRationShop = async (req, res) => {

    try {

        const { user_id } = req.body;

        if (!user_id) {

            return res.status(400).json({
                success: false,
                message: "FairPriceShop ID is required"
            });

        }

        const riceMill = await FairPriceShop.findOne({
            where: {
                user_id: user_id
            }
        });

        if (!riceMill) {

            return res.json({
                success: false,
                message: "Invalid FairPriceShop ID"
            });

        }

        return res.json({
            success: true,
            data: {
                id: riceMill.id,
                pcc_name: riceMill.pcc_name,
                user_id: riceMill.user_id,
                pcc_code: riceMill.pcc_code
            }
        });

    } catch (error) {

        console.log(error);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};


export const getPendingUans = async (req, res) => {

    console.log("*******************");
    console.log("Called Pending Uans");
    console.log("*******************");

    try {

        // 1. Get Godown ID
        const godownId = String(req.params?.godownId || "").trim();

        if (!godownId) {
            return res.status(400).json({
                success: false,
                message: "godownId is required"
            });
        }

        console.log("Fetching pending UAN records for Godown:", godownId);

        // 2. Fetch pending records from local database
        const pendingRecords = await FPSPendingUANo.findAll({

            where: {
                godownId: godownId,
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

            order: [
                ["slno", "DESC"]
            ],

            raw: true

        });

        // 3. Return response
        return res.status(200).json({

            success: true,

            message: pendingRecords.length > 0
                ? "Pending UAN records fetched successfully"
                : "No pending UAN records found",

            godownId: godownId,

            totalRecords: pendingRecords.length,

            data: pendingRecords

        });

    } catch (error) {

        console.error("getPendingUans ERROR:", {
            message: error.message,
            stack: error.stack
        });

        return res.status(500).json({

            success: false,

            message: "Unable to fetch pending UAN records",

            error: error.message

        });

    }

};


export const saveRationShopRFIDData = async (req, res) => {

    try {

        const { rfids } = req.body;

        console.log("RFID SAVE REQUEST:");
        console.log(JSON.stringify(req.body, null, 2));

        // =====================================
        // VALIDATE REQUEST
        // =====================================

        if (!rfids || !Array.isArray(rfids)) {

            return res.status(400).json({
                success: false,
                message: "rfids array is required"
            });
        }

        if (rfids.length === 0) {

            return res.status(400).json({
                success: false,
                message: "No RFID data received"
            });
        }

        // =====================================
        // VALID RFID DATA
        // =====================================

        const validRfids = rfids.filter(item =>
            item &&
            item.UniqueSerialNo &&
            item.InternalID1 &&
            item.RationShopID
        );

        if (validRfids.length === 0) {

            return res.status(400).json({
                success: false,
                message: "No valid RFID data received"
            });
        }

        console.log(
            "VALID RFID COUNT =",
            validRfids.length
        );

        // =====================================
        // SAVE RFID DATA
        // =====================================

        const savedData = [];

        for (const item of validRfids) {

            const uniqueSerialNo =
                String(item.UniqueSerialNo).trim();

            const rfid =
                String(item.InternalID1).trim();

            const rationShopID =
                String(item.RationShopID).trim();

            console.log(
                `UniqueSerialNo = ${uniqueSerialNo}`
            );

            console.log(
                `RFID = ${rfid}`
            );

            console.log(
                `RationShopID = ${rationShopID}`
            );

            // =====================================
            // INSERT INTO tagsdata
            // =====================================

            const tagData = await TagsDataTable.create({

                UniqueSerialNo: uniqueSerialNo,

                InternalID1: rfid,

                RationShopID: rationShopID,

                DateAssignedRS: new Date()

            });

            savedData.push(tagData);
        }

        // =====================================
        // NO DATA SAVED
        // =====================================

        if (savedData.length === 0) {

            return res.status(400).json({
                success: false,
                message: "No RFID records were saved"
            });
        }

        // =====================================
        // SUCCESS
        // =====================================

        return res.status(200).json({

            success: true,

            message: "RFID data saved successfully",

            count: savedData.length,

            data: savedData

        });

    } catch (error) {

        console.error("SAVE RFID ERROR:", error);

        return res.status(500).json({

            success: false,

            message: "Internal server error",

            error: error.message

        });
    }
};

export const getAllRationShopTable = async (req, res) => {
    //const {col} = require('sequelize');
    try {
        const riceMillTable = await FairPriceShop.findAll({
            order: [['pcc_name', 'ASC']],
            raw: true
        });
        res.json(riceMillTable);
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};



export const getPaginatedTCSRiceMIlls = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await FairPriceShop.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                [Op.or]: [
                    { id: { [Op.like]: `%${searchValue}%` } },
                    { pcc_name: { [Op.like]: `%${searchValue}%` } },
                    { user_id: { [Op.like]: `%${searchValue}%` } },
                    { pcc_code: { [Op.like]: `%${searchValue}%` } }
                ]
            })
        };

        // Paginated and filtered query
        const { count: filteredCount, rows } = await FairPriceShop.findAndCountAll({
            where: whereClause,
            order: [['id', 'ASC']],
            offset: start,
            limit: length,
            raw: true,
            distinct: true,
            col: 'id'
        });

        res.json({
            draw,
            recordsTotal: totalCount,
            recordsFiltered: filteredCount,
            data: rows
        });

    } catch (error) {
        console.error('❌ Error in getPaginatedRiceMIlls:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

export const getDistinctRiceMillList = async (req, res) => {
    try {

        const riceMills = await FairPriceShop.findAll({
            attributes: [
                "pcc_code",
                "pcc_name"
            ]
        });

        return res.status(200).json({
            success: true,
            data: riceMills
        });

    } catch (error) {

        console.error("Error fetching distinct rice mills:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};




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

async function getData(season, type, token) {

    const dataResponse = await axios.post(
        "https://stagepps.ap.gov.in/apcsws/common/calon/getmillgodwondetails.apcsws",
        {
            season,
            type
        },
        {
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            }
        }
    );

    let records = dataResponse.data?.respData;

    if (!records) {
        return [];
    }

    if (typeof records === "string") {
        records = JSON.parse(records);
    }

    return records;
}

export const syncRMGDdata = async (req, res) => {
    try {

        const season = req.query.season || "KMS-25";

        const token = await getBearerToken();

        const mills = await getData(season, "1", token);
        const godowns = await getData(season, "2", token);

        await FairPriceShop.bulkCreate(
            mills.map(item => ({
                pcc_name: item.pcc_name,
                user_id: item.user_id,
                pcc_code: item.pcc_code
            })),
            {
                ignoreDuplicates: true
            }
        );

        await Godown.bulkCreate(
            godowns.map(item => ({
                pcc_name: item.pcc_name,
                user_id: item.user_id,
                pcc_code: item.pcc_code
            })),
            {
                ignoreDuplicates: true
            }
        );

        return res.json({
            success: true,
            millsInserted: mills.length,
            godownsInserted: godowns.length
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
