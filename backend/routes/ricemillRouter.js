import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
getAllRiceMillTable,
getStatusRiceMill,
        getPaginatedRiceMIlls,
        createRiceMill,
        checkMobileNo,
        checkEmailAddress,
        getRiceMillByRiceMillID,
        deleteRiceMill
} from "../controllers/RiceMillTable.js";

const router = express.Router();
router.get("/getStatusRiceMill", getStatusRiceMill);
router.get('/getAllRiceMill', getAllRiceMillTable);

router.get('/getRiceMillByRiceMillID/:riceMillID', getRiceMillByRiceMillID);
router.get('/checkMobileNo/:mobileNo', checkMobileNo);
router.get('/checkEmailAddress/:emailAddress', checkEmailAddress);
router.post('/', createRiceMill);

router.post('/deleteRiceMill', deleteRiceMill);
router.post('/getPaginatedRiceMIlls', getPaginatedRiceMIlls);
export default router;


