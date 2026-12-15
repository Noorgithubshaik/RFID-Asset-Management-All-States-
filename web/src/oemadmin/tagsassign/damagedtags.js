import React, { useState, useEffect, useRef, useCallback } from "react";
import Helmet from "react-helmet";
import axios from "axios";
import $ from "jquery";
import { format } from "date-fns";
import Modal from "react-bootstrap/Modal";

import "../../assets/css/admin-page-theme.css";
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import SummaryCard from "../../common/SummaryCard.js";
import { can } from "../../common/permissions.js";

// =====================================================================
// Damaged Tags - disable a damaged RFID tag (tagsdata.Status = '0') so it
// can no longer be assigned, list the disabled tags, enable them again.
// Backend: /tagsDatasRoutes/{lookupTagStatus, disableTags, enableTags,
// getPaginatedDisabledTags} (backend/DamagedTags_API.txt).
// =====================================================================

const STAGES = {
  STORE: "In store",
  DEPT: "Department",
  RM: "Rice Mill",
  GD: "Buffer Godown",
  ML: "MLS Point",
  FPS: "Fair Price Shop",
};

const MAX_CODES = 500;

const pageStyles = `
  .dmg-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .dmg-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .dmg-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .dmg-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .dmg-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .dmg-actions { display: flex; align-items: flex-end; gap: 10px; height: 100%; flex-wrap: wrap; }
  .dmg-error { display: flex; align-items: flex-start; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .dmg-ok { display: flex; align-items: flex-start; gap: 8px; color: #067647; background: #ecfdf3; border: 1px solid #abefc6;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .dmg-cards { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 20px; }
  .dmg-table-wrap { width: 100%; overflow-x: auto; }
  .dmg-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 13px; white-space: nowrap; }
  .dmg-table tbody td { font-size: 13px; vertical-align: middle; white-space: nowrap; }
  .dmg-muted { color: #9ca3af; }
  .dmg-sub { display: block; color: #6b7280; font-size: 11.5px; }
  .dmg-badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 12px; font-weight: 600;
    background: #fef3f2; color: #b42318; }
  .dmg-btn { border: 1px solid #abefc6; background: #fff; border-radius: 6px; padding: 3px 10px; font-size: 12px;
    font-weight: 600; color: #067647; cursor: pointer; }
  .dmg-btn:hover { background: #ecfdf3; }
  .dmg-tag { border: 1px solid #e4e7ec; border-radius: 8px; padding: 12px 14px; background: #f9fafb; margin: 12px 0 0; font-size: 13px; }
  .dmg-tag dl { display: grid; grid-template-columns: 110px 1fr; gap: 4px 10px; margin: 0; }
  .dmg-tag dt { color: #667085; font-weight: 600; }
  .dmg-tag dd { margin: 0; color: #101828; word-break: break-all; }
  .dmg-toast { position: fixed; top: 84px; left: 50%; z-index: 2000; transform: translateX(-50%);
    display: flex; align-items: center; gap: 10px; max-width: min(560px, 92vw);
    padding: 12px 14px 12px 16px; border-radius: 10px; background: #fff; color: #067647;
    border: 1px solid #abefc6; border-left: 4px solid #12b76a; box-shadow: 0 12px 32px rgba(16,24,40,.18);
    font-size: 14px; font-weight: 600; animation: dmg-toast-in .25s ease-out both; }
  .dmg-toast i { font-size: 18px; color: #12b76a; }
  .dmg-toast button { border: 0; background: none; color: #667085; font-size: 18px; line-height: 1; padding: 0 0 0 6px; cursor: pointer; }
  @keyframes dmg-toast-in { from { opacity: 0; transform: translate(-50%, -10px); } to { opacity: 1; transform: translate(-50%, 0); } }
  @media (prefers-reduced-motion: reduce) { .dmg-toast { animation: none; } }
`;

const esc = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dash = '<span class="dmg-muted">—</span>';
const text = (v) => (v === null || v === undefined || v === "" ? dash : esc(v));

// codes typed / scanned into the box: one per line (commas and spaces also split)
const parseCodes = (value) => [...new Set(String(value).split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean))];

const apiError = (error, fallback) => {
  if (error && error.response && error.response.status === 404 && !error.response.data?.message) {
    return "The Damaged Tags API was not found on the server. Add the code from backend/DamagedTags_API.txt and restart the backend.";
  }
  if (error && !error.response) return "Could not reach the server. Check that the backend is running.";
  return error?.response?.data?.message || fallback;
};

// "3 tag(s) disabled, 1 not found" + the codes that were not found
const resultMessage = (data) => {
  const nf = Array.isArray(data?.notFound) ? data.notFound : [];
  return `${data?.message || "Saved"}${nf.length ? `. Not found: ${nf.slice(0, 10).join(", ")}${nf.length > 10 ? "…" : ""}` : ""}`;
};

function DamagedTags() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const BASE = `http://${API_HOST}:${API_PORT}/tagsDatasRoutes`;
  const DATE_FORMAT =
    (localStorage.getItem("DATE_FORMAT") || "dd-MM-yyyy").split(" ")[0] || "dd-MM-yyyy";
  const canEdit = can("DamagedTags", "add");

  const formatDate = (data) => {
    if (!data) return dash;
    const d = new Date(data);
    return isNaN(d) ? dash : format(d, DATE_FORMAT);
  };

  // ---------- summary (same counts as the dashboard) ----------
  const [summary, setSummary] = useState({ totalTagsCount: null, activeTags: null, inactiveTags: null });
  const loadSummary = useCallback(async () => {
    try {
      const response = await axios.get(`${BASE}/getTagBoxSummary`);
      const d = response.data || {};
      setSummary({ totalTagsCount: d.totalTagsCount, activeTags: d.activeTags, inactiveTags: d.inactiveTags });
    } catch (error) {
      console.error("getTagBoxSummary", error);
    }
  }, [BASE]);

  // ---------- table ----------
  const tableElRef = useRef(null);
  const dataTableRef = useRef(null);
  const appliedStageRef = useRef("");
  const [stage, setStage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");

  const reloadAll = useCallback(() => {
    loadSummary();
    if (dataTableRef.current) dataTableRef.current.ajax.reload(null, false);
  }, [loadSummary]);

  // success notice at the top of the page; hides itself after 3.5 s
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);
  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 3500);
  }, []);
  // the table's Enable handler is created once, so it calls the latest showToast through a ref
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  useEffect(() => {
    loadSummary();
    $.fn.dataTable.ext.errMode = "none";

    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      searchDelay: 500,
      order: [[0, "asc"]],
      language: {
        search: "Search:",
        searchPlaceholder: "QR, internal ID, tag box...",
        emptyTable: "No disabled tags",
        zeroRecords: "No matching tags found",
        processing: "Loading...",
      },
      ajax: {
        url: `${BASE}/getPaginatedDisabledTags`,
        type: "POST",
        contentType: "application/json",
        data: function (d) {
          if (appliedStageRef.current) d.Stage = appliedStageRef.current;
          return JSON.stringify(d);
        },
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: [
        { data: "UniqueSerialNo", render: (d) => (d ? `<strong>${esc(d)}</strong>` : dash) },
        { data: "InternalID1", render: (d) => text(d) },
        { data: "TagBoxCode", render: (d) => text(d) },
        {
          data: "stage",
          orderable: false,
          render: (d, t, row) =>
            `${esc(STAGES[d] || d || "")}${row.locationCode ? `<span class="dmg-sub">${esc(row.locationCode)}</span>` : ""}`,
        },
        { data: "CreatedDate", render: (d) => formatDate(d) },
        { data: "Status", orderable: false, render: () => '<span class="dmg-badge">Disabled</span>' },
        {
          data: null,
          orderable: false,
          render: (d, t, row) =>
            canEdit
              ? `<button type="button" class="dmg-btn" data-code="${esc(row.InternalID1 || row.UniqueSerialNo)}"
                   data-label="${esc(row.UniqueSerialNo || row.InternalID1)}">Enable</button>`
              : dash,
        },
      ],
    });

    $table.on("xhr.dt", (e, settings, json, xhr) => {
      if (json && Array.isArray(json.data)) {
        setLoadError("");
        return;
      }
      if (xhr && xhr.status === 404) {
        setLoadError(
          "The Damaged Tags API was not found on the server. Add the code from backend/DamagedTags_API.txt and restart the backend.",
        );
      } else if (xhr && xhr.status === 0) {
        setLoadError("Could not reach the server. Check that the backend is running.");
      } else {
        const msg = xhr && xhr.responseJSON && (xhr.responseJSON.message || xhr.responseJSON.error);
        setLoadError(`Could not load disabled tags${msg ? `: ${msg}` : ""}.`);
      }
    });

    // Enable buttons (rows are built by DataTables, so listen on the table)
    const tableEl = tableElRef.current;
    $(tableEl).on("click", "button[data-code]", async function () {
      const codeValue = this.getAttribute("data-code");
      try {
        const response = await axios.post(`${BASE}/enableTags`, { codes: [codeValue] });
        showToastRef.current(resultMessage(response.data));
        setNotice("");
        setLoadError("");
        reloadAll();
      } catch (error) {
        setNotice("");
        setLoadError(apiError(error, "Could not enable the tag."));
      }
    });

    dataTableRef.current = $table;
    return () => {
      $(tableEl).off("click");
      $table.off("xhr.dt");
      $table.destroy();
      dataTableRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyFilter = (e) => {
    e.preventDefault();
    appliedStageRef.current = stage;
    if (dataTableRef.current) dataTableRef.current.ajax.reload();
  };

  const resetFilter = () => {
    setStage("");
    appliedStageRef.current = "";
    if (dataTableRef.current) dataTableRef.current.search("").order([0, "asc"]).ajax.reload();
  };

  // ---------- disable modal ----------
  const [open, setOpen] = useState(false);
  const [codesText, setCodesText] = useState("");
  const [preview, setPreview] = useState(null); // lookup of a single code
  const [modalError, setModalError] = useState("");
  const [modalSuccess, setModalSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const codes = parseCodes(codesText);

  const openModal = () => {
    setCodesText("");
    setPreview(null);
    setModalError("");
    setModalSuccess("");
    setOpen(true);
  };

  // ---------- check every entered tag before Disable can be pressed ----------
  // Runs 0.6 s after typing / scanning stops. Disable is enabled only when the
  // check is for exactly the codes in the box, every code was found, and at
  // least one of them is still active.
  const codesKey = codes.join("\n");
  const [check, setCheck] = useState({ key: null, running: false, found: [], notFound: [], failed: "" });
  const checkRunRef = useRef(0);

  useEffect(() => {
    if (!open) return undefined;
    if (codes.length === 0 || codes.length > MAX_CODES) {
      setCheck({ key: codesKey, running: false, found: [], notFound: [], failed: "" });
      return undefined;
    }
    const run = ++checkRunRef.current;
    setCheck((c) => ({ ...c, key: null, running: true }));

    const timer = setTimeout(async () => {
      const found = [];
      const notFound = [];
      let failed = "";
      let next = 0;
      // 5 lookups at a time
      const worker = async () => {
        while (next < codes.length && !failed && run === checkRunRef.current) {
          const c = codes[next++];
          try {
            const response = await axios.get(`${BASE}/lookupTagStatus/${encodeURIComponent(c)}`);
            if (response.data?.data) found.push({ code: c, ...response.data.data });
            else notFound.push(c);
          } catch (error) {
            if (error.response && error.response.status === 404 && error.response.data?.message) notFound.push(c);
            else failed = apiError(error, "Could not check the tags.");
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(5, codes.length) }, worker));
      if (run !== checkRunRef.current) return; // the box changed meanwhile
      // keep the order of the box
      const order = new Map(codes.map((c, i) => [c, i]));
      found.sort((a, b) => order.get(a.code) - order.get(b.code));
      notFound.sort((a, b) => order.get(a) - order.get(b));
      setCheck({ key: codesKey, running: false, found, notFound, failed });
    }, 600);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codesKey, open]);

  const checkDone = check.key === codesKey && !check.running;
  const activeFound = checkDone ? check.found.filter((t) => String(t.status) === "1") : [];
  const alreadyDisabled = checkDone ? check.found.filter((t) => String(t.status) !== "1") : [];
  const canDisable =
    checkDone && !check.failed && codes.length > 0 && codes.length <= MAX_CODES &&
    check.notFound.length === 0 && activeFound.length > 0;

  const submitDisable = async () => {
    setModalError("");
    if (!canDisable) return; // button is disabled; guard against Enter / double clicks
    setModalSuccess("");
    setBusy(true);
    try {
      // only the tags that are still active
      const response = await axios.post(`${BASE}/disableTags`, { codes: activeFound.map((t) => t.code) });
      // close the modal and show the result at the top of the page
      setOpen(false);
      setCodesText("");
      setPreview(null);
      showToast(resultMessage(response.data));
      setLoadError("");
      reloadAll();
    } catch (error) {
      setModalError(apiError(error, "Could not disable the tags."));
    } finally {
      setBusy(false);
    }
  };

  const statusText = (s) => (String(s) === "1" ? "Active" : String(s) === "0" ? "Disabled" : s || "—");

  return (
    <div>
      <Helmet>
        <title>Damaged Tags | RFID Asset Management</title>
      </Helmet>
      <style>{pageStyles}</style>
      {toast && (
        <div className="dmg-toast" role="status" aria-live="polite">
          <i className="fas fa-check-circle"></i>
          <span>{toast}</span>
          <button type="button" aria-label="Close" onClick={() => setToast("")}>×</button>
        </div>
      )}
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
                    <h4 className="mb-0 font-size-18">Damaged Tags</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Tags &amp; Assignments</li>
                        <li className="breadcrumb-item active">Damaged Tags</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Summary ---------- */}
              <div className="dmg-cards">
                <SummaryCard label="Total RFID Tags" value={summary.totalTagsCount} icon="fa-tags" />
                <SummaryCard label="Active RFID Tags" value={summary.activeTags} icon="fa-check-circle" />
                <SummaryCard label="Disabled (Damaged) Tags" value={summary.inactiveTags} icon="fa-times-circle" />
              </div>

              {/* ---------- Header + filter ---------- */}
              <div className="card dmg-card">
                <div className="card-header">
                  <div>
                    <h5 className="dmg-title">Disabled tags</h5>
                    <p className="dmg-subtitle">
                      A damaged tag is disabled so it can no longer be assigned. Enable it again if it was disabled by mistake.
                    </p>
                  </div>
                  {canEdit && (
                    <button type="button" className="btn btn-danger" onClick={openModal}>
                      <i className="fa fa-ban me-1"></i> Disable Damaged Tags
                    </button>
                  )}
                </div>
                <div className="card-body">
                  <form onSubmit={applyFilter}>
                    <div className="row g-3">
                      <div className="col-lg-3 col-md-4 col-sm-6">
                        <label className="dmg-label" htmlFor="dmg-stage">Stage</label>
                        <select id="dmg-stage" className="form-select" value={stage} onChange={(e) => setStage(e.target.value)}>
                          <option value="">All stages</option>
                          {Object.keys(STAGES).map((k) => (
                            <option key={k} value={k}>{STAGES[k]}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-lg-3 col-md-4">
                        <div className="dmg-actions">
                          <button type="submit" className="btn btn-primary">
                            <i className="fa fa-filter me-1"></i> Apply
                          </button>
                          <button type="button" className="btn btn-light" onClick={resetFilter}>Reset</button>
                        </div>
                      </div>
                    </div>
                  </form>
                </div>
              </div>

              {/* ---------- Table ---------- */}
              <div className="card dmg-card">
                <div className="card-body">
                  {notice && (
                    <div className="dmg-ok" role="status">
                      <i className="fas fa-check-circle" style={{ marginTop: 2 }}></i>
                      <span>{notice}</span>
                    </div>
                  )}
                  {loadError && (
                    <div className="dmg-error" role="alert">
                      <i className="fas fa-exclamation-circle" style={{ marginTop: 2 }}></i>
                      <span>{loadError}</span>
                    </div>
                  )}
                  {/* DataTables moves the <table> into its own wrappers; React never re-renders this div */}
                  <div className="dmg-table-wrap">
                    <table ref={tableElRef} className="table table-bordered dmg-table w-100">
                      <thead>
                        <tr>
                          <th>QR / Serial No</th>
                          <th>Internal ID</th>
                          <th>Tag Box</th>
                          <th>Stage</th>
                          <th>Created Date</th>
                          <th>Status</th>
                          <th>Action</th>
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
      <div className="rightbar-overlay"></div>

      {/* ---------- Disable damaged tags ---------- */}
      <Modal show={open} onHide={() => !busy && setOpen(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontSize: 17 }}>Disable damaged tags</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <label className="dmg-label" htmlFor="dmg-codes">QR / serial numbers or internal IDs (one per line)</label>
          <textarea
            id="dmg-codes"
            className="form-control"
            rows={5}
            autoFocus
            value={codesText}
            onChange={(e) => { setCodesText(e.target.value); setModalSuccess(""); setModalError(""); }}
            placeholder={"Scan or type the tags, for example\nAAA5028\nE200470C9290602608910112"}
          />
          <div className="d-flex justify-content-between align-items-center mt-2">
            <small className="text-muted">{codes.length} tag(s) entered</small>
            <small className={checkDone && canDisable ? "text-success" : "text-muted"}>
              {codes.length === 0
                ? ""
                : codes.length > MAX_CODES
                  ? `At most ${MAX_CODES} tags at a time`
                  : !checkDone
                    ? "Checking tags…"
                    : canDisable
                      ? `✓ ${activeFound.length} tag(s) ready to disable`
                      : ""}
            </small>
          </div>

          {/* one tag: show its details */}
          {checkDone && codes.length === 1 && check.found.length === 1 && (
            <div className="dmg-tag">
              <dl>
                <dt>QR / Serial</dt><dd>{check.found[0].uniqueSerialNo || "—"}</dd>
                <dt>Internal ID</dt><dd>{check.found[0].internalId || "—"}</dd>
                <dt>Tag box</dt><dd>{check.found[0].tagBoxCode || "—"}</dd>
                <dt>Stage</dt><dd>{STAGES[check.found[0].stage] || check.found[0].stage}{check.found[0].locationCode ? ` (${check.found[0].locationCode})` : ""}</dd>
                <dt>Status</dt><dd>{statusText(check.found[0].status)}</dd>
              </dl>
            </div>
          )}

          {/* wrong IDs: Disable stays off until they are corrected or removed */}
          {checkDone && check.notFound.length > 0 && (
            <div className="dmg-error mt-3 mb-0" role="alert">
              <i className="fas fa-exclamation-circle" style={{ marginTop: 2 }}></i>
              <span>
                {check.notFound.length === 1
                  ? "No tag found with this QR / serial number or internal ID"
                  : `${check.notFound.length} entries are not valid tags`}
                : <b>{check.notFound.slice(0, 15).join(", ")}{check.notFound.length > 15 ? "…" : ""}</b>.
                {" "}Correct or remove {check.notFound.length === 1 ? "it" : "them"} to continue.
              </span>
            </div>
          )}

          {checkDone && check.notFound.length === 0 && alreadyDisabled.length > 0 && (
            <div className="dmg-error mt-3 mb-0" role="status" style={{ color: "#b54708", background: "#fffaeb", borderColor: "#fedf89" }}>
              <i className="fas fa-info-circle" style={{ marginTop: 2 }}></i>
              <span>
                Already disabled: <b>{alreadyDisabled.slice(0, 15).map((t) => t.code).join(", ")}{alreadyDisabled.length > 15 ? "…" : ""}</b>
                {activeFound.length > 0 ? ". Only the active tags will be disabled." : "."}
              </span>
            </div>
          )}

          {checkDone && check.failed && (
            <div className="dmg-error mt-3 mb-0" role="alert">
              <i className="fas fa-exclamation-circle" style={{ marginTop: 2 }}></i>
              <span>{check.failed}</span>
            </div>
          )}

          {modalError && (
            <div className="dmg-error mt-3 mb-0" role="alert">
              <i className="fas fa-exclamation-circle" style={{ marginTop: 2 }}></i>
              <span>{modalError}</span>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-light" onClick={() => setOpen(false)} disabled={busy}>Close</button>
          <button type="button" className="btn btn-danger" onClick={submitDisable} disabled={busy || !canDisable}>
            {busy ? "Saving..." : `Disable ${canDisable ? activeFound.length : ""} tag(s)`}
          </button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export default DamagedTags;
