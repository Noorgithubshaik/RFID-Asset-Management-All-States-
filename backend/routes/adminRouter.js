import express from "express";
import multer from  'multer';
import {v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';
import { Sequelize, Op, col } from "sequelize";
import fns from 'date-fns';
import {
getAllAdminTable,
        getAllActiveAdminTable,
        getAdminByUserName,
        checkAdmin,
        checkAdminValidation,
        checkEmployeeID,
        checkMobileNo,
        checkEmailAddress,
        getAdminDataByAdminID,
        updateAdmin,
        deleteAdmin,
        deleteAdminPhoto,
        createAdmin,
        getAllHubAdminTable,
        getPaginatedAdminByAdminID,
        getAllTechnicianTable,
        getAllHubTechnicianTable
        } from "../controllers/AdminTable.js";

const router = express.Router();

const DIR = 'D:/TranscilPhotos/admin/';

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, DIR);
    },
    filename: (req, file, cb) => {
        const fileName = file.originalname.toLowerCase().split(' ').join('-');
        console.log(fileName);
        cb(null, uuid() + '-' + fileName)
    }
});
var upload = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        if (file.mimetype === "image/png" || file.mimetype === "image/jpg" || file.mimetype === "image/jpeg") {
            cb(null, true);
        } else {
            cb(null, false);
            return cb(new Error('Only .png, .jpg and .jpeg format allowed!'));
        }
    }
});


import AdminTable from "../models/AdminTableModel.js";
router.post('/', upload.single('AdminPhoto'), async(req, res, next) => {

    const {UserRole} = req.body;
    const adminTable = await AdminTable.findOne({
        attributes: [[Sequelize.fn('max', Sequelize.col('TempID')), 'TempID']]
    });
    let newAdminID = "";
    if (adminTable.TempID === null || adminTable === "") {
        newAdminID = "00000000";
    } else {
        newAdminID = adminTable.TempID;
    }
    console.log(newAdminID, 'newAdminID1');

    //newAdminID = newAdminID.substr(6, 4);
    //console.log(newAdminID, 'newAdminID1');
    newAdminID = Number(newAdminID) + 1;
    console.log(newAdminID, 'newAdminID1');

    console.log(newAdminID, 'newAdminID2');
    if (newAdminID < 10)
    {
        newAdminID = ("000" + newAdminID);
    } else if (newAdminID < 100)
    {
        newAdminID = ("00" + newAdminID);
    } else if (newAdminID < 1000)
    {
        newAdminID = ("0" + newAdminID);
    } else if (newAdminID < 10000)
    {
        newAdminID = ("" + newAdminID);
    }
    const TempID = newAdminID;

    newAdminID = UserRole.substring(0, 2).toUpperCase() + fns.format(new Date(), 'yy') + fns.format(new Date(), 'MM') + newAdminID;
    console.log(newAdminID, 'newAdminID4');

    let encryptPass = CryptoJS.AES.encrypt(newAdminID, aesKey, aesOptions).ciphertext.toString();

    const admin = new AdminTable({
        UserName: newAdminID,
        UserRole: req.body.UserRole,
        Password: encryptPass,
        MobileNo: req.body.MobileNo,
        EmailAddress: req.body.EmailAddress,
        AdminID: newAdminID,
        HubID: req.body.HubID,
        TempID: TempID,
        EmployeeID: req.body.EmployeeID,
        FirstName: req.body.FirstName,
        LastName: req.body.LastName,
        StateCode: req.body.StateCode,
        CityCode: req.body.CityCode,
        AdminPhoto: req.file.filename,
        Status: req.body.Status,
        Added_On: req.body.Added_On,
        Added_By: req.body.Added_By
    });
    admin.save().then(result => {
        res.json({
            "message": "Created"
        });
    }).catch(err => {
        console.log(err),
                res.status(500).json({
            error: err
        });
    })
});


router.post('/updateAdmin', upload.single(''), (req, res, next) => {

//n6urfrhmhD/wzoZF72tpmQ==
    //const encoded = {ciphertext: CryptoJS.enc.Hex.parse(req.body.Password)};

    //For Android
    const decodedText = CryptoJS.enc.Utf8.stringify(CryptoJS.AES.decrypt('RAThrpq6jrBPz/qhyrSU5Q==', aesKey, aesOptions));
    console.log(decodedText + "Decrypt android");
    let encryptPass = CryptoJS.AES.encrypt(decodedText, aesKey, aesOptions).ciphertext.toString();
    console.log(encryptPass + "Encrypt android");


    const encoded = {ciphertext: CryptoJS.enc.Hex.parse(req.body.Password)};
    console.log(req.body.Password + "Encrypt Nodeja");
    const decodedText1 = CryptoJS.enc.Utf8.stringify(CryptoJS.AES.decrypt(encoded, aesKey, aesOptions));
    console.log(decodedText1 + "Decrypt Nodeja");

    try {
        let mysql = "UPDATE admin SET Password = '" + req.body.Password
                + "', UserRole = '" + req.body.UserRole
                + "', HubID = '" + req.body.HubID
                + "', MobileNo = '" + req.body.MobileNo
                + "', EmployeeID = '" + req.body.EmployeeID
                + "', EmailAddress = '" + req.body.EmailAddress
                + "', FirstName = '" + req.body.FirstName
                + "', LastName = '" + req.body.LastName
                + "', StateCode = '" + req.body.StateCode
                + "', CityCode = '" + req.body.CityCode
                + "', Status = '" + req.body.Status
                + "', Updated_On = '" + req.body.Updated_On
                + "', Updated_By = '" + req.body.Updated_By
                + "' WHERE UserName = '" + req.body.UserName + "'";

        db.query(mysql, (err, result) => {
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
            "message": "Updated"
        });
    } catch (error) {
        res.json({message: error.message});
    }
});


router.post('/updateAdminPhoto', upload.single('AdminPhoto'), (req, res, next) => {

//n6urfrhmhD/wzoZF72tpmQ==
    //const encoded = {ciphertext: CryptoJS.enc.Hex.parse(req.body.Password)};

    //For Android
    const decodedText = CryptoJS.enc.Utf8.stringify(CryptoJS.AES.decrypt('RAThrpq6jrBPz/qhyrSU5Q==', aesKey, aesOptions));
    console.log(decodedText + "Decrypt android");
    let encryptPass = CryptoJS.AES.encrypt(decodedText, aesKey, aesOptions).ciphertext.toString();
    console.log(encryptPass + "Encrypt android");


    const encoded = {ciphertext: CryptoJS.enc.Hex.parse(req.body.Password)};
    console.log(req.body.Password + "Encrypt Nodeja");
    const decodedText1 = CryptoJS.enc.Utf8.stringify(CryptoJS.AES.decrypt(encoded, aesKey, aesOptions));
    console.log(decodedText1 + "Decrypt Nodeja");

    try {
        let mysql = "UPDATE admin SET Password = '" + req.body.Password
                + "', UserRole = '" + req.body.UserRole
                + "', MobileNo = '" + req.body.MobileNo
                + "', HubID = '" + req.body.HubID
                + "', EmployeeID = '" + req.body.EmployeeID
                + "', EmailAddress = '" + req.body.EmailAddress
                + "', FirstName = '" + req.body.FirstName
                + "', LastName = '" + req.body.LastName
                + "', StateCode = '" + req.body.StateCode
                + "', CityCode = '" + req.body.CityCode
                + "', AdminPhoto = '" + req.file.filename
                + "', Status = '" + req.body.Status
                + "', Updated_On = '" + req.body.Updated_On
                + "', Updated_By = '" + req.body.Updated_By
                + "' WHERE UserName = '" + req.body.UserName + "'";

        db.query(mysql, (err, result) => {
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
            "message": "Updated"
        });
    } catch (error) {
        res.json({message: error.message});
    }
});



router.get('/getAllAdmin', getAllAdminTable);
router.get('/getAllActiveAdmin', getAllActiveAdminTable);
router.get('/getAdminByUserName/:userName', getAdminByUserName);

router.get('/checkEmployeeID/:employeeID', checkEmployeeID);
router.get('/checkMobileNo/:mobileNo', checkMobileNo);
router.get('/checkEmailAddress/:emailAddress', checkEmailAddress);
router.get('/getAdminDataByAdminID/:adminID', getAdminDataByAdminID);
router.patch('/', updateAdmin);

router.get('/getAllTechnician', getAllTechnicianTable);


router.delete('/deleteAdmin/:adminID', deleteAdmin);
router.delete('/deleteAdminPhoto/:adminID/:fileName', deleteAdminPhoto);
router.post('/createAdmin', createAdmin);

router.post('/checkAdmin', checkAdmin);
router.post('/checkAdminValidation', checkAdminValidation);

//hubs
router.get('/getAllHubAdmin/:adminID', getAllHubAdminTable);
router.post('/getPaginatedAdminByAdminID', getPaginatedAdminByAdminID);
router.get('/getAllHubTechnician/:hubID', getAllHubTechnicianTable);




export default router;


