import express from "express";

import {
        verifyRationShop,
        saveRationShopRFIDData,
        getAllRationShopTable,
        getPaginatedTCSRiceMIlls,
        getDistinctRiceMillList,
        syncRMGDdata
} from "../controllers/FairPriceShopTable.js";

const router = express.Router();

// Rice Mill
router.post("/verifyRationShop", verifyRationShop);
router.post("/saveRationShopRFIDData", saveRationShopRFIDData);
router.get("/getAllRationShop", getAllRationShopTable);

router.post("/getPaginatedTCSRiceMIlls", getPaginatedTCSRiceMIlls);
router.get("/getDistinctRiceMillList", getDistinctRiceMillList);
router.get("/syncRMGDdata/:season", syncRMGDdata);
//getDistinctRiceMillList




export default router;