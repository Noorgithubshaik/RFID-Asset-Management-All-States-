import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const Admins = db.define('admin', {
    UserName: {
        type: DataTypes.STRING,
        required: true
    },
    Password: {
        type: DataTypes.STRING,
        required: true
    },
    UserRole: {
        type: DataTypes.STRING,
        required: true
    },
    AdminID: {
        type: DataTypes.STRING,
        required: true
    },
    TempID: {
        type: DataTypes.STRING,
        required: true
    },
    HubID: {
        type: DataTypes.STRING,
        required: true
    },
    EmployeeID: {
        type: DataTypes.STRING
    },
    FirstName: {
        type: DataTypes.STRING,
        required: true
    },
    LastName: {
        type: DataTypes.STRING
    },
    MobileNo: {
        type: DataTypes.STRING,
        required: true
    },
    EmailAddress: {
        type: DataTypes.STRING,
        required: true
    },
    AdminPhoto: {
        type: DataTypes.STRING
    },
    StateCode: {
        type: DataTypes.STRING
        },
    CityCode: {
        type: DataTypes.STRING
        },
    Status: {
        type: DataTypes.STRING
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
 Admins.removeAttribute('id');
export default Admins