import Godown from "../models/TCSGodownCMRTableModel.js";
import { Sequelize } from "sequelize";

// Verify Godown
export const verifyGodown = async (req, res) => {

    try {

        const { godown_id } = req.body;

        if (!godown_id) {

            return res.status(400).json({
                success: false,
                message: "Godown ID is required"
            });

        }

        const godown = await Godown.findOne({
            where: {
                godown_id: godown_id
            }
        });

        if (!godown) {

            return res.json({
                success: false,
                message: "Invalid Godown ID"
            });

        }

        return res.json({
            success: true,
            data: {
                id: godown.id,
                godown_id: godown.godown_id,
                vehicle_no: godown.vehicle_no,
                district_id: godown.district_id,
                season: godown.season,
                no_of_bags: godown.no_of_bags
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

export const getUANNUMList = async (req, res) => {
    try {
        const { godown_id, season } = req.params;

        if (!godown_id) {
            return res.status(400).json({
                success: false,
                message: "godown_id is required"
            });
        }

        const vehicles = await Godown.findAll({
            attributes: ["uan_number"],
            where: {
                status: "0",
                godown_id: godown_id,
                season
            },
            group: ["uan_number"]
        });

        return res.status(200).json({
            success: true,
            data: vehicles
        });

    } catch (error) {
        console.error("Error fetching uan number:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const getVehicleList = async (req, res) => {
    try {
        const { uan_number } = req.body;

        if (!uan_number) {
            return res.status(400).json({
                success: false,
                message: "uan_number is required"
            });
        }

        const vehicles = await Godown.findAll({
            attributes: ["vehicle_no"],
            where: {
                status: "0",
                uan_number: uan_number
            },
            group: ["vehicle_no"]
        });

        return res.status(200).json({
            success: true,
            data: vehicles
        });

    } catch (error) {
        console.error("Error fetching vehicles:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const getCMRList = async (req, res) => {
    try {
        const { godown_id, vehicle_no } = req.body;

        if (!godown_id) {
            return res.status(400).json({
                success: false,
                message: "godown_id is required"
            });
        }

        if (!vehicle_no) {
            return res.status(400).json({
                success: false,
                message: "vehicle_no is required"
            });
        }

        const cmrList = await Godown.findAll({
            attributes: ["cmr_transaction_id"],
            where: {
                status: "0",
                godown_id: godown_id,
                vehicle_no: vehicle_no
            }
        });

        return res.status(200).json({
            success: true,
            data: cmrList
        });

    } catch (error) {
        console.error("Error fetching CMR list:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const getDistinctSeasonList = async (req, res) => {
    try {

        const seasons = await Godown.findAll({
            attributes: [
                [Sequelize.fn("DISTINCT", Sequelize.col("season")), "season"]
            ]
        });

        return res.status(200).json({
            success: true,
            data: seasons
        });

    } catch (error) {
        console.error("Error fetching distinct seasons:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


export const getPaginatedFCIs = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await Godown.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                [Op.or]: [
                    { id: { [Op.like]: `%${searchValue}%` } },
                    { no_of_bags: { [Op.like]: `%${searchValue}%` } },
                    { commodity_id: { [Op.like]: `%${searchValue}%` } },
                    { godown_id: { [Op.like]: `%${searchValue}%` } },
                    { vehicle_no: { [Op.like]: `%${searchValue}%` } },

                    { cmr_transaction_id: { [Op.like]: `%${searchValue}%` } },
                    { season: { [Op.like]: `%${searchValue}%` } },
                    { district_id: { [Op.like]: `%${searchValue}%` } },
                    { modified_date: { [Op.like]: `%${searchValue}%` } },
                    { quantity_quintals: { [Op.like]: `%${searchValue}%` } },
                    { uan_number: { [Op.like]: `%${searchValue}%` } },
                    { miller_id: { [Op.like]: `%${searchValue}%` } },
                ]
            })
        };

        // Paginated and filtered query
        const { count: filteredCount, rows } = await Godown.findAndCountAll({
            where: whereClause,
            order: [['modified_date', 'DESC']],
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
        console.error('❌ Error in getPaginatedFCIs:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};


export const getTransactionByCMRTransactionID = async (req, res) => {

    try {

        const { cmr_transaction_id } = req.params;

        /*const transactionData = await Godown.findOne({
            where: {
                cmr_transaction_id: cmr_transaction_id
            }
        });*/

        const transactionData = await Godown.findOne({
            where: {
                uan_number: cmr_transaction_id
            }
        });



        if (!transactionData) {

            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: transactionData
        });

    } catch (error) {

        console.error("Error fetching transaction:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// given to TCS
export const uploadMillData = async (req, res) => {

    try {

        const {
            commodity_id,
            godown_no,
            noofbags,
            vehicleno,
            cmrtransactionid,
            season,
            uan_number,
            millerid,
            type,
            servicesname

        } = req.body;

        console.log(req.body);

        // =========================
        // VALIDATION
        // =========================

        if (
            !commodity_id ||
            !godown_no ||
            !noofbags ||
            !vehicleno ||
            !cmrtransactionid ||
            !season ||
            !uan_number ||
            !millerid ||
            !type ||
            !servicesname
        ) {

            return res.status(400).json({

                success: false,

                message: "All fields are required"
            });
        }

        // =========================
        // CHECK DUPLICATE CMR ID
        // =========================

        const existingTransaction = await Godown.findOne({

            where: {

                cmr_transaction_id: cmrtransactionid
            }
        });

        if (existingTransaction) {

            return res.status(409).json({

                success: false,

                message: "CMR Transaction ID already exists"
            });
        }

        // =========================
        // LOG REQUEST
        // =========================

        console.log("REQUEST BODY:", req.body);

        // =========================
        // SAVE TO DATABASE
        // =========================


        let miller_id = millerid;
        let no_of_bags = noofbags;
        let vehicle_no = vehicleno;
        let cmr_transaction_id = cmrtransactionid;
        let godown_id = godown_no;

        const now = new Date();

        const modified_date =
            now.getFullYear() + "-" +
            String(now.getMonth() + 1).padStart(2, "0") + "-" +
            String(now.getDate()).padStart(2, "0") + " " +
            String(now.getHours()).padStart(2, "0") + ":" +
            String(now.getMinutes()).padStart(2, "0") + ":" +
            String(now.getSeconds()).padStart(2, "0");


        const savedData = await Godown.create({
            commodity_id,
            godown_id,
            no_of_bags,
            vehicle_no,
            cmr_transaction_id,
            season,
            uan_number,
            miller_id,
            type,
            servicesname,
            modified_date
        });

        // =========================
        // RESPONSE
        // =========================

        return res.status(200).json({

            success: true,

            message: "Data Uploaded Successfully",

            data: savedData
        });

    } catch (error) {

        console.log("UPLOAD_MILL_DATA_ERROR:", error);

        return res.status(500).json({

            success: false,

            message: "Internal Server Error",

            error: error.message
        });
    }
};