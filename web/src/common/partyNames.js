// =====================================================================
// Code -> name for Departments, Rice Mills, Buffer Godowns, MLS Points and
// Fair Price Shops. Tag rows and tag box rows only carry the code
// (pcc_code, DeptID / DeptCode for departments); the names come from the
// same lists the assign pages use. Loaded once per page visit.
// =====================================================================
import axios from "axios";

export const PARTY_TYPES = ["dept", "ricemill", "godown", "mls", "fps"];

const names = { dept: {}, ricemill: {}, godown: {}, mls: {}, fps: {} };

const esc = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

export const partyName = (type, code) => {
  if (code === null || code === undefined) return "";
  return (names[type] && names[type][String(code).trim()]) || "";
};

// "<strong>code</strong> - name" (code alone when the name is not known)
export const renderParty = (type, code) => {
  if (code === null || code === undefined || String(code).trim() === "") return "";
  const c = String(code).trim();
  const name = partyName(type, c);
  return `<div class="tag-party"><strong>${esc(c)}</strong>${name ? ` - ${esc(name)}` : ""}</div>`;
};

const listOf = (data) => (Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);

// full list (disabled ones too) from the paged API, else the active-only list
const loadList = async (base, paged, active) => {
  try {
    const res = await axios.post(
      `${base}/${paged}`,
      {
        draw: 1,
        start: 0,
        length: 100000,
        search: { value: "", regex: false },
        columns: [],
        order: [],
        ClientID: localStorage.getItem("USER_CLIENTID"),
      },
      { headers: { "Content-Type": "application/json" }, skipErrorLog: true },
    );
    const rows = listOf(res.data);
    if (rows.length) return rows;
  } catch (e) {
    // fall back to the active list below
  }
  const res = await axios.get(`${base}/${active}`, { skipErrorLog: true });
  return listOf(res.data);
};

const loadDepartments = async (base) => {
  try {
    const res = await axios.get(`${base}/deptRoutes/getAllDepartments`, { skipErrorLog: true });
    return listOf(res.data);
  } catch (e) {
    const res = await axios.get(`${base}/tcsDeptRoutes/getAllTCSDepartments`, { skipErrorLog: true });
    return listOf(res.data);
  }
};

const fill = (type, rows, codeFields, nameField) => {
  rows.forEach((r) => {
    const name = r && r[nameField];
    if (!name) return;
    codeFields.forEach((f) => {
      const code = r[f];
      if (code !== null && code !== undefined && String(code).trim() !== "") {
        names[type][String(code).trim()] = String(name).trim();
      }
    });
  });
};

// each list on its own: one failing list leaves only that column as codes
export const loadPartyNames = (base) =>
  Promise.allSettled([
    loadDepartments(base).then((rows) => fill("dept", rows, ["DeptID", "DeptCode"], "DeptName")),
    loadList(base, "tcsRiceMillRoutes/getPaginatedTCSRiceMIlls", "tcsRiceMillRoutes/getActiveRiceMills").then((rows) =>
      fill("ricemill", rows, ["pcc_code"], "pcc_name"),
    ),
    loadList(base, "tcsDownRoutes/getPaginatedFCIs", "tcsDownRoutes/getAllActiveGodowns").then((rows) =>
      fill("godown", rows, ["pcc_code"], "pcc_name"),
    ),
    loadList(base, "tcsmlspointRoutes/getPaginatedMLSPoints", "tcsmlspointRoutes/getAllActiveMlsPoint").then((rows) =>
      fill("mls", rows, ["pcc_code"], "pcc_name"),
    ),
    loadList(base, "tcsfpspointRoutes/getPaginatedFPShops", "tcsfpspointRoutes/getAllActiveRationShop").then((rows) =>
      fill("fps", rows, ["pcc_code"], "pcc_name"),
    ),
  ]);
