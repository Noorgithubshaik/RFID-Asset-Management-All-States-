import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const Roles = db.define('roles', {
    RoleID: {
        type: DataTypes.STRING,
        required: true
    },
    RoleName: {
        type: DataTypes.STRING,
        required: true
    },
    Status: {
        type: DataTypes.STRING,
        required: true
    }
}, {
    freezeTableName: true,
    timestamps: false
});
 Roles.removeAttribute('id');
export default Roles