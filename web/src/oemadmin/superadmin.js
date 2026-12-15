import React, { useState, useEffect, useRef } from "react";
import "../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import Popper from "popper.js";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useSelectedState } from "./../common/stateConfig.js";

import CryptoJS from "crypto-js";

import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

import "./../assets/css/bootstrap.min.css";
import "./../assets/css/icons.min.css";
import "./../assets/css/app.min.css";
import "./../assets/libs/jquery/jquery.min.js";
import "./../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../assets/libs/metismenu/metisMenu.min.js";
import "./../assets/libs/simplebar/simplebar.min.js";
import "./../assets/libs/node-waves/waves.min.js";
import "./../assets/libs/apexcharts/apexcharts.min.js";
import "./../assets/js/pages/dashboard.init.js";

import SideMenu from "./../includes/oemadmin/sidemenu";
import TopMenu from "./../includes/oemadmin/topbar.js";

import ImgError from "./../images/error.png";
import ImgInfo from "./../images/info.png";
import Gears from "./../images/gears.gif";

import { aesKey, aesOptions } from "./../common/functions.js";

// Scoped styles so the page matches the Users / Roles & Permissions screens
const pageStyles = `
  .prm-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .prm-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .prm-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .prm-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .prm-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .prm-date { font-size: 13px; color: #6b7280; }
  .prm-muted { font-size: 12px; color: #6b7280; }
  .prm-error { display: flex; align-items: center; gap: 6px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 6px 10px; font-size: 13px; margin-top: 8px; }
  .prm-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 12px;
    font-size: 12px; font-weight: 600; background: #eef2ff; color: #3b4cca; }
  .prm-badge.on { background: #ecfdf3; color: #067647; }
  .prm-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .prm-eye { cursor: pointer; color: #6b7280; }
  .prm-eye:hover { color: #1f2937; }

  .prm-profile { text-align: center; padding: 28px 24px 24px; }
  .prm-avatar-lg { width: 88px; height: 88px; border-radius: 50%; margin: 0 auto 14px; display: flex; align-items: center;
    justify-content: center; font-size: 36px; color: #fff; background: linear-gradient(135deg, #192f59, #3157a4);
    box-shadow: 0 6px 16px rgba(25,47,89,.22); }
  .prm-profile h5 { margin: 0 0 6px; font-size: 18px; font-weight: 700; color: #1f2937; }
  .prm-profile .prm-contact { margin-top: 16px; text-align: left; border-top: 1px solid #e9ecef; padding-top: 14px; }
  .prm-profile .prm-contact div { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #475467;
    padding: 6px 0; word-break: break-all; }
  .prm-profile .prm-contact i { width: 16px; text-align: center; color: #3157a4; }
  .prm-profile .prm-btns { margin-top: 18px; display: grid; gap: 10px; }

  .prm-detail { display: flex; gap: 16px; padding: 14px 0; border-bottom: 1px solid #f0f2f6; }
  .prm-detail:last-child { border-bottom: 0; }
  .prm-detail .k { width: 190px; flex-shrink: 0; font-size: 13px; color: #6b7280; display: flex; align-items: center; gap: 8px; }
  .prm-detail .k i { width: 16px; text-align: center; color: #3157a4; }
  .prm-detail .v { font-size: 14px; font-weight: 600; color: #1f2937; word-break: break-all; }
  .prm-section { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #3157a4;
    margin: 6px 0 2px; }
  @media (max-width: 575px) { .prm-detail { flex-direction: column; gap: 4px; } .prm-detail .k { width: auto; } }
`;

// small reusable error line
const FieldError = ({ msg }) =>
  msg ? (
    <div className="prm-error" role="alert">
      <i className="fas fa-exclamation-circle"></i>
      {msg}
    </div>
  ) : null;

const Req = () => <span className="text-danger">*</span>;

function SuperAdmin() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
  let current = new Date();
  const adminRoleLog =
    localStorage.getItem("USER_ROLE") || localStorage.getItem("AdminRole");

  const history = useNavigate();
  const paramEid = "SuperAdmin";

  // ---- State saved in this browser (common/stateConfig.js) ----
  // Clearing it signs out; the sign-in screen then asks for the state again.
  const selState = useSelectedState();
  const [confirmStateChange, setConfirmStateChange] = useState(false);
  // the logout page clears the state after its last API call (which still needs it)
  const changeState = () => history("/oemlogout", { replace: true, state: { clearState: true } });

  // saved account values (the password is never shown on the page)
  const [userName, setUserName] = useState(paramEid);
  const [savedPassword, setSavedPassword] = useState("");
  const [mobileNo, setMobileNo] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [addedBy, setAddedBy] = useState("");
  const [addedOn, setAddedOn] = useState("");
  const [updatedBy, setUpdatedBy] = useState("");
  const [updatedOn, setUpdatedOn] = useState("");

  // "Edit profile" form
  const [formMobile, setFormMobile] = useState("");
  const [formEmail, setFormEmail] = useState("");

  // "Change password" form
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confPassword, setConfPassword] = useState("");
  const [passwordShown, setPasswordShown] = useState(false);

  const [errors, setErrors] = useState({});

  // ---- Credential login on / off (settings.LoginRequired on the server) ----
  const [loginRequired, setLoginRequired] = useState(null); // null = unknown / not loaded
  const [loginModeError, setLoginModeError] = useState("");
  const [loginModeResult, setLoginModeResult] = useState(null); // { type, text }
  const [loginModeSaving, setLoginModeSaving] = useState(false);
  const [loginConfirmPassword, setLoginConfirmPassword] = useState("");
  const [loginConfirmError, setLoginConfirmError] = useState("");

  // ---- Entity password check on / off (settings.EntityPasswordRequired) ----
  // OFF = Department / Rice Mill / Godown / MLS / FPS users sign in with the user name only
  const [entityPwRequired, setEntityPwRequired] = useState(null); // null = unknown
  const [entityPwError, setEntityPwError] = useState("");
  const [entityPwSaving, setEntityPwSaving] = useState(false);
  const [entityPwResult, setEntityPwResult] = useState(null); // { type, text }
  const entityAdminBody = () => ({
    UserRole: localStorage.getItem("USER_ROLE") || "",
    UserName: localStorage.getItem("USER_USERNAME") || "",
  });

  const loadEntityPwMode = async () => {
    setEntityPwError("");
    try {
      const r = await axios.post(`http://${API_HOST}:${API_PORT}/entityAuthRoutes/admin/getPasswordMode`, entityAdminBody());
      if (typeof r.data?.EntityPasswordRequired !== "boolean") throw new Error("Unexpected response");
      setEntityPwRequired(r.data.EntityPasswordRequired);
    } catch (ex) {
      setEntityPwRequired(null);
      setEntityPwError(
        ex.response?.status === 404
          ? "Entity login API not found on the server (entityAuthRoutes)."
          : "Unable to read the entity password setting.",
      );
    }
  };

  const confirmEntityPwToggle = async () => {
    const next = !entityPwRequired;
    setEntityPwSaving(true);
    try {
      const r = await axios.post(`http://${API_HOST}:${API_PORT}/entityAuthRoutes/admin/setPasswordMode`, {
        ...entityAdminBody(),
        EntityPasswordRequired: next,
      });
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      setEntityPwRequired(Boolean(r.data.EntityPasswordRequired));
      setModalState("");
      setEntityPwResult({
        type: "success",
        text: next
          ? "Password check is ON. Department / Rice Mill / Godown / MLS / FPS users need their password."
          : "Password check is OFF. Supply chain users sign in with their PCC code and any password.",
      });
    } catch (ex) {
      setModalState("");
      setEntityPwResult({ type: "error", text: ex.response?.data?.message || "Unable to change the entity password setting" });
    } finally {
      setEntityPwSaving(false);
    }
  };

  const loadLoginMode = async () => {
    setLoginModeError("");
    try {
      const response = await axios.get(`http://${API_HOST}:${API_PORT}/settingsRoutes/getLoginMode`);
      if (typeof response.data?.LoginRequired !== "boolean") throw new Error("Unexpected response");
      setLoginRequired(response.data.LoginRequired);
    } catch (ex) {
      setLoginRequired(null);
      setLoginModeError(
        ex.response?.status === 404
          ? "Login setting API not found on the server (settingsRoutes/getLoginMode)."
          : "Unable to read the login setting from the server.",
      );
      logError("loadLoginMode", ex);
    }
  };

  // opens the confirm box for the opposite of the current state
  const askToggleLogin = () => {
    if (loginRequired === null) return;
    setLoginConfirmPassword("");
    setLoginConfirmError("");
    setLoginModeResult(null);
    setModalState("modal-login-mode");
  };

  const confirmToggleLogin = async (e) => {
    e.preventDefault();
    const turnOn = !loginRequired;
    // turning credentials ON: make sure the SuperAdmin password is known, so nobody gets locked out
    if (turnOn) {
      if (loginConfirmPassword === "") {
        setLoginConfirmError("Enter the SuperAdmin password to confirm");
        return;
      }
      if (loginConfirmPassword !== savedPassword) {
        setLoginConfirmError("Password is incorrect");
        return;
      }
    }
    setLoginModeSaving(true);
    try {
      const response = await axios.post(`http://${API_HOST}:${API_PORT}/settingsRoutes/updateLoginMode`, {
        LoginRequired: turnOn,
        UserRole: localStorage.getItem("USER_ROLE") || "",
        UserName: localStorage.getItem("USER_USERNAME") || "",
      });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      setLoginRequired(Boolean(response.data?.LoginRequired));
      setModalState("");
      // either way: sign out (records the logout, clears the session) and open the
      // login page, which then shows the form (ON) or quick access (OFF)
      setLoginModeResult({
        type: "success",
        text: turnOn
          ? "Credential login is ON. Signing you out - please sign in with your username, password and role."
          : "Credential login is OFF. Signing you out - the login page will open the dashboard without a password.",
      });
      setTimeout(() => history("/oemlogout", { replace: true }), 1500);
    } catch (ex) {
      setLoginConfirmError(ex.response?.data?.message || "Unable to change the login setting");
      logError("confirmToggleLogin", ex);
    } finally {
      setLoginModeSaving(false);
    }
  };

  const inputMNRef = useRef();
  const inputEARef = useRef();
  const inputCurRef = useRef();
  const inputNewRef = useRef();
  const inputConfRef = useRef();

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    getSuperAdminById();
    loadLoginMode();
    loadEntityPwMode();
    const interval = setInterval(() => {
      setDate(format(new Date(), DAY_DATE_FORMAT));
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logError = async (FunctionName, ex) => {
    try {
      await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
        ErrorMessage: ex.message,
        FormName: "SuperAdmin",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  // dates can be empty on a brand-new account
  const fmt = (v) => {
    if (!v) return "—";
    try {
      return format(new Date(v), DATE_FORMAT);
    } catch (e) {
      return "—";
    }
  };

  // silent = refresh the details without showing the loading popup
  const getSuperAdminById = async (silent = false) => {
    if (!silent) handleShowGears();
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/superAdminRoutes/getSuperAdminByUserName/${paramEid}`,
      );
      const d = response.data;
      setUserName(d.UserName);
      setMobileNo(d.MobileNo);
      setEmailAddress(d.EmailAddress);
      setAddedBy(d.Added_By);
      setAddedOn(d.Added_On);
      setUpdatedBy(d.Updated_By);
      setUpdatedOn(d.Updated_On);

      const encoded = { ciphertext: CryptoJS.enc.Hex.parse(d.Password) };
      setSavedPassword(
        CryptoJS.enc.Utf8.stringify(
          CryptoJS.AES.decrypt(encoded, aesKey, aesOptions),
        ),
      );
      if (!silent) handleCloseGears();
    } catch (ex) {
      if (!silent) handleCloseGears();
      logError("getSuperAdminById", ex);
    }
  };

  // ---- modals ----
  const [modalState, setModalState] = useState("");
  const handleShowSucess = () => setModalState("modal-one");
  const handleShowFailed = () => setModalState("modal-two");
  const handleShowGears = () => setModalState("modal-gears");
  const handleCloseGears = () => setModalState("");
  const handleClose = () => setModalState("");

  const openProfile = () => {
    setFormMobile(mobileNo || "");
    setFormEmail(emailAddress || "");
    setErrors({});
    setModalState("modal-profile");
  };

  const openPassword = () => {
    setCurPassword("");
    setNewPassword("");
    setConfPassword("");
    setPasswordShown(false);
    setErrors({});
    setModalState("modal-password");
  };

  const fail = (field, ref, msg) => {
    setErrors({ [field]: msg });
    if (ref && ref.current) ref.current.focus();
  };

  // one save routine for both forms (the API updates all fields together)
  const saveSuperAdmin = async (password, mobile, email) => {
    handleShowGears();
    try {
      const encryptPass = CryptoJS.AES.encrypt(
        password,
        aesKey,
        aesOptions,
      ).ciphertext.toString();
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/superAdminRoutes/updateSuperAdmin`,
        {
          UserName: userName,
          Password: encryptPass,
          MobileNo: mobile,
          EmailAddress: email,
          Updated_By: adminRoleLog,
          Updated_On: current,
        },
      );
      if (response.data.message === "Updated") {
        await getSuperAdminById(true); // refresh the details shown
        handleShowSucess();
      } else {
        handleShowFailed();
      }
    } catch (ex) {
      handleShowFailed();
      logError("saveSuperAdmin", ex);
    }
  };

  const updateProfile = (e) => {
    e.preventDefault();
    const pattern = new RegExp(
      /^(("[\w-\s]+")|([\w-]+(?:\.[\w-]+)*)|("[\w-\s]+")([\w-]+(?:\.[\w-]+)*))(@((?:[\w-]+\.)*\w[\w-]{0,66})\.([a-z]{2,6}(?:\.[a-z]{2})?)$)|(@\[?((25[0-5]\.|2[0-4][0-9]\.|1[0-9]{2}\.|[0-9]{1,2}\.))((25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\.){2}(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\]?$)/i,
    );
    if (formMobile === "")
      return fail("mobile", inputMNRef, "Please Enter The Mobile No");
    if (formMobile.length < 10)
      return fail(
        "mobile",
        inputMNRef,
        "Mobile No Length should be Minimum 10 Characters",
      );
    if (formEmail === "")
      return fail("email", inputEARef, "Please Enter The Email Address");
    if (!pattern.test(formEmail))
      return fail("email", inputEARef, "Please Enter valid Email Address");

    setErrors({});
    saveSuperAdmin(savedPassword, formMobile, formEmail);
  };

  const updatePassword = (e) => {
    e.preventDefault();
    if (curPassword === "")
      return fail("cur", inputCurRef, "Enter Your Current Password");
    if (curPassword !== savedPassword)
      return fail("cur", inputCurRef, "Current password is incorrect");
    if (newPassword === "")
      return fail("new", inputNewRef, "Enter The New Password");
    if (newPassword === curPassword)
      return fail(
        "new",
        inputNewRef,
        "New password must be different from the current one",
      );
    if (confPassword === "")
      return fail("conf", inputConfRef, "Re-Type The New Password");
    if (newPassword !== confPassword)
      return fail("conf", inputConfRef, "Password Mis-match");

    setErrors({});
    saveSuperAdmin(newPassword, mobileNo, emailAddress);
  };

  const digitsOnly = (event) => {
    if (!/[0-9]/.test(event.key)) event.preventDefault();
  };

  return (
    <div>
      <style>{pageStyles}</style>

      {/* Loading */}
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
                <span className="text-primary">Fleet Management</span>
              </h4>
              <div>Please Wait Loading....</div>
            </div>
          </div>
        </Modal.Body>
      </Modal>

      {/* Edit profile */}
      <Modal
        animation={false}
        show={modalState === "modal-profile"}
        onHide={handleClose}
      >
        <form onSubmit={updateProfile} autoComplete="off">
          <Modal.Header closeButton>
            <Modal.Title>Edit profile</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div className="mb-3">
              <label className="prm-label">
                Mobile number <Req />
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-mobile"></i>
                </div>
                <input
                  ref={inputMNRef}
                  autoFocus
                  onKeyPress={digitsOnly}
                  maxLength="10"
                  value={formMobile}
                  onChange={(e) => setFormMobile(e.target.value)}
                  type="text"
                  className="form-control"
                  placeholder="Enter mobile number"
                />
              </div>
              <FieldError msg={errors.mobile} />
            </div>
            <div className="mb-1">
              <label className="prm-label">
                Email address <Req />
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-at"></i>
                </div>
                <input
                  ref={inputEARef}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  type="text"
                  className="form-control"
                  placeholder="Enter email address"
                />
              </div>
              <FieldError msg={errors.email} />
            </div>
          </Modal.Body>
          <Modal.Footer>
            <button type="submit" className="btn btn-primary w-md">
              <i className="fas fa-save me-1"></i>
              Update
            </button>
            <button type="button" className="btn btn-light" onClick={handleClose}>
              Cancel
            </button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Change password */}
      <Modal
        animation={false}
        show={modalState === "modal-password"}
        onHide={handleClose}
      >
        <form onSubmit={updatePassword} autoComplete="off">
          <Modal.Header closeButton>
            <Modal.Title>Change password</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div className="mb-3">
              <label className="prm-label">
                Current password <Req />
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-key"></i>
                </div>
                <input
                  ref={inputCurRef}
                  autoFocus
                  value={curPassword}
                  onChange={(e) => setCurPassword(e.target.value)}
                  type={passwordShown ? "text" : "password"}
                  className="form-control"
                  placeholder="Enter current password"
                />
                <button
                  type="button"
                  tabIndex="-1"
                  className="input-group-text prm-eye"
                  title={passwordShown ? "Hide passwords" : "Show passwords"}
                  onClick={() => setPasswordShown(!passwordShown)}
                >
                  <i
                    className={`fa ${passwordShown ? "fa-eye-slash" : "fa-eye"}`}
                  ></i>
                </button>
              </div>
              <FieldError msg={errors.cur} />
            </div>
            <div className="mb-3">
              <label className="prm-label">
                New password <Req />
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-key"></i>
                </div>
                <input
                  ref={inputNewRef}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  type={passwordShown ? "text" : "password"}
                  className="form-control"
                  placeholder="Enter new password"
                />
              </div>
              <FieldError msg={errors.new} />
            </div>
            <div className="mb-1">
              <label className="prm-label">
                Confirm new password <Req />
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-key"></i>
                </div>
                <input
                  ref={inputConfRef}
                  value={confPassword}
                  onChange={(e) => setConfPassword(e.target.value)}
                  type={passwordShown ? "text" : "password"}
                  className="form-control"
                  placeholder="Re-enter new password"
                />
              </div>
              <FieldError msg={errors.conf} />
            </div>
          </Modal.Body>
          <Modal.Footer>
            <button type="submit" className="btn btn-primary w-md">
              <i className="fas fa-save me-1"></i>
              Update password
            </button>
            <button type="button" className="btn btn-light" onClick={handleClose}>
              Cancel
            </button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Credential login on / off confirmation */}
      <Modal
        animation={false}
        show={modalState === "modal-login-mode"}
        onHide={() => !loginModeSaving && handleClose()}
      >
        <form onSubmit={confirmToggleLogin} autoComplete="off">
          <Modal.Header closeButton={!loginModeSaving}>
            <Modal.Title>
              {loginRequired ? "Turn OFF credential login?" : "Turn ON credential login?"}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {loginRequired ? (
              <div className="alert alert-warning mb-0">
                <i className="fa fa-exclamation-triangle me-2"></i>
                Anyone who opens the <b>Office</b> tab of the login page will get into the dashboard as{" "}
                <b>SuperAdmin</b>, with full access and no password. Use this only for testing.
                Supply chain logins (Department / Rice Mill / Godown / MLS / FPS) are not affected.
              </div>
            ) : (
              <>
                <p className="mb-3">
                  Office users will have to sign in with a username, password and role. Users and roles
                  are managed in <b>Users</b> and <b>Roles &amp; Permissions</b>.
                </p>
                <label className="prm-label">
                  SuperAdmin password <Req />
                </label>
                <div className="input-group">
                  <div className="input-group-text">
                    <i className="fa fa-key"></i>
                  </div>
                  <input
                    autoFocus
                    type="password"
                    className="form-control"
                    value={loginConfirmPassword}
                    onChange={(e) => {
                      setLoginConfirmPassword(e.target.value);
                      setLoginConfirmError("");
                    }}
                    placeholder="Enter SuperAdmin password"
                  />
                </div>
                <div className="prm-muted mt-1">
                  Confirms you know the password, so you can still sign in after this.
                </div>
              </>
            )}
            <FieldError msg={loginConfirmError} />
          </Modal.Body>
          <Modal.Footer>
            <button
              type="submit"
              className={`btn ${loginRequired ? "btn-danger" : "btn-success"} w-md`}
              disabled={loginModeSaving}
            >
              {loginModeSaving ? "Saving..." : loginRequired ? "Turn OFF" : "Turn ON"}
            </button>
            <button type="button" className="btn btn-light" onClick={handleClose} disabled={loginModeSaving}>
              Cancel
            </button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Entity password check on / off confirmation */}
      <Modal
        animation={false}
        show={modalState === "modal-entity-pw"}
        onHide={() => !entityPwSaving && handleClose()}
      >
        <Modal.Header closeButton={!entityPwSaving}>
          <Modal.Title>
            {entityPwRequired ? "Turn OFF supply chain password check?" : "Turn ON supply chain password check?"}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {entityPwRequired ? (
            <div className="alert alert-warning mb-0">
              <i className="fa fa-exclamation-triangle me-2"></i>
              Department, Rice Mill, Godown, MLS Point and Fair Price Shop users will sign in with only their
              user name (PCC code). <b>Any password</b> will be accepted, on the web and in the app.
              Use this only for testing.
            </div>
          ) : (
            <p className="mb-0">
              Entity users will need their password again. Users who never changed it sign in with their
              user name as the password and must then set a new one.
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <button
            type="button"
            className={`btn ${entityPwRequired ? "btn-danger" : "btn-success"} w-md`}
            onClick={confirmEntityPwToggle}
            disabled={entityPwSaving}
          >
            {entityPwSaving ? "Saving..." : entityPwRequired ? "Turn OFF" : "Turn ON"}
          </button>
          <button type="button" className="btn btn-light" onClick={handleClose} disabled={entityPwSaving}>
            Cancel
          </button>
        </Modal.Footer>
      </Modal>

      {/* Success */}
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
              <u>SuperAdmin</u>
            </b>{" "}
            Updated Successfully
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Failed */}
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
              <u>SuperAdmin</u>
            </b>{" "}
            Updation Failed
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Super Admin </title>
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
                      <h4 className="mb-0 font-size-18">Super Admin</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Profiles</a>
                        </li>
                        <li className="breadcrumb-item active">Super Admin</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row">
                {/* ---------- Profile summary ---------- */}
                <div className="col-xl-4 col-lg-5">
                  <div className="card prm-card">
                    <div className="prm-profile">
                      <div className="prm-avatar-lg">
                        <i className="fa fa-user-shield"></i>
                      </div>
                      <h5>{userName || "SuperAdmin"}</h5>
                      <span className="prm-badge on">
                        <i className="fa fa-check-circle"></i>
                        Super Admin
                      </span>

                      <div className="prm-contact">
                        <div>
                          <i className="fa fa-mobile"></i>
                          {mobileNo || "—"}
                        </div>
                        <div>
                          <i className="fa fa-at"></i>
                          {emailAddress || "—"}
                        </div>
                      </div>

                      <div className="prm-btns">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={openPassword}
                        >
                          <i className="fas fa-key me-1"></i>
                          Change password
                        </button>
                        <button
                          type="button"
                          className="btn btn-light"
                          onClick={openProfile}
                        >
                          <i className="fas fa-pen me-1"></i>
                          Edit profile
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ---------- Account details ---------- */}
                <div className="col-xl-8 col-lg-7">
                  {/* ---------- State saved in this browser ---------- */}
                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">State</h5>
                        <p className="prm-subtitle">
                          Picked on the sign-in screen and saved in this browser. All data and logos are for this state.
                        </p>
                      </div>
                      <span className="prm-badge on">
                        <i className="fa fa-map-marker-alt"></i> {selState.code}
                      </span>
                    </div>
                    <div className="card-body">
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
                        <div className="d-flex align-items-center gap-3">
                          <img src={selState.logo} alt="" style={{ width: 48, height: 48, objectFit: "contain" }} />
                          <div>
                            <div className="fw-semibold">{selState.name}</div>
                            <div className="prm-muted">{selState.dept}</div>
                          </div>
                        </div>
                        {!confirmStateChange ? (
                          <button type="button" className="btn btn-outline-primary" onClick={() => setConfirmStateChange(true)}>
                            <i className="fa fa-exchange-alt me-1"></i> Change state
                          </button>
                        ) : (
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className="prm-muted">You will be signed out and asked for the state again.</span>
                            <button type="button" className="btn btn-primary" onClick={changeState}>Yes, change state</button>
                            <button type="button" className="btn btn-light" onClick={() => setConfirmStateChange(false)}>Cancel</button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ---------- Credential login on / off ---------- */}
                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">Office login</h5>
                        <p className="prm-subtitle">
                          SuperAdmin and office users (Users / Roles). Affects the Office tab on the login page only.
                        </p>
                      </div>
                      {loginRequired !== null && (
                        <span className={`prm-badge ${loginRequired ? "on" : ""}`}>
                          <i className={`fa ${loginRequired ? "fa-lock" : "fa-lock-open"}`}></i>
                          {loginRequired ? "Credentials ON" : "Credentials OFF"}
                        </span>
                      )}
                    </div>
                    <div className="card-body">
                      {loginModeResult && (
                        <div
                          className={`alert ${loginModeResult.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2`}
                          role="status"
                        >
                          <div>{loginModeResult.text}</div>
                          <button type="button" className="btn-close" aria-label="Close" onClick={() => setLoginModeResult(null)}></button>
                        </div>
                      )}

                      {loginRequired === null ? (
                        <div>
                          <div className="text-danger small">{loginModeError || "Loading..."}</div>
                          {loginModeError && (
                            <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={loadLoginMode}>
                              <i className="fa fa-sync me-1"></i> Try again
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
                          <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
                            <input
                              className="form-check-input"
                              type="checkbox"
                              role="switch"
                              id="credentialLoginSwitch"
                              style={{ width: "3em", height: "1.5em", cursor: "pointer" }}
                              checked={loginRequired}
                              onChange={askToggleLogin}
                            />
                            <label className="form-check-label fw-semibold" htmlFor="credentialLoginSwitch" style={{ cursor: "pointer" }}>
                              Credential login {loginRequired ? "ON" : "OFF"}
                            </label>
                          </div>
                          <div className="prm-muted" style={{ maxWidth: 420 }}>
                            {loginRequired
                              ? "Users must sign in with a username, password and role. Each role only sees what Roles & Permissions allows."
                              : "No password needed on the Office tab: it opens the dashboard as SuperAdmin. Supply chain logins are not affected. Turn this on before real use."}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ---------- Supply chain login: password check on / off ---------- */}
                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">Supply chain login</h5>
                        <p className="prm-subtitle">
                          Department, Rice Mill, Godown, MLS Point and FPS (web Supply chain tab and the app).
                        </p>
                      </div>
                      {entityPwRequired !== null && (
                        <span className={`prm-badge ${entityPwRequired ? "on" : ""}`}>
                          <i className={`fa ${entityPwRequired ? "fa-lock" : "fa-lock-open"}`}></i>
                          {entityPwRequired ? "Password ON" : "Password OFF"}
                        </span>
                      )}
                    </div>
                    <div className="card-body">
                      {entityPwResult && (
                        <div
                          className={`alert ${entityPwResult.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2`}
                          role="status"
                        >
                          <div>{entityPwResult.text}</div>
                          <button type="button" className="btn-close" aria-label="Close" onClick={() => setEntityPwResult(null)}></button>
                        </div>
                      )}
                      <div>
                        {entityPwRequired === null ? (
                          <div>
                            <div className="text-danger small">{entityPwError || "Loading..."}</div>
                            {entityPwError && (
                              <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={loadEntityPwMode}>
                                <i className="fa fa-sync me-1"></i> Try again
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
                            <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                id="entityPasswordSwitch"
                                style={{ width: "3em", height: "1.5em", cursor: "pointer" }}
                                checked={entityPwRequired}
                                onChange={() => setModalState("modal-entity-pw")}
                              />
                              <label className="form-check-label fw-semibold" htmlFor="entityPasswordSwitch" style={{ cursor: "pointer" }}>
                                Password check {entityPwRequired ? "ON" : "OFF"}
                              </label>
                            </div>
                            <div className="prm-muted" style={{ maxWidth: 420 }}>
                              {entityPwRequired
                                ? "Department, Rice Mill, Godown, MLS Point and FPS users must enter their password (web and app)."
                                : "Entity users sign in with their user name (PCC code) only - any password is accepted. Testing only."}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">Account details</h5>
                        <p className="prm-subtitle">
                          Your login and contact information.
                        </p>
                      </div>
                    </div>
                    <div className="card-body">
                      <div className="prm-section">Account</div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-user"></i>Username
                        </div>
                        <div className="v">{userName || "—"}</div>
                      </div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-key"></i>Password
                        </div>
                        <div className="v">
                          ••••••••••{" "}
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 ms-2"
                            onClick={openPassword}
                          >
                            Change
                          </button>
                        </div>
                      </div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-mobile"></i>Mobile number
                        </div>
                        <div className="v">{mobileNo || "—"}</div>
                      </div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-at"></i>Email address
                        </div>
                        <div className="v">{emailAddress || "—"}</div>
                      </div>

                      <div className="prm-section mt-3">Activity</div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-calendar-plus"></i>Created
                        </div>
                        <div className="v">
                          {fmt(addedOn)}
                          {addedBy ? (
                            <span className="prm-muted"> &nbsp;by {addedBy}</span>
                          ) : null}
                        </div>
                      </div>
                      <div className="prm-detail">
                        <div className="k">
                          <i className="fa fa-history"></i>Last updated
                        </div>
                        <div className="v">
                          {fmt(updatedOn)}
                          {updatedBy ? (
                            <span className="prm-muted">
                              {" "}
                              &nbsp;by {updatedBy}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default SuperAdmin;