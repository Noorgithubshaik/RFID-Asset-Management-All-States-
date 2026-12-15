import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

const {DataTypes} = Sequelize;
const States = db.define('states', {
    StateCode: {
        type: String,
        required: true
        },
    StateName: {
        type: String,
        required: true
        },
    Added_On: {
        type: Date,
        required: true
        },
    Added_By: {
        type: String,
        required: true
        },
    Updated_On: {
        type: Date
        },
    Updated_By: {
        type: String
        }
}, {
    freezeTableName: true,
    timestamps: false
});
 States.removeAttribute('id');
export default States