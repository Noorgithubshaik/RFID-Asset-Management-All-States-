import React, { useState, useEffect } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import Popper from "popper.js";
import axios from "axios";
import { Link } from "react-router-dom";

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
import { can } from "./../../common/permissions.js";
import TopMenu from "./../../includes/oemadmin/topbar.js";

import ImgInfo from "./../../images/info.png";
import { notify } from "../../common/notify.js";

// Scoped styles so the page matches the Roles & Permissions screen
const pageStyles = `
  .prm-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .prm-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .prm-card .card-footer { background: #fff; border-top: 1px solid #e9ecef; padding: 12px 24px; }
  .prm-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .prm-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .prm-date { font-size: 13px; color: #6b7280; }
  .prm-muted { font-size: 13px; color: #6b7280; }
  .prm-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 12px;
    font-size: 12px; font-weight: 600; }
  .prm-badge.on { background: #ecfdf3; color: #067647; }
  .prm-badge.off { background: #fef3f2; color: #b42318; }
  .prm-badge.info { background: #eef2ff; color: #3b4cca; }
  .prm-table { border-color: #d6e0f5; }
  .prm-table thead th { background: #192f59; color: #fff; font-weight: 600; font-size: 13px; white-space: nowrap;
    vertical-align: middle; border-color: #2a4378; }
  .prm-table tbody td { vertical-align: middle; font-size: 13px; border-color: #e1e8f7; }
  .prm-table tbody tr:nth-child(even) td { background: #f5f8fe; }
  .prm-table tbody tr:hover td { background: #e3ecfb; }
  .pagination .page-item.active .page-link { background-color: #192f59; border-color: #192f59; color: #fff; }
  .pagination .page-link { color: #192f59; }
  .prm-avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; border: 1px solid #e9ecef; }
  .prm-icon-btn { background: none; border: none; padding: 4px 8px; border-radius: 6px; cursor: pointer; font-size: 16px; }
  .prm-icon-btn.view { color: #27926b; } .prm-icon-btn.view:hover { background: #ecfdf3; }
  .prm-icon-btn.edit { color: #4458b8; } .prm-icon-btn.edit:hover { background: #eef2ff; }
  .prm-icon-btn.del { color: #b42318; } .prm-icon-btn.del:hover { background: #fef3f2; }
  .prm-toolbar { display: flex; justify-content: flex-end; align-items: center; margin-bottom: 16px; }
`;

function OEMAdmins() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  // what this role was given on the Roles & Permissions screen
  const canAdd = can("Users", "add");
  const canView = can("Users", "view");
  const canEdit = can("Users", "edit");
  const canDelete = can("Users", "delete");
  let current = new Date();

  const [date, setDate] = useState("");
  const [dealerTable, setDealer] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const colCount =
    6 + (canView ? 1 : 0) + (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    pageSize: 10,
  });

  // --- search state ---
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // clock
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    const interval = setInterval(() => {
      setDate(format(new Date(), DAY_DATE_FORMAT));
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // fetch whenever the page changes (also runs on first load)
  useEffect(() => {
    getPartialAdminTable(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // debounce the search input so it doesn't fire a request every keystroke
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // whenever the debounced search changes, reset to page 1 and refetch
  useEffect(() => {
    if (page !== 1) {
      setPage(1);
    } else {
      getPartialAdminTable(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const logError = async (FunctionName, ex) => {
    try {
      await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
        ErrorMessage: ex.message,
        FormName: "OEMAdmins",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  const getPartialAdminTable = async (pageNum = 1) => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/adminRoutes/getAllAdmin`,
        { params: { page: pageNum, limit, search: debouncedSearch } },
      );
      setDealer(response.data.data);
      setPagination(response.data.pagination);
      setLoaded(true);
    } catch (ex) {
      logError("getPartialAdminTable", ex);
    }
  };

  // ---- Delete ----
  const [val1, setVal1] = useState("");
  const [val2, setVal2] = useState("");
  const [val3, setVal3] = useState("");
  const [modalState, setModalState] = useState("");

  const deleteAdminTable = (adminID, filename, userName) => {
    setVal1(adminID);
    setVal2(filename);
    setVal3(userName);
    setModalState("modal-delete");
  };

  const handleClose = async () => {
    try {
      const url =
        val2 && val2 !== "noimageselected.png"
          ? `http://${API_HOST}:${API_PORT}/adminRoutes/deleteAdminPhoto/${val1}/${val2}`
          : `http://${API_HOST}:${API_PORT}/adminRoutes/deleteAdmin/${val1}`;

      const response = await axios.delete(url);
      const msg = response.data.message;
      if (msg && msg.toLowerCase().includes("cannot")) {
        notify.error("Cannot delete. This record is in use.");
      } else {
        notify.success("Deleted successfully");
      }
      getPartialAdminTable(page);
      setModalState("");
    } catch (e) {
      notify.error("Delete failed. Please try again.");
      console.log(e);
    }
  };

  const handleClose1 = () => setModalState("");

  // ---- Pagination helpers ----
  const showingFrom = pagination.totalItems === 0 ? 0 : (page - 1) * limit + 1;
  const showingTo = Math.min(page * limit, pagination.totalItems);

  // show up to 5 page buttons around the current page
  const pageNumbers = () => {
    const pages = [];
    let start = Math.max(1, page - 2);
    let end = Math.min(pagination.totalPages, start + 4);
    start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  return (
    <div>
      <style>{pageStyles}</style>

      <Modal animation={false} show={modalState === "modal-delete"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgInfo} style={{ height: "40px" }} alt="Info Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            Are you sure you want to delete user{" "}
            <b>
              <u>{val3}</u>
            </b>
            ?
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleClose} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
          <Button variant="light" onClick={handleClose1}>
            <i className="fa fa-window-close"></i> Close
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Users [OEM Admin] </title>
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
                      <h4 className="mb-0 font-size-18">Users</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Profiles</a>
                        </li>
                        <li className="breadcrumb-item active">Users</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Users list ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="card prm-card">
                    <div className="card-header">
                      <div>
                        <h5 className="prm-title">Users</h5>
                        <p className="prm-subtitle">
                          All users and the roles they belong to.
                        </p>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <span className="prm-badge info">
                          <i className="fas fa-users"></i>
                          {pagination.totalItems}{" "}
                          {pagination.totalItems === 1 ? "user" : "users"}
                        </span>
                        {canAdd ? (
                          <Link
                            to="/oemaadmin"
                            className="btn btn-primary w-md d-inline-flex align-items-center justify-content-center gap-1"
                          >
                            <i className="fas fa-plus"></i> Add
                          </Link>
                        ) : null}
                      </div>
                    </div>

                    <div className="card-body">
                      <div className="prm-toolbar">
                        <div className="input-group" style={{ width: "320px" }}>
                          <div className="input-group-text">
                            <i className="fa fa-search"></i>
                          </div>
                          <input
                            type="search"
                            className="form-control"
                            placeholder="Search users..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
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
                              <th>User Name</th>
                              <th>Role</th>
                              <th>Photo</th>
                              <th>Name</th>
                              <th>Mobile No</th>
                              <th className="text-center">Status</th>
                              {canView ? <th style={{ width: "50px" }}></th> : null}
                              {canEdit ? <th style={{ width: "50px" }}></th> : null}
                              {canDelete ? <th style={{ width: "50px" }}></th> : null}
                            </tr>
                          </thead>

                          <tbody>
                            {loaded && dealerTable.length === 0 ? (
                              <tr>
                                <td colSpan={colCount} className="text-center">
                                  No records found
                                </td>
                              </tr>
                            ) : (
                              dealerTable.map((dealerst, index) => {
                                const photo = encodeURI(
                                  `http://${API_HOST}:${API_PORT}/admin/${dealerst.AdminPhoto}`,
                                );
                                return (
                                  <tr key={dealerst.UserName ?? index}>
                                    <td>
                                      <b>{dealerst.UserName}</b>
                                    </td>
                                    <td>{dealerst.UserRole}</td>
                                    <td>
                                      <a
                                        target="_blank"
                                        rel="noreferrer"
                                        href={photo}
                                      >
                                        <img
                                          className="prm-avatar"
                                          src={photo}
                                          alt=""
                                        />
                                      </a>
                                    </td>
                                    <td className="capitalize">
                                      {dealerst.FirstName} {dealerst.LastName}
                                    </td>
                                    <td>{dealerst.MobileNo}</td>
                                    <td className="text-center">
                                      {dealerst.Status === "1" ? (
                                        <span className="prm-badge on">
                                          <i className="fa fa-check-circle"></i>
                                          Enabled
                                        </span>
                                      ) : (
                                        <span className="prm-badge off">
                                          <i className="fa fa-times-circle"></i>
                                          Disabled
                                        </span>
                                      )}
                                    </td>
                                    {canView ? (
                                      <td className="text-center">
                                        <Link
                                          to={`/oemvadmin`}
                                          state={{ aid: dealerst.UserName }}
                                          className="prm-icon-btn view"
                                          title="View"
                                        >
                                          <i className="fa fa-list"></i>
                                        </Link>
                                      </td>
                                    ) : null}
                                    {canEdit ? (
                                      <td className="text-center">
                                        <Link
                                          to={`/oemeadmin`}
                                          state={{ aid: dealerst.UserName }}
                                          className="prm-icon-btn edit"
                                          title="Edit"
                                        >
                                          <i className="fa fa-edit"></i>
                                        </Link>
                                      </td>
                                    ) : null}
                                    {canDelete ? (
                                      <td className="text-center">
                                        <button
                                          type="button"
                                          className="prm-icon-btn del"
                                          title="Delete"
                                          onClick={() =>
                                            deleteAdminTable(
                                              dealerst.UserName,
                                              dealerst.AdminPhoto,
                                              dealerst.UserName,
                                            )
                                          }
                                        >
                                          <i className="fa fa-trash"></i>
                                        </button>
                                      </td>
                                    ) : null}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* --- pagination footer --- */}
                    <div className="card-footer">
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <div className="prm-muted">
                          Showing {showingFrom} to {showingTo} of{" "}
                          {pagination.totalItems} entries
                        </div>
                        <ul className="pagination pagination-rounded mb-0">
                          <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(1)}
                            >
                              &laquo;
                            </button>
                          </li>
                          <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => page > 1 && setPage(page - 1)}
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
                            className={`page-item ${page >= pagination.totalPages ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() =>
                                page < pagination.totalPages && setPage(page + 1)
                              }
                            >
                              Next
                            </button>
                          </li>
                          <li
                            className={`page-item ${page >= pagination.totalPages ? "disabled" : ""}`}
                          >
                            <button
                              type="button"
                              className="page-link"
                              onClick={() => setPage(pagination.totalPages)}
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

export default OEMAdmins;