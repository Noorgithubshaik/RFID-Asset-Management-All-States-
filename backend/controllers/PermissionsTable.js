import PermissionsTable from "../models/PermissionsTableModel.js";

import { Sequelize, Op, col } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
import fns from 'date-fns';
import fs from 'fs';

export const createPermissions1 = async (req, res) => {
    try {
        await PermissionsTable.create(req.body);
        res.json({
            "message": "Created"
        });
    } catch (error) {
        console.error('Error creating class:', error);
        res.status(500).json({message: error.message || 'Internal server error'});
    }
};

export const createPermissions = async (req, res) => {
    try {
        const {GroupOrUserName} = req.body;

        const existing = await PermissionsTable.findOne({where: {GroupOrUserName}});

        if (existing) {
            await PermissionsTable.update(req.body, {where: {GroupOrUserName}});
            res.json({message: "Created"});
        } else {
            await PermissionsTable.create(req.body);
            res.json({message: "Created"});
        }

    } catch (error) {
        console.error('Error updating permissions:', error);
        res.status(500).json({message: error.message || 'Internal server error'});
    }
};

export const getPermissions = async (req, res) => {
    try {
        const {groupOrUserName} = req.params;

        if (!groupOrUserName) {
            return res.json({message: "Missing groupOrUserName parameter"});
        }

        const permissions = await PermissionsTable.findOne({
            where: {GroupOrUserName: groupOrUserName}
        });

        if (!permissions) {
            return res.json({message: "NoPermissions"});
        }

        res.json(permissions);
    } catch (error) {
        console.error("Error fetching permissions:", error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};