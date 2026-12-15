import express from "express";

import {
getSuperAdminByUserName,
        checkSuperAdmin,
        updateSuperAdmin
} from "../controllers/SuperAdminTable.js";

const router = express.Router();

router.get('/getSuperAdminByUserName/:userName', getSuperAdminByUserName);
router.post('/checkSuperAdmin', checkSuperAdmin);
router.post('/updateSuperAdmin', updateSuperAdmin);

export default router;