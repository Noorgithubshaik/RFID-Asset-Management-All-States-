import express from "express";

import {

        getPaginatedTCSDepartments,
        getAllTCSDepartments

} from "../controllers/TCSDeptTable.js";

const router = express.Router();


router.post("/getPaginatedTCSDepartments", getPaginatedTCSDepartments);
router.get("/getAllTCSDepartments", getAllTCSDepartments);



export default router;