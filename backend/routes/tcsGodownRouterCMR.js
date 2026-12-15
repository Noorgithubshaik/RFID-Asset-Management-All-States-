import express from "express";

import {
    getUANNUMList,
    getVehicleList,
    getCMRList,
    getDistinctSeasonList,
    getPaginatedFCIs,
    getTransactionByCMRTransactionID,
    uploadMillData
} from "../controllers/TCSGodownCMRTable.js";

const router = express.Router();

// Godown
router.get("/getUANNUMList/:godown_id/:season", getUANNUMList);
router.post("/getVehicleList", getVehicleList);
router.post("/getCMRList", getCMRList);
router.get("/getDistinctSeasonList", getDistinctSeasonList);
router.post("/getPaginatedFCIs", getPaginatedFCIs);
router.get(
    "/getTransactionByCMR/:cmr_transaction_id",
    getTransactionByCMRTransactionID
);

router.post("/uploadMillData", uploadMillData);



export default router;