// models/DeptTableModel.js
// Departments master (table: department). Used by controllers/DeptTable.js.
// The model is named "dept" so it does not clash with any other model on the same table.
import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const { DataTypes } = Sequelize;

const Dept = db.define('dept', {
    SlNo: {
        type: DataTypes.BIGINT,
        primaryKey: true,
    },
    UserName: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    Password: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    DeptName: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    DeptID: {
        type: DataTypes.STRING(20),
        allowNull: true
    },
    DeptCode: {
        type: DataTypes.STRING(20),
        allowNull: true
    },
    DateAssigned: {
        type: DataTypes.DATE,
        allowNull: true
    },
    status: {
        type: DataTypes.CHAR(1),
        allowNull: false,
        defaultValue: '1'
    }
}, {
    tableName: 'department',
    freezeTableName: true,
    timestamps: false
});

export default Dept;
