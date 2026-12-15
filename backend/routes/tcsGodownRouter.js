import express from "express";

import {
    verifyGodown,
    getStatusFci,
    updateFCIStatus,
    getPaginatedFCIs,
    getAllActiveGodowns,
    getDistinctGodownList
} from "../controllers/TCSGodownTable.js";

const router = express.Router();

// Godown
router.get("/getStatusFci", getStatusFci);
router.post("/updateFCIStatus", updateFCIStatus);
router.post("/verifyGodown", verifyGodown);
router.post("/getPaginatedFCIs", getPaginatedFCIs);
router.get("/getAllActiveGodowns", getAllActiveGodowns);
router.get("/getDistinctGodownList", getDistinctGodownList);

export default router;