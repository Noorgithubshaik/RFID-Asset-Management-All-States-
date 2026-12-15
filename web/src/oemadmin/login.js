import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom/client";
import Helmet from "react-helmet";
import $ from "jquery";
import { format } from "date-fns";
import Popper from "popper.js";
import axios from "axios";
import { Link, useLocation, useNavigate } from "react-router-dom";


import Captcha from "react-numeric-captcha";

import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

import "./../assets/libs/owl.carousel/assets/owl.carousel.min.css";
import "./../assets/libs/owl.carousel/assets/owl.theme.default.min.css";
import "./../assets/css/bootstrap.min.css";
import "./../assets/css/icons.min.css";
import "./../assets/css/app.min.css";
import "./../assets/css/admin-page-theme.css";

import "./../assets/libs/jquery/jquery.min.js";
import "./../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../assets/libs/metismenu/metisMenu.min.js";
import "./../assets/libs/simplebar/simplebar.min.js";
import "./../assets/libs/node-waves/waves.min.js";
import "./../assets/libs/owl.carousel/owl.carousel.min.js";
import "./../assets/js/pages/auth-2-carousel.init.js";

import {
  titleCase,
  increaseErrorID,
  aesKey,
  aesIv,
  aesOptions,
} from "./../common/functions.js";

import CryptoJS from "crypto-js";
import { API_HOST as CONFIG_API_HOST, API_PORT as CONFIG_API_PORT } from "./../common/apiConfig.js";

import {
  loadPermissionsForRole,
  clearStoredPermissions,
  ENTITY_LOGIN_TYPES,
  saveEntitySession,
  clearEntitySession,
  loadEntityPermissions,
  can,
} from "./../common/permissions.js";

import { detectAndStoreLocation } from "./../common/location.js";
import { refreshConsoleMode } from "./../common/consoleSilencer.js";

import ErrorImg from "./../assets/img/error.png";
import Gears from "./../images/gears.gif";
import LogoImg from "./../images/logo-calon.png";
import AuthLayout, { PORTAL } from "./../common/AuthLayout.js";
import StatePicker from "./../common/StatePicker.js";
import IntroSplash, { introAlreadySeen } from "./../common/IntroSplash.js";
import { getSelectedState, useSelectedState } from "./../common/stateConfig.js";
import SuperAdmin from "./../images/superadmin.jpeg";

// Login form only: smaller fields and the captcha on one row, so Log In is
// visible without scrolling (other pages using the card style are not changed)
const compactLoginStyles = `
  .ap-head-compact { margin-bottom: 14px !important; }
  .ap-head-compact h1 { margin-bottom: 2px !important; }
  .ap-login-compact .btn-group.mb-3 { margin-bottom: 12px !important; }
  .ap-login-compact .mb-3, .ap-login-compact .mb-4 { margin-bottom: 10px !important; }
  .ap-login-compact .form-label, .ap-login-compact .col-form-label { margin-bottom: 4px !important; padding-bottom: 0 !important; font-size: 12.5px; }
  .ap-login-compact .input-group .form-control,
  .ap-login-compact .input-group .form-select,
  .ap-login-compact .input-group select { min-height: 40px !important; padding-top: 6px; padding-bottom: 6px; }
  .ap-login-compact .input-group-text { padding-top: 0; padding-bottom: 0; }
  .ap-login-compact .form-text { margin-top: 2px; font-size: 11.5px; line-height: 1.35; }
  .ap-login-compact .form-actions { margin: 0 !important; min-height: 0; }
  .ap-login-compact .mt-3.d-grid { margin-top: 8px !important; }
  .ap-login-compact .btn-primary[type="submit"] { min-height: 44px !important; }
  /* captcha: number, refresh / audio and the input on ONE row */
  .ap-login-compact .rnc { display: flex !important; flex-direction: row !important; align-items: center !important;
    gap: 8px; width: 100% !important; max-width: none; padding: 6px 8px !important; margin: 0 !important; flex-wrap: nowrap !important; }
  .ap-login-compact .rnc-row { display: flex !important; align-items: center; gap: 4px; margin: 0 !important; flex: 0 0 auto; }
  .ap-login-compact .rnc-canvas { height: 38px !important; width: 120px !important; margin: 0 !important; }
  .ap-login-compact .rnc-column { display: flex !important; flex-direction: column; gap: 2px; margin: 0 !important; }
  .ap-login-compact .rnc-button { width: 22px !important; height: 18px !important; padding: 0 !important; margin: 0 !important; }
  .ap-login-compact .rnc-button svg { width: 12px; height: 12px; }
  .ap-login-compact .rnc-input { flex: 1 1 auto !important; width: auto !important; min-width: 0; height: 38px !important;
    margin: 0 !important; padding: 6px 10px !important; border-radius: 4px; background: #fff; }
  .ap-login-compact .rnc-input::-webkit-outer-spin-button,
  .ap-login-compact .rnc-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .ap-login-compact .rnc-input { -moz-appearance: textfield; }
`;

function LoginStep() {
  // Fleetmanagement
  // 9010 front end
  // 5010 back end
  //let API_HOST = "154.209.253.68"; //Main Server
  //let API_HOST = "154.209.253.66"; //Second Server

  useEffect(() => {
    const favicon = document.querySelector("link[rel~='icon']");
    if (favicon) {
      favicon.href = LogoImg;
    } else {
      const link = document.createElement("link");
      link.rel = "icon";
      link.href = LogoImg;
      document.head.appendChild(link);
    }

    // the APSCSCL data sync now runs after an office user signed in (it needs the login token)
    getRolesTable(); // <-- added: load roles from roles table
  }, []);

  // the backend address is set in common/apiConfig.js
  let API_HOST = CONFIG_API_HOST;
  let API_PORT = CONFIG_API_PORT;

  let CLIENT_ID = "V2407001";
  let DATE_FORMAT = "dd-MM-yyyy kk:mm:ss";
  let DATE_BIRTH_FORMAT = "dd-MM-yyyy";
  let DAY_DATE_FORMAT = "EEEE dd-MM-yyyy kk:mm:ss a";

  localStorage.setItem("USER_CLIENTID", CLIENT_ID);

  const history = useNavigate();

  let current = new Date();
  useEffect(() => {
    localStorage.setItem("API_HOST", API_HOST);
    localStorage.setItem("API_PORT", API_PORT);
    // the server address is known now: apply the console on / off setting
    refreshConsoleMode();
    localStorage.setItem("DATE_FORMAT", DATE_FORMAT);
    localStorage.setItem("DATE_BIRTH_FORMAT", DATE_BIRTH_FORMAT);
    localStorage.setItem("DAY_DATE_FORMAT", DAY_DATE_FORMAT);
    localStorage.setItem("FROM_HUB_ID", "H25110001");

    localStorage.setItem("VALID_LOGIN_PATH", "");

    localStorage.setItem("Profile", "1");
    localStorage.setItem("Config", "1");
    localStorage.setItem("Devices", "1");
    localStorage.setItem("Track", "1");
    localStorage.setItem("Fence", "1");
    localStorage.setItem("Agree", "1");
    localStorage.setItem("Hub", "1");
    localStorage.setItem("Ticket", 1);
    localStorage.setItem("Trans", 1);
    localStorage.setItem("Advertisement", 1);
    localStorage.setItem("Chassis", 1);
    localStorage.setItem("Reports", 1);
    localStorage.setItem("Battery", 1);
    localStorage.setItem("Swapping", 1);
  }, []);

  const [passwordShown, setPasswordShown] = useState(false);

  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [adminRole, setAdminRole] = useState("");
  // "office" = SuperAdmin / Users (Credential login switch applies);
  // "entity" = Department / Rice Mill / Godown / MLS Point / FPS (always a form)
  const [loginKind, setLoginKind] = useState("office");
  const [entityType, setEntityType] = useState("");

  const [errUserName, setErrUserName] = useState("");
  const [errPassword, setErrPassword] = useState("");
  const [errAdminRole, setErrAdminRole] = useState("");

  // <-- added: roles coming from the roles table
  const [roleTable, setRoleT] = useState([]);

  const inputUNRef = useRef();
  const inputPSRef = useRef();
  const inputARRef = useRef();

  const togglePassword = (e) => {
    // When the handler is invoked
    // inverse the boolean state of passwordShown
    e.preventDefault();
    setPasswordShown(!passwordShown);
  };

  const getSyncData = async () => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/tcsRiceMillRoutes/syncRMGDdata/KMS-25`,
      );
    } catch (ex) {
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/errorRoutes`,
        {
          ErrorMessage: ex.message,
          FormName: "OEMLoginStep",
          FunctionName: "getSyncData",
          Added_On: current,
        },
      );
      console.log(ex);
    }
  };

  // <-- added: fetch all roles (same as fleet project)
  const getRolesTable = async () => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/roleRoutes/getAllRoles`,
      );
      setRoleT(response.data);
    } catch (ex) {
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/errorRoutes`,
        {
          ErrorMessage: ex.message,
          FormName: "OEMLoginStep",
          FunctionName: "getRolesTable",
          Added_On: current,
        },
      );
      console.log(ex);
    }
  };

  // Credential login on/off is set by the SuperAdmin (Super Admin page) and stored on
  // the server (settings.LoginRequired). SKIP_LOGIN = true means "no username/password".
  // Until the setting is known, and if it cannot be read, the login form is shown
  // (fail closed), so a server problem never opens the site without a password.
  const [loginMode, setLoginMode] = useState("loading"); // "loading" | "open" | "required"
  const SKIP_LOGIN = loginMode === "open";

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`http://${API_HOST}:${API_PORT}/settingsRoutes/getLoginMode`)
      .then((response) => {
        if (cancelled) return;
        setLoginMode(response.data && response.data.LoginRequired === false ? "open" : "required");
      })
      .catch(() => {
        if (!cancelled) setLoginMode("required");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- captcha: on the same form, checked when Log In is clicked ----
  const [captchaOk, setCaptchaOk] = useState(false);
  const [captchaKey, setCaptchaKey] = useState(0); // change = new number
  const [errCaptcha, setErrCaptcha] = useState("");
  const showCaptcha = loginKind === "entity" || loginMode === "required";
  const captchaPassed = () => {
    if (!showCaptcha || captchaOk) return true;
    setErrCaptcha("Enter the number shown in the box");
    return false;
  };
  // every sign in attempt (also a wrong password) shows a new captcha number
  const newCaptcha = () => {
    setCaptchaOk(false);
    setErrCaptcha("");
    setCaptchaKey((k) => k + 1);
  };
  // after a successful sign in: the dashboard / the entity's first page
  const goToFirstPage = () => {
    history(localStorage.getItem("VALID_LOGIN_PATH") || "/oemwelcome");
  };

  const skipLogin = async () => {
    clearStoredPermissions();
    clearEntitySession();
    localStorage.setItem("USER_USERNAME", "SuperAdmin");
    localStorage.setItem("USER_ROLE", "SuperAdmin");
    localStorage.setItem("USER_PHOTOTYPE", "SuperAdmin");
    localStorage.setItem("USER_PHOTO", SuperAdmin);
    localStorage.setItem("AdminRole", "SuperAdmin");
    // Credential login OFF: the server gives a SuperAdmin token only while it is OFF
    try {
      const s = await axios.post(`http://${API_HOST}:${API_PORT}/apiAuthRoutes/openSession`, {});
      localStorage.setItem("AUTH_TOKEN", s.data?.token || "");
    } catch (e) {
      localStorage.setItem("AUTH_TOKEN", ""); // server without the token check yet
    }
    await loadPermissionsForRole("SuperAdmin", API_HOST, API_PORT);
    localStorage.setItem("VALID_LOGIN_PATH", "/oemwelcome");
    // live location: the top bar looks it up after the page opens, so sign-in
    // doesn't wait for it. Clear the flag so this new session tries again.
    sessionStorage.removeItem("LOCATION_TRIED");
    getSyncData();
    history("/oemwelcome");
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    // Prevent page reload

    if (loginKind === "entity") {
      setErrUserName("");
      setErrPassword("");
      setErrAdminRole("");
      if (!entityType) {
        if (inputARRef.current) inputARRef.current.focus();
        setErrAdminRole("Select the type");
      } else if (userName.trim() === "") {
        if (inputUNRef.current) inputUNRef.current.focus();
        setErrUserName("Enter the username");
      } else if (password === "") {
        if (inputPSRef.current) inputPSRef.current.focus();
        setErrPassword("Enter the password");
      } else if (captchaPassed()) {
        clearStoredPermissions();
        clearEntitySession();
        newCaptcha();
        getEntityLogin(entityType);
      }
      return;
    }

    if (loginMode === "loading") return;

    if (SKIP_LOGIN) {
      skipLogin();
      return;
    }

    if (userName === "") {
      inputUNRef.current.focus();
      setErrUserName("Enter The UserName");
    } else if (password === "") {
      inputPSRef.current.focus();
      setErrPassword("Enter The Password");
    } else if (adminRole === "" || adminRole === "Select") {
      inputARRef.current.focus();
      setErrAdminRole("Select The Role");
    } else if (captchaPassed()) {
      setErrUserName("");
      setErrPassword("");
      setErrAdminRole("");
      newCaptcha();
      clearStoredPermissions();
      clearEntitySession();
      if (adminRole.startsWith("entity:")) {
        getEntityLogin(adminRole.slice("entity:".length));
      } else if (adminRole === "SuperAdmin") {
        getSuperAdmin();
      } else {
        getAdmin();
      }
    }
  };

  const getSuperAdmin = async () => {
    try {
      handleShowGears();
      let encryptPass = CryptoJS.AES.encrypt(
        password,
        aesKey,
        aesOptions,
      ).ciphertext.toString();
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/superAdminRoutes/checkSuperAdmin`,
        {
          UserName: userName,
          Password: encryptPass,
        },
      );
      let result = await response.data.Res;
      if (result === "Yes") {
        setErrUserName("");
        setErrPassword("");
        setErrAdminRole("");
        // login token: sent with every API call from now on
        localStorage.setItem("AUTH_TOKEN", response.data.token || "");
        localStorage.setItem("USER_USERNAME", userName);
        localStorage.setItem("USER_ROLE", "SuperAdmin");
        localStorage.setItem("USER_PHOTOTYPE", "SuperAdmin");
        localStorage.setItem("USER_PHOTO", SuperAdmin);
        localStorage.setItem("AdminRole", "SuperAdmin");

        await loadPermissionsForRole("SuperAdmin", API_HOST, API_PORT);
        await detectAndStoreLocation();   // <-- add
        const responseLog = await axios.get(
          `http://${API_HOST}:${API_PORT}/userLogRoutes/getUserLastLogIn/${userName}`,
        );
        if (responseLog.length > 0) {
          localStorage.setItem("LogIn", await responseLog.data.LogInDate);
          localStorage.setItem("LogOut", await responseLog.data.LogOutDate);
        }

        try {
          const response = await axios.get(
            `http://${API_HOST}:${API_PORT}/userLogRoutes/getMaxUserLogID`,
          );
          let current = new Date();
          let tempID1 = increaseErrorID(response.data.UserLogID);
          localStorage.setItem("UserLoginID", tempID1);
          const response1 = await axios.post(
            `http://${API_HOST}:${API_PORT}/userLogRoutes`,
            {
              UserLogID: tempID1,
              UserName: userName,
              LogInDate: current,
              Added_On: current,
            },
          );
        } catch (e) {
          const response1 = await axios.post(
            `http://${API_HOST}:${API_PORT}/errorRoutes`,
            {
              ErrorMessage: e.message,
              FormName: "OEMLoginStep",
              FunctionName: "getSuperAdmin UserLog",
              Added_On: current,
            },
          );
          console.log(e);
        }
        handleCloseGears();
        localStorage.setItem("VALID_LOGIN_PATH", "/oemwelcome");
        getSyncData(); // APSCSCL data sync, in the background (needs the token)
        goToFirstPage();
      } else {
        setErrUserName("");
        setErrPassword("");
        setErrAdminRole("");
        handleCloseGears();
        handleLoginRefused(response.data);
        setPassword("");

        history("/");
      }
    } catch (e) {
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/errorRoutes`,
        {
          ErrorMessage: e.message,
          FormName: "OEMLoginStep",
          FunctionName: "getSuperAdmin",
          Added_On: current,
        },
      );
      console.log(e);
    }
  };

  const getAdmin = async () => {
    try {
      handleShowGears();
      let encryptPass = CryptoJS.AES.encrypt(
        password,
        aesKey,
        aesOptions,
      ).ciphertext.toString();
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/adminRoutes/checkAdmin`,
        {
          UserName: userName,
          Password: encryptPass,
          UserRole: adminRole,
        },
      );
      let result = await response.data.Res;

      if (result === "Yes") {
        // login token first: the next calls already need it
        localStorage.setItem("AUTH_TOKEN", response.data.token || "");
        const responseLogin = await axios.get(
          `http://${API_HOST}:${API_PORT}/adminRoutes/getAdminByUserName/${userName}`,
        );

        // Never allow credentials for one role to authenticate under another role.
        // The selected role must exactly match the role stored for this account.
        const accountRole = String(responseLogin.data?.UserRole || "").trim();
        const selectedRole = String(adminRole || "").trim();

        if (accountRole !== selectedRole) {
          handleCloseGears();
          setErrAdminRole(
            "The selected role does not match this account. Please select the correct role.",
          );
          localStorage.removeItem("USER_ADMINID");
          localStorage.removeItem("USER_USERNAME");
          localStorage.removeItem("USER_ROLE");
          localStorage.removeItem("USER_PHOTOTYPE");
          localStorage.removeItem("AdminRole");
          clearStoredPermissions();
          return;
        }

        setErrUserName("");
        setErrPassword("");
        setErrAdminRole("");

        localStorage.setItem("USER_ADMINID", responseLogin.data.AdminID);
        localStorage.setItem("USER_ROLE", responseLogin.data.UserRole);
        localStorage.setItem("USER_PHOTOTYPE", responseLogin.data.UserRole);
        localStorage.setItem("AdminRole", responseLogin.data.UserRole);
        // fetch what the SuperAdmin ticked for this role (Roles & Permissions page)
        await loadPermissionsForRole(
          responseLogin.data.UserRole || adminRole,
          API_HOST,
          API_PORT,
        );

        localStorage.setItem("USER_USERNAME", responseLogin.data.UserName);
        localStorage.setItem("USER_FIRSTNAME", responseLogin.data.FirstName);
        localStorage.setItem("USER_LASTNAME", responseLogin.data.LastName);
        localStorage.setItem("USER_MOBILENO", responseLogin.data.MobileNo);
        localStorage.setItem(
          "USER_EMAILADDRESS",
          responseLogin.data.EmailAddress,
        );

        localStorage.setItem("USER_STATECODE", responseLogin.data.StateCode);
        localStorage.setItem("USER_CITYCODE", responseLogin.data.CityCode);
        localStorage.setItem("USER_PHOTO", responseLogin.data.AdminPhoto);

        const response1 = await axios.get(
          `http://${API_HOST}:${API_PORT}/stateRoutes/getStateById/${responseLogin.data.StateCode}`,
        );
        localStorage.setItem("USER_STATENAME", response1.data.StateName);
        const response2 = await axios.get(
          `http://${API_HOST}:${API_PORT}/cityRoutes/getCityByCityCode/${responseLogin.data.CityCode}`,
        );
        localStorage.setItem("USER_CITYNAME", response2.data.CityName);
        await detectAndStoreLocation();   // <-- add

        const responseLog = await axios.get(
          `http://${API_HOST}:${API_PORT}/userLogRoutes/getUserLastLogIn/${userName}`,
        );
        try {
          localStorage.setItem("LogIn", await responseLog.data.LogInDate);
          localStorage.setItem("LogOut", await responseLog.data.LogOutDate);
        } catch (e) {}
        try {
          const response = await axios.get(
            `http://${API_HOST}:${API_PORT}/userLogRoutes/getMaxUserLogID`,
          );
          let current = new Date();
          let tempID1 = increaseErrorID(response.data.UserLogID);
          localStorage.setItem("UserLoginID", tempID1);
          const response1 = await axios.post(
            `http://${API_HOST}:${API_PORT}/userLogRoutes`,
            {
              UserLogID: tempID1,
              UserName: userName,
              LogInDate: current,
              Added_On: current,
            },
          );
        } catch (e) {
          setErrUserName(e.message);
          const response1 = await axios.post(
            `http://${API_HOST}:${API_PORT}/errorRoutes`,
            {
              ErrorMessage: e.message,
              FormName: "OEMLoginStep",
              FunctionName: "getManager",
              Added_On: current,
            },
          );
          console.log(e);
        }
        handleCloseGears();
        localStorage.setItem("VALID_LOGIN_PATH", "/oemwelcome");
        getSyncData(); // APSCSCL data sync, in the background (needs the token)
        goToFirstPage();
      } else {
        setErrUserName("");
        setErrPassword("");
        setErrAdminRole("");
        handleCloseGears();
        handleLoginRefused(response.data);
        setPassword("");
        localStorage.removeItem("USER_USERNAME");
        localStorage.removeItem("USER_ROLE");
        clearStoredPermissions();
        history("/");
      }
    } catch (e) {
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/errorRoutes`,
        {
          ErrorMessage: e.message,
          FormName: "OEMLoginStep",
          FunctionName: "getManager",
          Added_On: current,
        },
      );
      console.log(e);
    }
  };

  // Department / Rice Mill / Godown / MLS Point / Fair Price Shop sign in
  // (same API as the Android app). Password = the PCC code unless the user changed it.
  const getEntityLogin = async (userType) => {
    handleShowGears();
    try {
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/entityAuthRoutes/login`,
        { UserName: userName.trim(), Password: password, UserType: userType },
      );
      const data = response.data || {};
      if (!data.success || !data.token || !data.user) {
        throw Object.assign(new Error(data.message || "Sign in failed"), { response });
      }
      localStorage.removeItem("USER_PERMISSIONS");
      saveEntitySession(data.token, data.user);
      // modules SuperAdmin allowed for this type (Permissions > Supply chain - ...)
      await loadEntityPermissions(data.user.EntityType, API_HOST, API_PORT);
      localStorage.setItem("ENTITY_PERM_AT", String(Date.now()));
      sessionStorage.removeItem("LOCATION_TRIED");
      // first page: always the Dashboard
      localStorage.setItem("VALID_LOGIN_PATH", "/oemwelcome");
      handleCloseGears();
      goToFirstPage();
    } catch (e) {
      handleCloseGears();
      clearEntitySession();
      localStorage.removeItem("USER_USERNAME");
      localStorage.removeItem("USER_ROLE");
      setPassword("");
      const d = e.response?.data || {};
      setErrUserName(d.message || "Unable to sign in. Please check the user name and password.");
      if (inputPSRef.current) inputPSRef.current.focus();
    }
  };

  const [modalState, setModalState] = useState(false);
  // wrong password: show the message (a new captcha number is already shown)
  const [loginMsg, setLoginMsg] = useState("");
  const handleLoginRefused = (data) => {
    const d = data || {};
    setLoginMsg(
      d.message ||
        "Invalid user name or password. Please try again, or contact SuperAdmin.",
    );
    setModalState("modal-one");
  };
  const handleShowModalWelcome = () => {
    setLoginMsg("");
    setModalState("modal-one");
  };

  const handleClose = () => {
    setModalState("close");
  };
  const handleShowGears = () => {
    setModalState("modal-gears");
  };
  const handleCloseGears = () => {
    setModalState("close");
  };
  return (
    <div>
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
      <Modal
        className="centerModal"
        animation={false}
        show={modalState === "modal-one"}
      >
        <Modal.Header>
          <Modal.Title>
            <img src={ErrorImg} style={{ height: "40px" }} alt="Error Logo" />{" "}
            Login Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div>
            {loginMsg ? (
              loginMsg
            ) : (
              <>
                Invalid UserName and Password <br />
                Please Try Again <br />
                Contact SuperAdmin
              </>
            )}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose}>
            <i className="fa fa-thumbs-up"></i> Close
          </Button>
        </Modal.Footer>
      </Modal>

      <form autoComplete="off" onSubmit={handleSubmit} className="ap-login-compact">
        {/* Office (SuperAdmin / Users) or Supply chain (Department, Rice Mill, ...) */}
        <div className="ap-seg mb-3" role="tablist" aria-label="Login type">
          {[
            { key: "office", label: "Office", icon: "fa-user-shield" },
            { key: "entity", label: "Supply chain", icon: "fa-building" },
          ].map((k) => (
            <button
              key={k.key}
              type="button"
              role="tab"
              aria-selected={loginKind === k.key}
              className={`ap-seg-btn${loginKind === k.key ? " active" : ""}`}
              onClick={() => {
                setLoginKind(k.key);
                setErrUserName("");
                setErrPassword("");
                setErrAdminRole("");
                setPassword("");
              }}
            >
              <i className={`fa ${k.icon} me-1`}></i> {k.label}
            </button>
          ))}
        </div>

        {loginKind === "entity" ? (
          <>
            <div className="mb-3">
              <label className="form-label">
                <b>Type</b>
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-sitemap"></i>
                </div>
                <select
                  tabIndex="1"
                  ref={inputARRef}
                  value={entityType}
                  onChange={(e) => { setEntityType(e.target.value); setErrAdminRole(""); }}
                  className="form-control"
                >
                  <option value="">Select</option>
                  {ENTITY_LOGIN_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <small className="form-text errorText">{errAdminRole}</small>
            </div>
            <div className="mb-3">
              <label className="form-label">
                <b>Username</b>
              </label>
              <div className="input-group">
                <div className="input-group-text">
                  <i className="fa fa-id-card"></i>
                </div>
                <input
                  type="text"
                  tabIndex="2"
                  ref={inputUNRef}
                  value={userName || ""}
                  onChange={(e) => setUserName(e.target.value)}
                  className="form-control"
                  placeholder="Enter username"
                />
              </div>
            </div>
            <div className="mb-3">
              <label className="form-label">
                <b>Password</b>
              </label>
              <div className="input-group auth-pass-inputgroup">
                <div className="input-group-text">
                  <i className="fa fa-key"></i>
                </div>
                <input
                  tabIndex="3"
                  ref={inputPSRef}
                  type={passwordShown ? "text" : "password"}
                  value={password || ""}
                  onChange={(e) => setPassword(e.target.value)}
                  className="form-control"
                  placeholder="Enter password"
                />
                <button className="btn btn-light" type="button" onClick={togglePassword} tabIndex="-1"
                  title={passwordShown ? "Hide password" : "Show password"}>
                  <i className="mdi mdi-eye-outline" style={{ color: "green" }}></i>
                </button>
              </div>
              <small className="text-muted">
                Your password is your username (unless you changed it). Forgot it? Ask the office to reset it.
              </small>
            </div>
          </>
        ) : loginMode === "loading" ? (
          <div role="status" className="text-center text-muted py-3">
            <i className="fa fa-spinner fa-spin me-2"></i> Checking login settings...
          </div>
        ) : SKIP_LOGIN ? (
          <div role="status" className="ap-quick">
            <span className="ap-quick-icon">
              <i className="fa fa-bolt"></i>
            </span>
            <span className="ap-quick-text">
              <strong>Quick access is on</strong>
              No username or password needed. Log In opens the dashboard as SuperAdmin.
              <small>SuperAdmin can turn this off on the Super Admin page.</small>
            </span>
          </div>
        ) : (
          <>
        <div className="mb-3">
          <label className="form-label">
            <b>Username</b>
          </label>
          <div className="input-group">
            <div className="input-group-text">
              <i className="fa fa fa-user"></i>
            </div>
            <input
              type="text"
              tabIndex="1"
              autoFocus
              ref={inputUNRef}
              value={userName || ""}
              onChange={(e) => setUserName(e.target.value)}
              className="form-control"
              id="username"
              placeholder="Enter username"
            />
          </div>
        </div>

        <div className="mb-3">
          <div className="float-end">
            <a href="auth-recoverpw-2.html" className="text-muted">
              Forgot password?
            </a>
          </div>
          <label className="form-label">
            <b>Password</b>
          </label>
          <div className="input-group auth-pass-inputgroup">
            <div className="input-group-text">
              <i className="fa fa-key"></i>
            </div>
            <input
              tabIndex="2"
              ref={inputPSRef}
              type={passwordShown ? "text" : "password"}
              value={password || ""}
              onChange={(e) => setPassword(e.target.value)}
              id="exampleInputPassword"
              className="form-control"
              placeholder="Enter password"
              aria-label="Password"
              aria-describedby="password-addon"
            />
            <button
              className="btn btn-light "
              type="button"
              id="password-addon"
            >
              <Link onClick={togglePassword} style={{ color: "green" }}>
                <i className="mdi mdi-eye-outline"></i>
              </Link>
            </button>
          </div>
        </div>

        <div className="row mb-4">
          <label className="col-sm-8 col-form-label">
            <b>Role</b>
          </label>
          <div className="input-group">
            <div className="input-group-text">
              <i className="fa fa-sitemap"></i>
            </div>
            <select
              tabIndex="3"
              ref={inputARRef}
              id="ddlRole"
              value={adminRole || ""}
              onChange={(e) => setAdminRole(e.target.value)}
              data-placeholder="Users Role"
              className="form-control"
            >
              <option value="Select">Select</option>
              <option value="SuperAdmin">SuperAdmin</option>
              
              {/* added: roles from roles table (duplicates filtered out) */}
              {roleTable
                .filter(
                  (r) =>
                    r.RoleName !== "SuperAdmin" ,
                )
                .map((role, index) => (
                  <option key={index} value={role.RoleName}>
                    {role.RoleName}
                  </option>
                ))}
            </select>
          </div>
          <small className="form-text errorText">{errAdminRole}</small>
        </div>

          </>
        )}

        {/* captcha on the same form: checked when Log In is clicked */}
        {showCaptcha && (
          <div className="mb-3">
            <label className="form-label">Enter the number</label>
            <div className="input-group">
              <Captcha
                key={captchaKey}
                className="form-control form-control-user"
                placeholder="Type the number shown"
                onChange={(ok) => {
                  setCaptchaOk(ok === true);
                  if (ok === true) setErrCaptcha("");
                }}
              />
            </div>
            <small className="form-text errorText">{errCaptcha}</small>
          </div>
        )}



        <div className="form-actions form-group">
          <small className="form-text errorText">
            {errUserName || errPassword}
          </small>
        </div>

        <div className="mt-3 d-grid">
          <button
            tabIndex="4"
            className="btn btn-primary waves-effect waves-light"
            type="submit"
            disabled={loginKind === "office" && loginMode === "loading"}
          >
            Log In <i className="fa fa-arrow-right ms-2"></i>
          </button>
        </div>
        <div className="ap-secure-note">
          <i className="fa fa-shield-alt"></i> Secure sign-in · your session is limited to {getSelectedState()?.name || "this state"}
        </div>
      </form>
    </div>
  );
}

function OEMLoginForm() {
  // no state saved in this browser yet -> ask for it first (it is then kept until
  // SuperAdmin clears it from the Super Admin page)
  const [hasState, setHasState] = useState(() => !!getSelectedState());
  const state = useSelectedState();
  // intro animation, once per browser session (common/IntroSplash.js)
  const [showIntro, setShowIntro] = useState(() => !introAlreadySeen());
  const intro = showIntro ? <IntroSplash onDone={() => setShowIntro(false)} /> : null;

  if (!hasState) {
    return (
      <AuthLayout>
        {intro}
        <Helmet>
          <title>Select State | {PORTAL.product}</title>
        </Helmet>
        <StatePicker onSaved={() => setHasState(true)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Helmet>
        <title>Sign In | {PORTAL.product} | {state.name}</title>
      </Helmet>
      {intro}
      <style>{compactLoginStyles}</style>
      <div className="ap-card-head ap-head-compact">
        <span className="ap-card-state">
          <img src={state.emblem} alt="" /> {state.name}
        </span>
        <h1>Welcome back</h1>
        <p>Sign in to {PORTAL.product}. Authorised personnel only.</p>
      </div>
      {/* key: a new state gives a fresh form (roles list is per state) */}
      <LoginStep key={state.code} />
    </AuthLayout>
  );
}

export default OEMLoginForm;
