import Godown from "../models/TCSGodownTableModel.js";
import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";



export const getStatusFci = async (req, res) => {
    try {
        const [total, enabled, disabled] = await Promise.all([
            Godown.count(),
            Godown.count({ where: { Status: 1 } }),
            Godown.count({ where: { Status: 0 } })
        ]);

        res.json({ data: { total, enabled, disabled } });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};


// Verify Rice Mill
export const verifyGodown = async (req, res) => {

    try {

        const { user_id } = req.body;

        if (!user_id) {
            return res.status(400).json({
                success: false,
                message: "Godown ID is required"
            });
        }

        const godown = await Godown.findOne({
            where: {
                user_id: user_id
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
                pcc_name: godown.pcc_name,
                user_id: godown.user_id,
                pcc_code: godown.pcc_code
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

export const getAllActiveGodowns = async (req, res) => {
    try {
        const rows = await Godown.findAll({
            where: { Status: 1 },
            raw: true
        });

        res.json(rows);

    } catch (error) {
        console.error("❌ Error in getAllGodowns:", error);

        res.status(500).json({
            message: "Internal server error",
            error: error.message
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
                    { pcc_name: { [Op.like]: `%${searchValue}%` } },
                    { user_id: { [Op.like]: `%${searchValue}%` } },
                    { pcc_code: { [Op.like]: `%${searchValue}%` } }
                ]
            })
        };

        // Paginated and filtered query
        const { count: filteredCount, rows } =
            await Godown.findAndCountAll({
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
        console.error('❌ Error in getPaginatedTCSGodown:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

export const updateFCIStatus = async (req, res) => {
    try {
        const { id, status, UserName, UserRole } = req.body;

        if (String(UserRole).toLowerCase() !== "superadmin" || !UserName) {
            return res.status(403).json({
                success: false,
                message: "Only SuperAdmin can update Godown status"
            });
        }

        if (!id || !["0", "1"].includes(String(status))) {
            return res.status(400).json({
                success: false,
                message: "Valid Godown ID and status are required"
            });
        }

        const godown = await Godown.findByPk(id);   // <-- your model name here

        if (!godown) {
            return res.status(404).json({
                success: false,
                message: "Godown not found"
            });
        }

        await godown.update({ status: String(status) });

        return res.status(200).json({
            success: true,
            message: "Godown status updated successfully",
            data: godown
        });

    } catch (error) {
        console.error("updateFCIStatus error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

export const getDistinctGodownList = async (req, res) => {
    try {

        const godown = await Godown.findAll({
            attributes: [
                "pcc_code",
                "pcc_name"
            ],
            group: [
                "pcc_code",
                "pcc_name"
            ],

        });



        return res.status(200).json({
            success: true,
            data: godown
        });

    } catch (error) {

        console.error("Error fetching distinct godown:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};

