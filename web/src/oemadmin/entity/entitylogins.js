import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import $ from "jquery";
import axios from "axios";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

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
import { ENTITY_LOGIN_TYPES } from "./../../common/permissions.js";
import { notify } from "./../../common/notify.js";

// Profiles > Entity Logins (SuperAdmin): logins of Department / Rice Mill /
// Godown / MLS Point / Fair Price Shop users. Reset password (back to the user
// name), block / unblock, and create logins for entities added later.
// Backend: /entityAuthRoutes/admin/*

const escapeHtml = (value) =>
  String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const fmtDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
};

const BTN = "display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:16px;font-size:12px;font-weight:600;cursor:pointer;background:#fff;";

function EntityLogins() {
  const api = `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}/entityAuthRoutes/admin`;
  const admin = () => ({
    UserRole: localStorage.getItem("USER_ROLE") || "",
    UserName: localStorage.getItem("USER_USERNAME") || "",
  });

  const [type, setType] = useState("");
  const typeRef = useRef("");
  // { type, text } shown at the top of the screen (kept longer: it may say what the new password is)
  const setResult = (r) => {
    if (r && r.text) notify(r.type, r.text, { timeout: 8000 });
  };
  const [confirm, setConfirm] = useState(null); // { action: "reset" | "block" | "unblock" | "create", row? }
  const [busy, setBusy] = useState(false);

  const tableElRef = useRef(null);
  const dataTableRef = useRef(null);
  const rowsRef = useRef({});
  const reload = () => dataTableRef.current && dataTableRef.current.ajax.reload(null, false);

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";
    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      responsive: true,
      order: [],
      language: { searchPlaceholder: "User name / code / name", emptyTable: "No logins", zeroRecords: "No matching logins" },
      ajax: {
        url: `${api}/list`,
        type: "POST",
        contentType: "application/json",
        data: (d) => JSON.stringify({ ...d, ...admin(), EntityType: typeRef.current }),
        dataSrc: (json) => {
          rowsRef.current = {};
          (json.data || []).forEach((r) => { rowsRef.current[`${r.EntityType}:${r.EntityCode}`] = r; });
          return json.data || [];
        },
      },
      columns: [
        { data: null, orderable: false, searchable: false, render: (d, t, r, meta) => meta.settings._iDisplayStart + meta.row + 1 },
        { data: "EntityLabel", orderable: false, render: (v) => escapeHtml(v) },
        { data: "EntityName", orderable: false, render: (v) => escapeHtml(v || "-") },
        { data: "EntityCode", orderable: false, render: (v) => escapeHtml(v) },
        { data: "UserName", orderable: false, render: (v) => `<b>${escapeHtml(v)}</b>` },
        {
          data: "Status", orderable: false,
          render: (v, t, r) => {
            const badges = [];
            badges.push(String(v) === "1" ? '<span class="badge bg-success">Enabled</span>' : '<span class="badge bg-danger">Disabled</span>');
            if (r.Locked) badges.push('<span class="badge bg-warning text-dark">Locked</span>');
            badges.push(r.FirstPassword
              ? '<span class="badge bg-secondary">Password = PCC code</span>'
              : '<span class="badge bg-info text-dark">Password changed</span>');
            return badges.join(" ");
          },
        },
        {
          data: "EntityCode", orderable: false, searchable: false, className: "text-center",
          render: (code, t, r) => {
            if (t !== "display") return "";
            const key = `${r.EntityType}:${code}`;
            return `<button type="button" class="el-act" data-act="reset" data-id="${escapeHtml(key)}"
                       style="${BTN}border:1px solid #1d4ed8;color:#1d4ed8;"><i class="fa fa-undo"></i> Reset password</button>`;
          },
        },
      ],
    });
    dataTableRef.current = $table;
    const onClick = function () {
      const row = rowsRef.current[$(this).attr("data-id")];
      if (row) setConfirm({ action: $(this).attr("data-act"), row });
    };
    $(document).on("click", ".el-act", onClick);
    return () => {
      $(document).off("click", ".el-act", onClick);
      $table.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeType = (v) => {
    setType(v);
    typeRef.current = v;
    if (dataTableRef.current) dataTableRef.current.ajax.reload();
  };

  const runConfirmed = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await axios.post(`${api}/resetPassword`, {
        ...admin(),
        EntityType: confirm.row.EntityType,
        EntityCode: confirm.row.EntityCode,
      });
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      setResult({ type: "success", text: r.data.message });
      reload();
    } catch (e) {
      setResult({ type: "error", text: e.response?.data?.message || "Action failed" });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const confirmText = () => {
    if (!confirm) return null;
    const who = <b>{confirm.row.UserName}</b>;
    return <>Reset the password of {who} ({confirm.row.EntityName})? The password becomes the PCC code ({who}) again. This also removes a wrong-password lock.</>;
  };

  return (
    <div>
      <Modal animation={false} show={Boolean(confirm)} onHide={() => !busy && setConfirm(null)} centered>
        <Modal.Header closeButton={!busy}>
          <Modal.Title style={{ fontSize: 17 }}>Please confirm</Modal.Title>
        </Modal.Header>
        <Modal.Body>{confirmText()}</Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={runConfirmed} disabled={busy}>
            {busy ? "Please wait..." : "Yes"}
          </Button>
          <Button variant="light" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Entity Logins</title>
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
                    <h4 className="mb-sm-0 font-size-18">Entity Logins</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item"><a href="#!">Profiles</a></li>
                        <li className="breadcrumb-item active">Entity Logins</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col-12">
                  <div className="card">
                    <div className="card-body">
                      <div className="d-flex align-items-end justify-content-between flex-wrap gap-2 mb-2">
                        <div>
                          <label className="form-label fw-semibold mb-1">Type</label>
                          <select className="form-select form-select-sm" style={{ minWidth: 200 }} value={type}
                            onChange={(e) => changeType(e.target.value)}>
                            <option value="">All types</option>
                            {ENTITY_LOGIN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                          </select>
                        </div>
                        <div className="d-flex gap-2">
                          <Button size="sm" variant="outline-primary" onClick={reload}>
                            <i className="fa fa-refresh me-1" /> Refresh
                          </Button>
                        </div>
                      </div>
                      <div className="text-muted small mb-2">
                        Every rice mill, godown, MLS point, fair price shop and department can sign in with its PCC code
                        (Department code for departments). The password is also the PCC code; the user can change it later if they want (optional).
                        To block a login, Disable the entity on its own page. 5 wrong passwords lock a login for 15 minutes;
                        Reset password also unlocks it.
                      </div>
                      <div className="table-responsive">
                        <table ref={tableElRef} id="datatable" className="table table-bordered dt-responsive nowrap w-100">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Type</th>
                              <th>Name</th>
                              <th>Code</th>
                              <th>User name</th>
                              <th>Status</th>
                              <th className="text-center">Action</th>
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

export default EntityLogins;
