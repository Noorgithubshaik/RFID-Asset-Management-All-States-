import express from "express";

import {
    getAllErrorLogTable,
    getMaxErrorID,
    createErrorLog,
    getErrorLogs,
    getErrorGroups,
    getErrorSummary,
    updateErrorStatus,
    autoRectifyNow,
} from "../controllers/ErrorLogTable.js";

const router = express.Router();
router.post('/', createErrorLog);
router.get('/getAllErrorLog', getAllErrorLogTable);
router.get('/getMaxErrorID', getMaxErrorID);

// Monitoring > Error Logs
router.get('/getErrorLogs', getErrorLogs);
router.get('/getErrorGroups', getErrorGroups);
router.get('/getErrorSummary', getErrorSummary);
router.post('/updateErrorStatus', updateErrorStatus);
router.post('/autoRectify', autoRectifyNow);

export default router;
