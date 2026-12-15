import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

const {DataTypes} = Sequelize;
const SuperAdmins = db.define('superadmin', {
    UserName: {
               type: DataTypes.STRING,
               required: true
        },
    Password: {
                type: DataTypes.STRING,
                required: true
        },
    MobileNo: {
        type: DataTypes.STRING,
        required: true
        },
    EmailAddress: {
        type: DataTypes.STRING,
        required: true
        },
    Added_On: {
                type: DataTypes.DATE,
                required: true
        },
    Added_By: {
                type: DataTypes.STRING,
                required: true
        },
    Updated_On: {
                type: DataTypes.DATE
        },
    Updated_By: {
                type: DataTypes.STRING
        }
}, {
    freezeTableName: true,
    timestamps: false
});
 SuperAdmins.removeAttribute('id');
export default SuperAdmins