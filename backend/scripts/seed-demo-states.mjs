// Demo (dummy) data for Telangana, Tamil Nadu, Karnataka and Kerala.
//
//   node scripts/seed-demo-states.mjs            add (or re-create) the demo rows
//   node scripts/seed-demo-states.mjs --remove   delete only the demo rows
//
// Andhra Pradesh and any real rows are never touched: every delete below is limited to
// the four demo states AND to a demo marker (names starting "Demo", codes with "DEMO",
// Added_By / TagAddedBy / CSNo = "DEMO-SEED", 10-digit demo party codes).
// Roles and permissions are copied from AP; --remove deletes them only for the four states.
import mysql from "mysql2/promise";
import CryptoJS from "crypto-js";

const DB = process.env.DB_NAME || "rfidassetmanagement";
const MARK = "DEMO-SEED";
const REMOVE = process.argv.includes("--remove");

// n = numeric state code, used to build the 10-digit demo party codes (AP codes are 9 digits)
const STATES = [
  { code: "TS", n: "36", vehicle: "TS09" },
  { code: "TN", n: "33", vehicle: "TN38" },
  { code: "KA", n: "29", vehicle: "KA05" },
  { code: "KL", n: "32", vehicle: "KL07" },
];

const COUNTS = { dept: 2, rm: 10, gd: 5, mls: 5, fps: 10, boxes: 10, tagsPerBox: 20, cmr: 20, pending: 3 };

// same key / options as backend/config/database.js (passwords are AES ciphertext hex)
const aesKey = CryptoJS.enc.Utf8.parse("calonevvcalonevvcalonevvcalonevv");
const aesOptions = { iv: CryptoJS.enc.Utf8.parse("0123456789abcdef"), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 };
const enc = (s) => CryptoJS.AES.encrypt(s, aesKey, aesOptions).ciphertext.toString();

const pad = (v, n) => String(v).padStart(n, "0");
// party code: state(2) + type(1) + "9" + seq(6)  -> 10 digits, never clashes with AP's 9-digit codes
const TYPE = { rm: "1", gd: "7", mls: "8", fps: "9" };
const partyCode = (s, type, i) => `${s.n}${TYPE[type]}9${pad(i, 6)}`;

const NOW = new Date();
const daysAgo = (d, h = 10, m = 0) => {
  const t = new Date(NOW);
  t.setDate(t.getDate() - d);
  t.setHours(h, m, 0, 0);
  return t;
};

// tagsassignedhistory dates are stored in UTC (see TagsHistoryController); the other tables keep IST clock time
const utc = (d) => (d ? d.toISOString().slice(0, 19).replace("T", " ") : null);

const c = await mysql.createConnection({ host: "localhost", user: "root", password: "", database: DB, multipleStatements: false });

async function removeDemo(states) {
  const codes = states.map((s) => s.code);
  const inS = "TenantState IN (?)";
  const del = async (sql, label) => {
    const [r] = await c.query(sql, [codes]);
    if (r.affectedRows) console.log(`  removed ${String(r.affectedRows).padStart(4)}  ${label}`);
  };
  // demo dispatches (their remarks start with "Demo"), before the tags they point at are reset
  const [[dt]] = await c.query("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('dispatches', 'dispatch_tags')");
  if (Number(dt.n) === 2) {
    await del(`DELETE t FROM dispatch_tags t JOIN dispatches d ON d.DispatchID = t.DispatchID WHERE d.TenantState IN (?) AND d.Remarks LIKE 'Demo%'`, "dispatch_tags");
    const [hr] = await c.query(
      "DELETE FROM tagsassignedhistory WHERE TenantState IN (?) AND cmr_transaction_id IN (SELECT DispatchNo FROM dispatches WHERE TenantState IN (?) AND Remarks LIKE 'Demo%')",
      [codes, codes]
    );
    if (hr.affectedRows) console.log(`  removed ${String(hr.affectedRows).padStart(4)}  tagsassignedhistory (demo dispatches)`);
    await del(`DELETE FROM dispatches WHERE ${inS} AND Remarks LIKE 'Demo%'`, "dispatches");
  }
  const party = "CHAR_LENGTH(%s) = 10 AND SUBSTRING(%s, 4, 1) = '9'";
  const p = (col) => party.replace(/%s/g, col);
  await del(`DELETE FROM tagsassignedhistory WHERE ${inS} AND TagBoxID LIKE '%-DEMO-%'`, "tagsassignedhistory");
  await del(`DELETE FROM tagsdata WHERE ${inS} AND TagAddedBy = '${MARK}'`, "tagsdata");
  await del(`DELETE FROM tagboxs WHERE ${inS} AND TagBoxCode LIKE '%-DEMO-%'`, "tagboxs");
  await del(`DELETE FROM uniqueserial WHERE ${inS} AND CSNo = '${MARK}'`, "uniqueserial");
  await del(`DELETE FROM cycleclosetagshistory WHERE ${inS} AND CycleCloseID LIKE 'CCDEMO%'`, "cycleclosetagshistory");
  await del(`DELETE FROM cycleclose WHERE ${inS} AND CycleCloseID LIKE 'CCDEMO%'`, "cycleclose");
  await del(`DELETE FROM mill_godown_details WHERE ${inS} AND cmr_transaction_id LIKE 'CMRDEMO%'`, "mill_godown_details (CMR)");
  await del(`DELETE FROM millpendinguanno WHERE ${inS} AND ${p("miller_id")}`, "millpendinguanno");
  await del(`DELETE FROM godownpendinguanno WHERE ${inS} AND cmr_transid LIKE 'CMRDEMO%'`, "godownpendinguanno");
  await del(`DELETE FROM fpspendinguanno WHERE ${inS} AND cmr_transid LIKE 'CMRDEMO%'`, "fpspendinguanno");
  await del(`DELETE FROM rice_mills WHERE ${inS} AND user_id LIKE 'DEMO-%'`, "rice_mills");
  await del(`DELETE FROM godown WHERE ${inS} AND user_id LIKE 'DEMO-%'`, "godown");
  await del(`DELETE FROM mls_point WHERE ${inS} AND user_id LIKE 'DEMO-%'`, "mls_point");
  await del(`DELETE FROM fair_price_shops WHERE ${inS} AND user_id LIKE 'DEMO-%'`, "fair_price_shops");
  await del(`DELETE FROM department WHERE ${inS} AND DeptName LIKE 'Demo %'`, "department");
  await del(`DELETE FROM fci WHERE ${inS} AND Added_By = '${MARK}'`, "fci");
  await del(`DELETE FROM mlstore WHERE ${inS} AND Added_By = '${MARK}'`, "mlstore");
  await del(`DELETE FROM rationshop WHERE ${inS} AND Added_By = '${MARK}'`, "rationshop");
  await del(`DELETE FROM admin WHERE ${inS} AND Added_By = '${MARK}'`, "admin");
  if (REMOVE) {
    await del(`DELETE FROM permissions WHERE ${inS}`, "permissions");
    await del(`DELETE FROM roles WHERE ${inS}`, "roles");
  }
}

async function insertRows(table, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const values = rows.map((r) => cols.map((k) => r[k]));
  for (let i = 0; i < values.length; i += 500) {
    await c.query(`INSERT INTO ?? (${cols.map((k) => "`" + k + "`").join(",")}) VALUES ?`, [table, values.slice(i, i + 500)]);
  }
  return rows.length;
}

async function seedState(s, apRoles, apPerms, ids) {
  const S = s.code;
  const [cities] = await c.query("SELECT CityCode, CityName FROM cities WHERE StateCode = ? ORDER BY CityCode LIMIT 10", [S]);
  const city = (i) => cities[i % cities.length];
  const report = {};

  // roles + permissions: copied from AP, only when this state has none yet
  const [[{ nRoles }]] = await c.query("SELECT COUNT(*) nRoles FROM roles WHERE TenantState = ?", [S]);
  if (!nRoles) {
    report.roles = await insertRows("roles", apRoles.map((r) => ({ RoleName: r.RoleName, Status: r.Status, TenantState: S })));
  }
  const [[{ nPerms }]] = await c.query("SELECT COUNT(*) nPerms FROM permissions WHERE TenantState = ?", [S]);
  if (!nPerms) {
    report.permissions = await insertRows("permissions", apPerms.map((p) => ({ Permissions: p.Permissions, GroupOrUserName: p.GroupOrUserName, TenantState: S })));
  }

  // admin login: user name = password (same rule as createAdmin)
  const adminUser = `AD${S}DEMO01`;
  report.admin = await insertRows("admin", [{
    UserName: adminUser, Password: enc(adminUser), UserRole: "Admin", MobileNo: "9000000001",
    EmailAddress: `admin.${S.toLowerCase()}@demo.local`, AdminID: adminUser, HubID: "", AvailableStatus: "A",
    MaxTickets: 10, ActiveTickets: 0, TempID: "0001", EmployeeID: `EMP${S}DEMO01`, FirstName: "Demo",
    LastName: `Admin ${S}`, StateCode: S, CityCode: city(0).CityCode, AdminPhoto: "noimageselected.png",
    Status: "1", Added_On: NOW, Added_By: MARK, TenantState: S,
  }]);

  // departments
  const depts = [];
  for (let i = 1; i <= COUNTS.dept; i++) {
    depts.push({
      SlNo: ++ids.dept, UserName: null, Password: null,
      DeptName: `Demo ${i === 1 ? "Head" : "Sub"} Office ${city(i - 1).CityName}`,
      DeptID: `${S}DEMO${pad(i, 2)}`, DeptCode: `${s.n}DM${pad(i, 4)}`, DateAssigned: daysAgo(40), status: "1", TenantState: S,
    });
  }
  report.department = await insertRows("department", depts);

  // TCS parties: rice mills, buffer godowns, MLS points, fair price shops
  const party = (type, label, n) => Array.from({ length: n }, (_, k) => {
    const i = k + 1;
    return { pcc_name: `Demo ${label} ${city(k).CityName} ${i}`, user_id: `DEMO-${S}-${type.toUpperCase()}${pad(i, 2)}`, pcc_code: partyCode(s, type, i), status: "1", password: null, TenantState: S };
  });
  const rms = party("rm", "Rice Mill", COUNTS.rm);
  const gds = party("gd", "Buffer Godown", COUNTS.gd);
  const mlss = party("mls", "MLS Point", COUNTS.mls).map((r) => ({ id: ++ids.mls, ...r }));
  const fpss = party("fps", "Fair Price Shop", COUNTS.fps);
  report.rice_mills = await insertRows("rice_mills", rms);
  report.godown = await insertRows("godown", gds);
  report.mls_point = await insertRows("mls_point", mlss);
  report.fair_price_shops = await insertRows("fair_price_shops", fpss);

  // the app's own FCI / ML store / ration shop masters (1 each)
  const addr = (i) => ({ StateCode: S, CityCode: city(i).CityCode, AddressL1: "Demo address line 1", AddressL2: city(i).CityName, AddressL3: "", Added_On: NOW, Added_By: MARK, TenantState: S });
  const fciUser = `F${S}DEMO01`, msUser = `M${S}DEMO01`, rsUser = `R${S}DEMO01`;
  report.fci = await insertRows("fci", [{ UserName: fciUser, Password: enc(fciUser), MobileNo: "9000000002", FCIID: fciUser, FCIName: `Demo FCI ${city(1).CityName}`, EmailAddress: "", ...addr(1) }]);
  report.mlstore = await insertRows("mlstore", [{ UserName: msUser, Password: enc(msUser), MobileNo: "9000000003", MSID: msUser, MLStoreName: `Demo ML Store ${city(2).CityName}`, EmailAddress: "", ...addr(2) }]);
  report.rationshop = await insertRows("rationshop", [{ UserName: rsUser, Password: enc(rsUser), MobileNo: "9000000004", RationShopID: rsUser, RationShopName: `Demo Ration Shop ${city(3).CityName}`, EmailAddress: "", ...addr(3) }]);

  // serials, tag boxes, tags, movement history
  // box stage: 0 = new, 1 = at department, 2 = at rice mill, 3 = at godown, 4 = at MLS point, 5 = at fair price shop
  const stageOf = (b) => [0, 0, 1, 1, 2, 2, 3, 3, 4, 5][b - 1];
  const serials = [], boxes = [], tags = [], hist = [];
  let serialNo = 0;
  for (let b = 1; b <= COUNTS.boxes; b++) {
    const stage = stageOf(b);
    const boxCode = `${S}-DEMO-B${pad(b, 3)}`;
    const dept = depts[(b - 1) % depts.length];
    const rm = rms[(b - 1) % rms.length];
    const gd = gds[(b - 1) % gds.length];
    const mls = mlss[(b - 1) % mlss.length];
    const fps = fpss[(b - 1) % fpss.length];
    const boxed = daysAgo(30 - b, 9);
    const dDept = stage >= 1 ? daysAgo(28 - b, 11) : null;
    const dRM = stage >= 2 ? daysAgo(25 - b, 12) : null;
    const dGD = stage >= 3 ? daysAgo(20 - b, 14) : null;
    const dMLS = stage >= 4 ? daysAgo(15 - b, 15) : null;
    const dRS = stage >= 5 ? daysAgo(12 - b, 16) : null;
    const flag = (on) => (on ? "1" : "0");
    const cmr = `CMRDEMO${S}${pad(b, 6)}`;

    boxes.push({
      TagBoxCode: boxCode, TagsCount: COUNTS.tagsPerBox, TagBoxedDate: boxed,
      RicemillID: stage >= 2 ? rm.pcc_code : "", DepartmentID: stage >= 1 ? dept.DeptID : null,
      FCIID: stage >= 3 ? gd.pcc_code : null, MSID: stage >= 4 ? mls.pcc_code : null, RationShopID: stage >= 5 ? fps.pcc_code : null,
      AssignedRiceMillDate: dRM, AssinedDeptDate: dDept, DateAssignedFCI: dGD, DateAssignedMLS: dMLS, DateAssignedRS: dRS,
      AssignedRiceMillStatus: flag(stage >= 2), AssignedDeptStatus: flag(stage >= 1),
      FCIAssignedStatus: stage >= 3 ? "1" : null, MLSAssignedStatus: stage >= 4 ? "1" : null, RSAssignedStatus: stage >= 5 ? "1" : null,
      UserSelected: "0", TenantState: S,
    });

    for (let t = 1; t <= COUNTS.tagsPerBox; t++) {
      serialNo++;
      const serial = `${S}RFID-D${pad(serialNo, 7)}`;
      const epc = `E28011${s.n}DE${pad(b, 4)}${pad(t, 10)}`.slice(0, 24);
      serials.push({ UniqueSerialNo: serial, CSNo: MARK, SeasonURfid: `${S}26K${pad(serialNo, 9)}`, DateCreated: boxed, TenantState: S });
      tags.push({
        TagBoxCode: boxCode, DeviceID: null, DeptID: stage >= 1 ? dept.DeptID : null, RiceMillID: stage >= 2 ? rm.pcc_code : "",
        RMFCIUan: stage >= 3 ? `9${s.n}${pad(b, 3)}` : "", FCIID: stage >= 3 ? gd.pcc_code : null,
        FCIMSUan: stage >= 4 ? `8${s.n}${pad(b, 3)}` : null, MSID: stage >= 4 ? mls.pcc_code : null,
        RationShopID: stage >= 5 ? fps.pcc_code : null, UniqueSerialNo: serial, InternalID1: epc, InternalID2: "", EPC: "",
        UsedCount: 0, CycleNo: 0, TagAddedBy: MARK, CreatedDate: boxed, DateAssigned: boxed,
        DateAssignedDEPT: dDept, DateAssignedRM: dRM, DateAssignedFCI: dGD, DateAssignedMLS: dMLS, DateAssignedRS: dRS,
        Status: "1", DeptAssignedStatus: flag(stage >= 1), RMAssignedStatus: flag(stage >= 2),
        FCIAssignedStatus: stage >= 3 ? "1" : null, MLSAssignedStatus: stage >= 4 ? "1" : null, RSAssignedStatus: stage >= 5 ? "1" : null,
        RMReadStatus: null, DateReassignedDEPT: null, DeptReassignedStatus: null, TenantState: S,
      });
      const h = (from, fromCode, to, toCode, load, unload, extra = {}) => hist.push({
        TagBoxID: boxCode, cmr_transaction_id: null, LoadType: null, FromPartyType: from, FromCode: fromCode,
        ToPartyType: to, ToCode: toCode, InternalID1: epc, LoadDateTime: utc(load), UnLoadDateTime: utc(unload),
        Season: "KMS-26", CycleNo: 0, CycleCompletedDate: null, TenantState: S, ...extra,
      });
      if (stage >= 2) h("DEPT", dept.DeptID, "RM", rm.pcc_code, dDept, dRM);
      if (stage >= 3) h("RM", rm.pcc_code, "GD", gd.pcc_code, dRM, dGD, { cmr_transaction_id: cmr });
      else if (stage === 2) h("RM", rm.pcc_code, "GD", null, dRM, null);
      if (stage >= 4) h("GD", gd.pcc_code, "ML", mls.pcc_code, dGD, dMLS);
      if (stage >= 5) h("ML", mls.pcc_code, "FPS", fps.pcc_code, dMLS, dRS);
    }
  }
  report.uniqueserial = await insertRows("uniqueserial", serials);
  report.tagboxs = await insertRows("tagboxs", boxes);
  report.tagsdata = await insertRows("tagsdata", tags);
  report.tagsassignedhistory = await insertRows("tagsassignedhistory", hist);

  // TCS push audit (only when scripts/add-tag-push-columns.mjs has been run):
  // boxes at the godown or beyond were pushed; one rice mill box failed
  const [[{ n: pushCols }]] = await c.query(
    "SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tagsdata' AND COLUMN_NAME IN ('push_status','push_date','push_message')"
  );
  if (Number(pushCols) === 3) {
    const pushed = boxes.filter((b) => b.FCIAssignedStatus === "1").map((b) => b.TagBoxCode);
    const failed = boxes.filter((b) => b.AssignedRiceMillStatus === "1" && b.FCIAssignedStatus !== "1").slice(-1).map((b) => b.TagBoxCode);
    if (pushed.length) {
      const [r] = await c.query(
        "UPDATE tagsdata SET push_status = '1', push_date = DateAssignedFCI, push_message = 'Pushed to APSCSCL (demo)' WHERE TenantState = ? AND TagAddedBy = ? AND TagBoxCode IN (?)",
        [S, MARK, pushed]
      );
      report["tagsdata pushed"] = r.affectedRows;
    }
    if (failed.length) {
      const [r] = await c.query(
        "UPDATE tagsdata SET push_status = '0', push_date = DateAssignedRM, push_message = 'Rice mill: APSCSCL rejected the RFID data (demo)' WHERE TenantState = ? AND TagAddedBy = ? AND TagBoxCode IN (?)",
        [S, MARK, failed]
      );
      report["tagsdata push failed"] = r.affectedRows;
    }
  }

  // CMR: rice mill -> godown truck loads. The loads of boxes 7-10 (they reached the godown)
  // use the same CMR ID as the tag movements, so Inventory Reconciliation can compare them:
  // 20 tags each, against 20 / 24 / 18 / 20 bags = matched, short, excess, matched.
  const cmrRows = [];
  const tagged = [{ b: 7, bags: 20 }, { b: 8, bags: 24 }, { b: 9, bags: 18 }, { b: 10, bags: 20 }];
  tagged.forEach(({ b, bags }, k) => {
    const rm = rms[(b - 1) % rms.length], gd = gds[(b - 1) % gds.length];
    cmrRows.push({
      no_of_bags: bags, commodity_id: 696, godown_id: gd.pcc_code, vehicle_no: `${s.vehicle}TG${pad(4000 + b, 4)}`,
      cmr_transaction_id: `CMRDEMO${S}${pad(b, 6)}`, season: "KMS-26", district_id: "10",
      modified_date: daysAgo(20 - b, 14), quantity_quintals: (bags * 0.5).toFixed(2),
      uan_number: `9${s.n}${pad(b, 3)}`, miller_id: rm.pcc_code, status: k % 2 === 0 ? "1" : "0", TenantState: S,
    });
  });
  for (let i = 1; i <= COUNTS.cmr - tagged.length; i++) {
    const rm = rms[(i - 1) % rms.length], gd = gds[(i - 1) % gds.length];
    const bags = 20 + ((i * 37) % 560);
    cmrRows.push({
      no_of_bags: bags, commodity_id: 696, godown_id: gd.pcc_code, vehicle_no: `${s.vehicle}AB${pad(1000 + i * 13, 4)}`,
      cmr_transaction_id: `CMRDEMO${S}${pad(100 + i, 6)}`, season: "KMS-26", district_id: String(10 + (i % 5)),
      modified_date: daysAgo(30 - i, 8 + (i % 9), (i * 7) % 60), quantity_quintals: (bags * 0.5).toFixed(2),
      uan_number: `${s.n}${pad(i, 4)}`, miller_id: rm.pcc_code, status: i % 3 === 0 ? "1" : "0", TenantState: S,
    });
  }
  report.mill_godown_details = await insertRows("mill_godown_details", cmrRows);

  // pending UANs
  const mp = [], gp = [], fp = [];
  for (let i = 1; i <= COUNTS.pending; i++) {
    const rm = rms[i - 1], gd = gds[i - 1];
    // mill UANs of boxes 7-9: their tags carry this UAN (tagsdata.RMFCIUan); 20 tags each vs 20 / 22 / 18 bags
    const b = 6 + i;
    mp.push({ miller_id: rms[(b - 1) % rms.length].pcc_code, created_date: daysAgo(i, 10), serviceDateTime: daysAgo(i, 11), season: "KMS-26", uan_number: `9${s.n}${pad(b, 3)}`, total: [20, 22, 18][i - 1] ?? 20, status: i === 1 ? "1" : "0", TenantState: S });
    gp.push({ godownId: gd.pcc_code, truck_gen_date: daysAgo(i, 12), serviceDateTime: daysAgo(i, 13), vehicle_no: `${s.vehicle}CD${pad(2000 + i, 4)}`, cmr_transid: `CMRDEMO${S}G${pad(i, 5)}`, season: "KMS-26", uan_number: `${s.n}G${pad(i, 4)}`, no_bags: 50 * i, miller_id: rm.pcc_code, status: "0", TenantState: S });
    fp.push({ godownId: gd.pcc_code, truck_gen_date: daysAgo(i, 14), serviceDateTime: daysAgo(i, 15), vehicle_no: `${s.vehicle}EF${pad(3000 + i, 4)}`, cmr_transid: `CMRDEMO${S}F${pad(i, 5)}`, season: "KMS-26", uan_number: `${s.n}F${pad(i, 4)}`, no_bags: 10 * i, miller_id: rm.pcc_code, status: "0", TenantState: S });
  }
  report.millpendinguanno = await insertRows("millpendinguanno", mp);
  report.godownpendinguanno = await insertRows("godownpendinguanno", gp);
  report.fpspendinguanno = await insertRows("fpspendinguanno", fp);

  // one closed tag cycle (the fully delivered box)
  const ccId = `CCDEMO${S}01`;
  const doneBox = boxes[boxes.length - 1];
  const doneTags = tags.filter((t) => t.TagBoxCode === doneBox.TagBoxCode).slice(0, 5);
  report.cycleclose = await insertRows("cycleclose", [{ CycleCloseID: ccId, RestorePointID: `RP${S}DEMO`, TagsCount: doneTags.length, CycleCloseDate: daysAgo(2, 17), Latitude: null, Longitude: null, AddedBy: MARK, TenantState: S }]);
  // same as a real close (TagsDatasTable closeCycle): the closed cycle is saved with the tag's
  // CycleNo (0 = cycle 1), then the tag moves to the next cycle and its location codes are cleared
  report.cycleclosetagshistory = await insertRows("cycleclosetagshistory", doneTags.map((t) => ({ LastTagBoxCode: t.TagBoxCode, UniqueSerialNo: t.UniqueSerialNo, InternalID1: t.InternalID1, LastCycleNo: 0, CloseDate: daysAgo(2, 17), CycleCloseID: ccId, TenantState: S })));
  await c.query(
    `UPDATE tagsdata SET CycleNo = 1, RiceMillID = NULL, RMFCIUan = NULL, FCIID = NULL, FCIMSUan = NULL, MSID = NULL,
            RationShopID = NULL, TagBoxCode = NULL, DateAssigned = NULL, DateAssignedFCI = NULL, DateAssignedMLS = NULL, DateAssignedRS = NULL
     WHERE TenantState = ? AND TagAddedBy = ? AND InternalID1 IN (?)`,
    [S, MARK, doneTags.map((t) => t.InternalID1)]
  );

  return { report, adminUser };
}

try {
  await c.beginTransaction();
  console.log(REMOVE ? "Removing demo rows..." : "Clearing old demo rows (if any)...");
  await removeDemo(STATES);
  if (!REMOVE) {
    const [apRoles] = await c.query("SELECT RoleName, Status FROM roles WHERE TenantState = 'AP'");
    const [apPerms] = await c.query("SELECT Permissions, GroupOrUserName FROM permissions WHERE TenantState = 'AP'");
    const [[m]] = await c.query("SELECT IFNULL((SELECT MAX(SlNo) FROM department),0) dept, IFNULL((SELECT MAX(id) FROM mls_point),0) mls");
    const ids = { dept: Number(m.dept), mls: Number(m.mls) };
    for (const s of STATES) {
      const { report, adminUser } = await seedState(s, apRoles, apPerms, ids);
      console.log(`\n${s.code}: admin login ${adminUser} / ${adminUser}`);
      for (const [k, v] of Object.entries(report)) if (v) console.log(`  added ${String(v).padStart(4)}  ${k}`);
    }
  }
  await c.commit();
  console.log("\nDone.");
} catch (e) {
  await c.rollback();
  console.error("Failed, nothing was changed:", e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
