
import FairPriceShop from "../models/TCSFPSTableModel.js";
import { Sequelize, Op, QueryTypes, col, literal} from "sequelize";


export const getAllActiveRationShop = async (req, res) => {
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

export const getStatusRationShop = async (req, res) => {
    try {
        const [total, enabled, disabled] = await Promise.all([
            FairPriceShop.count(),
            FairPriceShop.count({ where: { Status: 1 } }),
            FairPriceShop.count({ where: { Status: 0 } })
        ]);

        res.json({ data: { total, enabled, disabled } });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};


export const getPaginatedFPShops = async (req, res) => {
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
        const { count: filteredCount, rows } =
            await FairPriceShop.findAndCountAll({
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


export const updateFPShopStatus = async (req, res) => {
    try {
        const { id, status, UserName, UserRole } = req.body;

        if (String(UserRole).toLowerCase() !== "superadmin" || !UserName) {
            return res.status(403).json({
                success: false,
                message: "Only SuperAdmin can update Fair Price Shop status"
            });
        }

        if (!id || !["0", "1"].includes(String(status))) {
            return res.status(400).json({
                success: false,
                message: "Valid Fair Price Shop ID and status are required"
            });
        }

        const fpShop = await FairPriceShop.findByPk(id);   // <-- your model name here

        if (!fpShop) {
            return res.status(404).json({
                success: false,
                message: "Fair Price Shop not found"
            });
        }

        await fpShop.update({ status: String(status) });

        return res.status(200).json({
            success: true,
            message: "Fair Price Shop status updated successfully",
            data: fpShop
        });

    } catch (error) {
        console.error("updateFPShopStatus error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};


