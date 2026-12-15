import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import $ from "jquery";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

import "datatables.net-dt/js/dataTables.dataTables";

import { can, isEntityUser, getEntitySession } from "../../common/permissions.js";
import { notify } from "../../common/notify.js";

// =====================================================================
// Tag Cycle Details > "Closed cycles" and "Close cycle" tabs.
//   list:   GET  tagCycleReportRoutes/getCycleCloses
//   tags:   GET  tagCycleReportRoutes/getCycleCloseTags/:CycleCloseID
//   check:  POST tagCycleReportRoutes/checkCycleTags   (nothing is changed)
//   close:  POST tagsDatasRoutes/closeRFIDTags         (the same API the app uses)
// Permissions (Profiles > Permissions > Tag Cycle Reports):
//   View = Closed cycles, Add = Close cycle
// =====================================================================

const base = () => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}`;
const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const dash = '<span class="tcc-muted">-</span>';
const CLOCK = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/;
const clockText = (d) => {
  const m = CLOCK.exec(String(d || ""));
  if (!m) return d ? String(d) : "";
  const h = Number(m[4]);
  return `${m[3]}/${m[2]}/${m[1]}, ${h % 12 || 12}:${m[5]}:${m[6]} ${h >= 12 ? "pm" : "am"}`;
};
const MAX_CODES = 500;

// an MLS Point user closes / sees only their own MLS Point
const ownMlsPoint = () => {
  if (!isEntityUser()) return null;
  const s = getEntitySession();
  return s.type === "mls" ? { code: String(s.code || ""), name: s.name || "" } : null;
};

const useMlsPoints = () => {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (ownMlsPoint()) return;
    axios
      .get(`${base()}/tcsmlspointRoutes/getAllActiveMlsPoint`, { skipErrorLog: true })
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.data) ? res.data.data : [];
        setList(rows.filter((r) => r && r.pcc_code).map((r) => ({ code: String(r.pcc_code), name: r.pcc_name || "" })));
      })
      .catch(() => setList([]));
  }, []);
  return list;
};

export const cycleStyles = `
  .tcc-muted { color: #98a2b3; }
  .tcc-filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; margin-bottom: 14px; }
  .tcc-filters label { font-size: 13px; font-weight: 600; color: #374151; display: block; margin-bottom: 4px; }
  .tcc-filters .form-control, .tcc-filters .form-select { min-width: 170px; }
  .tcc-id { font-weight: 700; color: #1f2937; }
  .tcc-count { display: inline-block; min-width: 30px; text-align: center; padding: 2px 9px; border-radius: 12px; background: #eef2ff; color: #3b4cca; font-weight: 700; font-size: 12px; }
  .tcc-steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 16px; }
  .tcc-step { border: 1px solid #e9ecef; border-radius: 10px; padding: 14px 16px; background: #fbfcfe; }
  .tcc-step b { display: block; font-size: 13px; color: #1f2937; margin-bottom: 6px; }
  .tcc-step b span { display: inline-flex; width: 20px; height: 20px; border-radius: 50%; background: #556ee6; color: #fff; font-size: 11px; align-items: center; justify-content: center; margin-right: 6px; }
  .tcc-codes { font-family: Consolas, monospace; font-size: 12.5px; min-height: 150px; }
  .tcc-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  .tcc-chip { border-radius: 999px; padding: 4px 12px; font-size: 12.5px; font-weight: 700; }
  .tcc-chip.ready { background: #e7f8ef; color: #05603a; }
  .tcc-chip.closed { background: #f2f4f7; color: #344054; }
  .tcc-chip.notReady { background: #fff4d6; color: #7a4a00; }
  .tcc-chip.notFound { background: #fdecec; color: #912018; }
  .tcc-chip.duplicate { background: #eef4ff; color: #2e5bba; }
  .tcc-result td, .tcc-result th { font-size: 12.5px; vertical-align: middle; }
  .tcc-result-wrap { max-height: 320px; overflow: auto; border: 1px solid #e9ecef; border-radius: 8px; }
  .tcc-note { font-size: 12.5px; color: #6b7280; }
  .tcc-alert { border-radius: 8px; padding: 10px 14px; font-size: 13px; margin-top: 12px; }
  .tcc-alert.ok { background: #e7f8ef; color: #05603a; }
  .tcc-alert.err { background: #fdecec; color: #912018; }
  .tcc-pop-backdrop { position: fixed; inset: 0; background: rgba(16,24,40,.45); z-index: 1055; display: flex; align-items: flex-start; justify-content: center; padding: 40px 12px; overflow: auto; }
  .tcc-pop { background: #fff; border-radius: 12px; width: 100%; max-width: 900px; box-shadow: 0 20px 50px rgba(16,24,40,.25); }
  .tcc-pop-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; border-bottom: 1px solid #eaecf0; }
  .tcc-pop-body { padding: 16px 18px; }
  [data-theme="dark"] .tcc-step { background: #22314f; border-color: #2a3a57; }
  [data-theme="dark"] .tcc-step b, [data-theme="dark"] .tcc-id { color: #fff; }
  [data-theme="dark"] .tcc-pop { background: #1b2740; color: #dbe5f5; }
`;

// ---------------------------------------------------------------------
// Closed cycles: every cycle close (app and web)
// ---------------------------------------------------------------------
export function ClosedCycles({ reloadKey }) {
  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const filtersRef = useRef({});
  const tagsTableRef = useRef(null);
  const own = ownMlsPoint();
  const mlsPoints = useMlsPoints();

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mls, setMls] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState(null); // { id, mls, count, date }

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";
    const table = $(tableRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      ordering: false,
      paging: true,
      autoWidth: false,
      searchDelay: 500,
      pageLength: 10,
      lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
      language: {
        search: "Search:",
        searchPlaceholder: "Cycle close ID / MLS code",
        emptyTable: "No cycle closes yet",
        zeroRecords: "No matching cycle closes",
        processing: "Loading...",
      },
      ajax: function (d, callback) {
        const limit = d.length > 0 ? d.length : 1000;
        const params = { page: Math.floor(d.start / limit) + 1, limit };
        const search = d.search?.value?.trim();
        if (search) params.search = search;
        const f = filtersRef.current;
        if (f.from) params.from = f.from;
        if (f.to) params.to = f.to;
        const mlsCode = own ? own.code : f.mls;
        if (mlsCode) params.mls = mlsCode;
        axios
          .get(`${base()}/tagCycleReportRoutes/getCycleCloses`, { params })
          .then((res) => {
            const rows = Array.isArray(res.data?.data) ? res.data.data : [];
            const total = Number(res.data?.pagination?.totalRecords ?? rows.length);
            setError("");
            callback({ draw: d.draw, recordsTotal: total, recordsFiltered: total, data: rows });
          })
          .catch((err) => {
            setError(
              err.response?.status === 404
                ? "The cycle close list API is not on the server yet (tagCycleReportRoutes/getCycleCloses)."
                : err.response?.data?.message || err.message || "Unable to load the cycle closes",
            );
            callback({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
          });
      },
      columns: [
        { data: null, render: (x, t, r, meta) => meta.row + meta.settings._iDisplayStart + 1 },
        { data: "CycleCloseID", defaultContent: "", render: (v) => (v ? `<span class="tcc-id">${esc(v)}</span>` : dash) },
        { data: "CycleCloseDate", defaultContent: "", render: (v) => (v ? esc(clockText(v)) : dash) },
        {
          data: "RestorePointID",
          defaultContent: "",
          render: (v, t, r) =>
            v ? `<div class="tag-party"><strong>${esc(v)}</strong>${r.MLSPointName ? ` - ${esc(r.MLSPointName)}` : ""}</div>` : dash,
        },
        { data: "TagsCount", defaultContent: "", render: (v) => `<span class="tcc-count">${esc(v ?? 0)}</span>` },
        { data: "AddedBy", defaultContent: "", render: (v) => (v ? esc(v) : '<span class="tcc-muted">App</span>') },
        {
          data: null,
          render: (x, t, r) =>
            r.Latitude && r.Longitude
              ? `<a href="https://www.google.com/maps?q=${encodeURIComponent(r.Latitude)},${encodeURIComponent(r.Longitude)}" target="_blank" rel="noopener noreferrer">${esc(Number(r.Latitude).toFixed(5))}, ${esc(Number(r.Longitude).toFixed(5))}</a>`
              : dash,
        },
        {
          data: null,
          render: (x, t, r) =>
            `<button type="button" class="btn btn-sm btn-outline-primary tcc-view" data-id="${esc(r.CycleCloseID)}"
               data-mls="${esc(r.RestorePointID || "")}${r.MLSPointName ? ` - ${esc(r.MLSPointName)}` : ""}"
               data-count="${esc(r.TagsCount ?? "")}" data-date="${esc(clockText(r.CycleCloseDate))}"><i class="bx bx-show"></i> View tags</button>`,
        },
      ],
    });
    $(tableRef.current).on("click", ".tcc-view", function () {
      const b = $(this);
      setView({ id: b.attr("data-id"), mls: b.attr("data-mls"), count: b.attr("data-count"), date: b.attr("data-date") });
    });
    dtRef.current = table;
    const el = tableRef.current;
    return () => {
      $(el).off("click", ".tcc-view");
      table.destroy();
      dtRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a cycle closed on the Close cycle tab shows up here at once
  useEffect(() => {
    if (reloadKey && dtRef.current) dtRef.current.ajax.reload(null, false);
  }, [reloadKey]);

  const apply = (e) => {
    e.preventDefault();
    if ((from && !to) || (!from && to)) return setError("Select both From and To date, or leave both empty.");
    if (from && to && from > to) return setError("From date must be on or before To date.");
    filtersRef.current = { from, to, mls };
    if (dtRef.current) dtRef.current.ajax.reload();
  };
  const reset = () => {
    setFrom("");
    setTo("");
    setMls("");
    filtersRef.current = {};
    if (dtRef.current) dtRef.current.search("").ajax.reload();
  };

  // tags of one cycle close (pop-up)
  useEffect(() => {
    if (!view || !tagsTableRef.current) return undefined;
    const table = $(tagsTableRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      ordering: false,
      paging: true,
      pageLength: 10,
      language: { search: "Search:", searchPlaceholder: "Serial no / RFID / box", emptyTable: "No tags", processing: "Loading..." },
      ajax: function (d, callback) {
        const limit = d.length > 0 ? d.length : 1000;
        const params = { page: Math.floor(d.start / limit) + 1, limit };
        if (d.search?.value) params.search = d.search.value;
        axios
          .get(`${base()}/tagCycleReportRoutes/getCycleCloseTags/${encodeURIComponent(view.id)}`, { params })
          .then((res) => {
            const rows = Array.isArray(res.data?.data) ? res.data.data : [];
            const total = Number(res.data?.pagination?.totalRecords ?? rows.length);
            callback({ draw: d.draw, recordsTotal: total, recordsFiltered: total, data: rows });
          })
          .catch(() => callback({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] }));
      },
      columns: [
        { data: null, render: (x, t, r, meta) => meta.row + meta.settings._iDisplayStart + 1 },
        { data: "UniqueSerialNo", defaultContent: "", render: (v) => (v ? `<strong>${esc(v)}</strong>` : dash) },
        { data: "InternalID1", defaultContent: "", render: (v) => (v ? esc(v) : dash) },
        { data: "LastTagBoxCode", defaultContent: "", render: (v) => (v ? esc(v) : dash) },
        { data: "LastCycleNo", defaultContent: "", render: (v) => `<span class="tcc-count">${esc(v ?? "-")}</span>` },
        { data: "CloseDate", defaultContent: "", render: (v) => (v ? esc(clockText(v)) : dash) },
      ],
    });
    return () => table.destroy();
  }, [view]);

  return (
    <div>
      <form className="tcc-filters" onSubmit={apply}>
        <div>
          <label htmlFor="tcc-from">From date</label>
          <input id="tcc-from" type="date" className="form-control" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tcc-to">To date</label>
          <input id="tcc-to" type="date" className="form-control" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {!own && (
          <div>
            <label htmlFor="tcc-mls">MLS Point</label>
            <select id="tcc-mls" className="form-select" value={mls} onChange={(e) => setMls(e.target.value)}>
              <option value="">All MLS Points</option>
              {mlsPoints.map((p) => (
                <option key={p.code} value={p.code}>{p.code}{p.name ? ` - ${p.name}` : ""}</option>
              ))}
            </select>
          </div>
        )}
        <button type="submit" className="btn btn-primary"><i className="fa fa-filter me-1" /> Apply</button>
        <button type="button" className="btn btn-light" onClick={reset}>Reset</button>
      </form>
      {error && <div className="tcr-error mb-3"><i className="fas fa-exclamation-circle" />{error}</div>}
      <div className="table-responsive">
        <table ref={tableRef} className="table table-bordered table-hover w-100 tcr-table">
          <thead>
            <tr>
              <th>Sl No</th>
              <th>Cycle Close ID</th>
              <th>Closed On</th>
              <th>MLS Point</th>
              <th>Tags</th>
              <th>Closed By</th>
              <th>Location</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>

      {view && (
        <div className="tcc-pop-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setView(null)}>
          {/* "modal" class: the global Excel / PDF / Print buttons skip pop-up tables */}
          <div className="tcc-pop modal" style={{ display: "block", position: "relative", inset: "auto", height: "auto", overflow: "visible", zIndex: "auto" }}>
            <div className="tcc-pop-head">
              <div>
                <h5 className="mb-0">Tags closed in {view.id}</h5>
                <small className="text-muted">{view.mls} · {view.date} · {view.count} tag(s)</small>
              </div>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setView(null)} />
            </div>
            <div className="tcc-pop-body">
              <table ref={tagsTableRef} className="table table-bordered w-100 tcr-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Unique Serial No</th>
                    <th>RFID</th>
                    <th>Last Tag Box</th>
                    <th>Last Cycle No</th>
                    <th>Closed On</th>
                  </tr>
                </thead>
                <tbody></tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Close cycle: tags that reached the Fair Price Shop go back to the MLS Point
// ---------------------------------------------------------------------
const STATE_TEXT = {
  ready: "Ready to close",
  closed: "Already closed / not sent out",
  notReady: "Not at Fair Price Shop yet",
  notFound: "Not found",
  duplicate: "Entered twice",
};

const splitCodes = (text) => [...new Set(String(text || "").split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean))];

// browser location (optional): saved with the cycle close like the app does
const getLocation = () =>
  new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    const timer = setTimeout(() => resolve(null), 5000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(timer);
        resolve({ lat: Number(p.coords.latitude.toFixed(7)), lng: Number(p.coords.longitude.toFixed(7)) });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 },
    );
  });

export function CloseCycle({ onClosed }) {
  const own = ownMlsPoint();
  const mlsPoints = useMlsPoints();
  const [mls, setMls] = useState(own ? own.code : "");
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState(null); // { codesKey, data, summary }
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [closing, setClosing] = useState(false);
  const [result, setResult] = useState(null);

  const codes = useMemo(() => splitCodes(text), [text]);
  const codesKey = codes.join("|");
  const checked = check && check.codesKey === codesKey;
  const ready = checked ? check.data.filter((r) => r.state === "ready") : [];
  const mlsLabel = own
    ? `${own.code}${own.name ? ` - ${own.name}` : ""}`
    : (() => {
        const p = mlsPoints.find((x) => x.code === mls);
        return p ? `${p.code}${p.name ? ` - ${p.name}` : ""}` : mls;
      })();

  const runCheck = async () => {
    setError("");
    setResult(null);
    if (!codes.length) return setError("Enter the QR / serial numbers or RFIDs of the tags, one per line.");
    if (codes.length > MAX_CODES) return setError(`At most ${MAX_CODES} tags at a time.`);
    setChecking(true);
    try {
      const res = await axios.post(`${base()}/tagCycleReportRoutes/checkCycleTags`, { codes });
      setCheck({ codesKey, data: res.data?.data || [], summary: res.data?.summary || {} });
    } catch (err) {
      setCheck(null);
      setError(
        err.response?.status === 404 && !err.response?.data?.success
          ? "The check API is not on the server yet (tagCycleReportRoutes/checkCycleTags)."
          : err.response?.data?.message || err.message || "Could not check the tags",
      );
    } finally {
      setChecking(false);
    }
  };

  const doClose = async () => {
    setClosing(true);
    setError("");
    try {
      const loc = await getLocation();
      const TAGS = ready.map((r) => r.InternalID1);
      const res = await axios.post(`${base()}/tagsDatasRoutes/closeRFIDTags`, {
        TOTAL_TAGS: TAGS.length,
        MLSPointID: own ? own.code : mls,
        TAGS,
        Latitude: loc ? loc.lat : null,
        Longitude: loc ? loc.lng : null,
        AddedBy: String(localStorage.getItem("USER_USERNAME") || "").slice(0, 20),
      });
      const d = res.data || {};
      setConfirm(false);
      if (d.success) {
        setResult({ ok: true, id: d.CycleCloseID, count: d.updatedTagsCount, notUpdated: d.notUpdatedTags || [], message: d.message });
        notify.success(d.CycleCloseID ? `Cycle closed: ${d.CycleCloseID} (${d.updatedTagsCount} tags)` : d.message || "Done");
        setText("");
        setCheck(null);
        if (onClosed) onClosed();
      } else {
        setResult({ ok: false, message: d.message || "No tags were closed", notUpdated: d.notUpdatedTags || [] });
      }
    } catch (err) {
      setConfirm(false);
      setError(err.response?.data?.message || err.message || "Unable to close the cycle");
    } finally {
      setClosing(false);
    }
  };

  const canClose = checked && ready.length >= 2 && (own || mls) && !closing;
  const order = { ready: 0, notReady: 1, notFound: 2, closed: 3, duplicate: 4 };

  return (
    <div>
      <div className="tcc-steps">
        <div className="tcc-step">
          <b><span>1</span>MLS Point the tags go back to</b>
          {own ? (
            <div className="fw-semibold">{mlsLabel}</div>
          ) : (
            <select className="form-select" value={mls} onChange={(e) => setMls(e.target.value)} aria-label="MLS Point">
              <option value="">Select the MLS Point</option>
              {mlsPoints.map((p) => (
                <option key={p.code} value={p.code}>{p.code}{p.name ? ` - ${p.name}` : ""}</option>
              ))}
            </select>
          )}
        </div>
        <div className="tcc-step">
          <b><span>2</span>Tags</b>
          <div className="tcc-note">QR / serial numbers or RFIDs, one per line (or separated by commas). Up to {MAX_CODES}.</div>
        </div>
        <div className="tcc-step">
          <b><span>3</span>Check, then close</b>
          <div className="tcc-note">Only tags that reached the Fair Price Shop are closed. Same rules as the mobile app.</div>
        </div>
      </div>

      <textarea
        className="form-control tcc-codes"
        placeholder={"APRFID-00000001\nAPRFID-00000002\nE20048FBEA32CECA56F89118"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Tags to close"
      />
      <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
        <button type="button" className="btn btn-outline-primary" onClick={runCheck} disabled={checking || closing || !codes.length}>
          <i className={`fa ${checking ? "fa-spinner fa-spin" : "fa-search"} me-1`} /> Check {codes.length ? `${codes.length} tag(s)` : "tags"}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)} disabled={!canClose}>
          <i className="fa fa-sync-alt me-1" /> Close cycle{ready.length ? ` for ${ready.length} tag(s)` : ""}
        </button>
        {checked && ready.length === 1 && (
          <span className="tcc-note text-danger">At least 2 ready tags are needed for a cycle close.</span>
        )}
        {checked && ready.length >= 2 && !own && !mls && <span className="tcc-note text-danger">Select the MLS Point.</span>}
        {!checked && check && <span className="tcc-note">The list changed: check again.</span>}
      </div>

      {error && <div className="tcc-alert err"><i className="fas fa-exclamation-circle me-1" />{error}</div>}

      {checked && (
        <>
          <div className="tcc-chips">
            {Object.keys(STATE_TEXT).map((k) =>
              check.summary[k] ? (
                <span key={k} className={`tcc-chip ${k}`}>{STATE_TEXT[k]}: {check.summary[k]}</span>
              ) : null,
            )}
          </div>
          <div className="tcc-result-wrap">
            <table className="table table-sm mb-0 tcc-result">
              <thead>
                <tr>
                  <th>Entered</th>
                  <th>Serial No</th>
                  <th>RFID</th>
                  <th>Tag Box</th>
                  <th>Cycle No</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {[...check.data].sort((a, b) => order[a.state] - order[b.state]).map((r) => (
                  <tr key={r.code}>
                    <td>{r.code}</td>
                    <td>{r.UniqueSerialNo || "-"}</td>
                    <td>{r.InternalID1 || "-"}</td>
                    <td>{r.TagBoxCode || "-"}</td>
                    <td>{r.CycleNo ?? "-"}</td>
                    <td>
                      <span className={`tcc-chip ${r.state}`}>{STATE_TEXT[r.state] || r.state}</span>
                      {r.missing && r.missing.length ? <div className="tcc-note mt-1">Missing: {r.missing.join(", ")}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {result && (
        <div className={`tcc-alert ${result.ok ? "ok" : "err"}`}>
          {result.ok && result.id ? (
            <>
              <i className="fa fa-check-circle me-1" /> Cycle closed: <b>{result.id}</b>, {result.count} tag(s) are back at {mlsLabel}.
            </>
          ) : (
            result.message
          )}
          {result.notUpdated.length > 0 && (
            <div className="mt-1">
              Not closed: {result.notUpdated.slice(0, 10).map((t) => `${t.RFID} (${t.reason})`).join(", ")}
              {result.notUpdated.length > 10 ? ` and ${result.notUpdated.length - 10} more` : ""}
            </div>
          )}
        </div>
      )}

      <Modal animation={false} show={confirm} onHide={() => !closing && setConfirm(false)} centered>
        <Modal.Header closeButton={!closing}>
          <Modal.Title style={{ fontSize: 17 }}>Close the cycle?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">
            <b>{ready.length}</b> tag(s) go back to <b>{mlsLabel}</b> and start the next cycle.
          </p>
          <p className="tcc-note mb-0">
            Their Rice Mill, Godown, MLS Point, Fair Price Shop and Tag Box are cleared and the cycle number goes up by 1.
            This cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={doClose} disabled={closing}>
            {closing ? "Closing..." : "Close cycle"}
          </Button>
          <Button variant="secondary" onClick={() => setConfirm(false)} disabled={closing}>Cancel</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export const canSeeClosedCycles = () => can("Reports", "view");
export const canCloseCycle = () => can("Reports", "add");
