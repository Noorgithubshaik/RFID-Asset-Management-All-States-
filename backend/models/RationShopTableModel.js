import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const RationShops = db.define('rationshop', {
    UserName: {
        type: DataTypes.STRING
    },
    Password: {
        type: DataTypes.STRING
    },
    RationShopID: {
        type: DataTypes.STRING
    },
    RationShopName: {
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
    StateCode: {
        type: DataTypes.STRING
        },
    CityCode: {
        type: DataTypes.STRING
        },
    AddressL1: {
        type: DataTypes.STRING
        },
    AddressL2: {
        type: DataTypes.STRING
        },
    AddressL3: {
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
 RationShops.removeAttribute('id');
export default RationShops