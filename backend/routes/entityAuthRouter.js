// routes/entityAuthRouter.js   (mounted at /entityAuthRoutes in server.js)
import express from "express";
import {
    entityLogin,
    entityMe,
    entityChangePassword,
    adminListEntityLogins,
    adminResetEntityPassword,
    adminGetEntityPasswordMode,
    adminSetEntityPasswordMode
} from "../controllers/EntityAuth.js";

const router = express.Router();

// entity users (web + Android app)
router.post("/login", entityLogin);
router.get("/me", entityMe);
router.post("/changePassword", entityChangePassword);

// office (SuperAdmin)
router.post("/admin/list", adminListEntityLogins);
router.post("/admin/resetPassword", adminResetEntityPassword);
router.post("/admin/getPasswordMode", adminGetEntityPasswordMode);
router.post("/admin/setPasswordMode", adminSetEntityPasswordMode);

export default router;
