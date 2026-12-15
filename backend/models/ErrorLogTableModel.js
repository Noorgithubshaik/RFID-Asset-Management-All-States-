import { Sequelize } from "sequelize";
import { db } from '../config/database.js';

const { DataTypes } = Sequelize;
const Errors = db.define('errors', {
    ErrorNo: { type: DataTypes.STRING, primaryKey: true },
    ErrorMessage: { type: DataTypes.STRING },
    CustomerID: { type: DataTypes.STRING },
    ClientID: { type: DataTypes.STRING },
    HubID: { type: DataTypes.STRING },
    ApplicationType: { type: DataTypes.STRING },   // WEB / API / AND
    FormName: { type: DataTypes.STRING },          // page / form (web) or "API"
    FunctionName: { type: DataTypes.STRING },      // function or "POST /route/path"
    LineNo: { type: DataTypes.TEXT },              // stack trace / extra details
    Severity: { type: DataTypes.STRING },
    PageUrl: { type: DataTypes.STRING },
    ApiUrl: { type: DataTypes.STRING },
    HttpStatus: { type: DataTypes.STRING },
    UserName: { type: DataTypes.STRING },
    UserRole: { type: DataTypes.STRING },
    Status: { type: DataTypes.STRING, defaultValue: 'Open' },  // Open / Fixed / Ignored
    Remarks: { type: DataTypes.STRING },
    Added_On: { type: DataTypes.DATE },
    Added_By: { type: DataTypes.STRING },
    Updated_On: { type: DataTypes.DATE },
    Updated_By: { type: DataTypes.STRING },
}, {
    freezeTableName: true,
    timestamps: false
});

export default Errors;
