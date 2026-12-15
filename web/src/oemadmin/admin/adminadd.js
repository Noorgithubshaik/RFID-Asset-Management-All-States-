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

import { titleCase } from "./../../common/functions.js";
import { notify } from "../../common/notify.js";

// Scoped styles so the page matches the Roles & Permissions screen
const pageStyles = `
  .prm-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .prm-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .prm-card .card-footer { background: #fff; border-top: 1px solid #e9ecef; padding: 16px 24px; }
  .prm-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .prm-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .prm-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .prm-date { font-size: 13px; color: #6b7280; }
  .prm-muted { font-size: 12px; color: #6b7280; }
  .prm-error { display: flex; align-items: center; gap: 6px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 6px 10px; font-size: 13px; margin-top: 8px; }
  .prm-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 12px;
    font-size: 12px; font-weight: 600; background: #eef2ff; color: #3b4cca; }
  .prm-photo { width: 145px; height: 145px; border-radius: 8px; border: 1px dashed #c4c9d4; background: #f8f9fa;
    display: flex; align-items: center; justify-content: center; overflow: hidden; color: #c4c9d4; font-size: 40px; }
  .prm-photo img { width: 100%; height: 100%; object-fit: cover; }
  .prm-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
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

function OEMAdminAdd() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
  let current = new Date();
  const adminLogID = localStorage.getItem("USER_ADMINID");
  const adminRoleLog = localStorage.getItem("USER_ROLE");

  const history = useNavigate();
  const [roleTable, setRoleT] = useState([]);
  const [stateTable, setState] = useState([]);
  const [cityTable, setCity] = useState([]);

  // form values
  const [file1, setFile1] = useState();
  const [filePath, setFilePath] = useState();
  const [fileOneSelected, setFileOneSelected] = useState(false);
  const [employeeID, setEmployeeID] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobileNo, setMobileNo] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [role, setRole] = useState("");
  const [cityCode, setCityCode] = useState("");
  const [status, setStatus] = useState("");
  const [hubID] = useState("");

  // one error object instead of a dozen separate states
  const [errors, setErrors] = useState({});

  const inputRLRef = useRef();
  const inputEIDRef = useRef();
  const inputFNRef = useRef();
  const inputLNRef = useRef();
  const inputMNRef = useRef();
  const inputEARef = useRef();
  const inputSCRef = useRef();
  const inputCCRef = useRef();
  const inputSTRef = useRef();
  const inputFile1 = useRef(null);

  const handleFileChange1 = (e) => {
    if (e.target.files.length > 0) {
      setFile1(URL.createObjectURL(e.target.files[0]));
      setFilePath({ profileImg: e.target.files[0] });
      setFileOneSelected(true);
    } else {
      setFileOneSelected(false);
    }
  };

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    getStateTable();
    getRolesTable();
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
        FormName: "OEMAdminAdd",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  // getAllRoles (works with both the plain-array and the paginated response)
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

  const getStateTable = async () => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/stateRoutes/getAllState`,
      );
      setState(response.data);
    } catch (ex) {
      logError("getStateTable", ex);
    }
  };

  const getCityTable = async (sCode) => {
    try {
      setCity([]);
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/cityRoutes/getCityByStateCode/${sCode}`,
      );
      setCity(response.data);
    } catch (ex) {
      logError("getCityTable", ex);
    }
  };

  // Load cities as soon as a state is chosen
  const onStateChange = (e) => {
    const value = e.target.value;
    setStateCode(value);
    setCityCode("");
    if (value !== "") getCityTable(value);
    else setCity([]);
  };

  // ---- duplicate checks ----
  const checkEmployeeID = async (e) => {
    setEmployeeID(e.target.value);
    try {
      if (e.target.value !== "") {
        const response = await axios.get(
          `http://${API_HOST}:${API_PORT}/adminRoutes/checkEmployeeID/${e.target.value}`,
        );
        if (response.data.Res === "Yes") {
          notify.warning("Employee ID already Existed !! \nPlease Enter Another Employee ID");
          inputEIDRef.current.focus();
          setEmployeeID("");
        }
      }
    } catch (ex) {
      logError("checkEmployeeID", ex);
    }
  };

  const checkMobileNo = async (e) => {
    setMobileNo(e.target.value);
    try {
      if (e.target.value !== "") {
        const response = await axios.get(
          `http://${API_HOST}:${API_PORT}/adminRoutes/checkMobileNo/${e.target.value}`,
        );
        if (response.data.Res === "Yes") {
          notify.warning("Mobile No already Existed !! \nPlease Enter Another Mobile No");
          inputMNRef.current.focus();
          setMobileNo("");
        }
      }
    } catch (ex) {
      logError("checkMobileNo", ex);
    }
  };

  const checkEmailAddress = async (e) => {
    setEmailAddress(e.target.value);
    try {
      if (e.target.value !== "") {
        const response = await axios.get(
          `http://${API_HOST}:${API_PORT}/adminRoutes/checkEmailAddress/${e.target.value}`,
        );
        if (response.data.Res === "Yes") {
          notify.warning("Email Address already Existed !! \nPlease Enter Another Email Address");
          inputEARef.current.focus();
          setEmailAddress("");
        }
      }
    } catch (ex) {
      logError("checkEmailAddress", ex);
    }
  };

  // ---- validation: stops at the first problem, like before ----
  const addAdmin = (e) => {
    e.preventDefault();
    const pattern = new RegExp(
      /^(("[\w-\s]+")|([\w-]+(?:\.[\w-]+)*)|("[\w-\s]+")([\w-]+(?:\.[\w-]+)*))(@((?:[\w-]+\.)*\w[\w-]{0,66})\.([a-z]{2,6}(?:\.[a-z]{2})?)$)|(@\[?((25[0-5]\.|2[0-4][0-9]\.|1[0-9]{2}\.|[0-9]{1,2}\.))((25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\.){2}(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\]?$)/i,
    );

    const fail = (field, ref, msg) => {
      setErrors({ [field]: msg });
      if (ref.current) ref.current.focus();
    };

    if (role === "" || role === "Select")
      return fail("role", inputRLRef, "Select The User Role");
    if (employeeID === "")
      return fail("employeeID", inputEIDRef, "Enter The User Employee ID");
    if (firstName === "")
      return fail("firstName", inputFNRef, "Please Enter The First Name");
    if (lastName === "")
      return fail("lastName", inputLNRef, "Please Enter The Last Name");
    if (mobileNo === "")
      return fail("mobileNo", inputMNRef, "Please Enter The Mobile No");
    if (mobileNo.length < 10)
      return fail(
        "mobileNo",
        inputMNRef,
        "Mobile No Length should be Minimum 10 Characters",
      );
    if (emailAddress === "")
      return fail("emailAddress", inputEARef, "Please Enter The Email Address");
    if (!pattern.test(emailAddress))
      return fail("emailAddress", inputEARef, "Please Enter valid Email Address");
    if (stateCode === "")
      return fail("stateCode", inputSCRef, "Please Select The State");
    if (cityCode === "")
      return fail("cityCode", inputCCRef, "Please Select The City");
    if (status === "" || status === "Select")
      return fail("status", inputSTRef, "Please Select The Status");

    setErrors({});
    saveAdmin();
  };

  // ---- modals ----
  const [modalState, setModalState] = useState("");
  const handleShowSucess = () => setModalState("modal-one");
  const handleShowGears = () => setModalState("modal-gears");
  const handleCloseGears = () => setModalState("");
  const handleShowFailed = () => setModalState("modal-two");
  const handleClose = () => {
    history("/oemadmin");
    setModalState("");
  };

  const saveAdmin = async () => {
    handleShowGears();
    try {
      let response1;
      if (fileOneSelected === false) {
        response1 = await axios.post(
          `http://${API_HOST}:${API_PORT}/adminRoutes/createAdmin`,
          {
            HubID: hubID,
            UserRole: role,
            MobileNo: mobileNo,
            EmailAddress: emailAddress,
            FirstName: titleCase(firstName),
            LastName: titleCase(lastName),
            EmployeeID: employeeID.toUpperCase(),
            StateCode: stateCode,
            CityCode: cityCode,
            Status: status,
            Added_On: current,
            Added_By: adminLogID,
          },
        );
      } else {
        const formData = new FormData();
        formData.append("HubID", hubID);
        formData.append("UserRole", role);
        formData.append("MobileNo", mobileNo);
        formData.append("EmailAddress", emailAddress);
        formData.append("FirstName", titleCase(firstName));
        formData.append("LastName", titleCase(lastName));
        formData.append("EmployeeID", employeeID.toUpperCase());
        formData.append("StateCode", stateCode);
        formData.append("CityCode", cityCode);
        formData.append("AdminPhoto", filePath.profileImg);
        formData.append("Status", status);
        formData.append("Added_On", current);
        formData.append("Added_By", adminLogID);
        response1 = await axios.post(
          `http://${API_HOST}:${API_PORT}/adminRoutes`,
          formData,
          { headers: { "Content-Type": "multipart/form-data" } },
        );
      }

      handleCloseGears();
      if (response1.data.message === "Created") {
        handleShowSucess();
      } else {
        handleShowFailed();
      }
    } catch (ex) {
      handleCloseGears();
      notify.error("Saving failed. Please try again.");
      logError("saveAdmin", ex);
    }
  };

  const digitsOnly = (event) => {
    if (!/[0-9]/.test(event.key)) event.preventDefault();
  };
  const noDigits = (event) => {
    if (/[0-9]/.test(event.key)) event.preventDefault();
  };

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
                <span className="text-primary">Fleet Management</span>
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
                {firstName} {lastName}
              </u>
            </b>{" "}
            Details Saved Successfully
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
              <u>
                {firstName} {lastName}
              </u>
            </b>{" "}
            Details Saving Failed
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Add Users </title>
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
                      <h4 className="mb-0 font-size-18">Add User</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Profiles</a>
                        </li>
                        <li className="breadcrumb-item active">Users [Add]</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <form onSubmit={addAdmin} autoComplete="off">
                <div className="row">
                  {/* ---------- Left: account details ---------- */}
                  <div className="col-xl-6">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title">User details</h5>
                          <p className="prm-subtitle">
                            Role, employee ID and contact information.
                          </p>
                        </div>
                        <span className="prm-badge">
                          <i className="fas fa-plus"></i>New user
                        </span>
                      </div>
                      <div className="card-body">
                        <div className="mb-3">
                          <label className="prm-label">
                            Role <Req />
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-sitemap"></i>
                            </div>
                            <select
                              ref={inputRLRef}
                              tabIndex="1"
                              value={role || ""}
                              onChange={(e) => setRole(e.target.value)}
                              className="form-select form-control"
                            >
                              <option value="Select">Select</option>
                              {/* "Admin" is shown only to SuperAdmin */}
                              {roleTable
                                .filter(
                                  (r) =>
                                    adminRoleLog === "SuperAdmin" ||
                                    r.RoleName !== "Admin",
                                )
                                .map((r, index) => (
                                  <option key={index} value={r.RoleName}>
                                    {r.RoleName}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <FieldError msg={errors.role} />
                        </div>

                        <div className="mb-3">
                          <label className="prm-label">
                            Employee ID <Req />
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-id-card"></i>
                            </div>
                            <input
                              ref={inputEIDRef}
                              value={employeeID || ""}
                              onBlur={checkEmployeeID}
                              onChange={(e) => setEmployeeID(e.target.value)}
                              tabIndex="2"
                              type="text"
                              className="form-control upperCase"
                              placeholder="Enter employee ID"
                            />
                          </div>
                          <FieldError msg={errors.employeeID} />
                        </div>

                        <div className="row">
                          <div className="col-md-6 mb-3">
                            <label className="prm-label">
                              First name <Req />
                            </label>
                            <div className="input-group">
                              <div className="input-group-text">
                                <i className="fa fa-user"></i>
                              </div>
                              <input
                                ref={inputFNRef}
                                onKeyPress={noDigits}
                                value={firstName || ""}
                                onChange={(e) => setFirstName(e.target.value)}
                                tabIndex="3"
                                type="text"
                                className="form-control titleCase"
                                placeholder="First name"
                              />
                            </div>
                            <FieldError msg={errors.firstName} />
                          </div>
                          <div className="col-md-6 mb-3">
                            <label className="prm-label">
                              Last name <Req />
                            </label>
                            <div className="input-group">
                              <div className="input-group-text">
                                <i className="fa fa-user"></i>
                              </div>
                              <input
                                ref={inputLNRef}
                                onKeyPress={noDigits}
                                value={lastName || ""}
                                onChange={(e) => setLastName(e.target.value)}
                                tabIndex="4"
                                type="text"
                                className="form-control titleCase"
                                placeholder="Last name"
                              />
                            </div>
                            <FieldError msg={errors.lastName} />
                          </div>
                        </div>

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
                              onKeyPress={digitsOnly}
                              maxLength="10"
                              value={mobileNo || ""}
                              onChange={(e) => setMobileNo(e.target.value)}
                              onBlur={checkMobileNo}
                              tabIndex="5"
                              type="text"
                              className="form-control"
                              placeholder="Enter mobile number"
                            />
                          </div>
                          <FieldError msg={errors.mobileNo} />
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
                              value={emailAddress || ""}
                              onChange={(e) => setEmailAddress(e.target.value)}
                              onBlur={checkEmailAddress}
                              tabIndex="6"
                              type="text"
                              className="form-control"
                              placeholder="Enter email address"
                            />
                          </div>
                          <FieldError msg={errors.emailAddress} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ---------- Right: photo, location, status ---------- */}
                  <div className="col-xl-6">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title">Photo &amp; location</h5>
                          <p className="prm-subtitle">
                            Profile photo, location and account status.
                          </p>
                        </div>
                      </div>
                      <div className="card-body">
                        <div className="mb-3">
                          <label className="prm-label">User photo</label>
                          <div className="d-flex align-items-center gap-3 flex-wrap">
                            <a
                              href={file1}
                              target="_blank"
                              rel="noreferrer"
                              className="prm-photo"
                            >
                              {file1 ? (
                                <img id="borderimg1" src={file1} alt="" />
                              ) : (
                                <i className="fa fa-user"></i>
                              )}
                            </a>
                            <div style={{ flex: 1, minWidth: "220px" }}>
                              <div className="input-group">
                                <div className="input-group-text">
                                  <i className="fa fa-image"></i>
                                </div>
                                <input
                                  ref={inputFile1}
                                  onChange={handleFileChange1}
                                  accept="image/jpeg"
                                  type="file"
                                  tabIndex="7"
                                  className="form-control"
                                />
                              </div>
                              <span className="prm-muted">File type: JPG</span>
                            </div>
                          </div>
                        </div>

                        <div className="row">
                          <div className="col-md-6 mb-3">
                            <label className="prm-label">
                              State <Req />
                            </label>
                            <div className="input-group">
                              <div className="input-group-text">
                                <i className="fa fa-map"></i>
                              </div>
                              <select
                                ref={inputSCRef}
                                value={stateCode || ""}
                                onChange={onStateChange}
                                tabIndex="8"
                                className="form-select form-control"
                              >
                                <option value="">Select</option>
                                {stateTable.map((s, index) => (
                                  <option key={index} value={s.StateCode}>
                                    {s.StateName}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <FieldError msg={errors.stateCode} />
                          </div>

                          <div className="col-md-6 mb-3">
                            <label className="prm-label">
                              City <Req />
                            </label>
                            <div className="input-group">
                              <div className="input-group-text">
                                <i className="fa fa-map-pin"></i>
                              </div>
                              <select
                                ref={inputCCRef}
                                tabIndex="9"
                                value={cityCode || ""}
                                onChange={(e) => setCityCode(e.target.value)}
                                className="form-select form-control"
                              >
                                <option value="">Select</option>
                                {cityTable.map((c, index) => (
                                  <option key={index} value={c.CityCode}>
                                    {c.CityName}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <FieldError msg={errors.cityCode} />
                          </div>
                        </div>

                        <div className="mb-1">
                          <label className="prm-label">
                            Status <Req />
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-thumbs-up"></i>
                            </div>
                            <select
                              ref={inputSTRef}
                              tabIndex="10"
                              value={status || ""}
                              onChange={(e) => setStatus(e.target.value)}
                              className="form-select form-control"
                            >
                              <option value="Select">Select</option>
                              <option value="1">Enabled</option>
                              <option value="0">Disabled</option>
                            </select>
                          </div>
                          <FieldError msg={errors.status} />
                        </div>
                      </div>

                      <div className="card-footer">
                        <div className="prm-actions">
                          <button
                            type="submit"
                            tabIndex="11"
                            className="btn btn-primary w-md"
                          >
                            <i className="fas fa-check me-1"></i>
                            Save user
                          </button>
                          <button
                            type="button"
                            className="btn btn-light"
                            onClick={() => history("/oemadmin")}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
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

export default OEMAdminAdd;