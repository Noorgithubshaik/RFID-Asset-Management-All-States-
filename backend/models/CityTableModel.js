import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

 
const {DataTypes} = Sequelize;
const Cities = db.define('cities', {
    CityCode: {
               type: DataTypes.STRING,
               required: true
        },
    CityName: {
                type: DataTypes.STRING,
                required: true
        },
    StateCode: {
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
 
 Cities.removeAttribute('id');
export default Cities