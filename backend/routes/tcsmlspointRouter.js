import express from "express";

import {
    getPaginatedMLSPoints,
    getStatusMlsPoint,
    updateMLSPointStatus,
    getAllActiveMlsPoint,
    getDistinctMLSPointList
} from "../controllers/TCSMLSTable.js";

const router = express.Router();

// MLS Points
router.get("/getStatusMlsPoint", getStatusMlsPoint);
router.post("/updateMLSPointStatus", updateMLSPointStatus);
router.post("/getPaginatedMLSPoints", getPaginatedMLSPoints);
router.get("/getDistinctMLSPointList", getDistinctMLSPointList);
router.get("/getAllActiveMlsPoint", getAllActiveMlsPoint);

export default router;