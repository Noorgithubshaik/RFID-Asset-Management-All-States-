import MLStoreTable from "../models/MLStoreTableModel.js";
import StateTable from "../models/StateTableModel.js";
import CityTable from "../models/CityTableModel.js";

import { Sequelize, Op, QueryTypes, col, literal} from "sequelize";
import fns from 'date-fns';
import { db, aesKey, aesOptions } from '../config/database.js';
import multer from 'multer';
import geolib from 'geolib';
import CryptoJS from "crypto-js";

MLStoreTable.belongsTo(StateTable, {foreignKey: 'StateCode', targetKey: 'StateCode'});
MLStoreTable.belongsTo(CityTable, {foreignKey: 'CityCode', targetKey: 'CityCode'});



export const getAllMLStoreTable = async (req, res) => {
//const {col} = require('sequelize');
    try {
        const riceMillTable = await MLStoreTable.findAll({
            attributes: [
                'MSID',
                'MLStoreName',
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
            order: [['MLStoreName', 'ASC']],
            raw: true
        });
        res.json(riceMillTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};


export const getPaginatedMLStore = async (req, res) => {
    try {
        const start = parseInt(req.body.start) || 0;
        const length = parseInt(req.body.length) || 10;
        const draw = parseInt(req.body.draw) || 0;
        const searchValue = req.body.search.value || '';
        const clientID = req.body.ClientID; // Make sure you're sending clientID in the request body

        // Total hub count before search (optional: only for this clientID)
        const totalCount = await MLStoreTable.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                    [Op.or]: [
                            {MSID: {[Op.like]: `%${searchValue}%`}},
                            {MLStoreName: {[Op.like]: `%${searchValue}%`}},
                            {StateName: {[Op.like]: `%${searchValue}%`}},
                            {CityName: {[Op.like]: `%${searchValue}%`}},
                            {MobileNo: {[Op.like]: `%${searchValue}%`}}
                    ]
            })
        };

        // Paginated and filtered query
        const {count: filteredCount, rows} = await MLStoreTable.findAndCountAll({
            attributes: [
                'MSID',
                'MLStoreName',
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
            order: [['MSID', 'ASC']],
            offset: start,
            limit: length,
            raw: true,
            distinct: true,
            col: 'MSID'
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



export const createMLStore = async (req, res) => {
    try {
        const riceMillTable = await MLStoreTable.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('MSID')), 'MSID']]
        });
        let newHubID = "";
        if (riceMillTable.MSID === null || riceMillTable === "") {
            newHubID = "00000000";
        } else {
//console.log(customersIDTable);
            newHubID = riceMillTable.MSID;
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
            MSID: newHubID,
            UserName: newHubID,
            Password: encryptPass
        };
        //console.log(finalData);
        await MLStoreTable.create(finalData);
        res.json({
            "message": "Created",
            "fciID": newHubID
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const updateMLStore = async (req, res) => {
    try {
        const {MSID, ...updateData} = req.body;
        const [updatedCount] = await MLStoreTable.update(updateData, {
            where: {MSID}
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
        const existingFCI = await MLStoreTable.findOne({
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
        const existingFCI = await MLStoreTable.findOne({
            where: {EmailAddress: emailAddress}
        });
        res.json({Res: existingFCI ? "Yes" : "No"});
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getMLStoreByMSID = async (req, res) => {
//const {col} = require('sequelize');

    const {MSID} = req.params;
    try {
        const riceMillTable = await MLStoreTable.findOne({
            attributes: [
                'MSID',
                'MLStoreName',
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
            order: [['MSID', 'ASC']],
            where: {MSID: MSID},
            raw: true
        });
        res.json(riceMillTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};



export const deleteMLStore = async (req, res) => {
    try {
        const {MSID} = req.body;
        
        const deletedCount = await MLStoreTable.destroy({
            where: {MSID}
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
