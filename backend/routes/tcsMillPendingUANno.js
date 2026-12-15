import express from "express";
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';
import { Sequelize, Op, col } from "sequelize";
import fns from 'date-fns';
import {
    getPendingUans,
    pushTagsAgainstUan,
    getAllLocalUans
} from "../controllers/TCSMillPendingUANno.js";
import { trackTagPush } from "../middleware/trackTagPush.js";

const router = express.Router();


router.get('/getPendingUans/:season/:millerId', getPendingUans);
router.get(
    "/getAllLocalUans/:season/:millerId",
    getAllLocalUans
);
router.post("/pushTagsAgainstUan", trackTagPush("Rice mill"), pushTagsAgainstUan);


export default router;


