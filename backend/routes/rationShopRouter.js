import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
getAllRationShopTable,
        getPaginatedRationShop,
        createRationShop,
        updateRationShop,
        checkMobileNo,
        checkEmailAddress,
        getRationShopByRationShopID,
        deleteRationShop
        } from "../controllers/RationShopTable.js";

const router = express.Router();

router.get('/getAllRationShop', getAllRationShopTable);

router.get('/getRationShopByRationShopID/:rationShopID', getRationShopByRationShopID);
router.get('/checkMobileNo/:mobileNo', checkMobileNo);
router.get('/checkEmailAddress/:emailAddress', checkEmailAddress);
router.post('/', createRationShop);
router.post('/updateRationShop', updateRationShop);

router.post('/deleteRationShop', deleteRationShop);
router.post('/getPaginatedRationShop', getPaginatedRationShop);
export default router;


