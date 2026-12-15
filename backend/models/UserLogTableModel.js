import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const UserLogs = db.define('userlogs', {
    UserLogID: {
        type: String
        },
    UserName: {
        type: String
        },
    LogInDate: {
        type: Date
        },
    LogOutDate: {
        type: Date
        },
    ApplicationType: {
        type: DataTypes.STRING,
        required: true
    }
}, {
    freezeTableName: true,
    timestamps: false
});
UserLogs.removeAttribute('id');
export default UserLogs