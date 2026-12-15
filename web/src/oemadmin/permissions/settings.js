import React, { useState, useEffect, useRef, useCallback } from "react";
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
import { notify } from "./../../common/notify.js";
import Gears from "./../../images/gears.gif";

import { titleCase, forbiddenRoles } from "./../../common/functions.js";

// Scoped styles so the page matches the Roles & Permissions screen
const pageStyles = `
  .prm-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .prm-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .prm-card .card-footer { background: #fff; border-top: 1px solid #e9ecef; padding: 12px 24px; }
  .prm-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .prm-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .prm-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .prm-date { font-size: 13px; color: #6b7280; }
  .prm-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-top: 12px; }
  .prm-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 12px;
    font-size: 12px; font-weight: 600; background: #eef2ff; color: #3b4cca; }
  .prm-table { border-color: #d6e0f5; }
  .prm-table thead th { background: #192f59; color: #fff; font-weight: 600; font-size: 13px; white-space: nowrap;
    vertical-align: middle; border-color: #2a4378; }
  .prm-table tbody td { vertical-align: middle; font-size: 13px; border-color: #e1e8f7; }
  .prm-table tbody td:nth-child(2) { font-weight: 600; color: #192f59; }
  .prm-table tbody tr:nth-child(even) td { background: #f5f8fe; }
  .prm-table tbody tr:hover td { background: #e3ecfb; }
  .pagination .page-item.active .page-link { background-color: #192f59; border-color: #192f59; color: #fff; }
  .pagination .page-link { color: #192f59; }
  .prm-delete { color: #b42318; background: none; border: none; padding: 4px 8px; border-radius: 6px; cursor: pointer; }
  .prm-delete:hover { background: #fef3f2; }
  .prm-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .prm-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
  .prm-muted { font-size: 13px; color: #6b7280; }
`;

function OEMSettings() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  let current = new Date();
  // Only SuperAdmin can add / delete roles
  const isSuperAdmin = localStorage.getItem("USER_ROLE") === "SuperAdmin";

  const history = useNavigate();
  const [roleTable, setRoleT] = useState([]);

  // ---- Pagination state ----
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [tableLoading, setTableLoading] = useState(false);

  const [role, setRole] = useState("");
  const [errRole, setErrRole] = useState("");

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    const interval = setInterval(() => {
      setDate(format(new Date(), DAY_DATE_FORMAT));
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce the search box -> search term, and go back to page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const inputRLRef = useRef();

  const logError = async (FunctionName, ex) => {
    try {
      await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
        ErrorMessage: ex.message,
        FormName: "OEMSettings",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e2) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  // getAllRoles (paginated)
  const getRolesTable = useCallback(async () => {
    try {
      setTableLoading(true);
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/roleRoutes/getAllRoles`,
        { params: { page, limit, search } },
      );
      const { data, total, totalPages: tp } = response.data;

      // If the current page became empty (e.g. last row deleted), step back one page
      if (data.length === 0 && page > 1) {
        setPage(page - 1);
        return;
      }

      setRoleT(data);
      setTotalRows(total);
      setTotalPages(tp || 1);
    } catch (ex) {
      logError("getRolesTable", ex);
    } finally {
      setTableLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [API_HOST, API_PORT, page, limit, search]);

  // Fetch whenever page / limit / search changes
  useEffect(() => {
    getRolesTable();
  }, [getRolesTable]);

  // ---- Modals ----
  const [modalState, setModalState] = useState("");
  const handleShowDelete = () => setModalState("modal-delete");
  const handleShowGears = () => setModalState("modal-gears");
  const handleCloseGears = () => setModalState("");
  const handleShowFailed = () => setModalState("modal-two");
  const handleClose = () => setModalState("");

  // Add a role: validate -> reserved-name check -> duplicate check -> create
  const addRoles = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) return;

    const roleName = role.trim();

    if (roleName === "") {
      inputRLRef.current.focus();
      setErrRole("Enter The Role Name");
      return;
    }

    // reserved names (SuperAdmin, Admin, ...)
    if (forbiddenRoles.includes(roleName.toLowerCase())) {
      setErrRole(
        `"${titleCase(roleName)}" is a reserved role name and cannot be created`,
      );
      inputRLRef.current.focus();
      return;
    }

    setErrRole("");
    handleShowGears();
    try {
      const check = await axios.get(
        `http://${API_HOST}:${API_PORT}/roleRoutes/checkRole/${encodeURIComponent(titleCase(roleName))}`,
      );
      if (check.data.Res === "Yes") {
        handleCloseGears();
        setErrRole(
          `Role "${titleCase(roleName)}" is already created. Please enter another role name`,
        );
        inputRLRef.current.focus();
        return;
      }

      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/roleRoutes/createRole`,
        { RoleName: titleCase(roleName), Status: "1" },
      );
      handleCloseGears();
      if (response.data.message === "Created") {
        getRolesTable();
        setRole("");
        setErrRole("");
        notify.success(`Role "${titleCase(roleName)}" added successfully`);
      } else {
        notify.error(`Adding role "${titleCase(roleName)}" failed`);
      }
    } catch (ex) {
      handleCloseGears();
      notify.error(`Adding role "${titleCase(roleName)}" failed`);
      logError("addRoles", ex);
    }
  };

  // ---- Delete ----
  const [val1, setVal1] = useState("");
  const [val2, setVal2] = useState("");
  const deleteRoleTable = (slNo, name) => {
    setVal1(slNo);
    setVal2(name);
    handleShowDelete();
  };

  const confirmDelete = async () => {
    if (!isSuperAdmin) return;
    try {
      handleShowGears();
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/roleRoutes/deleteRole`,
        { RoleID: val1, RoleName: val2 },
      );
      const msg = response1.data.message;
      getRolesTable();
      if (msg && msg.toLowerCase().includes("cannot")) {
        showResult("error", `Role "${val2}" cannot be deleted`);
      } else {
        showResult("success", `Role "${val2}" deleted successfully`);
      }
    } catch (e) {
      showResult("error", `Unable to delete role "${val2}"`);
      logError("confirmDelete", e);
    }
  };

  // result message at the top of the page
  const showResult = (type, text) => {
    setModalState("");
    notify(type, text);
  };

  // ---- Pagination helpers ----
  const startRow = totalRows === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(page * limit, totalRows);

  const pageNumbers = () => {
    // show up to 5 page buttons around the current page
    const pages = [];
    let start = Math.max(1, page - 2);
    let end = Math.min(totalPages, start + 4);
    start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  const protectedRoles = ["Manager", "Staff", "Recovery", "Technician"];
  const colCount = isSuperAdmin ? 3 : 2;

  return (
    <div>
      <style>{pageStyles}</style>

      {/* Delete confirmation */}
      <Modal animation={false} show={modalState === "modal-delete"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgInfo} style={{ height: "40px" }} alt="Info Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            Are you sure you want to delete role{" "}
            <b>
              <u>{val2}</u>
            </b>
            ?
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={confirmDelete} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
          <Button variant="light" onClick={handleClose}>
            <i className="fa fa-window-close"></i> Close
          </Button>
        </Modal.Footer>
      </Modal>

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

      {/* Failed */}
      <Modal animation={false} show={modalState === "modal-two"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgError} style={{ height: "40px" }} alt="Error Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">Adding role failed</div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Roles</title>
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
                      <h4 className="mb-0 font-size-18">Roles</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Profiles</a>
                        </li>
                        <li className="breadcrumb-item active">Roles</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Add role ---------- */}
              {isSuperAdmin && (
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <form autoComplete="off" onSubmit={addRoles}>
                      <div className="card prm-card">
                        <div className="card-header">
                          <div>
                            <h5 className="prm-title">Add role</h5>
                            <p className="prm-subtitle">
                              Create a new role. Set what it can do in Profiles &gt; Permissions.
                            </p>
                          </div>
                        </div>
                        <div className="card-body">
                          <label className="prm-label">
                            Role <span className="text-danger">*</span>
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-sitemap"></i>
                            </div>
                            <input
                              ref={inputRLRef}
                              autoFocus
                              value={role || ""}
                              onChange={(e) => {
                                setRole(e.target.value);
                                setErrRole("");
                              }}
                              tabIndex="1"
                              type="text"
                              className="form-control"
                              placeholder="Enter role name"
                            />
                          </div>

                          {errRole && (
                            <div className="prm-error" role="alert">
                              <i className="fas fa-exclamation-circle"></i>
                              {errRole}
                            </div>
                          )}
                        </div>
                        <div className="card-footer">
                          <div className="prm-actions">
                            <button
                              type="submit"
                              tabIndex="2"
                              className="btn btn-primary w-md"
                            >
                              <i className="fas fa-plus me-1"></i>
                              Add role
                            </button>
                            <button
                              type="button"
                              className="btn btn-light"
                              onClick={() => {
                                setRole("");
                                setErrRole("");
                                if (inputRLRef.current)
                                  inputRLRef.current.focus();
                              }}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* ---------- Roles list ---------- */}
              <div className="row">
                <div className="col-xl-8 col-lg-10">
                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">Role(s) details</h5>
                        <p className="prm-subtitle">
                          All roles available in the system.
                        </p>
                      </div>
                      <span className="prm-badge">
                        <i className="fas fa-users"></i>
                        {totalRows} {totalRows === 1 ? "role" : "roles"}
                      </span>
                    </div>
                    <div className="card-body">
                      {/* Page size + search */}
                      <div className="prm-toolbar">
                        <div className="d-flex align-items-center">
                          <span className="me-2 prm-muted">Show</span>
                          <select
                            className="form-select form-select-sm"
                            style={{ width: "80px" }}
                            value={limit}
                            onChange={(e) => {
                              setLimit(Number(e.target.value));
                              setPage(1);
                            }}
                          >
                            <option value={5}>5</option>
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                          </select>
                          <span className="ms-2 prm-muted">entries</span>
                        </div>
                        <div className="input-group" style={{ width: "240px" }}>
                          <div className="input-group-text">
                            <i className="fa fa-search"></i>
                          </div>
                          <input
                            type="search"
                            className="form-control form-control-sm"
                            placeholder="Search role..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="table-responsive">
                        <table
                          id="datatable"
                          className="table table-bordered table-hover nowrap w-100 prm-table"
                        >
                          <thead>
                            <tr>
                              <th style={{ width: "80px" }}>Sl No</th>
                              <th>Roles</th>
                              {isSuperAdmin && (
                                <th style={{ width: "80px" }}></th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {tableLoading && roleTable.length === 0 ? (
                              <tr>
                                <td colSpan={colCount} className="text-center">
                                  Loading...
                                </td>
                              </tr>
                            ) : roleTable.length === 0 ? (
                              <tr>
                                <td colSpan={colCount} className="text-center">
                                  No roles found
                                </td>
                              </tr>
                            ) : (
                              roleTable.map((r, index) => (
                                <tr key={r.RoleID || index}>
                                  <td>{(page - 1) * limit + index + 1}</td>
                                  <td>{r.RoleName}</td>
                                  {isSuperAdmin && (
                                    <td className="text-center">
                                      {protectedRoles.includes(
                                        r.RoleName,
                                      ) ? (
                                        ""
                                      ) : (
                                        <button
                                          type="button"
                                          className="prm-delete"
                                          title="Delete role"
                                          onClick={() =>
                                            deleteRoleTable(
                                              r.RoleID,
                                              r.RoleName,
                                            )
                                          }
                                        >
                                          <i className="fa fa-trash"></i>
                                        </button>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Pagination footer */}
                    <div className="card-footer">
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <div className="prm-muted">
                          Showing {startRow} to {endRow} of {totalRows} entries
                        </div>
                        <ul className="pagination pagination-rounded mb-0">
                          <li
                            className={`page-item ${page === 1 ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(1)}
                            >
                              &laquo;
                            </button>
                          </li>
                          <li
                            className={`page-item ${page === 1 ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(page - 1)}
                            >
                              Prev
                            </button>
                          </li>
                          {pageNumbers().map((p) => (
                            <li
                              key={p}
                              className={`page-item ${p === page ? "active" : ""}`}
                            >
                              <button
                                type="button"
                                className="page-link"
                                onClick={() => setPage(p)}
                              >
                                {p}
                              </button>
                            </li>
                          ))}
                          <li
                            className={`page-item ${page >= totalPages ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(page + 1)}
                            >
                              Next
                            </button>
                          </li>
                          <li
                            className={`page-item ${page >= totalPages ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(totalPages)}
                            >
                              &raquo;
                            </button>
                          </li>
                        </ul>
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

export default OEMSettings;