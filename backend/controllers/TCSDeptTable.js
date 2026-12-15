
import Department from "../models/TCSDeptTableModel.js";

import { Sequelize, Op, QueryTypes, col, literal } from "sequelize";



export const getPaginatedTCSDepartments = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await Department.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                [Op.or]: [
                    { SlNo: { [Op.like]: `%${searchValue}%` } },
                    { DeptName: { [Op.like]: `%${searchValue}%` } },
                    { DeptID: { [Op.like]: `%${searchValue}%` } },
                    { DeptCode: { [Op.like]: `%${searchValue}%` } }
                ]
            })
        };

        // Paginated and filtered query
        const { count: filteredCount, rows } = await Department.findAndCountAll({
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

export const getAllTCSDepartments = async (req, res) => {
    try {
        const rows = await Department.findAll({
            order: [['SlNo', 'ASC']],
            raw: true
        });
        res.json(rows);
    } catch (error) {
        console.error('❌ Error in getAllTCSDepartments:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};