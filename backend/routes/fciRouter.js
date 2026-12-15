import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
getAllFCITable,
        getPaginatedFCIs,
        createFCI,
        updateFCI,
        checkMobileNo,
        checkEmailAddress,
        getFCIByFCIID,
        deleteFCI
} from "../controllers/FCITable.js";

const router = express.Router();

router.get('/getAllFCI', getAllFCITable);

router.get('/getFCIByFCIID/:fciID', getFCIByFCIID);
router.get('/checkMobileNo/:mobileNo', checkMobileNo);
router.get('/checkEmailAddress/:emailAddress', checkEmailAddress);
router.post('/', createFCI);
router.post('/updateHub', updateFCI);

router.post('/deleteFCI', deleteFCI);
router.post('/getPaginatedFCIs', getPaginatedFCIs);
export default router;


