import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';

import {
getAllUserLogTable,
        createUserLog,
        deleteUserLog,
        getUserLogById,
        getUserLastLogIn,
        updateUserLog,
        getMaxUserLogID,
        getRaiderLogInfo
} from "../controllers/UserLogTable.js";
const router = express.Router();
router.get('/getAllUserLogTable', getAllUserLogTable);
router.get('/getMaxUserLogID', getMaxUserLogID);
router.get('/getUserLogById/:userLogID', getUserLogById);
router.get('/getUserLastLogIn/:userName', getUserLastLogIn);
router.get('/getRaiderLogInfo/:raiderID', getRaiderLogInfo);

router.delete('/:id', deleteUserLog);
router.post('/', createUserLog);
router.patch('/', updateUserLog);
export default router;