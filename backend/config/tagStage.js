// Where is a tag now? One rule for the dashboard, RFID Tracking and RFID Lifecycle.
//
// A stage counts as reached when its "assigned" flag is '1' AND its location code is set.
// Both are needed: a cycle close (TagsDatasTable closeCycle) clears the codes but leaves the
// flags, and older rows have codes without flags.
//
// Cycle numbers: tagsdata.CycleNo starts at 0 and goes up by one at every cycle close
// (cycleclosetagshistory.LastCycleNo = the CycleNo of the cycle that closed), so the
// cycle shown to users is CycleNo + 1.

const has = (flag, code, a) => `(${a}${flag} = '1' AND ${a}${code} IS NOT NULL AND ${a}${code} <> '')`;

// the furthest stage first
export const STAGES = [
    { key: "fps", label: "Fair Price Shop", party: "FPS", flag: "RSAssignedStatus", code: "RationShopID", date: "DateAssignedRS" },
    { key: "mls", label: "MLS Point", party: "ML", flag: "MLSAssignedStatus", code: "MSID", date: "DateAssignedMLS" },
    { key: "godown", label: "Buffer Godown", party: "GD", flag: "FCIAssignedStatus", code: "FCIID", date: "DateAssignedFCI" },
    { key: "ricemill", label: "Rice Mill", party: "RM", flag: "RMAssignedStatus", code: "RiceMillID", date: "DateAssignedRM" },
    { key: "dept", label: "Department", party: "DEPT", flag: "DeptAssignedStatus", code: "DeptID", date: "DateAssignedDEPT" },
];
export const CHAIN = [...STAGES].reverse(); // department -> fair price shop
export const ACTIVE_STAGE_KEYS = STAGES.map((s) => s.key);
export const stageByKey = Object.fromEntries(STAGES.map((s) => [s.key, s]));

// SQL: 'inactive' | 'fps' | 'mls' | 'godown' | 'ricemill' | 'dept' | 'notissued'
export const stageCase = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    return `CASE WHEN NOT (${a}Status <=> '1') THEN 'inactive' ${STAGES.map((s) => `WHEN ${has(s.flag, s.code, a)} THEN '${s.key}'`).join(" ")} ELSE 'notissued' END`;
};

// SQL: the code of the current location (NULL when not issued / inactive)
export const locationCase = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    return `CASE WHEN NOT (${a}Status <=> '1') THEN NULL ${STAGES.map((s) => `WHEN ${has(s.flag, s.code, a)} THEN ${a}${s.code}`).join(" ")} ELSE NULL END`;
};

// SQL: latest assignment date (NULL when none)
export const lastMoveSql = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    const cols = STAGES.map((s) => `COALESCE(${a}${s.date}, '1000-01-01')`).join(", ");
    return `NULLIF(GREATEST(${cols}), '1000-01-01')`;
};

// The same rule for tag boxes (tagboxs: box-level flags and codes)
export const BOX_STAGES = [
    { key: "fps", flag: "RSAssignedStatus", code: "RationShopID", date: "DateAssignedRS" },
    { key: "mls", flag: "MLSAssignedStatus", code: "MSID", date: "DateAssignedMLS" },
    { key: "godown", flag: "FCIAssignedStatus", code: "FCIID", date: "DateAssignedFCI" },
    { key: "ricemill", flag: "AssignedRiceMillStatus", code: "RicemillID", date: "AssignedRiceMillDate" },
    { key: "dept", flag: "AssignedDeptStatus", code: "DepartmentID", date: "AssinedDeptDate" },
];
// SQL: 'fps' | 'mls' | 'godown' | 'ricemill' | 'dept' | 'unassigned'
export const boxStageCase = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    return `CASE ${BOX_STAGES.map((s) => `WHEN ${has(s.flag, s.code, a)} THEN '${s.key}'`).join(" ")} ELSE 'unassigned' END`;
};
export const boxLocationCase = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    return `CASE ${BOX_STAGES.map((s) => `WHEN ${has(s.flag, s.code, a)} THEN ${a}${s.code}`).join(" ")} ELSE NULL END`;
};
export const boxLastMoveSql = (alias = "") => {
    const a = alias ? `${alias}.` : "";
    return `NULLIF(GREATEST(${BOX_STAGES.map((s) => `COALESCE(${a}${s.date}, '1000-01-01')`).join(", ")}), '1000-01-01')`;
};

// stage key <-> party type in tagsassignedhistory
export const PARTY_OF_STAGE = { dept: "DEPT", ricemill: "RM", godown: "GD", mls: "ML", fps: "FPS" };
// The handheld app's load / unload (TagsDatasTable.updateTagsLocation) writes MLS points as
// "MS" and fair price shops as "FP"; everything else uses "ML" / "FPS". Readers accept both.
export const PARTY_ALIASES = { DEPT: ["DEPT"], RM: ["RM"], GD: ["GD"], ML: ["ML", "MS"], FPS: ["FPS", "FP"] };
export const normParty = (p) => ({ MS: "ML", FP: "FPS" }[p] || p);
export const STAGE_OF_PARTY = {
    ...Object.fromEntries(Object.entries(PARTY_OF_STAGE).map(([k, v]) => [v, k])),
    MS: "mls",
    FP: "fps",
};
// SQL list for "loaded at a rice mill / godown / MLS point" (open loads = tags in transit)
export const MOVING_FROM_SQL = "('RM', 'GD', 'ML', 'MS')";

export const STAGE_LABELS = {
    ...Object.fromEntries(STAGES.map((s) => [s.key, s.label])),
    notissued: "Not issued",
    inactive: "Inactive / damaged",
    unassigned: "Not assigned",
};
