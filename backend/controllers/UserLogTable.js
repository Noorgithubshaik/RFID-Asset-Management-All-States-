import UserLogTable from "../models/UserLogTableModel.js";
import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

export const getAllUserLogTable = async (req, res) => {
    try {
        const userLogTable = await UserLogTable.find();
        res.json(userLogTable);
    } catch (error) {
        res.json({message: error.message});
    }
}

export const getUserLogById = async (req, res) => {
    try {
        const userLogTable = await UserLogTable.findOne({
            where: {UserLogID: req.params.userLogID}
        });
        res.json(userLogTable);
    } catch (error) {
        res.json({message: error.message});
    }
}

export const getUserLastLogIn = async (req, res) => {
    try {
        const userLogTable = await UserLogTable.findOne({
            where: {UserName: req.params.userName,
                LogOutDate: {[Sequelize.Op.ne]: null}},
            order: [['UserLogID', 'DESC']],
        });
        res.json(userLogTable);
    } catch (error) {
        res.json({message: error.message});
    }
}

export const getMaxUserLogID = async (req, res) => {
    try {
        const userLogTable = await UserLogTable.findOne({
            attributes: [[Sequelize.fn('max', Sequelize.col('UserLogID')), 'UserLogID']],
        });

        if (userLogTable.UserLogID == null || userLogTable == "") {
            const Dt = {"UserLogID": "00000000"};
            res.json(Dt);
        } else {
            //console.log(customersIDTable);
            res.json(userLogTable);
        }
        //console.log(customersIDTable);
    } catch (error) {
        res.json({message: error.message});
    }
}

export const createUserLog = async (req, res) => {
    try {
        await UserLogTable.create(req.body);
        res.json({
            "message": "Created"
        });
    } catch (error) {
        res.json({message: error.message});
    }
}

export const deleteUserLog = async (req, res) => {
    await UserLogTable.findOneAndDelete({_id: req.params.id}, (err, admin) => {
        if (err) {
            return res.status(400).json({success: false, error: err})
        }

        if (!userLogTable) {
            return res
                    .status(404)
                    .json({success: false, error: `Admin ID not found`})
        }

        return res.status(200).json({success: true, data: userLogTable})
    }).catch(err => console.log(err))
}

export const updateUserLog = async (req, res) => {
    try {
        //var localDate = new Date(req.body.Updated_On);
        //console.log(localDate);

        //var updated_on = (fns.format(new Date(req.body.Updated_On), "yyyy-MM-dd kk:mm:ss"));
        //console.log(updated_on);
        let mysql = "UPDATE userlogs SET LogOutDate = '" + req.body.LogOutDate
                + "' WHERE UserLogID = '" + req.body.UserLogID + "'";
        db.query(mysql, (err, result) => {
            if (err) {
                console.log('err');
                res.json({
                    "message": "Error"
                });
            } else {
                console.log('ok');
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
}

export const getRaiderLogInfo = async (req, res) => {
    try {
        let mysql = "SELECT u.LoginDate,u.LogOutDate, r.Updated_On FROM raiders r "
            + " JOIN userlogs u "
            + " ON u.UserName = r.UserName "
            + " WHERE r.RaiderID= '" + req.params.raiderID + "'"
            + " ORDER BY LoginDate DESC Limit 1";
        const usersLog = await db.query(mysql, { type: QueryTypes.SELECT });
        res.json(usersLog[0]);
    } catch (error) {
        res.json({ message: error.message });
    }
};