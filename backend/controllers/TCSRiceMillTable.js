import RiceMill from "../models/TCSRiceMillTableModel.js";
import Godown from "../models/TCSGodownTableModel.js";

import axios from "axios";
import qs from "qs";
import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";



export const getStatusRiceMill = async (req, res) => {
    try {
        const [total, enabled, disabled] = await Promise.all([
            RiceMill.count(),
            RiceMill.count({ where: { Status: 1 } }),
            RiceMill.count({ where: { Status: 0 } })
        ]);

        res.json({ data: { total, enabled, disabled } });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

// Verify Rice Mill
export const verifyRiceMill = async (req, res) => {

    try {

        const { user_id } = req.body;

        if (!user_id) {

            return res.status(400).json({
                success: false,
                message: "RiceMill ID is required"
            });

        }

        const riceMill = await RiceMill.findOne({
            where: {
                user_id: user_id
            }
        });

        if (!riceMill) {

            return res.json({
                success: false,
                message: "Invalid RiceMill ID"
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


export const getPaginatedTCSRiceMIlls1 = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await RiceMill.count({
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
        const { count: filteredCount, rows } = await RiceMill.findAndCountAll({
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

export const getPaginatedTCSRiceMIlls = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search?.value || '';

        const totalCount = await RiceMill.count({
            where: {}
        });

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

        const { count: filteredCount, rows } =
            await RiceMill.findAndCountAll({
                attributes: [
                    'id',
                    'pcc_name',
                    'user_id',
                    'pcc_code',
                    'status'
                ],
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
        console.error('Error in getPaginatedRiceMIlls:', error);
        res.status(500).json({
            error: 'Internal Server Error'
        });
    }
};


export const updateRiceMillStatus = async (req, res) => {
    try {
        const { id, status, UserName, UserRole } = req.body;

        // Only SuperAdmin can change status (identity comes from the request body,
        // since the app has no token/session on the server)
        if (String(UserRole).toLowerCase() !== "superadmin" || !UserName) {
            return res.status(403).json({
                success: false,
                message: "Only SuperAdmin can update Rice Mill status"
            });
        }

        if (!id || !["0", "1"].includes(String(status))) {
            return res.status(400).json({
                success: false,
                message: "Valid Rice Mill ID and status are required"
            });
        }

        const riceMill = await RiceMill.findByPk(id);

        if (!riceMill) {
            return res.status(404).json({
                success: false,
                message: "Rice Mill not found"
            });
        }

        await riceMill.update({
            status: String(status)
        });

        return res.status(200).json({
            success: true,
            message: "Rice Mill status updated successfully",
            data: riceMill
        });

    } catch (error) {
        console.error("updateRiceMillStatus error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};


export const getActiveRiceMills = async (req, res) => {
    try {
        const rows = await RiceMill.findAll({
            where: { Status: 1 },
            raw: true
        });

        res.json(rows);
    } catch (error) {
        console.error("❌ Error in getActiveRiceMills:", error);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

export const getDistinctRiceMillList = async (req, res) => {
    try {

        const riceMills = await RiceMill.findAll({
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

        await RiceMill.bulkCreate(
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
