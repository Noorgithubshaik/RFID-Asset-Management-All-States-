// routes/deptRouter.js   (mounted at /deptRoutes in server.js)
import express from "express";
import {
    getPaginatedDepartments,
    getAllDepartments,
    getDepartment,
    createDepartment,
    updateDepartment,
    deleteDepartment,
    updateDepartmentStatus
} from "../controllers/DeptTable.js";

const router = express.Router();

router.post("/getPaginatedDepartments", getPaginatedDepartments);
router.get("/getAllDepartments", getAllDepartments);
router.get("/getDepartment/:slNo", getDepartment);
router.post("/createDepartment", createDepartment);
router.post("/updateDepartment", updateDepartment);
router.post("/deleteDepartment", deleteDepartment);
router.post("/updateDepartmentStatus", updateDepartmentStatus);

export default router;
