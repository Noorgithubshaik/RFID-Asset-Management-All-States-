import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import axios from "axios";
import CryptoJS from "crypto-js";

import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";

import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { can } from "./../../common/permissions.js";
import { aesKey, aesOptions } from "./../../common/functions.js";
import { tagCountColumn, attachTagCounts, EntityTagsModal } from "./../../common/entityTags.js";
import { notify } from "./../../common/notify.js";

// Departments master: list + add / view / edit / delete
// Backend: /deptRoutes (getPaginatedDepartments, getDepartment,
//          createDepartment, updateDepartment, deleteDepartment)

const escapeHtml = (value) =>
  String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fmtDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
  });
};

const EMPTY_FORM = { SlNo: null, DeptName: "", DeptID: "", DeptCode: "", UserName: "", Password: "", ConfirmPassword: "" };

const ACTION_BTN =
  "display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:16px;font-size:12px;font-weight:600;cursor:pointer;background:#fff;";

function OEMDepartments() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
  const api = `http://${API_HOST}:${API_PORT}/deptRoutes`;

  const canAdd = can("Department", "add");
  const canEdit = can("Department", "edit");
  const canDelete = can("Department", "delete");
  const canView = can("Department", "view");
  const canExport = can("Department", "export");
  const canPrint = can("Department", "print");
  // Enable / Disable (a disabled department cannot sign in)
  const canStatus = can("Department", "status");
  const showActions = canEdit || canDelete || canView || canStatus;

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    const interval = setInterval(() => setDate(format(new Date(), DAY_DATE_FORMAT)), 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // page message { type: "success" | "error", text }, shown at the top of the screen
  const setResult = (r) => {
    if (r && r.text) notify(r.type, r.text);
  };

  // modal: "" | "form" | "view" | "delete"
  const [modal, setModal] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewRow, setViewRow] = useState(null);
  const [deleteRow, setDeleteRow] = useState(null);
  const [statusRow, setStatusRow] = useState(null); // department being enabled / disabled
  const [showPassword, setShowPassword] = useState(false);
  // department whose tags are shown in the Total Tags modal (null = closed)
  const [tagsEntity, setTagsEntity] = useState(null);

  const tableElRef = useRef(null);
  const dataTableRef = useRef(null);
  const reload = () => dataTableRef.current && dataTableRef.current.ajax.reload(null, false);

  // row buttons call these through a ref (the DataTable is created once)
  const actionsRef = useRef({});

  const loadOne = async (slNo) => {
    const response = await axios.get(`${api}/getDepartment/${encodeURIComponent(slNo)}`);
    if (!response.data?.success) throw new Error(response.data?.message || "Department not found");
    return response.data.data;
  };

  actionsRef.current = {
    view: async (slNo) => {
      setResult(null);
      try {
        setViewRow(await loadOne(slNo));
        setModal("view");
      } catch (e) {
        setResult({ type: "error", text: e.response?.data?.message || e.message || "Unable to load department" });
      }
    },
    edit: async (slNo) => {
      setResult(null);
      try {
        const d = await loadOne(slNo);
        setForm({
          SlNo: d.SlNo,
          DeptName: d.DeptName || "",
          DeptID: d.DeptID || "",
          DeptCode: d.DeptCode || "",
          UserName: d.UserName || "",
          Password: "",
          ConfirmPassword: "",
          hadLogin: Boolean(d.UserName),
          usage: d.usage,
        });
        setFormError("");
        setShowPassword(false);
        setModal("form");
      } catch (e) {
        setResult({ type: "error", text: e.response?.data?.message || e.message || "Unable to load department" });
      }
    },
    remove: async (slNo) => {
      setResult(null);
      try {
        setDeleteRow(await loadOne(slNo));
        setModal("delete");
      } catch (e) {
        setResult({ type: "error", text: e.response?.data?.message || e.message || "Unable to load department" });
      }
    },
    status: async (slNo) => {
      setResult(null);
      try {
        setStatusRow(await loadOne(slNo));
        setModal("status");
      } catch (e) {
        setResult({ type: "error", text: e.response?.data?.message || e.message || "Unable to load department" });
      }
    },
  };

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";
    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      responsive: true,
      order: [],
      language: {
        searchPlaceholder: "Name / ID / code / user",
        emptyTable: "No departments yet",
        zeroRecords: "No matching departments",
      },
      ajax: {
        url: `${api}/getPaginatedDepartments`,
        type: "POST",
        contentType: "application/json",
        data: (d) => JSON.stringify(d),
        dataSrc: (json) => json.data || [],
      },
      columns: [
        {
          data: null,
          orderable: false,
          searchable: false,
          render: (data, type, row, meta) => meta.settings._iDisplayStart + meta.row + 1,
        },
        { data: "DeptName", orderable: false, render: (v) => escapeHtml(v || "-") },
        { data: "DeptID", orderable: false, render: (v) => escapeHtml(v || "-") },
        { data: "DeptCode", orderable: false, render: (v) => escapeHtml(v || "-") },
        // tags assigned to the department (tagsdata.DeptID = DeptID and DeptAssignedStatus = '1')
        tagCountColumn({ idField: "DeptID", nameField: "DeptName" }),
        { data: "UserName", orderable: false, render: (v) => escapeHtml(v || "-") },
        { data: "DateAssigned", orderable: false, render: (v) => escapeHtml(fmtDate(v)) },
        {
          data: "status",
          orderable: false,
          searchable: false,
          className: "text-center",
          // no status value yet (column not added on the server) = enabled
          render: (v) =>
            String(v ?? "1") === "0"
              ? '<span class="badge bg-danger">Disabled</span>'
              : '<span class="badge bg-success">Enabled</span>',
        },
        ...(showActions
          ? [
              {
                data: "SlNo",
                orderable: false,
                searchable: false,
                className: "text-center",
                render: (slNo, type, row) => {
                  if (type !== "display") return "";
                  const id = escapeHtml(slNo);
                  return [
                    canView &&
                      `<button type="button" class="dept-act" data-act="view" data-id="${id}" title="View"
                         style="${ACTION_BTN}border:1px solid #1d4ed8;color:#1d4ed8;"><i class="fa fa-eye"></i> View</button>`,
                    canEdit &&
                      `<button type="button" class="dept-act" data-act="edit" data-id="${id}" title="Edit"
                         style="${ACTION_BTN}border:1px solid #15803d;color:#15803d;"><i class="fa fa-edit"></i> Edit</button>`,
                    canDelete &&
                      `<button type="button" class="dept-act" data-act="remove" data-id="${id}" title="Delete"
                         style="${ACTION_BTN}border:1px solid #dc3545;color:#dc3545;"><i class="fa fa-trash"></i> Delete</button>`,
                    canStatus &&
                      (String(row.status ?? "1") === "0"
                        ? `<button type="button" class="dept-act" data-act="status" data-id="${id}" title="Enable"
                             style="${ACTION_BTN}border:1px solid #198754;color:#198754;"><i class="fa fa-check-circle"></i> Enable</button>`
                        : `<button type="button" class="dept-act" data-act="status" data-id="${id}" title="Disable"
                             style="${ACTION_BTN}border:1px solid #b54708;color:#b54708;"><i class="fa fa-ban"></i> Disable</button>`),
                  ]
                    .filter(Boolean)
                    .join(" ");
                },
              },
            ]
          : []),
      ],
    });
    dataTableRef.current = $table;
    const detachTagCounts = attachTagCounts("dept", $table, tableElRef.current, setTagsEntity);

    // delegated, so buttons inside responsive child rows work too
    const onClick = function () {
      const act = $(this).attr("data-act");
      const id = $(this).attr("data-id");
      if (id && actionsRef.current[act]) actionsRef.current[act](id);
    };
    $(document).on("click", ".dept-act", onClick);
    return () => {
      detachTagCounts();
      $(document).off("click", ".dept-act", onClick);
      $table.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAdd = () => {
    setResult(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowPassword(false);
    setModal("form");
  };

  const closeModal = () => {
    if (saving) return;
    setModal("");
  };

  const set = (field) => (e) => {
    setForm({ ...form, [field]: e.target.value });
    setFormError("");
  };

  const encrypt = (plain) => CryptoJS.AES.encrypt(plain, aesKey, aesOptions).ciphertext.toString();

  const saveForm = async (e) => {
    e.preventDefault();
    const isNew = !form.SlNo;
    const name = form.DeptName.trim();
    const deptId = form.DeptID.trim().toUpperCase();
    const code = form.DeptCode.trim();
    const user = form.UserName.trim();

    if (!name) return setFormError("Enter the department name");
    if (!/^[A-Za-z0-9][A-Za-z0-9/_-]{0,19}$/.test(deptId)) {
      return setFormError("Department ID: up to 20 characters, letters, numbers, / _ -");
    }
    if (code && !/^[A-Za-z0-9][A-Za-z0-9/_-]{0,19}$/.test(code)) {
      return setFormError("Department code: up to 20 characters, letters, numbers, / _ -");
    }
    if (user && !/^[A-Za-z0-9._@-]{3,100}$/.test(user)) {
      return setFormError("User name: 3-100 characters, letters, numbers, . _ @ -");
    }
    // a password is needed for a new login; when editing, empty = keep the old one
    const needPassword = user && (isNew || !form.hadLogin);
    if (needPassword && !form.Password) return setFormError("Enter a password for the user name");
    if (form.Password && form.Password.length < 6) return setFormError("Password must be at least 6 characters");
    if (form.Password !== form.ConfirmPassword) return setFormError("Passwords do not match");

    setSaving(true);
    try {
      const body = {
        DeptName: name,
        DeptID: deptId,
        DeptCode: code,
        UserName: user,
        Password: user && form.Password ? encrypt(form.Password) : "",
      };
      const response = isNew
        ? await axios.post(`${api}/createDepartment`, body)
        : await axios.post(`${api}/updateDepartment`, { ...body, SlNo: form.SlNo });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      setModal("");
      setResult({ type: "success", text: response.data?.message || (isNew ? "Department created" : "Department updated") });
      reload();
    } catch (ex) {
      setFormError(ex.response?.data?.message || "Unable to save the department");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteRow) return;
    setSaving(true);
    try {
      const response = await axios.post(`${api}/deleteDepartment`, { SlNo: deleteRow.SlNo });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      setModal("");
      setResult({ type: "success", text: response.data?.message || "Department deleted" });
      reload();
    } catch (ex) {
      setModal("");
      setResult({ type: "error", text: ex.response?.data?.message || "Unable to delete the department" });
    } finally {
      setSaving(false);
    }
  };

  const statusEnabled = (r) => String((r && r.status) ?? "1") !== "0";
  const confirmStatus = async () => {
    if (!statusRow) return;
    const next = statusEnabled(statusRow) ? "0" : "1";
    setSaving(true);
    try {
      const response = await axios.post(`${api}/updateDepartmentStatus`, {
        SlNo: statusRow.SlNo,
        status: next,
        UserRole: localStorage.getItem("USER_ROLE") || "",
        UserName: localStorage.getItem("USER_USERNAME") || "",
      });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      setModal("");
      setResult({
        type: "success",
        text: response.data?.message || `${statusRow.DeptName} ${next === "1" ? "enabled" : "disabled"}`,
      });
      reload();
    } catch (ex) {
      setModal("");
      setResult({
        type: "error",
        text:
          ex.response?.status === 404
            ? "Status API not found on the server (deptRoutes/updateDepartmentStatus)."
            : ex.response?.data?.message || "Unable to change the status",
      });
    } finally {
      setSaving(false);
    }
  };

  const inUse = (u) => u && (u.boxes > 0 || u.tags > 0);
  const deptIdLocked = Boolean(form.SlNo && inUse(form.usage));

  return (
    <div>
      {/* ---------- Add / edit ---------- */}
      <Modal animation={false} show={modal === "form"} onHide={closeModal} centered>
        <form onSubmit={saveForm} autoComplete="off">
          <Modal.Header closeButton={!saving}>
            <Modal.Title style={{ fontSize: 17 }}>
              <i className={`fa ${form.SlNo ? "fa-edit" : "fa-plus-circle"} me-2`} />
              {form.SlNo ? "Edit department" : "Add department"}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div className="mb-3">
              <label className="form-label fw-semibold">
                Department name <span className="text-danger">*</span>
              </label>
              <input className="form-control" maxLength={100} value={form.DeptName} onChange={set("DeptName")} autoFocus
                placeholder="e.g. Head Office Vijayawada" />
            </div>
            <div className="row">
              <div className="col-md-6 mb-3">
                <label className="form-label fw-semibold">
                  Department ID <span className="text-danger">*</span>
                </label>
                <input className="form-control" maxLength={20} value={form.DeptID}
                  onChange={(e) => setForm({ ...form, DeptID: e.target.value.toUpperCase() })}
                  disabled={deptIdLocked} placeholder="e.g. VJ0001" />
                {deptIdLocked && (
                  <small className="text-muted">
                    Used by {form.usage.boxes} tag box(es) and {form.usage.tags} tag(s), so it can't be changed.
                  </small>
                )}
              </div>
              <div className="col-md-6 mb-3">
                <label className="form-label fw-semibold">Department code</label>
                <input className="form-control" maxLength={20} value={form.DeptCode} onChange={set("DeptCode")}
                  placeholder="e.g. 2609001" />
              </div>
            </div>

            <div className="border-top pt-3">
              <div className="fw-semibold mb-1">Login (optional)</div>
              <div className="text-muted small mb-2">
                Leave the user name empty if this department does not sign in.
                {form.SlNo && form.hadLogin ? " Leave the password empty to keep the current one." : ""}
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">User name</label>
                <input className="form-control" maxLength={100} value={form.UserName} onChange={set("UserName")}
                  placeholder="e.g. vjdept" />
              </div>
              {form.UserName.trim() && (
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">
                      Password {(!form.SlNo || !form.hadLogin) && <span className="text-danger">*</span>}
                    </label>
                    <div className="input-group">
                      <input className="form-control" type={showPassword ? "text" : "password"} maxLength={50}
                        value={form.Password} onChange={set("Password")}
                        placeholder={form.SlNo && form.hadLogin ? "unchanged" : "min 6 characters"} />
                      <button type="button" className="btn btn-light" tabIndex={-1}
                        onClick={() => setShowPassword(!showPassword)} title={showPassword ? "Hide" : "Show"}>
                        <i className={`fa ${showPassword ? "fa-eye-slash" : "fa-eye"}`} />
                      </button>
                    </div>
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Confirm password</label>
                    <input className="form-control" type={showPassword ? "text" : "password"} maxLength={50}
                      value={form.ConfirmPassword} onChange={set("ConfirmPassword")} />
                  </div>
                </div>
              )}
            </div>

            {formError && <div className="alert alert-danger py-2 mb-0">{formError}</div>}
          </Modal.Body>
          <Modal.Footer>
            <Button type="submit" disabled={saving}>
              <i className="fa fa-save me-1" /> {saving ? "Saving..." : form.SlNo ? "Update" : "Save"}
            </Button>
            <Button variant="light" onClick={closeModal} disabled={saving}>Cancel</Button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* ---------- View ---------- */}
      <Modal animation={false} show={modal === "view"} onHide={closeModal} centered>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontSize: 17 }}><i className="fa fa-building me-2" />Department details</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {viewRow && (
            <table className="table table-sm table-borderless mb-0">
              <tbody>
                <tr><th style={{ width: 170 }}>Department name</th><td>{viewRow.DeptName || "-"}</td></tr>
                <tr><th>Department ID</th><td>{viewRow.DeptID || "-"}</td></tr>
                <tr><th>Department code</th><td>{viewRow.DeptCode || "-"}</td></tr>
                <tr><th>User name</th><td>{viewRow.UserName || "-"}</td></tr>
                <tr><th>Created</th><td>{fmtDate(viewRow.DateAssigned)}</td></tr>
                <tr>
                  <th>Status</th>
                  <td>
                    {statusEnabled(viewRow)
                      ? <span className="badge bg-success">Enabled</span>
                      : <span className="badge bg-danger">Disabled</span>}
                  </td>
                </tr>
                <tr><th>Tag boxes assigned</th><td>{viewRow.usage ? viewRow.usage.boxes : "-"}</td></tr>
                <tr><th>Tags assigned</th><td>{viewRow.usage ? viewRow.usage.tags : "-"}</td></tr>
              </tbody>
            </table>
          )}
        </Modal.Body>
        <Modal.Footer>
          {viewRow && canEdit && (
            <Button variant="outline-success" onClick={() => actionsRef.current.edit(viewRow.SlNo)}>
              <i className="fa fa-edit me-1" /> Edit
            </Button>
          )}
          <Button variant="light" onClick={closeModal}>Close</Button>
        </Modal.Footer>
      </Modal>

      {/* ---------- Enable / Disable ---------- */}
      <Modal animation={false} show={modal === "status"} onHide={closeModal} centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title style={{ fontSize: 17 }}>
            {statusEnabled(statusRow) ? (
              <><i className="fa fa-ban text-warning me-2" />Disable department</>
            ) : (
              <><i className="fa fa-check-circle text-success me-2" />Enable department</>
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {statusRow && (
            statusEnabled(statusRow) ? (
              <>
                Disable <b>{statusRow.DeptName}</b> ({statusRow.DeptID})?
                <div className="text-muted small mt-2">
                  A disabled department cannot sign in (web and app) and is not offered when assigning tag boxes.
                  Its data stays; you can enable it again at any time.
                </div>
              </>
            ) : (
              <>Enable <b>{statusRow.DeptName}</b> ({statusRow.DeptID}) again?</>
            )
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant={statusEnabled(statusRow) ? "warning" : "success"} onClick={confirmStatus} disabled={saving}>
            {saving ? "Saving..." : statusEnabled(statusRow) ? "Disable" : "Enable"}
          </Button>
          <Button variant="light" onClick={closeModal} disabled={saving}>Cancel</Button>
        </Modal.Footer>
      </Modal>

      {/* ---------- Delete ---------- */}
      <Modal animation={false} show={modal === "delete"} onHide={closeModal} centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title style={{ fontSize: 17 }}><i className="fa fa-trash text-danger me-2" />Delete department</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {deleteRow && (
            inUse(deleteRow.usage) ? (
              <div className="alert alert-warning mb-0">
                <b>{deleteRow.DeptName}</b> ({deleteRow.DeptID}) has {deleteRow.usage.boxes} tag box(es) and{" "}
                {deleteRow.usage.tags} tag(s) assigned, so it can't be deleted.
              </div>
            ) : (
              <>
                Delete <b>{deleteRow.DeptName}</b> ({deleteRow.DeptID})?
                <div className="text-muted small mt-2">This cannot be undone.</div>
              </>
            )
          )}
        </Modal.Body>
        <Modal.Footer>
          {deleteRow && !inUse(deleteRow.usage) && (
            <Button variant="danger" onClick={confirmDelete} disabled={saving}>
              <i className="fa fa-trash me-1" /> {saving ? "Deleting..." : "Delete"}
            </Button>
          )}
          <Button variant="light" onClick={closeModal} disabled={saving}>
            {deleteRow && inUse(deleteRow.usage) ? "Close" : "Cancel"}
          </Button>
        </Modal.Footer>
      </Modal>

      <EntityTagsModal
        entityType="dept"
        entityLabel="Department"
        entity={tagsEntity}
        canExport={canExport}
        canPrint={canPrint}
        onClose={() => setTagsEntity(null)}
      />

      <Helmet>
        <title>Departments</title>
      </Helmet>

      <div id="layout-wrapper">
        <header id="page-topbar">
          <TopMenu></TopMenu>
        </header>

        <SideMenu></SideMenu>

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <h4 className="mb-sm-0 font-size-18">{date}</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item"><a href="#!">Departments</a></li>
                        <li className="breadcrumb-item active">Details</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col-12">
                  <div className="card">
                    <div className="card-body">
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                        <h4 className="card-title mb-0">Departments</h4>
                        <div className="d-flex gap-2">
                          {canAdd && (
                            <Button type="button" variant="primary" size="sm" onClick={openAdd}>
                              <i className="fa fa-plus me-1"></i> Add department
                            </Button>
                          )}
                          <Button type="button" variant="outline-primary" size="sm" onClick={reload}>
                            <i className="fa fa-refresh me-1"></i> Refresh
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col-12">
                  <div className="card">
                    <div className="card-body">
                      <div className="table-responsive mt-2">
                        <table ref={tableElRef} id="datatable" className="table table-bordered dt-responsive nowrap w-100">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Department name</th>
                              <th>Department ID</th>
                              <th>Department code</th>
                              <th className="text-center">Total Tags</th>
                              <th>User name</th>
                              <th>Created</th>
                              <th className="text-center">Status</th>
                              {showActions && <th className="text-center">Action</th>}
                            </tr>
                          </thead>
                          <tbody></tbody>
                        </table>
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

export default OEMDepartments;
