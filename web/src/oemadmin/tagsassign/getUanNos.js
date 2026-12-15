import React, { useEffect, useRef, useState } from "react";
import axios from "axios";

import { isEntityUser, getEntitySession } from "../../common/permissions.js";
import { notify } from "../../common/notify.js";

// =====================================================================
// "Get UAN Nos" on the Pending UANs page: calls the server's getPendingUans
// for the selected place (or every place, one after another).
//   Rice Mill     GET /getMillsPendingUans/getPendingUans/:season/:millerId
//   Buffer Godown GET /getGodownPendingUans/getPendingUans/:season/:godownId
//   FPS           GET /getFPSPendingUans/getPendingUans/:season/:godownId
// The server pulls the UANs from APSCSCL, saves the new ones and makes the
// CMR child tables. (The FPS API only reads what is already saved.)
// =====================================================================

const base = () => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}`;

const SOURCES = {
  MILL: {
    label: "Rice Mill",
    api: "getMillsPendingUans/getPendingUans",
    list: "tcsRiceMillRoutes/getActiveRiceMills",
    entityType: "ricemill",
  },
  GODOWN: {
    label: "Buffer Godown",
    api: "getGodownPendingUans/getPendingUans",
    list: "tcsDownRoutes/getAllActiveGodowns",
    entityType: "godown",
  },
  FPS: {
    label: "Fair Price Shop",
    api: "getFPSPendingUans/getPendingUans",
    list: "tcsfpspointRoutes/getAllActiveRationShop",
    entityType: "fps",
  },
};

const SEASON_KEY = "UAN_PULL_SEASON";

const styles = `
  .guan-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
  .guan-row .form-control, .guan-row .form-select { min-width: 150px; }
  .guan-place { min-width: 280px !important; }
  .guan-all { display: block; font-size: 12.5px; color: #374151; margin-top: 6px; cursor: pointer; }
  .guan-all input { accent-color: #1d3a8f; }
  .guan-progress { height: 8px; border-radius: 6px; background: #eef2ff; overflow: hidden; margin-top: 12px; }
  .guan-progress > div { height: 100%; background: #1d3a8f; transition: width .2s; }
  .guan-sum { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .guan-chip { border-radius: 999px; padding: 4px 12px; font-size: 12.5px; font-weight: 700; background: #f2f4f7; color: #344054; }
  .guan-chip.ok { background: #e7f8ef; color: #05603a; }
  .guan-chip.new { background: #eef4ff; color: #2e5bba; }
  .guan-chip.err { background: #fdecec; color: #912018; }
  .guan-fail { margin-top: 10px; font-size: 12.5px; color: #912018; max-height: 140px; overflow: auto; }
  .guan-note { font-size: 12.5px; color: #6b7280; margin-top: 8px; }
`;

const listOf = (d) => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []);

export default function GetUanNos({ type, defaultSeason, onDone }) {
  const src = SOURCES[type] || SOURCES.MILL;
  const session = isEntityUser() ? getEntitySession() : null;
  // a supply chain user on their own tab: only their own place
  const ownCode = session && session.type === src.entityType ? String(session.code || "") : "";

  const [places, setPlaces] = useState([]);
  const [place, setPlace] = useState("");
  const [allPlaces, setAllPlaces] = useState(false);
  const [season, setSeason] = useState(defaultSeason || localStorage.getItem(SEASON_KEY) || "");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total }
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const stopRef = useRef(false);

  // places of this tab
  useEffect(() => {
    setPlace(ownCode || "");
    setAllPlaces(false);
    setSummary(null);
    setError("");
    setProgress(null);
    if (ownCode) {
      setPlaces([{ code: ownCode, name: session.name || "" }]);
      return;
    }
    let alive = true;
    axios
      .get(`${base()}/${src.list}`, { skipErrorLog: true })
      .then((res) => {
        if (!alive) return;
        setPlaces(
          listOf(res.data)
            .filter((r) => r && r.pcc_code)
            .map((r) => ({ code: String(r.pcc_code), name: r.pcc_name || "" })),
        );
      })
      .catch(() => alive && setPlaces([]));
    return () => {
      alive = false;
    };
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  const callOne = async (s, code) => {
    try {
      const res = await axios.get(`${base()}/${src.api}/${encodeURIComponent(s)}/${encodeURIComponent(code)}`, {
        timeout: 60000,
      });
      const d = res.data || {};
      if (d.success === false) return { code, ok: false, message: d.message || "Failed" };
      return {
        code,
        ok: true,
        fetched: Number(d.totalFetched) || 0,
        inserted: Number(d.inserted) || 0,
        skipped: Number(d.skipped) || 0,
        pending: Number(d.returned) || 0,
        tables: Number(d.cmrTables?.created) || 0,
      };
    } catch (err) {
      const d = err.response?.data || {};
      const message =
        err.response?.status === 404 && !d.message
          ? "API not found on the server"
          : d.message || (d.step ? `${d.step} failed` : "") || err.message || "Request failed";
      return { code, ok: false, message };
    }
  };

  const run = async () => {
    setError("");
    setSummary(null);
    const s = season.trim();
    if (!s) return setError("Enter the season, e.g. KMS-26.");
    // "204201401" or "204201401 - Mill name": the ID is the part before " - "
    const typed = String(place || "").split(" - ")[0].trim();
    if (!allPlaces && !typed) return setError(`Enter or select the ${src.label} ID.`);
    if (!allPlaces && !/^[A-Za-z0-9/_-]{1,30}$/.test(typed)) {
      return setError(`${src.label} ID: letters and numbers only (e.g. 204201401).`);
    }
    const codes = allPlaces ? places.map((p) => p.code) : [typed];
    if (!codes.length) return setError(`No ${src.label} found.`);
    localStorage.setItem(SEASON_KEY, s);

    stopRef.current = false;
    setRunning(true);
    setProgress({ done: 0, total: codes.length });
    const results = [];
    // one place at a time, so the APSCSCL server is not flooded
    for (let i = 0; i < codes.length; i++) {
      if (stopRef.current) break;
      results.push(await callOne(s, codes[i]));
      setProgress({ done: i + 1, total: codes.length });
    }
    setRunning(false);

    const ok = results.filter((r) => r.ok);
    const failed = results.filter((r) => !r.ok);
    const sum = (k) => ok.reduce((a, r) => a + (r[k] || 0), 0);
    const result = {
      places: results.length,
      stopped: stopRef.current && results.length < codes.length,
      fetched: sum("fetched"),
      inserted: sum("inserted"),
      skipped: sum("skipped"),
      pending: sum("pending"),
      tables: sum("tables"),
      failed,
    };
    setSummary(result);
    if (failed.length === results.length) notify.error(`Get UAN Nos failed: ${failed[0]?.message || "error"}`);
    else notify.success(`UAN Nos updated: ${result.inserted} new, ${result.tables} CMR table(s) created`);
    if (onDone) onDone();
  };

  const nameOf = (code) => {
    const p = places.find((x) => x.code === code);
    return p && p.name ? `${code} - ${p.name}` : code;
  };
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="card puan-card">
      <style>{styles}</style>
      <div className="card-header">
        <h5 className="puan-title"><i className="bx bx-download me-1"></i>Get UAN Nos ({src.label})</h5>
        <p className="puan-subtitle">
          Pulls the UAN numbers from APSCSCL for the season, saves the new ones and creates their CMR tables.
        </p>
      </div>
      <div className="card-body">
        <div className="guan-row">
          <div>
            <label className="puan-label" htmlFor="guan-season">Season</label>
            <input
              id="guan-season"
              type="text"
              className="form-control"
              placeholder="e.g. KMS-26"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              disabled={running}
            />
          </div>
          <div>
            <label className="puan-label" htmlFor="guan-place">{src.label} ID</label>
            {/* type the ID, or pick it from the list that opens while typing */}
            <input
              id="guan-place"
              type="text"
              className="form-control guan-place"
              list="guan-place-list"
              placeholder={`Type or select the ${src.label} ID`}
              value={allPlaces ? "" : place}
              onChange={(e) => setPlace(e.target.value)}
              disabled={running || !!ownCode || allPlaces}
              autoComplete="off"
            />
            <datalist id="guan-place-list">
              {/* the value itself is "ID - name", so every browser shows the ID
                  (Firefox shows only the text of an option); on Get UAN Nos only
                  the ID part is sent */}
              {places.map((p) => (
                <option key={p.code} value={p.name ? `${p.code} - ${p.name}` : p.code} />
              ))}
            </datalist>
            {!ownCode && places.length > 1 && (
              <label className="guan-all">
                <input
                  type="checkbox"
                  checked={allPlaces}
                  onChange={(e) => setAllPlaces(e.target.checked)}
                  disabled={running}
                />{" "}
                All {src.label}s ({places.length})
              </label>
            )}
          </div>
          <button type="button" className="btn btn-primary" onClick={run} disabled={running}>
            <i className={`fa ${running ? "fa-spinner fa-spin" : "fa-cloud-download-alt"} me-1`}></i>
            {running ? "Getting UAN Nos..." : "Get UAN Nos"}
          </button>
          {running && allPlaces && (
            <button type="button" className="btn btn-light" onClick={() => (stopRef.current = true)}>
              Stop
            </button>
          )}
        </div>

        {type === "FPS" && (
          <div className="guan-note">
            For Fair Price Shops the server reads the UANs already saved (it does not call APSCSCL) and creates the
            missing CMR tables.
          </div>
        )}

        {error && (
          <div className="puan-error mt-3 mb-0" role="alert">
            <i className="fas fa-exclamation-circle"></i>
            {error}
          </div>
        )}

        {progress && (running || summary) && (
          <>
            <div className="guan-progress" aria-label="progress">
              <div style={{ width: `${pct}%` }} />
            </div>
            <div className="guan-note">
              {progress.done} of {progress.total} {src.label}(s) done
            </div>
          </>
        )}

        {summary && (
          <>
            <div className="guan-sum">
              <span className="guan-chip">Places: {summary.places}{summary.stopped ? " (stopped)" : ""}</span>
              <span className="guan-chip">Received: {summary.fetched}</span>
              <span className="guan-chip new">New saved: {summary.inserted}</span>
              <span className="guan-chip">Already saved: {summary.skipped}</span>
              <span className="guan-chip">Pending: {summary.pending}</span>
              <span className="guan-chip ok">CMR tables created: {summary.tables}</span>
              {summary.failed.length > 0 && <span className="guan-chip err">Failed: {summary.failed.length}</span>}
            </div>
            {summary.failed.length > 0 && (
              <div className="guan-fail">
                {summary.failed.slice(0, 50).map((f) => (
                  <div key={f.code}>{nameOf(f.code)}: {f.message}</div>
                ))}
                {summary.failed.length > 50 && <div>and {summary.failed.length - 50} more</div>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
