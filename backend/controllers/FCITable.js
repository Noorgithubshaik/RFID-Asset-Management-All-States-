import FCITable from "../models/FCITableModel.js";
import StateTable from "../models/StateTableModel.js";
import CityTable from "../models/CityTableModel.js";

import { Sequelize, Op, QueryTypes, col, literal} from "sequelize";
import fns from 'date-fns';
import { db, aesKey, aesOptions } from '../config/database.js';
import multer from 'multer';
import geolib from 'geolib';
import CryptoJS from "crypto-js";

FCITable.belongsTo(StateTable, {foreignKey: 'StateCode', targetKey: 'StateCode'});
FCITable.belongsTo(CityTable, {foreignKey: 'CityCode', targetKey: 'CityCode'});

export const getAllFCITable = async (req, res) => {
//const {col} = require('sequelize');
    try {
        const fciTable = await FCITable.findAll({
            attributes: [
                'FCIID',
                'FCIName',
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
            order: [['FCIName', 'ASC']],
            raw: true
        });
        res.json(fciTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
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
        const totalCount = await FCITable.count({
            where: {}
        });

        // Construct WHERE clause for search
        const whereClause = {
            ...(searchValue && {
                    [Op.or]: [
                            {FCIID: {[Op.like]: `%${searchValue}%`}},
                            {FCIName: {[Op.like]: `%${searchValue}%`}},
                            {StateName: {[Op.like]: `%${searchValue}%`}},
                            {CityName: {[Op.like]: `%${searchValue}%`}},
                            {MobileNo: {[Op.like]: `%${searchValue}%`}}
                    ]
            })
        };

        // Paginated and filtered query
        const {count: filteredCount, rows} = await FCITable.findAndCountAll({
            attributes: [
                'FCIID',
                'FCIName',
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
            order: [['FCIID', 'ASC']],
            offset: start,
            limit: length,
            raw: true,
            distinct: true,
            col: 'FCIID'
        });

        res.json({
            draw,
            recordsTotal: totalCount,
            recordsFiltered: filteredCount,
            data: rows
        });

    } catch (error) {
        console.error('❌ Error in getPaginatedFCIs:', error);
        res.status(500).json({error: 'Internal Server Error'});
    }
};



export const createFCI = async (req, res) => {
    try {
        const fciTable = await FCITable.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('FCIID')), 'FCIID']]
        });
        let newHubID = "";
        if (fciTable.FCIID === null || fciTable === "") {
            newHubID = "00000000";
        } else {
//console.log(customersIDTable);
            newHubID = fciTable.FCIID;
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
        newHubID = "F" + fns.format(new Date(), 'yy') + fns.format(new Date(), 'MM') + newHubID;
        //console.log(req.body);
        console.log(newHubID, 'newHubID');

        let encryptPass = CryptoJS.AES.encrypt(newHubID, aesKey, aesOptions).ciphertext.toString();
        const finalData = {
            ...req.body,
            FCIID: newHubID,
            UserName: newHubID,
            Password: encryptPass
        };
        //console.log(finalData);
        await FCITable.create(finalData);
        res.json({
            "message": "Created",
            "fciID": newHubID
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const updateFCI = async (req, res) => {
    try {
        const {FCIID, ...updateData} = req.body;
        const [updatedCount] = await FCITable.update(updateData, {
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
        const existingFCI = await FCITable.findOne({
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
        const existingFCI = await FCITable.findOne({
            where: {EmailAddress: emailAddress}
        });
        res.json({Res: existingFCI ? "Yes" : "No"});
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getFCIByFCIID = async (req, res) => {
//const {col} = require('sequelize');

    const {fciID} = req.params;
    try {
        const fciTable = await FCITable.findOne({
            attributes: [
                'FCIID',
                'FCIName',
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
            order: [['FCIName', 'ASC']],
            where: {FCIID: fciID},
            raw: true
        });
        res.json(fciTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};



export const deleteFCI = async (req, res) => {
    try {
        const {FCIID} = req.body;
        
        const deletedCount = await FCITable.destroy({
            where: {FCIID}
        });
        if (deletedCount === 0) {
            return res.status(404).json({message: 'Hub not found'});
        }

        res.json({message: 'Deleted'});
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({message: error.message});
    }
};
