// States the RFID Asset Management web can run for, and how each one is branded.
//
// The state is picked once on the sign-in screen and saved in this browser
// (localStorage SELECTED_STATE). It stays saved across sign-outs. Only SuperAdmin can
// clear it (Super Admin page > "Change state"); the sign-in screen then asks again.
//
// Every API call sends the code in the "X-State-Code" header (common/apiToken.js),
// and the server only reads / writes that state's rows.
//
// To add or change a state: edit STATES below. Logos are in src/images/states/<CODE>.png
// (see src/images/states/SOURCES.md); put the department's own logo there under the same name.
// The module names (Rice Mill, MLS Point, Fair Price Shop, CMR, ...) are the same for every
// state for now.
import { useEffect, useState } from "react";
import ApCivilSupplies from "./../images/login/civil-supplies-logo.png";

// Logos load from src/images/states/<CODE>.png when the file exists; otherwise the
// national emblem (IN.png) is used.
const logoCtx = require.context("./../images/states", false, /\.png$/);
// file-loader returns an ES module ({ default: url }), so take .default to get the image URL
const logoUrl = (key) => {
  const m = logoCtx(key);
  return (m && m.default) || m;
};
const stateLogo = (code) => {
  const key = `./${code}.png`;
  if (logoCtx.keys().includes(key)) return logoUrl(key);
  return logoCtx.keys().includes("./IN.png") ? logoUrl("./IN.png") : ApCivilSupplies;
};

// short    : shown next to the logo where space is tight
// govt     : "Government of ..."
// dept     : the department / corporation that runs the public distribution system
// deptShort: abbreviation of dept, used in labels such as "Data loaded from ..."
// accent   : colour of the banner on the dashboard and sign-in screen
const STATES = [
  { code: "AP", name: "Andhra Pradesh", short: "A.P.", dept: "Andhra Pradesh State Civil Supplies Corporation Ltd.", deptShort: "APSCSCL", accent: "#0b2a5b", logo: ApCivilSupplies },
  { code: "TS", name: "Telangana", short: "T.S.", dept: "Telangana State Civil Supplies Corporation Ltd.", deptShort: "TSCSCL", accent: "#7a1e48" },
  { code: "TN", name: "Tamil Nadu", short: "T.N.", dept: "Tamil Nadu Civil Supplies Corporation", deptShort: "TNCSC", accent: "#7a3b00" },
  { code: "KA", name: "Karnataka", short: "K.A.", dept: "Karnataka Food and Civil Supplies Corporation Ltd.", deptShort: "KFCSC", accent: "#8a1c1c" },
  { code: "KL", name: "Kerala", short: "K.L.", dept: "Kerala State Civil Supplies Corporation (Supplyco)", deptShort: "Supplyco", accent: "#0f5132" },
  { code: "OR", name: "Odisha", short: "O.D.", dept: "Odisha State Civil Supplies Corporation Ltd.", deptShort: "OSCSC", accent: "#5b2a86" },
  { code: "CT", name: "Chhattisgarh", short: "C.G.", dept: "Chhattisgarh State Civil Supplies Corporation Ltd.", deptShort: "CGSCSC", accent: "#14532d" },
  { code: "WB", name: "West Bengal", short: "W.B.", dept: "Department of Food & Supplies, Government of West Bengal", deptShort: "WB Food & Supplies", accent: "#1e3a8a" },
  { code: "BR", name: "Bihar", short: "B.R.", dept: "Bihar State Food and Civil Supplies Corporation Ltd.", deptShort: "BSFC", accent: "#7c2d12" },
  { code: "UP", name: "Uttar Pradesh", short: "U.P.", dept: "Department of Food & Civil Supplies, Government of Uttar Pradesh", deptShort: "UP Food & Civil Supplies", accent: "#1e3a8a" },
  { code: "PB", name: "Punjab", short: "P.B.", dept: "Punjab State Grains Procurement Corporation Ltd. (PUNGRAIN)", deptShort: "PUNGRAIN", accent: "#0c4a6e" },
  { code: "HR", name: "Haryana", short: "H.R.", dept: "Department of Food, Civil Supplies & Consumer Affairs, Haryana", deptShort: "Haryana FCS&CA", accent: "#134e4a" },
  { code: "MH", name: "Maharashtra", short: "M.H.", dept: "Food, Civil Supplies & Consumer Protection Department, Maharashtra", deptShort: "Maharashtra FCS&CP", accent: "#9a3412" },
  { code: "MP", name: "Madhya Pradesh", short: "M.P.", dept: "M.P. State Civil Supplies Corporation Ltd.", deptShort: "MPSCSC", accent: "#3f3f46" },
  { code: "GJ", name: "Gujarat", short: "G.J.", dept: "Gujarat State Civil Supplies Corporation Ltd.", deptShort: "GSCSCL", accent: "#7f1d1d" },
  { code: "RJ", name: "Rajasthan", short: "R.J.", dept: "Rajasthan State Food & Civil Supplies Corporation Ltd.", deptShort: "RSFCSC", accent: "#854d0e" },
  { code: "JH", name: "Jharkhand", short: "J.H.", dept: "Jharkhand State Food & Civil Supplies Corporation Ltd.", deptShort: "JSFCSC", accent: "#166534" },
  { code: "AS", name: "Assam", short: "A.S.", dept: "Department of Food, Public Distribution & Consumer Affairs, Assam", deptShort: "Assam FPD&CA", accent: "#065f46" },
  { code: "HP", name: "Himachal Pradesh", short: "H.P.", dept: "H.P. State Civil Supplies Corporation Ltd.", deptShort: "HPSCSC", accent: "#1e40af" },
  { code: "UK", name: "Uttarakhand", short: "U.K.", dept: "Department of Food, Civil Supplies & Consumer Affairs, Uttarakhand", deptShort: "Uttarakhand FCS", accent: "#14532d" },
  { code: "GA", name: "Goa", short: "G.A.", dept: "Directorate of Civil Supplies & Consumer Affairs, Goa", deptShort: "Goa CS&CA", accent: "#0e7490" },
  { code: "TR", name: "Tripura", short: "T.R.", dept: "Department of Food, Civil Supplies & Consumer Affairs, Tripura", deptShort: "Tripura FCS&CA", accent: "#3730a3" },
  { code: "MN", name: "Manipur", short: "M.N.", dept: "Department of Consumer Affairs, Food & Public Distribution, Manipur", deptShort: "Manipur CAF&PD", accent: "#7c2d12" },
  { code: "ML", name: "Meghalaya", short: "M.L.", dept: "Department of Food, Civil Supplies & Consumer Affairs, Meghalaya", deptShort: "Meghalaya FCS&CA", accent: "#14532d" },
  { code: "MZ", name: "Mizoram", short: "M.Z.", dept: "Food, Civil Supplies & Consumer Affairs Department, Mizoram", deptShort: "Mizoram FCS&CA", accent: "#1e3a8a" },
  { code: "NL", name: "Nagaland", short: "N.L.", dept: "Department of Food & Civil Supplies, Nagaland", deptShort: "Nagaland F&CS", accent: "#7f1d1d" },
  { code: "AR", name: "Arunachal Pradesh", short: "A.R.", dept: "Department of Food & Civil Supplies, Arunachal Pradesh", deptShort: "Arunachal F&CS", accent: "#0c4a6e" },
  { code: "SK", name: "Sikkim", short: "S.K.", dept: "Food & Civil Supplies Department, Sikkim", deptShort: "Sikkim F&CS", accent: "#065f46" },
  { code: "DL", name: "Delhi", short: "Delhi", dept: "Department of Food, Supplies & Consumer Affairs, Govt. of NCT of Delhi", deptShort: "Delhi FS&CA", accent: "#1f2937", govt: "Government of NCT of Delhi" },
  { code: "JK", name: "Jammu and Kashmir", short: "J&K", dept: "Department of Food, Civil Supplies & Consumer Affairs, J&K", deptShort: "J&K FCS&CA", accent: "#1e3a8a" },
  { code: "PY", name: "Puducherry", short: "P.Y.", dept: "Department of Civil Supplies & Consumer Affairs, Puducherry", deptShort: "Puducherry CS&CA", accent: "#0f766e" },
].map((s) => ({
  govt: `Government of ${s.name}`,
  ...s,
  // logo  : department logo (AP has its own Civil Supplies logo; other states use the state emblem)
  // emblem: state emblem (sign-in screen state picker)
  logo: s.logo || stateLogo(s.code),
  emblem: stateLogo(s.code),
}));

export const ALL_STATES = STATES;

const KEY = "SELECTED_STATE";
const EVENT = "rfid-state-changed";

export const findState = (code) => STATES.find((s) => s.code === String(code || "").toUpperCase()) || null;

// the saved state, or null when none is picked yet
export const getSelectedState = () => findState(localStorage.getItem(KEY));

// the saved state, or Andhra Pradesh (so pages never break when nothing is saved)
export const currentState = () => getSelectedState() || STATES[0];

export const saveSelectedState = (code) => {
  const s = findState(code);
  if (!s) return null;
  localStorage.setItem(KEY, s.code);
  window.dispatchEvent(new Event(EVENT));
  return s;
};

// The APSCSCL server connection (Load data, Get UAN Nos, tag push) exists for Andhra Pradesh only.
// Other states get their own connection when their department provides an API.
export const hasApscsclLink = () => currentState().code === "AP";

// SuperAdmin only (Super Admin page): forget the state; the sign-in screen will ask again
export const clearSelectedState = () => {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
};

// React hook: the current state; re-renders when it changes
export function useSelectedState() {
  const [s, set] = useState(currentState);
  useEffect(() => {
    const on = () => set(currentState());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener("storage", on); };
  }, []);
  return s;
}
