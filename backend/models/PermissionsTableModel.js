import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const Permissions = db.define('permissions', {
    SlNo: {
        type: DataTypes.STRING
    },
    Permissions: {
        type: DataTypes.STRING
    },
    GroupOrUserName: {
        type: DataTypes.STRING
    }
}, {
    freezeTableName: true,
    timestamps: false
});
 Permissions.removeAttribute('id');
export default Permissions