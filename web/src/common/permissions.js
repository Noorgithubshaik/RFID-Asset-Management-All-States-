// =====================================================================
// Role based permissions - single source of truth
// ---------------------------------------------------------------------
// The Roles & Permissions screen (SuperAdmin only) saves one string per
// role through POST /permissionsRoutes.  This file knows how to
//   1. describe the modules/rows that appear on that screen,
//   2. encode / decode the saved string,
//   3. load the logged-in user's permissions right after login,
//   4. answer "can this user do X?" for the sidebar, route guards and
//      page buttons.
//
// Saved string layout (rows now store 6 flags: Allow Add Edit Delete View Status).
//
//   Users|RiceMills|FCI|MLStore|RationShop|Tags1-Tags2-...-Tags8|Reports
//
// "Reports" is the LAST segment so strings that were saved before the
// Reports row existed still decode correctly (Reports simply = 00000).
//
// SuperAdmin always has full access and is never read from the database.
// Any other role with no saved permissions gets NO access (deny by default).
// =====================================================================
import axios from "axios";

// Order = position in the saved string. export / print were added last (positions 7-8),
// so rows saved before them simply have export / print off.
export const ACTIONS = ["allow", "add", "edit", "delete", "view", "status", "export", "print"];
export const ACTION_LABELS = {
  allow: "Allow",
  add: "Add",
  edit: "Edit",
  delete: "Delete",
  view: "View",
  status: "Status",
  export: "Export",
  print: "Print",
};
// rows saved before export / print existed are shorter than this
const FULL_ROW_LENGTH = ACTIONS.length;
const LEGACY_ACTIONS = 6; // allow add edit delete view status

// `cols` = the switches shown for a row (each one controls real buttons on that page)
export const MAIN_MODULES = [
  { key: "Users", label: "Users (Admin)", cols: ["allow", "add", "edit", "delete", "view"] },
  // add = Load data (from APSCSCL); status = Enable / Disable;
  // export / print = Total Tags pop-up (Export PDF, Export Excel / Print)
  { key: "RiceMills", label: "Rice Mills", cols: ["allow", "add", "status", "export", "print"] },
  { key: "FCI", label: "Buffer Godown (FCI)", cols: ["allow", "add", "status", "export", "print"] },
  { key: "MLStore", label: "MLS Points", cols: ["allow", "status", "export", "print"] },
  { key: "RationShop", label: "Fair Price Shops", cols: ["allow", "status", "export", "print"] },
];

export const TAGS_ASSIGN_ROWS = [
  // add = generate; edit = change serial format, CS No, Season URFID; delete = delete serials;
  // print = Print this range / Print selected / Print all + table Print;
  // export = table Excel / PDF
  { key: "GenerateSerial", label: "Generate QR Code", cols: ["allow", "add", "edit", "delete", "export", "print"] },
  // export / print = the Excel, PDF and Print buttons above the table (common/tableExport.js)
  { key: "CMRTransactions", label: "CMR Transactions", cols: ["allow", "export", "print"] },
  { key: "AssignDept", label: "Assign Tag Boxes To Dept.", cols: ["allow", "add", "view", "export", "print"] },
  { key: "AssignRiceMill", label: "Assign Tag Boxes To RM.", cols: ["allow", "add", "view", "export", "print"] },
  { key: "RiceMill", label: "Rice Mill", cols: ["allow", "view"] },
  { key: "BufferGodown", label: "Buffer Godown", cols: ["allow", "view", "export", "print"] },
  { key: "MLSPoint", label: "MLS Point", cols: ["allow", "view", "export", "print"] },
  { key: "FairPriceShop", label: "Fair Price Shop", cols: ["allow", "view", "export", "print"] },
  // keep new rows at the END: saved strings are read by position, so older
  // saved roles simply get this row switched off until it is granted
  // add / edit / delete = the Add, Edit and Delete buttons on the Tags History page
  { key: "TagsHistory", label: "Tags History", cols: ["allow", "add", "edit", "delete", "export", "print"] },
  // add = "Get UAN Nos" button (pulls the UANs from APSCSCL)
  { key: "PendingUAN", label: "Pending UANs (Add = Get UAN Nos)", cols: ["allow", "add", "export", "print"] },
  // allow = see the list; add = Disable / Enable damaged tags
  { key: "DamagedTags", label: "Damaged Tags", cols: ["allow", "add", "export", "print"] },
  // allow = open Tags Data; export = Download CSV + Excel / PDF
  { key: "TagsData", label: "Tags Data", cols: ["allow", "export", "print"] },
  // allow = open Tag Boxes; view = View Tags pop-up
  { key: "TagBoxes", label: "Tag Boxes", cols: ["allow", "view", "export", "print"] },
  // allow = open RFID Tracking (search a tag, box, CMR, UAN or vehicle and see its journey)
  { key: "RFIDTracking", label: "RFID Tracking", cols: ["allow", "export", "print"] },
  // allow = open RFID Lifecycle (Active Cycles, Completed Cycles, Cycle History)
  { key: "RFIDLifecycle", label: "RFID Lifecycle (Active / Completed / Cycle History)", cols: ["allow", "export", "print"] },
  // allow = open Inventory Management (Location-wise Stock, RFID Stock, Box Stock, Reconciliation)
  { key: "Inventory", label: "Inventory Management", cols: ["allow", "export", "print"] },
  // Dispatch (our own CMR / UAN): add = create a dispatch; edit = load tags, dispatch and receive;
  // delete = cancel a dispatch that has not left yet
  { key: "Dispatch", label: "Dispatch (CMR / UAN generation, loading, receipt)", cols: ["allow", "add", "edit", "delete", "export", "print"] },
];

// Reports section
export const REPORT_ROWS = [
  // Tag Cycle Details page: allow = open it (Cycle report tab);
  // view = Closed cycles tab; add = Close cycle tab (closes tags like the app)
  { key: "Reports", label: "Tag Cycle Details (View = closed cycles, Add = close cycle)", cols: ["allow", "add", "view", "export", "print"] },
];

// Masters section (master data with add / edit / delete). Saved as the LAST
// segment, after Reports, so strings saved before it existed still decode
// (their Masters rows are simply off). Keep new rows at the END.
export const MASTER_ROWS = [
  // export / print = Total Tags pop-up (Export PDF, Export Excel / Print)
  // status = Enable / Disable
  { key: "Department", label: "Departments", cols: ["allow", "add", "edit", "delete", "view", "status", "export", "print"] },
  // position of the removed "Dashboard" row: older saved strings still have flags here, so the
  // slot is kept, always read as "off" and never shown (retired). Do not reuse it.
  { key: "RetiredDashboard", label: "", cols: [], retired: true },
  // Season Master: add / edit / delete seasons, status = enable / disable and set the current season
  { key: "Seasons", label: "Season Master", cols: ["allow", "add", "edit", "delete", "status", "export", "print"] },
  // allow = open Location, State and District Master (read-only lists)
  { key: "MasterData", label: "Location / State / District Master", cols: ["allow", "export", "print"] },
  // (the "Dashboard" row was removed: the Dashboard is always open for every user.
  //  It was the last row, so saved strings still decode the same way.)
];

// ---------------------------------------------------------------------
// Supply chain users (Department, Rice Mill, Godown, MLS Point, FPS) get
// their permissions from one saved permission set per TYPE, edited on the
// Permissions page like a role. Stored under these names in the permissions table.
// ---------------------------------------------------------------------
export const ENTITY_PERMISSION_GROUPS = [
  { type: "dept", group: "SC-Department", label: "Department" },
  { type: "ricemill", group: "SC-RiceMill", label: "Rice Mill" },
  { type: "godown", group: "SC-Godown", label: "Buffer Godown" },
  { type: "mls", group: "SC-MLSPoint", label: "MLS Point" },
  { type: "fps", group: "SC-FPS", label: "Fair Price Shop" },
];
export const entityPermissionGroup = (type) =>
  (ENTITY_PERMISSION_GROUPS.find((g) => g.type === type) || {}).group || "";
export const isEntityPermissionGroup = (name) => ENTITY_PERMISSION_GROUPS.some((g) => g.group === name);

export const STORAGE_KEY = "USER_PERMISSIONS";

// ---------------------------------------------------------------------
// encode / decode
// ---------------------------------------------------------------------
export const blankRow = () => Object.fromEntries(ACTIONS.map((a) => [a, "0"]));

export const blankPermissions = () => {
  const state = {};
  MAIN_MODULES.forEach((m) => {
    state[m.key] = blankRow();
  });
  state.TagsAssign = {};
  TAGS_ASSIGN_ROWS.forEach((r) => {
    state.TagsAssign[r.key] = blankRow();
  });
  state.Reports = {};
  REPORT_ROWS.forEach((r) => {
    state.Reports[r.key] = blankRow();
  });
  state.Masters = {};
  MASTER_ROWS.forEach((r) => {
    state.Masters[r.key] = blankRow();
  });
  return state;
};

const fullRow = () => Object.fromEntries(ACTIONS.map((a) => [a, "1"]));

export const fullPermissions = () => {
  const state = {};
  MAIN_MODULES.forEach((m) => {
    state[m.key] = fullRow();
  });
  state.TagsAssign = {};
  TAGS_ASSIGN_ROWS.forEach((r) => {
    state.TagsAssign[r.key] = fullRow();
  });
  state.Reports = {};
  REPORT_ROWS.forEach((r) => {
    state.Reports[r.key] = fullRow();
  });
  state.Masters = {};
  MASTER_ROWS.forEach((r) => {
    state.Masters[r.key] = fullRow();
  });
  return state;
};

const encodeRow = (row) => ACTIONS.map((a) => (row && row[a]) || "0").join("");

export const buildFullPermission = (permissions) => {
  const mainPart = MAIN_MODULES.map((m) => encodeRow(permissions[m.key])).join("|");
  const tagsPart = TAGS_ASSIGN_ROWS.map((r) => encodeRow(permissions.TagsAssign[r.key])).join("-");
  const reportsPart = REPORT_ROWS.map((r) => encodeRow(permissions.Reports[r.key])).join("-");
  const mastersPart = MASTER_ROWS.map((r) => encodeRow((permissions.Masters || {})[r.key])).join("-");
  return `${mainPart}|${tagsPart}|${reportsPart}|${mastersPart}`;
};

const decodeRowInto = (target, chars) => {
  // export / print are read only from rows saved with all switches; an older
  // (shorter) row - including old 7-character rows - leaves them off
  const full = chars.length >= FULL_ROW_LENGTH;
  ACTIONS.forEach((a, idx) => {
    target[a] = (idx < LEGACY_ACTIONS || full) && chars[idx] === "1" ? "1" : "0";
  });
};

export const decodeFullPermission = (permString) => {
  const next = blankPermissions();
  if (!permString || typeof permString !== "string") return next;

  const parts = permString.split("|");

  MAIN_MODULES.forEach((m, i) => {
    decodeRowInto(next[m.key], (parts[i] || "000000").split(""));
  });

  const tagsRows = (parts[MAIN_MODULES.length] || "").split("-");
  TAGS_ASSIGN_ROWS.forEach((r, i) => {
    decodeRowInto(next.TagsAssign[r.key], (tagsRows[i] || "00000").split(""));
  });

  const reportRows = (parts[MAIN_MODULES.length + 1] || "").split("-");
  REPORT_ROWS.forEach((r, i) => {
    decodeRowInto(next.Reports[r.key], (reportRows[i] || "00000").split(""));
  });

  const masterRows = (parts[MAIN_MODULES.length + 2] || "").split("-");
  MASTER_ROWS.forEach((r, i) => {
    // a retired slot is always off, whatever an old saved string has there
    decodeRowInto(next.Masters[r.key], (r.retired ? "000000" : masterRows[i] || "000000").split(""));
  });

  return next;
};

// ---------------------------------------------------------------------
// who is logged in
// ---------------------------------------------------------------------
export const getLoggedRole = () => localStorage.getItem("USER_ROLE") || "";
export const getLoggedUserName = () => localStorage.getItem("USER_USERNAME") || "";
export const isLoggedIn = () => !!getLoggedUserName();
export const isSuperAdmin = () => getLoggedRole() === "SuperAdmin" && !isEntityUser();

// ---------------------------------------------------------------------
// Entity users: Department / Rice Mill / Godown / MLS Point / Fair Price Shop.
// They sign in through /entityAuthRoutes/login (token). They always have their
// own pages (/entityhome, /entitypassword) and, besides, the modules that
// SuperAdmin switches on for their type (ENTITY_PERMISSION_GROUPS).
// ---------------------------------------------------------------------
export const ENTITY_KEYS = [
  "AUTH_TOKEN", "ENTITY_TYPE", "ENTITY_LABEL", "ENTITY_CODE", "ENTITY_NAME", "ENTITY_MUST_CHANGE", "ENTITY_DEFAULT_PW",
];

// value = UserType sent to the login API
export const ENTITY_LOGIN_TYPES = [
  { value: "dept", label: "Department" },
  { value: "ricemill", label: "Rice Mill" },
  { value: "godown", label: "Godown" },
  { value: "mls", label: "MLS Point" },
  { value: "fps", label: "Fair Price Shop" },
];

export const isEntityUser = () => !!localStorage.getItem("ENTITY_TYPE");

export const getEntitySession = () => ({
  token: localStorage.getItem("AUTH_TOKEN") || "",
  type: localStorage.getItem("ENTITY_TYPE") || "",
  label: localStorage.getItem("ENTITY_LABEL") || "",
  code: localStorage.getItem("ENTITY_CODE") || "",
  name: localStorage.getItem("ENTITY_NAME") || "",
  userName: localStorage.getItem("USER_USERNAME") || "",
  mustChange: false, // the password change is optional
  defaultPassword: localStorage.getItem("ENTITY_DEFAULT_PW") === "1",
});

// store the result of /entityAuthRoutes/login or /changePassword
export const saveEntitySession = (token, user) => {
  localStorage.setItem("AUTH_TOKEN", token || "");
  localStorage.setItem("ENTITY_TYPE", user.EntityType || "");
  localStorage.setItem("ENTITY_LABEL", user.EntityLabel || "");
  localStorage.setItem("ENTITY_CODE", user.EntityCode || "");
  localStorage.setItem("ENTITY_NAME", user.EntityName || "");
  // the password change is optional (never forced), so this stays "0"
  localStorage.setItem("ENTITY_MUST_CHANGE", "0");
  localStorage.setItem("ENTITY_DEFAULT_PW", user.UsingDefaultPassword ? "1" : "0");
  localStorage.setItem("USER_USERNAME", user.UserName || "");
  // shown in the top bar; never "SuperAdmin", so admin checks stay closed
  localStorage.setItem("USER_ROLE", user.EntityLabel || "Entity");
  localStorage.setItem("AdminRole", user.EntityLabel || "Entity");
  localStorage.setItem("USER_PHOTOTYPE", "Entity");
  // permissions are loaded separately (loadEntityPermissions), so a session
  // refresh does not wipe them
  if (!localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, JSON.stringify(blankPermissions()));
};

// permissions of a supply chain user = the permission set saved for its type
// (Permissions page > "Supply chain - Department" ...). Nothing saved -> no modules.
export const loadEntityPermissions = async (type, apiHost, apiPort) => {
  const group = entityPermissionGroup(type);
  if (!group) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blankPermissions()));
    return false;
  }
  return loadPermissionsForRole(group, apiHost, apiPort);
};

export const clearEntitySession = () => ENTITY_KEYS.forEach((k) => localStorage.removeItem(k));

// ---------------------------------------------------------------------
// load + cache the permissions of the user that just logged in
// ---------------------------------------------------------------------
export const clearStoredPermissions = () => {
  localStorage.removeItem(STORAGE_KEY);
};

// Call this once, right after a successful login (after USER_ROLE is stored).
export const loadPermissionsForRole = async (role, apiHost, apiPort) => {
  if (role === "SuperAdmin") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fullPermissions()));
    return true;
  }

  try {
    const response = await axios.get(
      `http://${apiHost}:${apiPort}/permissionsRoutes/getPermissions/${encodeURIComponent(role)}`,
    );
    const permString = response.data && response.data.Permissions;
    const decoded = permString ? decodeFullPermission(permString) : blankPermissions();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(decoded));
    return !!permString;
  } catch (ex) {
    // Can't read permissions -> deny everything rather than allow everything
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blankPermissions()));
    console.log(ex);
    return false;
  }
};

const readStored = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

// find a row by key whether it is a main module, a Tags row or a Report row
const findRow = (perms, key) => {
  if (!perms) return null;
  if (perms[key] && perms[key].allow !== undefined) return perms[key];
  if (perms.TagsAssign && perms.TagsAssign[key]) return perms.TagsAssign[key];
  if (perms.Reports && perms.Reports[key]) return perms.Reports[key];
  if (perms.Masters && perms.Masters[key]) return perms.Masters[key];
  return null;
}

// ---------------------------------------------------------------------
// can(moduleKey, action)
//   action = "allow" (open the module / menu item, default)
//            "add" | "edit" | "delete" | "view"
// ---------------------------------------------------------------------
export const can = (moduleKey, action = "allow") => {
  if (!isLoggedIn()) return false;
  // supply chain users use the permission set of their type; office user
  // management is never open to them
  if (isEntityUser() && moduleKey === "Users") return false;
  if (isSuperAdmin()) return true;

  const row = findRow(readStored(), moduleKey);
  if (!row) return false;

  // a module must be allowed before any of its actions work
  if (row.allow !== "1") return false;
  return row[action] === "1";
};

// true when the user has the module switched on (used by the sidebar)
export const canAccess = (moduleKey) => can(moduleKey, "allow");

export const hasAnyAccess = (keys) => keys.some((k) => canAccess(k));
