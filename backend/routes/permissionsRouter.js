import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';
import { Sequelize, Op, col } from "sequelize";
import fns from 'date-fns';
import {
createPermissions,
getPermissions
        } from "../controllers/PermissionsTable.js";

const router = express.Router();

router.post('/', createPermissions);
router.get('/getPermissions/:groupOrUserName', getPermissions);



export default router;


