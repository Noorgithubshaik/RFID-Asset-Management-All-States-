import express from "express";

import {
        verifyRiceMill,
        getStatusRiceMill,
        updateRiceMillStatus,
        getPaginatedTCSRiceMIlls,
        getActiveRiceMills,
        getDistinctRiceMillList,
        syncRMGDdata
} from "../controllers/TCSRiceMillTable.js";

const router = express.Router();

// Rice Mill
router.get("/getStatusRiceMill", getStatusRiceMill);
router.post("/updateRiceMillStatus", updateRiceMillStatus);
//router.post("/updateRiceMillStatus", authMiddleware, updateRiceMillStatus);
router.post("/verify-rice-mill", verifyRiceMill);
router.post("/getPaginatedTCSRiceMIlls", getPaginatedTCSRiceMIlls);
router.get("/getActiveRiceMills", getActiveRiceMills);
router.get("/getDistinctRiceMillList", getDistinctRiceMillList);
router.get("/syncRMGDdata/:season", syncRMGDdata);
//getDistinctRiceMillList




export default router;