import SuperAdminTable from "../models/SuperAdminTableModel.js";
import { issueOfficeToken } from "./ApiAuth.js";
import { guardLogin, noteLoginFailure, noteLoginSuccess } from "./LoginLock.js";
import { db, aesKey, aesOptions } from '../config/database.js';
import fns from 'date-fns';

export const getSuperAdminByUserName = async (req, res) => {
    try {
        const {userName} = req.params;

        const superAdmin = await SuperAdminTable.findOne({
            where: {UserName: userName}
        });

        if (!superAdmin) {
            return res.json({
                UserName: "",
                Password: "",
                AdminRole: ""
            });
        }

        res.json(superAdmin);

    } catch (error) {
        console.error("Error fetching super admin:", error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

export const checkSuperAdmin = async (req, res) => {
    try {

        const {UserName, Password} = req.body;

        const superAdminIDTable = await SuperAdminTable.findOne({
            where: {UserName: UserName,
                Password: Password}
        });

        if (!superAdminIDTable) {
            return res.json({Res: "No"});
        }

        //res.json({Res: "Yes"});
        res.json({ Res: "Yes", token: await issueOfficeToken(UserName, "SuperAdmin") });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({message: "Internal server error", error: error.message});
    }
};

/*export const checkSuperAdmin = async (req, res) => {
    try {
        const { UserName, Password, NotRobot } = req.body || {};

        // locked, or "I'm not a robot" needed (after 3 wrong passwords)
        const blocked = await guardLogin("superadmin", UserName, NotRobot);
        if (blocked) return res.json(blocked);

        const superAdminIDTable = await SuperAdminTable.findOne({
            where: { UserName: UserName, Password: Password }
        });

        if (!superAdminIDTable) {
            // count only when the user name exists
            const exists = await SuperAdminTable.findOne({ where: { UserName: UserName }, attributes: ["UserName"] });
            if (!exists) return res.json({ Res: "No", message: "Invalid user name or password" });
            return res.json(await noteLoginFailure("superadmin", UserName, req.ip));
        }

        await noteLoginSuccess("superadmin", UserName);
        res.json({ Res: "Yes" });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: "Internal server error", error: error.message });
    }
};*/
/*
 export const updateSuperAdmin = async (req, res) => {
 try {
 await SuperAdminTable.findByIdAndUpdate(req.body._id, req.body, function (err, docs) {
 if (err) {
 console.log(err)
 } else {
 console.log("Updated Docs");
 }
 }).clone();
 res.json({ "message": "Updated" });
 } catch (error) {
 res.json({message: error.message});
 }
 }*/


export const updateSuperAdmin = async (req, res) => {
    try {
        const {
            UserName,
            Password,
            MobileNo,
            EmailAddress,
            Updated_On,
            Updated_By
        } = req.body;

        const updated_on = fns.format(new Date(Updated_On), "yyyy-MM-dd HH:mm:ss");
        console.log(updated_on);

        const [updatedCount] = await SuperAdminTable.update(
                {
                    Password,
                    MobileNo,
                    EmailAddress,
                    Updated_On: updated_on,
                    Updated_By
                },
                {
                    where: {UserName}
                }
        );

        if (updatedCount === 0) {
            return res.status(404).json({message: "SuperAdmin not found"});
        }

        res.json({message: "Updated"});

    } catch (error) {
        console.error("Update error:", error);
        res.status(500).json({message: "Internal server error", error: error.message});
        res.status(500).json({message: "Error", error: error.message});
    }
};