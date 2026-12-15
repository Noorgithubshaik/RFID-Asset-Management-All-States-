import express from "express";
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
        getPaginatedTags,
        createUniqueSerial,
        getAllFromToPaginatedTags,
        getUniqueSerialByNumber,
        getTagDetailsByUniqueSerialNo,

        // serial format / season settings + delete
        getSerialSettings,
        saveSerialSettings,
        getSerialSettingsHistory,
        deleteUniqueSerials
} from "../controllers/UniqueSerialTable.js";

const router = express.Router();



router.post('/getPaginatedTags', getPaginatedTags);
router.post('/createUniqueSerial', createUniqueSerial);
router.get('/getAllFromToPaginatedTags/:fromUnique/:toUnique', getAllFromToPaginatedTags);
router.get('/getUniqueSerialByNumber/:uniqueSerialNo', getUniqueSerialByNumber);

router.get(
        "/getTagDetailsByUniqueSerialNo/:uniqueSerialNo",
        getTagDetailsByUniqueSerialNo
);

// serial format / season settings + delete
router.get('/getSerialSettings', getSerialSettings);
router.post('/saveSerialSettings', saveSerialSettings);
router.get('/getSerialSettingsHistory', getSerialSettingsHistory);
router.post('/deleteUniqueSerials', deleteUniqueSerials);

export default router;
