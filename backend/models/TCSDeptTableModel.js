import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const { DataTypes } = Sequelize;

const Department = db.define('department', {

    SlNo: {
        type: DataTypes.INTEGER,
        primaryKey: true,

    },
    UserName: {
        type: DataTypes.STRING(100),
        unique: true,
    },
    Password: {
        type: DataTypes.STRING(255),
    },

    DeptName: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    DeptID: {
        type: DataTypes.STRING(50),
        allowNull: true
    },

    DeptCode: {
        type: DataTypes.STRING(50),
        allowNull: true
    }

}, {
    freezeTableName: true,
    timestamps: false
});

export default Department;