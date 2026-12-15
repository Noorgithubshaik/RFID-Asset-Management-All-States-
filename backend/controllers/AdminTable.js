import AdminTable from "../models/AdminTableModel.js";
import { issueOfficeToken } from "./ApiAuth.js";
import { guardLogin, noteLoginFailure, noteLoginSuccess } from "./LoginLock.js";
import StateTable from "../models/StateTableModel.js";
import CityTable from "../models/CityTableModel.js";
import CryptoJS from "crypto-js";
import { Sequelize, Op, col } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
import fns from 'date-fns';
import fs from 'fs';

AdminTable.belongsTo(StateTable, {foreignKey: 'StateCode', targetKey: 'StateCode'});
AdminTable.belongsTo(CityTable, {foreignKey: 'CityCode', targetKey: 'CityCode'});

export const getAllAdminTable = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;
        const search = (req.query.search || "").trim();

        const whereClause = search
            ? {
                [Op.or]: [
                    { UserName: { [Op.like]: `%${search}%` } },
                    
                    { UserRole: { [Op.like]: `%${search}%` } },
                    { FirstName: { [Op.like]: `%${search}%` } },
                    { LastName: { [Op.like]: `%${search}%` } },
                    { MobileNo: { [Op.like]: `%${search}%` } }
                ]
            }
            : {};

        const { count, rows } = await AdminTable.findAndCountAll({
            attributes: ['UserName', 'UserRole', 'AdminPhoto', 'FirstName', 'LastName', 'MobileNo', 'Status'],
            where: whereClause,
            limit,
            offset,
            order: [['UserName', 'ASC']]
        });

        res.json({
            data: rows,
            pagination: {
                totalItems: count,
                totalPages: Math.ceil(count / limit),
                currentPage: page,
                pageSize: limit
            }
        });
    } catch (error) {
        res.status(500).json({ message: "Internal server error getAllAdminTable", error: error.message });
    }
};

export const getAllTechnicianTable = async (req, res) => {
    try {
        const adminTable = await AdminTable.findAll({
            attributes: ['AdminID'],
            where: {
                AvailableStatus: 'A',
                UserRole: {
                    [Op.in]: ['Recovery', 'Technician']  // ✅ Correct way to match multiple roles
                }
            }
        });
        res.json(adminTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getAllHubTechnicianTable = async (req, res) => {
    try {
        const HubID = req.params.hubID;
        const adminTable = await AdminTable.findAll({
            attributes: ['AdminID'],
            where: {
                AvailableStatus: 'A',
                HubID,
                UserRole: {
                    [Op.in]: ['Recovery', 'Technician']  // ✅ Correct way to match multiple roles
                }
            }
        });
        res.json(adminTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getAllActiveAdminTable = async (req, res) => {
    try {

        const usedAdminIDs = await HubsTable.findAll({
            attributes: ['AdminID'],
            raw: true
        });

        const usedIDs = usedAdminIDs.map(hub => hub.AdminID);

        const adminTable = await AdminTable.findAll({
            attributes: [
                'AdminID',
                'UserRole',
                'FirstName',
                'LastName'
            ],
            where: {
                Status: 1
                        /*AdminID: {
                         [Op.notIn]: usedIDs
                         }*/
            }
        });
        res.json(adminTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const checkAdmin = async (req, res) => {
    try {
        const adminTable = await AdminTable.findOne({
            where: {UserName: req.body.UserName,
                Password: req.body.Password}
            //UserRole: req.body.UserRole}
        });
        if (adminTable === null) {
            const Dt = {"Res": "No", "UserRole": ""};
            res.json(Dt);
        } else {
            //const Dt = {"Res": "Yes", "UserRole": adminTable.UserRole};
            //res.json(Dt);
            const Dt = {"Res": "Yes", "UserRole": adminTable.UserRole,
                "token": await issueOfficeToken(adminTable.UserName, adminTable.UserRole)};
            res.json(Dt);
        }
    } catch (error) {
        res.json({message: error.message});
    }
};

/*export const checkAdmin = async (req, res) => {
    try {
        const { UserName, Password, NotRobot } = req.body || {};

        // locked, or "I'm not a robot" needed (after 3 wrong passwords)
        const blocked = await guardLogin("office", UserName, NotRobot);
        if (blocked) return res.json({ ...blocked, UserRole: "" });

        const adminTable = await AdminTable.findOne({
            where: { UserName: UserName, Password: Password }
        });
        if (adminTable === null) {
            // count only when the user name exists
            const exists = await AdminTable.findOne({ where: { UserName: UserName }, attributes: ["UserName"] });
            if (!exists) return res.json({ Res: "No", UserRole: "", message: "Invalid user name or password" });
            return res.json({ ...(await noteLoginFailure("office", UserName, req.ip)), UserRole: "" });
        }

        await noteLoginSuccess("office", UserName);
        res.json({ Res: "Yes", UserRole: adminTable.UserRole });
    } catch (error) {
        res.json({ message: error.message });
    }
};*/


export const checkAdminValidation = async (req, res) => {
    try {
        const { UserName, Password, UserRole } = req.body;

        // Validate required fields
        if (!UserName || !Password || !UserRole) {
            return res.status(400).json({
                Res: "No",
                UserRole: "",
                message: "Username, Password and Role are required"
            });
        }

        // Check username, password and role together
        const adminTable = await AdminTable.findOne({
            where: {
                UserName: UserName,
                Password: Password,
                UserRole: UserRole
            }
        });

        if (!adminTable) {
            return res.json({
                Res: "No",
                UserRole: "",
                message: "Invalid username, password or selected role"
            });
        }

        return res.json({
            Res: "Yes",
            UserRole: adminTable.UserRole,
            message: "Login successful"
        });

    } catch (error) {
        console.error("checkAdmin Error:", error);

        return res.status(500).json({
            Res: "No",
            UserRole: "",
            message: "Internal server error"
        });
    }
};


export const getAdminByUserName = async (req, res) => {
    try {

        const {userName} = req.params;
        const adminTable = await AdminTable.findOne({
            where: {UserName: userName},
            include: [
                {
                    model: StateTable,
                    attributes: [[col('StateName'), 'StateName']]
                },
                {
                    model: CityTable,
                    attributes: [[col('CityName'), 'CityName']]
                }
            ]
        });

        if (!adminTable) {
            return res.json({
                UserName: "",
                Password: "",
                AdminRole: ""
            });
        }
        res.json(adminTable);

    } catch (error) {
        res.status(500).json({message: 'Internal server error', error: error.message});
    }
};

export const checkEmployeeID = async (req, res) => {
    try {
        const {employeeID} = req.params;

        const adminTable = await AdminTable.findOne({
            where: {EmployeeID: employeeID}
        });

        if (!adminTable) {
            return res.json({Res: "No"});
        }

        res.json({Res: "Yes"});

    } catch (error) {
        console.error('Error checking EmployeeID:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const checkMobileNo = async (req, res) => {

    try {
        const {mobileNo} = req.params;

        const adminTable = await AdminTable.findOne({
            where: {MobileNo: mobileNo}
        });

        if (!adminTable) {
            return res.json({Res: "No"});
        }

        res.json({Res: "Yes", Data: adminTable});

    } catch (error) {
        console.error('Error checking MobileNo:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const checkEmailAddress = async (req, res) => {

    try {
        const {emailAddress} = req.params;

        const adminTable = await AdminTable.findOne({
            where: {EmailAddress: emailAddress}
        });

        if (!adminTable) {
            return res.json({Res: "No"});
        }

        res.json({Res: "Yes"});

    } catch (error) {
        console.error('Error checking MobileNo:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getAdminDataByAdminID = async (req, res) => {
    try {
        const adminTable = await AdminTable.findOne({
            where: {AdminID: req.params.adminID}
        });
        if (adminTable === null) {
            res.json({"Res": "No"});
        } else {
            res.json(adminTable);
        }
    } catch (error) {
        res.json({message: error.message});
    }
};

// Prefix for the user ID:
//   2+ words -> first letter of the first two words  ("Branch Manager" -> "BM")
//   1 word   -> first two letters                    ("Admin" -> "AD")
const getRolePrefix = (role = "") => {
    const words = String(role).split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (words.length >= 2) {
        return (words[0][0] + words[1][0]).toUpperCase();
    }
    return (words[0] || "XX").substring(0, 2).toUpperCase();
};

export const createAdmin = async (req, res) => {
    try {
        const { UserRole } = req.body;

        const adminTable = await AdminTable.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('TempID')), 'TempID']]
        });

        let newAdminID = "";
        if (!adminTable || adminTable.TempID === null) {
            newAdminID = "00000000";
        } else {
            newAdminID = adminTable.TempID;
        }

        newAdminID = Number(newAdminID) + 1;
        newAdminID = String(newAdminID).padStart(4, "0");

        const TempID = newAdminID;
        newAdminID =
            getRolePrefix(UserRole) +
            fns.format(new Date(), 'yy') +
            fns.format(new Date(), 'MM') +
            newAdminID;

        let encryptPass = CryptoJS.AES.encrypt(newAdminID, aesKey, aesOptions).ciphertext.toString();
        const finalData = {
            ...req.body,
            TempID: TempID,
            AdminID: newAdminID,
            UserName: newAdminID,
            Password: encryptPass
        };

        await AdminTable.create(finalData);
        res.json({ "message": "Created" });
    } catch (error) {
        console.error('Error Creating Admin No Photo:', error);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};


export const updateAdmin = async (req, res) => {
    try {
        //var localDate = new Date(req.body.Updated_On);
        //console.log(localDate);

        //var updated_on = (fns.format(new Date(req.body.Updated_On), "yyyy-MM-dd kk:mm:ss"));
        //console.log(updated_on);
        let mysql = "UPDATE admin SET Password = '" + req.query.Password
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
};

export const deleteAdminPhoto = async (req, res) => {


    try {
        const {adminID} = req.params;

        //const checkClient = await ClientTable.findOne({where: {AdminID: adminID}});
        //const checkHub = await HubsTable.findOne({where: {AdminID: adminID}});
        //const checkRaider = await RaiderTable.findOne({where: {AdminID: adminID}});
        //const checkRecovery = await RecoveryTable.findOne({where: {AdminID: adminID}});
        //const checkTicket = await ServiceTickets.findOne({where: {AdminID: adminID}});

       
        const deletedCount = await AdminTable.destroy({
            where: {AdminID: adminID}
        });

        if (deletedCount === 0) {
            return res.status(404).json({message: 'AdminID not found'});
        }

        if (req.params.fileName.length > 0)
        {
            fs.unlink("D:/TranscilPhotos/admin/" + req.params.fileName, (err) => {
                console.log("Delete File successfully.");
            });
        }

        res.json({message: 'Deleted'});

    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};


export const deleteAdmin = async (req, res) => {


    try {
        const {adminID} = req.params;

        const deletedCount = await AdminTable.destroy({
            where: {AdminID: adminID}
        });

        if (deletedCount === 0) {
            return res.json({message: 'notfound'});
        }

        res.json({message: 'Deleted'});

    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};




/*
 
 export const checkAdmin = async (req, res) => {
 try {
 const adminTable = await AdminTable.findOne({
 UserName: req.params.userName,
 //Password: req.params.password
 });
 if (adminTable === null) {
 const Dt = {"Result": "No"};
 res.json(Dt);
 } else {
 const Dt = {"Result": "Yes"};
 res.json(Dt);
 }
 } catch (error) {
 res.json({message: error.message});
 }
 }
 
 */
//Hubs
export const getAllHubAdminTable = async (req, res) => {
    try {
        const adminID = req.params.adminID;
        const adminTable = await AdminTable.findAll({
            attributes: ['UserName', 'UserRole', 'AdminPhoto', 'FirstName', 'LastName', 'MobileNo', 'Status'],
            where: {
                [Op.or]: [
                    {AdminID: adminID},
                    {Added_By: adminID}
                ]
            }
        });
        res.json(adminTable);
    } catch (error) {
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const getPaginatedAdminByAdminID = async (req, res) => {
    try {
        const {start, length, draw, search, AdminID} = req.body;
        const searchValue = search.value || '';
        let whereClause = {
            [Op.or]: [
                {AdminID: AdminID},
                {Added_By: AdminID}
            ]};
        // Total count (all rows)
        const totalCount = await AdminTable.count({where: whereClause});

        // Search condition
        if (searchValue) {
            whereClause = {
                [Op.or]: [
                    {ClientID: {[Op.like]: `%${searchValue}%`}},
                    {UserName: {[Op.like]: `%${searchValue}%`}},
                    {CompanyName: {[Op.like]: `%${searchValue}%`}}
                ]
            };
        }

        // Get filtered + paginated rows
        const {count: filteredCount, rows} = await AdminTable.findAndCountAll({
            where: whereClause,
            order: [['AdminID', 'ASC']],
            offset: start,
            limit: length
        });

        res.json({
            draw,
            recordsTotal: totalCount,
            recordsFiltered: searchValue ? filteredCount : totalCount,
            data: rows
        });
    } catch (error) {
        console.error('Error fetching paginated Admin:', error);
        res.status(500).json({error: 'Internal Server Error'});
    }
};