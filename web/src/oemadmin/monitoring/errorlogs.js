// Monitoring > Error Logs: every error stored in the `errors` table
// (web pages, API server and the app), to check and mark as fixed.
import React, { useState, useEffect, useCallback } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import axios from "axios";
import Modal from "react-bootstrap/Modal";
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
import { notify, errorText } from "./../../common/notify.js";

const pageStyles = `
  .el-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .el-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 14px 20px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .el-title { font-size: 16px; font-weight: 600; margin: 0; color: #1f2937; }
  .el-sub { margin: 2px 0 0; font-size: 12.5px; color: #6b7280; }
  .el-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 16px; }
  .el-stat { background: #fff; border: 1px solid #e9ecef; border-radius: 8px; padding: 12px 14px; cursor: pointer;
    border-left: 4px solid var(--c); transition: box-shadow .15s; }
  .el-stat:hover { box-shadow: 0 4px 12px rgba(16,24,40,.08); }
  .el-stat.sel { box-shadow: 0 0 0 2px var(--c); }
  .el-stat .n { font-size: 22px; font-weight: 700; color: #111827; line-height: 1.1; }
  .el-stat .l { font-size: 12px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
  .el-filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end; }
  .el-filters label { font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 4px; display: block; }
  .el-table thead th { background: #192f59; color: #fff; font-weight: 600; font-size: 12.5px; white-space: nowrap; vertical-align: middle; }
  .el-table tbody td { font-size: 12.5px; vertical-align: middle; }
  .el-table tbody tr:hover td { background: #f1f5fd; }
  .el-msg { max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .el-badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; }
  .el-badge.Open { background: #fef3f2; color: #b42318; }
  .el-badge.Fixed { background: #ecfdf3; color: #067647; }
  .el-badge.Ignored { background: #f2f4f7; color: #475467; }
  .el-badge.Rectified { background: #12b76a; color: #fff; }
  .el-badge.back { background: #f04438; color: #fff; margin-left: 4px; }
  .el-table tbody tr.done td { background: #f0fdf4; }
  .el-table tbody tr.done:hover td { background: #dcfce7; }
  .el-table tbody tr.done .el-msg.text-danger { color: #475467 !important; text-decoration: line-through; text-decoration-color: #98a2b3; }
  .el-auto { font-size: 12px; color: #6b7280; }
  .el-app { display: inline-block; padding: 1px 7px; border-radius: 4px; font-size: 11px; font-weight: 700; background: #eef2ff; color: #3b4cca; }
  .el-app.API { background: #fff6ed; color: #c4320a; }
  .el-app.AND { background: #ecfdf3; color: #067647; }
  .el-pre { background: #0f172a; color: #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12px;
    max-height: 260px; overflow: auto; white-space: pre-wrap; word-break: break-word; }
  .el-dl { display: grid; grid-template-columns: 130px 1fr; gap: 6px 12px; font-size: 13px; }
  .el-dl dt { color: #6b7280; font-weight: 600; }
  .el-dl dd { margin: 0; word-break: break-word; }
  .el-bulk { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; background: #f8fafc; border: 1px solid #e2e8f0;
    border-radius: 6px; padding: 8px 12px; margin-bottom: 10px; font-size: 13px; }
  .pagination .page-item.active .page-link { background-color: #192f59; border-color: #192f59; color: #fff; }
  .pagination .page-link { color: #192f59; }
`;

const STATUS_COLORS = { "": "#2e90fa", Open: "#f04438", Rectified: "#079455", Fixed: "#12b76a", Ignored: "#98a2b3", today: "#f79009" };
const STATUS_LABEL = { Rectified: "Rectified (auto)" };
const isDone = (s) => s === "Fixed" || s === "Rectified" || s === "Ignored";
const cameBack = (r) => (r.Status || "Open") === "Open" && /^Came back/i.test(r.Remarks || "");
const StatusBadge = ({ row }) => (
  <>
    <span className={`el-badge ${row.Status || "Open"}`} title={row.Remarks || ""}>
      {row.Status === "Rectified" && <i className="fa fa-check me-1"></i>}
      {STATUS_LABEL[row.Status] || row.Status || "Open"}
    </span>
    {cameBack(row) && <span className="el-badge back" title={row.Remarks}>came back</span>}
  </>
);

const fmtDate = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const isoDay = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function ErrorLogs() {
  const api = `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}/errorRoutes`;
  const userName = localStorage.getItem("USER_USERNAME") || localStorage.getItem("USER_ROLE") || "";

  const [view, setView] = useState("list"); // "list" | "groups"
  const [filters, setFilters] = useState(() => {
    const from = new Date();
    from.setDate(from.getDate() - 7);
    // all statuses: open ones in red, rectified / fixed ones in green
    return { from: isoDay(from), to: isoDay(new Date()), app: "", status: "", form: "", search: "" };
  });
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [summary, setSummary] = useState(null);
  const [selected, setSelected] = useState([]); // ErrorNo list

  const [detail, setDetail] = useState(null); // row shown in the modal
  const [detailStatus, setDetailStatus] = useState("Open");
  const [detailRemarks, setDetailRemarks] = useState("");
  const [bulk, setBulk] = useState(null); // { status, group? }
  const [bulkRemarks, setBulkRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  // search box -> filter, after typing stops
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadSummary = useCallback(async () => {
    try {
      const r = await axios.get(`${api}/getErrorSummary`, { params: { from: filters.from, to: filters.to } });
      setSummary(r.data);
    } catch (e) {
      setSummary(null);
    }
  }, [api, filters.from, filters.to]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const r = await axios.get(`${api}/${view === "groups" ? "getErrorGroups" : "getErrorLogs"}`, {
        params: { ...filters, page, limit },
      });
      setRows(Array.isArray(r.data?.data) ? r.data.data : []);
      setTotal(r.data?.total || 0);
      setTotalPages(r.data?.totalPages || 1);
    } catch (e) {
      setRows([]);
      setTotal(0);
      setTotalPages(1);
      setLoadError(
        e.response?.status === 404
          ? "Error log API not found on the server. Copy the new errorLogRouter.js / ErrorLogTable.js and restart the server."
          : errorText(e, "Unable to load the error log"),
      );
    } finally {
      setLoading(false);
    }
  }, [api, view, filters, page, limit]);

  useEffect(() => { loadRows(); }, [loadRows]);
  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { setSelected([]); }, [rows]);

  const refresh = () => { loadRows(); loadSummary(); };

  // run the server's automatic check now (it also runs by itself every 10 minutes)
  const [checking, setChecking] = useState(false);
  const checkNow = async () => {
    setChecking(true);
    try {
      const r = await axios.post(`${api}/autoRectify`, {});
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      if (r.data.rectified) notify.success(r.data.message);
      else notify.info(r.data.message);
      refresh();
    } catch (e) {
      notify.error(
        e.response?.status === 404
          ? "Automatic check not found on the server. Copy the new ErrorLogTable.js / errorLogRouter.js and restart."
          : errorText(e, "Automatic check failed"),
      );
    } finally {
      setChecking(false);
    }
  };
  const setFilter = (key, value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); };

  // ---- status changes ----
  const saveStatus = async (body, okText) => {
    setSaving(true);
    try {
      const r = await axios.post(`${api}/updateErrorStatus`, { ...body, Updated_By: userName });
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      notify.success(okText || r.data.message);
      setDetail(null);
      setBulk(null);
      refresh();
    } catch (e) {
      notify.error(errorText(e, "Unable to update the error status"));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (row) => {
    setDetail(row);
    setDetailStatus(row.Status || "Open");
    setDetailRemarks(row.Remarks || "");
  };

  const copyDetail = () => {
    if (!detail) return;
    const text = [
      `Error No: ${detail.ErrorNo}`, `Date: ${fmtDate(detail.Added_On)}`, `Source: ${detail.ApplicationType}`,
      `Page / form: ${detail.FormName}`, `Function: ${detail.FunctionName}`, `Page URL: ${detail.PageUrl || ""}`,
      `API: ${detail.ApiUrl || ""}`, `HTTP: ${detail.HttpStatus || ""}`, `User: ${detail.UserName || ""} (${detail.UserRole || ""})`,
      `Message: ${detail.ErrorMessage}`, "", detail.LineNo || "",
    ].join("\n");
    navigator.clipboard?.writeText(text).then(
      () => notify.success("Error details copied"),
      () => notify.error("Copy failed"),
    );
  };

  // ---- table helpers ----
  const allChecked = rows.length > 0 && selected.length === rows.length;
  const toggleAll = () => setSelected(allChecked ? [] : rows.map((r) => r.ErrorNo));
  const toggleOne = (no) => setSelected((s) => (s.includes(no) ? s.filter((x) => x !== no) : [...s, no]));

  const pageNumbers = () => {
    const out = [];
    let start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + 4);
    start = Math.max(1, end - 4);
    for (let i = start; i <= end; i++) out.push(i);
    return out;
  };
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(page * limit, total);

  const statCard = (key, label, value, color) => (
    <div
      key={label}
      className={`el-stat${(key === "today" ? false : filters.status === key) ? " sel" : ""}`}
      style={{ "--c": color }}
      onClick={() => {
        if (key === "today") {
          const d = isoDay(new Date());
          setFilters((f) => ({ ...f, from: d, to: d, status: "" }));
        } else setFilter("status", key);
        setPage(1);
      }}
      title="Show these errors"
    >
      <div className="n">{value ?? "-"}</div>
      <div className="l">{label}</div>
    </div>
  );

  const showGroupErrors = (g) => {
    setView("list");
    setFilters((f) => ({ ...f, form: g.FormName || "", app: g.ApplicationType || "", status: "" }));
    setSearchInput(String(g.ErrorMessage || "").slice(0, 100));
    setPage(1);
  };

  return (
    <div>
      <style>{pageStyles}</style>
      <Helmet><title>Error Logs</title></Helmet>

      {/* ---------- one error ---------- */}
      <Modal animation={false} size="lg" show={!!detail} onHide={() => !saving && setDetail(null)}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>Error {detail?.ErrorNo}</Modal.Title>
        </Modal.Header>
        {detail && (
          <Modal.Body>
            <dl className="el-dl mb-3">
              <dt>Date</dt><dd>{fmtDate(detail.Added_On)}</dd>
              <dt>Source</dt><dd><span className={`el-app ${detail.ApplicationType}`}>{detail.ApplicationType || "WEB"}</span></dd>
              <dt>Page / form</dt><dd>{detail.FormName || "-"}</dd>
              <dt>Function</dt><dd>{detail.FunctionName || "-"}</dd>
              {detail.PageUrl && (<><dt>Page URL</dt><dd>{detail.PageUrl}</dd></>)}
              {detail.ApiUrl && (<><dt>API</dt><dd>{detail.ApiUrl}</dd></>)}
              {detail.HttpStatus && (<><dt>HTTP status</dt><dd>{detail.HttpStatus}</dd></>)}
              <dt>User</dt><dd>{detail.UserName || "-"}{detail.UserRole ? ` (${detail.UserRole})` : ""}</dd>
              <dt>Message</dt><dd className="text-danger fw-semibold">{detail.ErrorMessage}</dd>
              <dt>Status</dt><dd><StatusBadge row={detail} /></dd>
              {detail.Remarks && (<><dt>Remarks</dt><dd className={detail.Status === "Rectified" ? "text-success" : ""}>{detail.Remarks}</dd></>)}
              {detail.Updated_On && (<><dt>Last change</dt><dd>{fmtDate(detail.Updated_On)}{detail.Updated_By ? ` by ${detail.Updated_By}` : ""}</dd></>)}
            </dl>
            {detail.LineNo ? (
              <>
                <div className="small fw-semibold text-muted mb-1">Details / stack trace</div>
                <pre className="el-pre">{detail.LineNo}</pre>
              </>
            ) : null}

            <div className="row g-2 mt-1">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Status</label>
                <select className="form-select" value={detailStatus} onChange={(e) => setDetailStatus(e.target.value)}>
                  <option value="Open">Open</option>
                  <option value="Fixed">Fixed</option>
                  <option value="Ignored">Ignored</option>
                  {detail?.Status === "Rectified" && <option value="Rectified">Rectified (auto)</option>}
                </select>
              </div>
              <div className="col-md-8">
                <label className="form-label small fw-semibold mb-1">Remarks (what was done)</label>
                <input className="form-control" maxLength={500} value={detailRemarks}
                  onChange={(e) => setDetailRemarks(e.target.value)} placeholder="e.g. fixed the query in getDashboardSummary" />
              </div>
            </div>
          </Modal.Body>
        )}
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary me-auto" onClick={copyDetail}>
            <i className="fa fa-copy me-1"></i> Copy details
          </button>
          <button type="button" className="btn btn-primary" disabled={saving}
            onClick={() => saveStatus({ ErrorNos: [detail.ErrorNo], Status: detailStatus, Remarks: detailRemarks },
              `Error ${detail.ErrorNo} marked ${detailStatus}`)}>
            {saving ? "Saving..." : "Save"}
          </button>
          <button type="button" className="btn btn-light" disabled={saving} onClick={() => setDetail(null)}>Close</button>
        </Modal.Footer>
      </Modal>

      {/* ---------- mark several / a group ---------- */}
      <Modal animation={false} show={!!bulk} onHide={() => !saving && setBulk(null)}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>Mark {bulk?.group ? "this error group" : `${selected.length} error(s)`} as {bulk?.status}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {bulk?.group && (
            <p className="small text-muted mb-2">
              All <b>open</b> errors with this message on <b>{bulk.group.FormName || "-"}</b> / <b>{bulk.group.FunctionName || "-"}</b> will be changed.
            </p>
          )}
          <label className="form-label small fw-semibold mb-1">Remarks (optional)</label>
          <input className="form-control" maxLength={500} value={bulkRemarks} onChange={(e) => setBulkRemarks(e.target.value)} autoFocus />
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-primary" disabled={saving}
            onClick={() =>
              bulk.group
                ? saveStatus({
                    Group: {
                      ApplicationType: bulk.group.ApplicationType, FormName: bulk.group.FormName,
                      FunctionName: bulk.group.FunctionName, ErrorMessage: bulk.group.ErrorMessage,
                    },
                    OnlyOpen: true, Status: bulk.status, Remarks: bulkRemarks,
                  })
                : saveStatus({ ErrorNos: selected, Status: bulk.status, Remarks: bulkRemarks })
            }>
            {saving ? "Saving..." : `Mark ${bulk?.status}`}
          </button>
          <button type="button" className="btn btn-light" disabled={saving} onClick={() => setBulk(null)}>Cancel</button>
        </Modal.Footer>
      </Modal>

      <div id="layout-wrapper">
        <header id="page-topbar"><TopMenu /></header>
        <SideMenu />

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <div>
                      <h4 className="mb-0 font-size-18">Error Logs</h4>
                      <span className="text-muted small">Errors from the web pages, the API server and the app</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item"><a href="#!">Monitoring</a></li>
                        <li className="breadcrumb-item active">Error Logs</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- counts (for the selected dates) ---------- */}
              <div className="el-stats">
                {statCard("", "All errors", summary?.total, STATUS_COLORS[""])}
                {statCard("Open", "Open", summary?.open, STATUS_COLORS.Open)}
                {statCard("Rectified", "Rectified (auto)", summary?.rectified, STATUS_COLORS.Rectified)}
                {statCard("Fixed", "Fixed", summary?.fixed, STATUS_COLORS.Fixed)}
                {statCard("Ignored", "Ignored", summary?.ignored, STATUS_COLORS.Ignored)}
                {statCard("today", "Today", summary?.today, STATUS_COLORS.today)}
              </div>

              <div className="card el-card">
                <div className="card-header">
                  <div>
                    <h5 className="el-title">{view === "groups" ? "Error groups" : "Errors"}</h5>
                    <p className="el-sub">
                      {view === "groups"
                        ? "The same error counted together. Fix the cause once, then mark the whole group."
                        : "Click a row to see the full details and mark it Fixed or Ignored."}
                    </p>
                  </div>
                  <div className="d-flex gap-2">
                    <div className="btn-group">
                      <button type="button" className={`btn btn-sm ${view === "list" ? "btn-primary" : "btn-outline-primary"}`}
                        onClick={() => { setView("list"); setPage(1); }}>All errors</button>
                      <button type="button" className={`btn btn-sm ${view === "groups" ? "btn-primary" : "btn-outline-primary"}`}
                        onClick={() => { setView("groups"); setPage(1); }}>Grouped</button>
                    </div>
                    <button type="button" className="btn btn-sm btn-success" onClick={checkNow} disabled={checking}
                      title="Mark errors that are gone as Rectified (runs by itself every 10 minutes)">
                      <i className={`fa ${checking ? "fa-spinner fa-spin" : "fa-check-double"} me-1`}></i> Check now
                    </button>
                    <button type="button" className="btn btn-sm btn-light" onClick={refresh} disabled={loading}>
                      <i className={`fa fa-sync me-1${loading ? " fa-spin" : ""}`}></i> Refresh
                    </button>
                  </div>
                </div>
                <div className="px-3 pt-2 el-auto">
                  <i className="fa fa-robot me-1"></i>
                  Errors are marked <b className="text-success">Rectified</b> automatically when the server code changed and the same
                  API worked afterwards, when the API worked 5 times and the error did not come back for 24 hours, or when the error
                  was not seen for 7 days. If it happens again it comes back as Open.
                  {summary?.lastAutoCheck?.at && (
                    <> Last check: {fmtDate(summary.lastAutoCheck.at)}
                      {summary.lastAutoCheck.error ? <span className="text-danger"> (failed: {summary.lastAutoCheck.error})</span> : null}.</>
                  )}
                </div>

                <div className="card-body">
                  <div className="el-filters mb-3">
                    <div>
                      <label>From</label>
                      <input type="date" className="form-control form-control-sm" value={filters.from} max={filters.to || undefined}
                        onChange={(e) => setFilter("from", e.target.value)} />
                    </div>
                    <div>
                      <label>To</label>
                      <input type="date" className="form-control form-control-sm" value={filters.to} min={filters.from || undefined}
                        onChange={(e) => setFilter("to", e.target.value)} />
                    </div>
                    <div>
                      <label>Source</label>
                      <select className="form-select form-select-sm" value={filters.app} onChange={(e) => setFilter("app", e.target.value)}>
                        <option value="">All</option>
                        <option value="WEB">Web</option>
                        <option value="API">API server</option>
                        <option value="AND">App</option>
                      </select>
                    </div>
                    <div>
                      <label>Status</label>
                      <select className="form-select form-select-sm" value={filters.status} onChange={(e) => setFilter("status", e.target.value)}>
                        <option value="">All</option>
                        <option value="Open">Open</option>
                        <option value="Rectified">Rectified (auto)</option>
                        <option value="Fixed">Fixed</option>
                        <option value="Ignored">Ignored</option>
                      </select>
                    </div>
                    <div>
                      <label>Page / form</label>
                      <select className="form-select form-select-sm" value={filters.form} onChange={(e) => setFilter("form", e.target.value)}>
                        <option value="">All</option>
                        {(summary?.forms || []).map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                    <div>
                      <label>Search</label>
                      <input type="search" className="form-control form-control-sm" placeholder="message, API, user..."
                        value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
                    </div>
                  </div>

                  {view === "list" && selected.length > 0 && (
                    <div className="el-bulk">
                      <b>{selected.length} selected</b>
                      <button type="button" className="btn btn-sm btn-success" onClick={() => { setBulkRemarks(""); setBulk({ status: "Fixed" }); }}>Mark Fixed</button>
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setBulkRemarks(""); setBulk({ status: "Ignored" }); }}>Mark Ignored</button>
                      <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => { setBulkRemarks(""); setBulk({ status: "Open" }); }}>Re-open</button>
                      <button type="button" className="btn btn-sm btn-link" onClick={() => setSelected([])}>Clear</button>
                    </div>
                  )}

                  {loadError && <div className="alert alert-danger py-2">{loadError}</div>}

                  <div className="table-responsive">
                    {view === "list" ? (
                      <table className="table table-bordered table-hover el-table mb-0">
                        <thead>
                          <tr>
                            <th style={{ width: 34 }}>
                              <input type="checkbox" className="form-check-input" checked={allChecked} onChange={toggleAll} aria-label="Select all" />
                            </th>
                            <th>Error No</th>
                            <th>Date &amp; time</th>
                            <th>Source</th>
                            <th>Page / form</th>
                            <th>Function / API</th>
                            <th>Message</th>
                            <th>HTTP</th>
                            <th>User</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.length === 0 ? (
                            <tr><td colSpan={10} className="text-center text-muted py-4">{loading ? "Loading..." : "No errors found"}</td></tr>
                          ) : rows.map((r) => (
                            <tr key={r.ErrorNo} className={isDone(r.Status) ? "done" : ""} style={{ cursor: "pointer" }} onClick={() => openDetail(r)}>
                              <td onClick={(e) => e.stopPropagation()}>
                                <input type="checkbox" className="form-check-input" checked={selected.includes(r.ErrorNo)}
                                  onChange={() => toggleOne(r.ErrorNo)} aria-label={`Select ${r.ErrorNo}`} />
                              </td>
                              <td>{r.ErrorNo}</td>
                              <td style={{ whiteSpace: "nowrap" }}>{fmtDate(r.Added_On)}</td>
                              <td><span className={`el-app ${r.ApplicationType}`}>{r.ApplicationType || "WEB"}</span></td>
                              <td>{r.FormName}</td>
                              <td className="el-msg" title={r.FunctionName}>{r.FunctionName}</td>
                              <td className="el-msg text-danger" title={r.ErrorMessage}>{r.ErrorMessage}</td>
                              <td>{r.HttpStatus}</td>
                              <td>{r.UserName}</td>
                              <td style={{ whiteSpace: "nowrap" }}><StatusBadge row={r} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <table className="table table-bordered table-hover el-table mb-0">
                        <thead>
                          <tr>
                            <th>Source</th>
                            <th>Page / form</th>
                            <th>Function / API</th>
                            <th>Message</th>
                            <th>Times</th>
                            <th>Open</th>
                            <th>First seen</th>
                            <th>Last seen</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.length === 0 ? (
                            <tr><td colSpan={9} className="text-center text-muted py-4">{loading ? "Loading..." : "No errors found"}</td></tr>
                          ) : rows.map((g, i) => (
                            <tr key={`${g.LastErrorNo}-${i}`} className={Number(g.OpenCount) > 0 ? "" : "done"}>
                              <td><span className={`el-app ${g.ApplicationType}`}>{g.ApplicationType || "WEB"}</span></td>
                              <td>{g.FormName}</td>
                              <td className="el-msg" title={g.FunctionName}>{g.FunctionName}</td>
                              <td className="el-msg text-danger" title={g.ErrorMessage}>{g.ErrorMessage}</td>
                              <td className="fw-semibold">{g.Count}</td>
                              <td>{Number(g.OpenCount) > 0 ? <span className="el-badge Open">{g.OpenCount}</span> : <span className="el-badge Fixed">0</span>}</td>
                              <td style={{ whiteSpace: "nowrap" }}>{fmtDate(g.FirstSeen)}</td>
                              <td style={{ whiteSpace: "nowrap" }}>{fmtDate(g.LastSeen)}</td>
                              <td style={{ whiteSpace: "nowrap" }}>
                                <button type="button" className="btn btn-sm btn-outline-primary me-1" onClick={() => showGroupErrors(g)}>Show</button>
                                {Number(g.OpenCount) > 0 && (
                                  <button type="button" className="btn btn-sm btn-success"
                                    onClick={() => { setBulkRemarks(""); setBulk({ status: "Fixed", group: g }); }}>Mark Fixed</button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                <div className="card-footer bg-white">
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div className="d-flex align-items-center gap-2 small text-muted">
                      <span>Showing {startRow} to {endRow} of {total}</span>
                      <select className="form-select form-select-sm" style={{ width: 80 }} value={limit}
                        onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}>
                        {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      <span>per page</span>
                    </div>
                    <ul className="pagination pagination-rounded mb-0">
                      <li className={`page-item ${page === 1 ? "disabled" : ""}`}>
                        <button type="button" className="page-link" onClick={() => setPage(1)}>&laquo;</button>
                      </li>
                      <li className={`page-item ${page === 1 ? "disabled" : ""}`}>
                        <button type="button" className="page-link" onClick={() => setPage(page - 1)}>Prev</button>
                      </li>
                      {pageNumbers().map((p) => (
                        <li key={p} className={`page-item ${p === page ? "active" : ""}`}>
                          <button type="button" className="page-link" onClick={() => setPage(p)}>{p}</button>
                        </li>
                      ))}
                      <li className={`page-item ${page >= totalPages ? "disabled" : ""}`}>
                        <button type="button" className="page-link" onClick={() => setPage(page + 1)}>Next</button>
                      </li>
                      <li className={`page-item ${page >= totalPages ? "disabled" : ""}`}>
                        <button type="button" className="page-link" onClick={() => setPage(totalPages)}>&raquo;</button>
                      </li>
                    </ul>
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

export default ErrorLogs;
