import RoleTable from "../models/RoleTableModel.js";
import AdminTable from "../models/AdminTableModel.js";
import { Sequelize, QueryTypes } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
import fns from 'date-fns';
import fs from 'fs';

import { Op } from 'sequelize';

export const getAllRolesTable = async (req, res) => {
    try {
        // No pagination requested -> old behaviour (plain array)
        if (!req.query.page) {
            const roles = await RoleTable.findAll({
                where: { Status: "1" },
                order: [['RoleName', 'ASC']]
            });
            return res.json(roles);
        }

        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
        const search = (req.query.search || '').trim();
        const offset = (page - 1) * limit;

        const where = { Status: "1" };
        if (search) where.RoleName = { [Op.like]: `%${search}%` };

        const { count, rows } = await RoleTable.findAndCountAll({
            where,
            order: [['RoleName', 'ASC']],
            limit,
            offset
        });

        res.json({
            data: rows,
            total: count,
            page,
            limit,
            totalPages: Math.ceil(count / limit)
        });
    } catch (error) {
        console.error('Error fetching roles:', error);
        res.status(500).json({ message: error.message });
    }
};

export const checkRole = async (req, res) => {
    try {
        const role = await RoleTable.findOne({
            where: {RoleName: req.params.roleName}
        });

        res.json({Res: role ? "Yes" : "No"});

    } catch (error) {
        console.error('Error checking role:', error);
        res.status(500).json({message: error.message});
    }
};

export const createRole = async (req, res) => {
    //console.log(req.body)
    try {
        const {RoleName, Status} = req.body;
        await RoleTable.create({RoleName, Status});
        res.json({
            "message": "Created"
        });
    } catch (error) {
        console.error('Error creating role:', error);
        res.status(500).json({message: error.message});
    }
};

export const deleteRole = async (req, res) => {
    try {
        const {RoleID, RoleName} = req.body;
        const checkAdmin = await AdminTable.findOne({where: {UserRole: RoleName}});
        if (checkAdmin) {
            return res.json({
                message: "cannot"
            });
        }
        const deletedCount = await RoleTable.destroy({
            where: {RoleID}
        });

        if (deletedCount === 0) {
            return res.status(404).json({message: 'Role not found'});
        }

        res.json({message: 'Deleted'});

    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({message: error.message});
    }
};


///clients Role Details
export const getAllClientRolesTable = async (req, res) => {
    try {

        let clientTable = "SELECT ClientID,CompanyName FROM clients WHERE ClientID='" + req.params.clientID + "' OR " +
                "UserName='" + req.params.clientID + "' AND " +
                "Status='1'";

        const clientAdminTable = await db.query(clientTable, {type: QueryTypes.SELECT});
        let clientID = "";
        let companyName = "";
        if (clientAdminTable.length > 0)
        {
            clientID = (clientAdminTable[0].ClientID);

            let tableName = clientID + "roles";

            let roleTable = "SELECT * FROM " + tableName + " ORDER BY RoleName";
            const usersRoleTable = await db.query(roleTable, {type: QueryTypes.SELECT});

            res.json(usersRoleTable);
        } else {
            res.json(null);
        }
    } catch (error) {
        res.json({message: error.message});
    }
};

export const checkClientRole = async (req, res) => {
    try {

        let tableName = req.params.clientID + "roles";
        console.log(tableName);
        let roleTable = "SELECT * FROM " + tableName + " WHERE RoleName='" + req.params.roleName + "'";
        const usersRoleTable = await db.query(roleTable, {type: QueryTypes.SELECT});
        //console.log(usersAdminTable.length)
        if (usersRoleTable.length === 0) {
            const Dt = {"Res": "No"};
            res.json(Dt);
        } else {
            const Dt = {"Res": "Yes"};
            res.json(Dt);
        }
    } catch (error) {
        res.json({message: error.message});
    }
};


export const deleteClientRole = async (req, res) => {
    try {
        let tableName = req.params.clientID + "roles";
        let mysql = "DELETE FROM " + tableName + " WHERE RoleID = '" + req.params.roleID + "'";
        db.query(mysql, (err, result) => {
            if (err) {
                res.json({
                    "message": "Error"
                });
            } else {
                res.json({
                    "message": "Deleted"
                });
            }
        });

        res.json({
            "message": "Deleted"
        });

    } catch (error) {
        res.json({message: error.message});
    }
};