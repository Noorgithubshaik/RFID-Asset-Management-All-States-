import express from "express";
import { getMyProfile, updateMyProfile, changeMyPassword } from "../controllers/ProfileController.js";

const router = express.Router();
router.get("/me", getMyProfile);
router.post("/update", updateMyProfile);
router.post("/changePassword", changeMyPassword);
export default router;
