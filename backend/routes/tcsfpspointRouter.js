import express from "express";

import {
    getPaginatedFPShops,
    getAllActiveRationShop,
    getStatusRationShop,
    updateFPShopStatus
} from "../controllers/TCSFPSTable.js";

const router = express.Router();

// MLS Points
router.get("/getStatusRationShop", getStatusRationShop);
router.get("/getAllActiveRationShop", getAllActiveRationShop);
router.post("/updateFPShopStatus", updateFPShopStatus);
router.post("/getPaginatedFPShops", getPaginatedFPShops);

export default router;