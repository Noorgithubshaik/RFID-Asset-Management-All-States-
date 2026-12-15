
import MlsPoint from "../models/TCSMLSTableModel.js";
import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";


export const getStatusMlsPoint = async (req, res) => {
    try {
        const [total, enabled, disabled] = await Promise.all([
            MlsPoint.count(),
            MlsPoint.count({ where: { Status: 1 } }),
            MlsPoint.count({ where: { Status: 0 } })
        ]);

        res.json({ data: { total, enabled, disabled } });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};

export const getDistinctMLSPointList = async (req, res) => {
    try {

        const mlsPoints = await MlsPoint.findAll({
            attributes: [
                "pcc_code",
                "pcc_name"
            ]
        });

        return res.status(200).json({
            success: true,
            data: mlsPoints
        });

    } catch (error) {

        console.error("Error fetching distinct mlsPoints:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};

export const getPaginatedMLSPoints = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await MlsPoint.count({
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
            await MlsPoint.findAndCountAll({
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
        console.error('❌ Error in getPaginatedTCSMLSPoint:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

export const updateMLSPointStatus = async (req, res) => {
    try {
        const { id, status, UserName, UserRole } = req.body;

        if (String(UserRole).toLowerCase() !== "superadmin" || !UserName) {
            return res.status(403).json({
                success: false,
                message: "Only SuperAdmin can update MLS Point status"
            });
        }

        if (!id || !["0", "1"].includes(String(status))) {
            return res.status(400).json({
                success: false,
                message: "Valid MLS Point ID and status are required"
            });
        }

        const mlsPoint = await MlsPoint.findByPk(id);   // <-- your model name here

        if (!mlsPoint) {
            return res.status(404).json({
                success: false,
                message: "MLS Point not found"
            });
        }

        await mlsPoint.update({ status: String(status) });

        return res.status(200).json({
            success: true,
            message: "MLS Point status updated successfully",
            data: mlsPoint
        });

    } catch (error) {
        console.error("updateMLSPointStatus error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

export const getAllActiveMlsPoint = async (req, res) => {
    try {
        const rows = await MlsPoint.findAll({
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

