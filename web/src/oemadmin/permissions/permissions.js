import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import Popper from "popper.js";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";
import "./../../assets/libs/apexcharts/apexcharts.min.js";
import "./../../assets/js/pages/dashboard.init.js";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import ImgError from "./../../images/error.png";
import ImgInfo from "./../../images/info.png";
import Gears from "./../../images/gears.gif";

import {
  ACTIONS,
  ACTION_LABELS,
  MAIN_MODULES,
  TAGS_ASSIGN_ROWS,
  REPORT_ROWS,
  MASTER_ROWS,
  ENTITY_PERMISSION_GROUPS,
  isEntityPermissionGroup,
  blankPermissions,
  buildFullPermission,
  decodeFullPermission,
} from "./../../common/permissions.js";

// The permission model (modules, rows, encode/decode) now lives in
// common/permissions.js so the login, sidebar, route guards and this screen
// all use exactly the same definition.

// Small, scoped styles so the page looks consistent with the admin theme
const pageStyles = `
  .prm-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .prm-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .prm-card .card-footer { background: #fff; border-top: 1px solid #e9ecef; padding: 16px 24px; }
  .prm-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .prm-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .prm-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .prm-date { font-size: 13px; color: #6b7280; }
  .prm-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-top: 12px; }
  .prm-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 12px;
    font-size: 12px; font-weight: 600; }
  .prm-badge.edit { background: #fff4e5; color: #b54708; }
  .prm-badge.new { background: #eef2ff; color: #3b4cca; }
  .prm-table { border-color: #d6e0f5; }
  .prm-table thead th { background: #192f59; color: #fff; font-weight: 600; font-size: 13px; white-space: nowrap;
    text-align: center; vertical-align: middle; border-color: #2a4378; }
  .prm-table thead th:first-child { text-align: left; min-width: 240px; }
  .prm-table tbody td { vertical-align: middle; text-align: center; font-size: 13px; border-color: #e1e8f7; }
  .prm-table tbody td:first-child { text-align: left; font-weight: 600; color: #192f59; }
  .prm-table tbody tr:not(.prm-group):nth-child(even) td { background: #f5f8fe; }
  .prm-table tbody tr.prm-group th { background: #dbe6fb; color: #192f59; font-size: 13px; font-weight: 700;
    padding: 10px 12px; border-color: #c5d5f3; }
  .prm-table tbody tr:not(.prm-group):hover td { background: #e3ecfb; }
  .prm-na { color: #cfd8e8; font-size: 14px; }
  /* the table scrolls inside its own box, so the column names can stay on top */
  .prm-scroll { max-height: calc(100vh - 250px); min-height: 260px; overflow: auto; border: 1px solid #d6e0f5; border-radius: 8px; }
  .prm-scroll .prm-table { margin-bottom: 0; border-collapse: separate; border-spacing: 0; }
  .prm-scroll .prm-table thead th { position: sticky; top: 0; z-index: 3; box-shadow: 0 2px 0 #0b2a5b; }
  .prm-scroll .prm-table tbody tr.prm-group th { position: sticky; top: 41px; z-index: 2; }
  .prm-scroll .prm-table td, .prm-scroll .prm-table th { border-width: 0 1px 1px 0; }
  .prm-table input[type="checkbox"] { width: 19px; height: 19px; cursor: pointer; accent-color: #1d4ed8; vertical-align: middle; }
  .prm-table input[type="checkbox"]:disabled { cursor: not-allowed; }
  .prm-table th.prm-all, .prm-table td.prm-all { background: #f0f5ff !important; border-left: 2px solid #c5d5f3; }
  .prm-table thead th.prm-all { background: #123d7e !important; }
  .prm-table tbody tr.prm-on td:first-child { color: #067647; }
  .prm-table tbody tr.prm-on td:first-child::before { content: "\\2713  "; color: #12b76a; font-weight: 700; }
  .prm-step { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%;
    background: #fbbf24; color: #0b2a5b; font-weight: 800; font-size: 13px; margin-right: 8px; flex: 0 0 26px; }
  .prm-who { display: inline-flex; align-items: center; gap: 8px; background: #0b2a5b; color: #fff; border-radius: 8px;
    padding: 6px 12px; font-weight: 600; font-size: 13.5px; }
  .prm-locked { position: relative; }
  .prm-locked .table-responsive { opacity: .45; pointer-events: none; }
  .prm-locked-msg { text-align: center; padding: 10px; margin-bottom: 10px; border-radius: 6px; background: #fffaeb;
    border: 1px solid #fedf89; color: #93370d; font-weight: 600; font-size: 13.5px; }
  /* Save bar: stays at the bottom of the screen while the table scrolls */
  .prm-savebar { position: sticky; bottom: 0; z-index: 20; background: #fff; border: 1px solid #d6e0f5; border-radius: 10px;
    box-shadow: 0 -6px 18px rgba(16,24,40,.10); padding: 12px 18px; margin-top: 12px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .prm-savebar .info { font-size: 13.5px; color: #374151; }
  .prm-savebar .info b { color: #0b2a5b; }
  .prm-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .prm-timeout-grid { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(220px, 1fr); gap: 18px; align-items: end; }
  .prm-timeout-status { display: flex; align-items: flex-start; gap: 8px; border-radius: 6px; padding: 10px 12px; font-size: 13px; margin-top: 14px; }
  .prm-timeout-status.success { color: #067647; background: #ecfdf3; border: 1px solid #abefc6; }
  .prm-timeout-status.error { color: #b42318; background: #fef3f2; border: 1px solid #fecdca; }
  @media (max-width: 767px) { .prm-timeout-grid { grid-template-columns: 1fr; } }
`;

function OEMPermissions() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  let current = new Date();
  const adminRoleLog = localStorage.getItem("USER_ROLE");

  const history = useNavigate();

  // SuperAdmin can view and edit Roles & Permissions. Department (and
  // anyone else) is view-only elsewhere in the app and should never
  // reach this screen at all, even by typing the URL directly — the
  // sidebar link is already hidden for them, this is the backstop.
  useEffect(() => {
    if (adminRoleLog !== "SuperAdmin") {
      history("/oemwelcome");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    getRolesTable();
    const interval = setInterval(() => {
      setDate(format(new Date(), DAY_DATE_FORMAT));
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [roleTable, setRoleT] = useState([]);
  const [role, setRole] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [errRole, setErrRole] = useState("");
  const [update, setUpdate] = useState(false);
  const [permissions, setPermissions] = useState(blankPermissions());
  const [modalState, setModalState] = useState("");
  const [savedName, setSavedName] = useState("");
  const [savedUpdate, setSavedUpdate] = useState(false);

  // Global inactivity timeout settings (kept separate from role permissions).
  const [timeoutMinutes, setTimeoutMinutes] = useState(10);
  const [timeoutEnabled, setTimeoutEnabled] = useState(true);
  const [timeoutLoading, setTimeoutLoading] = useState(false);
  const [timeoutSaving, setTimeoutSaving] = useState(false);
  const [timeoutMessage, setTimeoutMessage] = useState("");
  const [timeoutMessageType, setTimeoutMessageType] = useState("success");
  const [timeoutModalState, setTimeoutModalState] = useState("");
  const [showTimeoutSettings, setShowTimeoutSettings] = useState(false);

  const inputRLRef = useRef();
  const inputNewRoleRef = useRef();

  const logError = async (FunctionName, ex) => {
    try {
      await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
        ErrorMessage: ex.message,
        FormName: "OEMPermissions",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  // Roles that already have a saved permission set.
  // Backend expectation: GET /roleRoutes/getAllRoles -> [{ RoleName: "..." }, ...]
  const getRolesTable = async () => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/roleRoutes/getAllRoles`,
      );
      const list = Array.isArray(response.data)
        ? response.data
        : response.data?.data || [];
      setRoleT(list);
    } catch (ex) {
      logError("getRolesTable", ex);
    }
  };

  // Loads an existing role's saved permission string so it can be edited.
  // Backend reality: GET /permissionsRoutes/getPermissions/:groupOrUserName
  //   -> the PermissionsTable row { GroupOrUserName, Permissions, SlNo }
  //   -> or { message: "NoPermissions" } if nothing saved yet for this role
  const getPermissions = async (e) => {
    const selectedRole = e.target.value;
    setRole(selectedRole);
    setErrRole("");

    if (selectedRole === "Select" || selectedRole === "") {
      setPermissions(blankPermissions());
      setUpdate(false);
      return;
    }

    if (selectedRole === "__new__") {
      setPermissions(blankPermissions());
      setUpdate(false);
      return;
    }

    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/permissionsRoutes/getPermissions/${encodeURIComponent(selectedRole)}`,
      );
      if (response.data && response.data.Permissions) {
        setPermissions(decodeFullPermission(response.data.Permissions));
        setUpdate(true);
      } else {
        setPermissions(blankPermissions());
        setUpdate(false);
      }
    } catch (ex) {
      setPermissions(blankPermissions());
      setUpdate(false);
      logError("getPermissions", ex);
    }
  };

  // Master (Allow) <-> child (Add/Edit/Delete/View) sync.
  // Works for both a top-level module row and a nested Tags Assign row.
  const toggleMaster = (groupKey, moduleKey, checked) => {
    setPermissions((prev) => {
      const next = { ...prev };
      const target = {
        ...(groupKey ? next[groupKey][moduleKey] : next[moduleKey]),
      };
      target.allow = checked ? "1" : "0";
      if (!checked) {
        target.add = "0";
        target.edit = "0";
        target.delete = "0";
        target.view = "0";
        target.status = "0";
      }
      if (groupKey) {
        next[groupKey] = { ...next[groupKey], [moduleKey]: target };
      } else {
        next[moduleKey] = target;
      }
      return next;
    });
  };

  const toggleChild = (groupKey, moduleKey, action, checked) => {
    setPermissions((prev) => {
      const next = { ...prev };
      const row = {
        ...(groupKey ? next[groupKey][moduleKey] : next[moduleKey]),
      };
      row[action] = checked ? "1" : "0";

      if (checked) {
        row.allow = "1";
      } else {
        const anyOtherChecked = ACTIONS.some(
          (a) => a !== "allow" && a !== action && row[a] === "1",
        );
        row.allow = anyOtherChecked ? "1" : "0";
      }

      if (groupKey) {
        next[groupKey] = { ...next[groupKey], [moduleKey]: row };
      } else {
        next[moduleKey] = row;
      }
      return next;
    });
  };

  const handleClose = () => setModalState("");
  const handleShowSuccess = () => setModalState("modal-one");
  const handleShowFailed = () => setModalState("modal-two");
  const handleShowGears = () => setModalState("modal-gears");
  const handleCloseGears = () => setModalState("");

  // Saves (or updates) the permission string for the selected/new role.
  // Backend reality: POST /permissionsRoutes
  //   { GroupOrUserName, Permissions } -> { message: "Created" }
  // (PermissionsTable only has SlNo / Permissions / GroupOrUserName columns —
  // there's no Added_By / Added_On on this table, unlike most others here.)
  const resetForm = () => {
    setRole("");
    setNewRoleName("");
    setErrRole("");
    setUpdate(false);
    setPermissions(blankPermissions());
    if (inputRLRef.current) inputRLRef.current.focus();
  };

  const addPermissions = async (e) => {
    e.preventDefault();

    const finalRoleName = role === "__new__" ? newRoleName.trim() : role;

    if (!finalRoleName || finalRoleName === "Select") {
      setErrRole("Select an existing role or enter a new role name");
      if (inputRLRef.current) inputRLRef.current.focus();
      return;
    }

    const fullPermission = buildFullPermission(permissions);
    const isAllZeros = fullPermission
      .replace(/[|-]/g, "")
      .split("")
      .every((c) => c === "0");

    if (isAllZeros) {
      setErrRole("Select at least one permission");
      return;
    }

    handleShowGears();
    try {
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/permissionsRoutes`,
        {
          GroupOrUserName: finalRoleName,
          Permissions: fullPermission,
        },
      );

      handleCloseGears();
      if (
        response.data.message === "Created" ||
        response.data.message === "Updated"
      ) {
        setSavedName(finalRoleName); // remember for the success message
        setSavedUpdate(update);
        handleShowSuccess();
        getRolesTable();
        resetForm(); // clear the selections
      } else {
        handleShowFailed();
      }
    } catch (ex) {
      handleCloseGears();
      handleShowFailed();
      logError("addPermissions", ex);
    }
  };

  // Load the global inactivity timeout configured by SuperAdmin.
  const loadSessionTimeout = async () => {
    setTimeoutLoading(true);
    setTimeoutMessage("");
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/sessionTimeoutRoutes/getSessionTimeout`,
      );
      const data = response.data || {};
      const minutes = Number(data.timeoutMinutes);
      setTimeoutMinutes(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440 ? minutes : 10);
      setTimeoutEnabled(data.enabled !== false && data.enabled !== 0);
    } catch (ex) {
      logError("loadSessionTimeout", ex);
      setTimeoutMessage("Unable to load the saved inactivity settings. You can retry or save a new setting.");
      setTimeoutMessageType("error");
      setTimeoutModalState("failed");
    } finally {
      setTimeoutLoading(false);
    }
  };

  useEffect(() => {
    if (adminRoleLog === "SuperAdmin") loadSessionTimeout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveSessionTimeout = async (minutes = timeoutMinutes, enabled = timeoutEnabled) => {
    setTimeoutSaving(true);
    setTimeoutMessage("");
    try {
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/sessionTimeoutRoutes/saveSessionTimeout`,
        { timeoutMinutes: Number(minutes), enabled: Boolean(enabled) },
      );
      const savedMinutes = Number(response.data?.timeoutMinutes ?? minutes);
      const savedEnabled = response.data?.enabled !== false && response.data?.enabled !== 0;
      const settings = { timeoutMinutes: savedMinutes, enabled: savedEnabled };
      localStorage.setItem("RM_AUTO_LOGOUT_SETTINGS", JSON.stringify(settings));
      setTimeoutMinutes(savedMinutes);
      setTimeoutEnabled(savedEnabled);
      window.dispatchEvent(new Event("rm-auto-logout-settings-updated"));
      setTimeoutMessage(`Auto logout settings saved. Inactive users will be logged out after ${savedMinutes} minute(s). SuperAdmin is excluded.`);
      setTimeoutMessageType("success");
      setTimeoutModalState("success");
    } catch (ex) {
      logError("saveSessionTimeout", ex);
      setTimeoutMessage(ex.response?.data?.message || "Unable to save inactivity settings. Please check the backend API and try again.");
      setTimeoutMessageType("error");
      setTimeoutModalState("failed");
    } finally {
      setTimeoutSaving(false);
    }
  };

  const resetSessionTimeout = () => {
    // Reset means restore and persist the default: enabled, 10 minutes.
    saveSessionTimeout(10, true);
  };

  // ---- small render helpers ------------------------------------------

  const Toggle = ({ id, checked, onChange, disabled }) => (
    <label className="switch">
      <input
        id={id}
        type="checkbox"
        className="primary"
        checked={checked === "1"}
        onChange={onChange}
        disabled={disabled}
      />
      <span className="slider rounded"></span>
    </label>
  );

  const NotApplicable = () => (
    <i className="fa fa-ban prm-na" title="Not applicable"></i>
  );

  // "All" column: switch every permission of one row on or off at once
  const setRowAll = (groupKey, rowKey, cols, checked) => {
    setPermissions((prev) => {
      const next = { ...prev };
      const row = { ...(groupKey ? next[groupKey][rowKey] : next[rowKey]) };
      ACTIONS.forEach((a) => {
        row[a] = checked && cols.includes(a) ? "1" : "0";
      });
      if (groupKey) next[groupKey] = { ...next[groupKey], [rowKey]: row };
      else next[rowKey] = row;
      return next;
    });
  };

  const renderRow = (groupKey, rowKey, label, cols = ACTIONS) => {
    const row = groupKey ? permissions[groupKey][rowKey] : permissions[rowKey];
    const allOn = cols.every((a) => row[a] === "1");
    return (
      <tr key={rowKey} className={row.allow === "1" ? "prm-on" : ""}>
        <td scope="row">{label}</td>
        {ACTIONS.map((action) => {
          if (!cols.includes(action)) {
            return (
              <td scope="row" key={action}>
                <NotApplicable />
              </td>
            );
          }
          if (action === "allow") {
            return (
              <td scope="row" key={action}>
                <Toggle
                  id={`${rowKey}-allow`}
                  checked={row.allow}
                  onChange={(e) =>
                    toggleMaster(groupKey, rowKey, e.target.checked)
                  }
                />
              </td>
            );
          }
          return (
            <td scope="row" key={action}>
              <Toggle
                id={`${rowKey}-${action}`}
                checked={row[action]}
                onChange={(e) =>
                  toggleChild(groupKey, rowKey, action, e.target.checked)
                }
              />
            </td>
          );
        })}
        <td className="prm-all">
          <input
            type="checkbox"
            title={allOn ? "Switch off everything in this row" : "Switch on everything in this row"}
            checked={allOn}
            onChange={(e) => setRowAll(groupKey, rowKey, cols, e.target.checked)}
          />
        </td>
      </tr>
    );
  };

  // name shown for the selected role ("Supply chain - Department" for SC-Department)
  const roleDisplayName = (name) => {
    const g = ENTITY_PERMISSION_GROUPS.find((x) => x.group === name);
    if (g) return `Supply chain - ${g.label}`;
    if (name === "__new__") return newRoleName.trim() || "New role";
    return name;
  };

  // number of rows switched on (for the save bar)
  const rowsOn = (() => {
    let n = 0;
    MAIN_MODULES.forEach((m) => { if (permissions[m.key]?.allow === "1") n++; });
    TAGS_ASSIGN_ROWS.forEach((r) => { if (permissions.TagsAssign?.[r.key]?.allow === "1") n++; });
    REPORT_ROWS.forEach((r) => { if (permissions.Reports?.[r.key]?.allow === "1") n++; });
    MASTER_ROWS.forEach((r) => { if (!r.retired && permissions.Masters?.[r.key]?.allow === "1") n++; });
    return n;
  })();

  const renderGroupHeader = (title) => (
    <tr className="prm-group">
      <th scope="row" colSpan={ACTIONS.length + 2}>
        {title}
      </th>
    </tr>
  );

  if (adminRoleLog !== "SuperAdmin") {
    return null;
  }

  const roleChosen = role !== "" && role !== "Select";

  return (
    <div>
      <style>{pageStyles}</style>

      <Modal
        animation={false}
        className="centerModal"
        show={modalState === "modal-gears"}
      >
        <Modal.Body className="opacityBg">
          <div className="row g-0">
            <div className="col-xl-6">
              <div className="spinner">
                <img src={Gears} style={{ height: "100px" }} alt="Info Logo" />
              </div>
            </div>
            <div className="col-xl-6">
              <h4 className="mb-3">
                <span className="text-primary">RFID Asset Management</span>
              </h4>
              <div>Please Wait Loading....</div>
            </div>
          </div>
        </Modal.Body>
      </Modal>

      <Modal animation={false} show={modalState === "modal-one"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgInfo} style={{ height: "40px" }} alt="Info Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            <b>
              <u>
                {isEntityPermissionGroup(savedName)
                  ? `Supply chain - ${(ENTITY_PERMISSION_GROUPS.find((g) => g.group === savedName) || {}).label}`
                  : savedName}
              </u>
            </b>{" "}
            Permissions {savedUpdate ? "Updated" : "Saved"} Successfully
            <br />
            <small className="text-muted">
              Users of this role get the new permissions the next time they log
              in.
            </small>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal animation={false} show={modalState === "modal-two"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgError} style={{ height: "40px" }} alt="Error Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            <b>
              <u>{role === "__new__" ? newRoleName : role}</u>
            </b>{" "}
            Permissions {update ? "Updating" : "Saving"} Failed
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Auto logout save result modals are separate from permission save modals. */}
      <Modal
        animation={false}
        centered
        show={timeoutModalState === "success"}
        onHide={() => setTimeoutModalState("")}
      >
        <Modal.Header closeButton>
          <Modal.Title>
            <img src={ImgInfo} style={{ height: "40px" }} alt="Success" />{" "}
            Auto Logout Settings
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            <strong>Saved Successfully</strong>
            <p className="mb-0 mt-2">
              {timeoutMessage || `Inactive users will be logged out after ${timeoutMinutes} minute(s).`}
            </p>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setTimeoutModalState("")} autoFocus>
            <i className="fa fa-thumbs-up me-1"></i> OK
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal
        animation={false}
        centered
        show={timeoutModalState === "failed"}
        onHide={() => setTimeoutModalState("")}
      >
        <Modal.Header closeButton>
          <Modal.Title>
            <img src={ImgError} style={{ height: "40px" }} alt="Error" />{" "}
            Auto Logout Settings
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            <strong>Save Failed</strong>
            <p className="mb-0 mt-2">
              {timeoutMessage || "Unable to save inactivity settings. Please try again."}
            </p>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={() => setTimeoutModalState("")} autoFocus>
            <i className="fa fa-thumbs-up me-1"></i> OK
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Roles &amp; Permissions</title>
      </Helmet>

      <div id="layout-wrapper">
        <header id="page-topbar">
          <TopMenu></TopMenu>
        </header>

        <SideMenu></SideMenu>

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              {/* ---------- Page title ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <div>
                      <h4 className="mb-0 font-size-18">Roles &amp; Permissions</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Configurations</a>
                        </li>
                        <li className="breadcrumb-item active">
                          Roles &amp; Permissions
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <form autoComplete="off" onSubmit={addPermissions}>
                {/* ---------- Role ---------- */}
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title d-flex align-items-center">
                            <span className="prm-step">1</span> Choose the role
                          </h5>
                          <p className="prm-subtitle">
                            An office role, or a supply chain type (Department, Rice Mill, ...).
                          </p>
                        </div>
                        {roleChosen && (
                          <span
                            className={`prm-badge ${update ? "edit" : "new"}`}
                          >
                            <i
                              className={`fas ${update ? "fa-pen" : "fa-plus"}`}
                            ></i>
                            {update
                              ? "Editing saved permissions"
                              : "New permission set"}
                          </span>
                        )}
                      </div>
                      <div className="card-body">
                        <div className="row">
                          <div
                            className={
                              role === "__new__"
                                ? "col-md-6 mb-2"
                                : "col-md-12 mb-2"
                            }
                          >
                            <label className="prm-label">
                              Role <span className="text-danger">*</span>
                            </label>
                            <div className="input-group">
                              <div className="input-group-text">
                                <i className="fa fa-sitemap"></i>
                              </div>
                              <select
                                ref={inputRLRef}
                                tabIndex="1"
                                autoFocus
                                value={role || ""}
                                onChange={getPermissions}
                                data-placeholder="Select Role"
                                className="form-select form-control"
                              >
                                <option value="Select">Select role</option>

                                <optgroup label="Office roles">
                                  {roleTable.map((r, index) => (
                                    <option key={index} value={r.RoleName}>
                                      {r.RoleName}
                                    </option>
                                  ))}
                                </optgroup>
                                {/* supply chain logins: one permission set per type */}
                                <optgroup label="Supply chain users">
                                  {ENTITY_PERMISSION_GROUPS.map((g) => (
                                    <option key={g.group} value={g.group}>
                                      Supply chain - {g.label}
                                    </option>
                                  ))}
                                </optgroup>
                              </select>
                            </div>
                            {/* note UNDER the field, so the dropdown keeps its full width */}
                            {isEntityPermissionGroup(role) && (
                              <small className="text-muted d-block mt-1">
                                Every {(ENTITY_PERMISSION_GROUPS.find((g) => g.group === role) || {}).label} login
                                gets these permissions. They always have My Account and Change Password.
                                Users management is never open to them.
                              </small>
                            )}
                          </div>

                          {role === "__new__" && (
                            <div className="col-md-6 mb-2">
                              <label className="prm-label">
                                New role name{" "}
                                <span className="text-danger">*</span>
                              </label>
                              <div className="input-group">
                                <div className="input-group-text">
                                  <i className="fa fa-user-tag"></i>
                                </div>
                                <input
                                  ref={inputNewRoleRef}
                                  type="text"
                                  tabIndex="2"
                                  value={newRoleName}
                                  onChange={(e) =>
                                    setNewRoleName(e.target.value)
                                  }
                                  className="form-control"
                                  placeholder="Enter new role name"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {errRole && (
                          <div className="prm-error" role="alert">
                            <i className="fas fa-exclamation-circle"></i>
                            {errRole}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ---------- Session settings shortcut ---------- */}
                <div className="row mb-3">
                  <div className="col-12 d-flex justify-content-end">
                    {/* auto logout is set on Profiles > Settings (all settings in one place) */}
                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={() => history("/oemappsettings")}
                    >
                      <i className="fas fa-shield-alt me-2" />
                      Auto Logout is in Profiles &gt; Settings
                      <i className="fas fa-arrow-right ms-2" />
                    </button>
                  </div>
                </div>
                {showTimeoutSettings && (
<div className="row mb-3">
                  <div className="col-12">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title">Session &amp; Auto Logout Settings</h5>
                          <p className="prm-subtitle">
                            Automatically log out regular users after a period of inactivity. SuperAdmin is exempt.
                          </p>
                        </div>
                        <span className="prm-badge edit">Global setting</span>
                      </div>
                      <div className="card-body">
                        <div className="prm-timeout-grid">
                          <div>
                            <label className="prm-label" htmlFor="autoLogoutTimeout">Logout after inactivity</label>
                            <select
                              id="autoLogoutTimeout"
                              className="form-select form-control"
                              value={timeoutMinutes}
                              onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
                              disabled={timeoutLoading || timeoutSaving}
                            >
                              <option value={1}>1 minute (testing)</option>
                              <option value={5}>5 minutes</option>
                              <option value={10}>10 minutes</option>
                              <option value={15}>15 minutes</option>
                              <option value={20}>20 minutes</option>
                              <option value={30}>30 minutes</option>
                              <option value={45}>45 minutes</option>
                              <option value={60}>60 minutes</option>
                            </select>
                            <small className="text-muted">The timer resets when the user interacts with the application.</small>
                          </div>
                          <div>
                            <label className="prm-label" htmlFor="autoLogoutEnabled">Automatic logout</label>
                            <div className="form-check form-switch mt-2">
                              <input
                                id="autoLogoutEnabled"
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                checked={timeoutEnabled}
                                onChange={(e) => setTimeoutEnabled(e.target.checked)}
                                disabled={timeoutLoading || timeoutSaving}
                              />
                              <label className="form-check-label" htmlFor="autoLogoutEnabled">
                                {timeoutEnabled ? "Enabled for regular users" : "Disabled for all users"}
                              </label>
                            </div>
                            <small className="text-muted">SuperAdmin will not be automatically logged out by this setting.</small>
                          </div>
                        </div>

                        {timeoutMessage && (
                          <div className={`prm-timeout-status ${timeoutMessageType}`} role="status">
                            <i className={`fas ${timeoutMessageType === "success" ? "fa-check-circle" : "fa-exclamation-circle"} mt-1`} />
                            <span>{timeoutMessage}</span>
                          </div>
                        )}
                      </div>
                      <div className="card-footer">
                        <div className="prm-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => saveSessionTimeout()}
                            disabled={timeoutLoading || timeoutSaving}
                          >
                            <i className={`fas ${timeoutSaving ? "fa-spinner fa-spin" : "fa-save"} me-1`} />
                            {timeoutSaving ? "Saving..." : "Save Auto Logout"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-light"
                            onClick={resetSessionTimeout}
                            disabled={timeoutLoading || timeoutSaving}
                          >
                            <i className="fas fa-undo me-1" /> Reset to 10 Minutes
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={loadSessionTimeout}
                            disabled={timeoutLoading || timeoutSaving}
                          >
                            <i className={`fas ${timeoutLoading ? "fa-spinner fa-spin" : "fa-sync-alt"} me-1`} />
                            {timeoutLoading ? "Loading..." : "Reload Saved Settings"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                
                )}

                {/* ---------- Module permissions ---------- */}
                <div className="row">
                  <div className="col-12">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title d-flex align-items-center">
                            <span className="prm-step">2</span> Tick what this role may do
                          </h5>
                          <p className="prm-subtitle">
                            <b>Allow</b> = the menu and page are shown. The other boxes switch on the buttons on that page.
                            <b> All</b> (last column) = every box in the row. A grey ⦸ means the page has no such button.
                          </p>
                        </div>
                        {roleChosen && (
                          <span className="prm-who">
                            <i className="fas fa-user-shield"></i> {roleDisplayName(role)}
                          </span>
                        )}
                      </div>
                      <div className={`card-body${roleChosen ? "" : " prm-locked"}`}>
                        {!roleChosen && (
                          <div className="prm-locked-msg">
                            <i className="fas fa-arrow-up me-2"></i>
                            First choose a role in step 1 above. Then tick the boxes here.
                          </div>
                        )}
                        <div className="table-responsive prm-scroll">
                          <table
                            id="tabPermissions"
                            className="table table-bordered table-hover dt-responsive nowrap w-100 prm-table"
                          >
                            <thead>
                              <tr>
                                <th scope="col">Form name</th>
                                {ACTIONS.map((a) => (
                                  <th scope="col" key={a}>
                                    {ACTION_LABELS[a]}
                                  </th>
                                ))}
                                <th scope="col" className="prm-all">All</th>
                              </tr>
                            </thead>
                            <tbody>
                              {MAIN_MODULES.map((m) =>
                                renderRow(null, m.key, m.label, m.cols || ACTIONS),
                              )}

                              {renderGroupHeader("Tags Assign")}

                              {TAGS_ASSIGN_ROWS.map((r) =>
                                renderRow("TagsAssign", r.key, r.label, r.cols),
                              )}

                              {renderGroupHeader("Reports")}

                              {REPORT_ROWS.map((r) =>
                                renderRow("Reports", r.key, r.label, r.cols),
                              )}

                              {renderGroupHeader("Masters")}

                              {MASTER_ROWS.filter((r) => !r.retired).map((r) =>
                                renderRow("Masters", r.key, r.label, r.cols),
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ---------- Step 3: save (always visible at the bottom of the screen) ---------- */}
                <div className="prm-savebar">
                  <div className="info d-flex align-items-center">
                    <span className="prm-step">3</span>
                    {roleChosen ? (
                      <span>
                        Save the permissions of <b>{roleDisplayName(role)}</b>
                        {" "}({rowsOn} {rowsOn === 1 ? "page" : "pages"} allowed)
                      </span>
                    ) : (
                      <span>Choose a role first (step 1)</span>
                    )}
                  </div>
                  <div className="prm-actions">
                    <button
                      type="submit"
                      tabIndex="28"
                      className="btn btn-primary w-md"
                      disabled={!roleChosen}
                    >
                      <i className={`fas ${update ? "fa-save" : "fa-check"} me-1`}></i>
                      {update ? "Update permissions" : "Save permissions"}
                    </button>
                    <button type="button" className="btn btn-light" onClick={resetForm}>
                      Clear
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default OEMPermissions;