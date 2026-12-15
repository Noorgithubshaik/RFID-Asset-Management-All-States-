// routes/settingsRouter.js  (replace the whole file)
import express from "express";
import {
    getAllSettingsTable,
    getTagBoxSettings,
    updateTagBoxSettings,
    getLoginMode,
    updateLoginMode,
    getConsoleMode,
    updateConsoleMode
} from "../controllers/SettingsTable.js";

const router = express.Router();
router.get('/getAllSettings', getAllSettingsTable);
router.get('/getTagBoxSettings', getTagBoxSettings);
router.post('/updateTagBoxSettings', updateTagBoxSettings);
router.get('/getLoginMode', getLoginMode);
router.post('/updateLoginMode', updateLoginMode);
router.get('/getConsoleMode', getConsoleMode);
router.post('/updateConsoleMode', updateConsoleMode);
export default router;
