import RiceMillTable from "../models/RiceMillTableModel.js";
import StateTable from "../models/StateTableModel.js";
import CityTable from "../models/CityTableModel.js";

import { Sequelize, Op, QueryTypes, col, literal} from "sequelize";
import fns from 'date-fns';
import { db, aesKey, aesOptions } from '../config/database.js';
import multer from 'multer';
import geolib from 'geolib';
import CryptoJS from "crypto-js";

RiceMillTable.belongsTo(StateTable, {foreignKey: 'StateCode', targetKey: 'StateCode'});
RiceMillTable.belongsTo(CityTable, {foreignKey: 'CityCode', targetKey: 'CityCode'});


export const getStatusRiceMill = async (req, res) => {
    try {
        const [total, enabled, disabled] = await Promise.all([
            RiceMillTable.count(),
            RiceMillTable.count({ where: { Status: 1 } }),
            RiceMillTable.count({ where: { Status: 0 } })
        ]);

        res.json({ data: { total, enabled, disabled } });
    } catch (error) {
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};



export const getAllRiceMillTable = async (req, res) => {
//const {col} = require('sequelize');
    try {
        const riceMillTable = await RiceMillTable.findAll({
            attributes: [
                'RiceMillID',
                'RiceMillName',
                'MobileNo',
                'AddressL1',
                'AddressL2',
                'AddressL3',
                [col('State.StateName'), 'StateName'],
                [col('City.CityName'), 'CityName']
            ],
            include: [
                {
                    model: StateTable,
                    attributes: ['StateName']
                },
                {
                    model: CityTable,
                    attributes: ['CityName']
                }
            ],
            order: [['RiceMillName', 'ASC']],
            raw: true
        });
        res.json(riceMillTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};


export const getPaginatedRiceMIlls = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await RiceMillTable.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                    [Op.or]: [
                            {RiceMillID: {[Op.like]: `%${searchValue}%`}},
                            {RiceMillName: {[Op.like]: `%${searchValue}%`}},
                            {StateName: {[Op.like]: `%${searchValue}%`}},
                            {CityName: {[Op.like]: `%${searchValue}%`}},
                            {MobileNo: {[Op.like]: `%${searchValue}%`}}
                    ]
            })
        };

        // Paginated and filtered query
        const {count: filteredCount, rows} = await RiceMillTable.findAndCountAll({
            attributes: [
                'RiceMillID',
                'RiceMillName',
                'MobileNo',
                'AddressL1',
                'AddressL2',
                'AddressL3',
                [col('State.StateName'), 'StateName'],
                [col('City.CityName'), 'CityName'],
            ],
            include: [
                {model: StateTable, attributes: []},
                {model: CityTable, attributes: []}
            ],
            where: whereClause,
            order: [['RiceMillID', 'ASC']],
            offset: start,
            limit: length,
            raw: true,
            distinct: true,
            col: 'RiceMillID'
        });

        res.json({
            draw,
            recordsTotal: totalCount,
            recordsFiltered: filteredCount,
            data: rows
        });

    } catch (error) {
        console.error('❌ Error in getPaginatedRiceMIlls:', error);
        res.status(500).json({error: 'Internal Server Error'});
    }
};



export const createRiceMill = async (req, res) => {
    try {
        const riceMillTable = await RiceMillTable.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('RiceMillID')), 'RiceMillID']]
        });
        let newHubID = "";
        if (riceMillTable.RiceMillID === null || riceMillTable === "") {
            newHubID = "00000000";
        } else {
//console.log(customersIDTable);
            newHubID = riceMillTable.RiceMillID;
        }
//console.log(newHubID, 'newHubID');

        newHubID = newHubID.substr(6, 4);
        newHubID = Number(newHubID) + 1;
        if (newHubID < 10)
        {
            newHubID = ("000" + newHubID);
        } else if (newHubID < 100)
        {
            newHubID = ("00" + newHubID);
        } else if (newHubID < 1000)
        {
            newHubID = ("0" + newHubID);
        } else if (newHubID < 10000)
        {
            newHubID = ("" + newHubID);
        }

        //console.log(newHubID, 'newHubID');
        newHubID = "R" + fns.format(new Date(), 'yy') + fns.format(new Date(), 'MM') + newHubID;
        //console.log(req.body);
        console.log(newHubID, 'newHubID');

        let encryptPass = CryptoJS.AES.encrypt(newHubID, aesKey, aesOptions).ciphertext.toString();
        const finalData = {
            ...req.body,
            RiceMillID: newHubID,
            UserName: newHubID,
            Password: encryptPass
        };
        //console.log(finalData);
        await RiceMillTable.create(finalData);
        res.json({
            "message": "Created",
            "riceMillID": newHubID
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const updateFCI = async (req, res) => {
    try {
        const {FCIID, ...updateData} = req.body;
        const [updatedCount] = await RiceMillTable.update(updateData, {
            where: {FCIID}
        });
        if (updatedCount === 0) {
            return res.status(404).json({message: 'Hub not found or no changes made'});
        }

        res.json({
            message: 'Updated'
        });
    } catch (error) {
        console.error('Update error:', error);
        res.status(500).json({message: error.message});
    }
};

export const checkMobileNo = async (req, res) => {
    try {
        const {mobileNo} = req.params;
        const existingFCI = await RiceMillTable.findOne({
            where: {MobileNo: mobileNo}
        });
        res.json({Res: existingFCI ? "Yes" : "No"});
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};


export const checkEmailAddress = async (req, res) => {
    try {

        const {emailAddress} = req.params;
        const existingFCI = await RiceMillTable.findOne({
            where: {EmailAddress: emailAddress}
        });
        res.json({Res: existingFCI ? "Yes" : "No"});
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getRiceMillByRiceMillID = async (req, res) => {
//const {col} = require('sequelize');

    const {riceMillID} = req.params;
    try {
        const riceMillTable = await RiceMillTable.findOne({
            attributes: [
                'RiceMillID',
                'RiceMillName',
                'MobileNo',
                'StateCode',
                'CityCode',
                'AddressL1',
                'AddressL2',
                'AddressL3',
                'EmailAddress',
                [col('State.StateName'), 'StateName'],
                [col('City.CityName'), 'CityName']
            ],
            include: [
                {
                    model: StateTable,
                    attributes: ['StateName']
                },
                {
                    model: CityTable,
                    attributes: ['CityName']
                }
            ],
            order: [['RiceMillID', 'ASC']],
            where: {RiceMillID: riceMillID},
            raw: true
        });
        res.json(riceMillTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};



export const deleteRiceMill = async (req, res) => {
    try {
        const {RiceMillID} = req.body;
        
        const deletedCount = await RiceMillTable.destroy({
            where: {RiceMillID}
        });
        if (deletedCount === 0) {
            return res.status(404).json({message: 'RiceMillID not found'});
        }

        res.json({message: 'Deleted'});
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({message: error.message});
    }
};
