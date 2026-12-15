import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
getAllMLStoreTable,
        getPaginatedMLStore,
        createMLStore,
        updateMLStore,
        checkMobileNo,
        checkEmailAddress,
        getMLStoreByMSID,
        deleteMLStore
} from "../controllers/MLStoreTable.js";

const router = express.Router();

router.get('/getAllMLStore', getAllMLStoreTable);

router.get('/getMLStoreByMSID/:MSID', getMLStoreByMSID);
router.get('/checkMobileNo/:mobileNo', checkMobileNo);
router.get('/checkEmailAddress/:emailAddress', checkEmailAddress);
router.post('/', createMLStore);
router.post('/updateMLStore', updateMLStore);

router.post('/deleteMLStore', deleteMLStore);
router.post('/getPaginatedMLStore', getPaginatedMLStore);
export default router;


