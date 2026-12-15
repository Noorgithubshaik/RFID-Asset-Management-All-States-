import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
getAllRolesTable,
        checkRole,
        createRole,
        deleteRole,
        getAllClientRolesTable,
        deleteClientRole,
        checkClientRole
} from "../controllers/RoleTable.js";
const router = express.Router();


router.get('/getAllRoles', getAllRolesTable);
router.get('/checkRole/:roleName', checkRole);
router.post('/createRole', createRole);
router.post('/deleteRole/', deleteRole);


router.get('/getAllClientRoles/:clientID', getAllClientRolesTable);
router.get('/checkClientRole/:roleName/:clientID', checkClientRole);
router.delete('/deleteClientRole/:roleID/:clientID', deleteClientRole);




router.post('/createClientRoles', (req, res, next) => {

    let tableName = req.body.ClientID + "roles";
    var sql = "INSERT INTO " + tableName + " (RoleName,Status) VALUES ('" +
            req.body.RoleName + "', '" +
            req.body.Status + "'" +
            ")";
    console.log(sql)
    db.query(sql, (err, result) => {
        if (err) {
            res.json({
                "message": "Error"
            });
        } else {
            res.json({
                "message": "Updated"
            });
        }
    });

    res.json({
        "message": "Created"
    });

});



export default router;


