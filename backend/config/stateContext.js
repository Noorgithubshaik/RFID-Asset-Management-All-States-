// State (multi-tenant) layer.
//
// One database serves every state. Each state's rows carry a TenantState column
// (AP, TS, TN, ...): the state the record belongs to. It is separate from the
// StateCode address field some tables already have (admin, fci, mlstore, rationshop),
// which keeps its meaning (the state in the postal address). The web app sends the state the user picked on the login
// screen in the "X-State-Code" header; this module remembers it for the length
// of the request, and Sequelize hooks (below) add it to every query and insert.
//
// Models listed in STATE_EXEMPT_TABLES are shared by all states.
import { AsyncLocalStorage } from "node:async_hooks";
import { Op, DataTypes } from "sequelize";

const store = new AsyncLocalStorage();

// Requests that carry no state (the existing Android app, scripts) are treated as this state,
// so the live Andhra Pradesh setup keeps working unchanged.
export const DEFAULT_STATE = String(process.env.DEFAULT_STATE || "AP").toUpperCase();

export const STATE_COLUMN = "TenantState";

// Shared tables: the list of states / cities, global settings (serial / tag box number format,
// so serials stay unique across the country) and the national SuperAdmin account.
// Roles and their permissions are per state.
export const STATE_EXEMPT_TABLES = ["states", "cities", "settings", "superadmin"];

export const currentState = () => store.getStore()?.state || null;

// For raw SQL (db.query), which the hooks do not see:
//   `... WHERE x = :x AND ${stateSql()}`        or with a table alias: stateSql("t")
// The code is inlined, which is safe because it only ever matches /^[A-Z]{2}$/.
// Outside a request (no state) it returns a condition that is always true.
export const stateSql = (alias) => {
    const state = currentState();
    if (!state || !/^[A-Z]{2}$/.test(state)) return "1=1";
    const col = alias ? `\`${alias}\`.\`${STATE_COLUMN}\`` : `\`${STATE_COLUMN}\``;
    return `${col} = '${state}'`;
};

// Run a function for a given state (used by background jobs).
export const runInState = (state, fn) => store.run({ state: String(state).toUpperCase() }, fn);

export const stateMiddleware = (req, res, next) => {
    const raw = String(req.get("x-state-code") || req.query.state || "").trim().toUpperCase();
    const state = /^[A-Z]{2}$/.test(raw) ? raw : DEFAULT_STATE;
    req.stateCode = state;
    res.setHeader("X-State-Code", state);
    store.run({ state }, next);
};

const isScoped = (model) =>
    !!model && !!model.rawAttributes && !!model.rawAttributes[STATE_COLUMN] &&
    !STATE_EXEMPT_TABLES.includes(String(model.getTableName?.() || model.tableName || "").toLowerCase());

const addWhere = (options) => {
    const state = currentState();
    if (!state || !options) return;
    const clause = { [STATE_COLUMN]: state };
    options.where = options.where ? { [Op.and]: [options.where, clause] } : clause;
};

// Added to every model through Sequelize's `define.hooks` option (this = the model).
export const stateHooks = {
    beforeFind(options) { if (isScoped(this)) addWhere(options); },
    beforeCount(options) { if (isScoped(this)) addWhere(options); },
    beforeBulkUpdate(options) {
        if (!isScoped(this)) return;
        addWhere(options);
        // a record can never be moved to another state by an edit form
        const state = currentState();
        if (state && options.attributes && STATE_COLUMN in options.attributes) options.attributes[STATE_COLUMN] = state;
    },
    beforeUpdate(instance) {
        const state = currentState();
        if (state && isScoped(instance.constructor) && instance.changed(STATE_COLUMN)) instance.set(STATE_COLUMN, state);
    },
    beforeBulkDestroy(options) { if (isScoped(this)) addWhere(options); },
    beforeCreate(instance) {
        const state = currentState();
        if (state && isScoped(instance.constructor)) instance.set(STATE_COLUMN, state);
    },
    beforeBulkCreate(instances) {
        const state = currentState();
        if (state && instances.length && isScoped(instances[0].constructor)) {
            instances.forEach((i) => i.set(STATE_COLUMN, state));
        }
    },
    beforeUpsert(values, options) {
        const state = currentState();
        if (state && isScoped(this)) values[STATE_COLUMN] = state;
    },
};

// Adds the TenantState column to every model that is not shared. Registered with
// sequelize.addHook("beforeDefine", ...) in config/database.js.
export const addStateAttribute = (attributes, options) => {
    const table = String(options.tableName || options.modelName || "").toLowerCase();
    if (STATE_EXEMPT_TABLES.includes(table)) return;
    if (attributes[STATE_COLUMN]) return;
    attributes[STATE_COLUMN] = {
        type: DataTypes.STRING(2),
        allowNull: false,
        defaultValue: DEFAULT_STATE,
    };
};
