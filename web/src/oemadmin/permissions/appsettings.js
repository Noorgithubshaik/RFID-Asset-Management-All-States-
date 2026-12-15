import React, { useState, useEffect, useCallback } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import axios from "axios";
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
import { applyConsoleMode } from "./../../common/consoleSilencer.js";

// Profiles > Settings: application settings (tag box settings, auto logout).
// All of them are stored in the settings table (row Status = '1').
// Same look as the Roles page.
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

function OEMAppSettings() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  let current = new Date();
  // Only SuperAdmin can change these settings
  const isSuperAdmin = localStorage.getItem("USER_ROLE") === "SuperAdmin";

  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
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
        FormName: "OEMAppSettings",
        FunctionName: FunctionName,
        Added_On: current,
      });
    } catch (e2) {
      // ignore secondary failure while logging
    }
    console.log(ex);
  };

  // ---- Tag box settings (max tags per box + box code format) ----
  const BOX_DATE_OPTIONS = [
    { value: "YYMM", label: "Year + month (YYMM) - restarts every month" },
    { value: "YYYYMM", label: "Full year + month (YYYYMM) - restarts every month" },
    { value: "YYMMDD", label: "Year + month + day (YYMMDD) - restarts every day" },
    { value: "NONE", label: "No date - never restarts" },
  ];
  const [boxSettings, setBoxSettings] = useState(null); // saved values from the server
  const [boxDraft, setBoxDraft] = useState({ MaxCount: "", BoxPrefix: "", BoxDateFormat: "YYMM", BoxDigits: "" });
  const [boxLoading, setBoxLoading] = useState(false);
  const [boxSaving, setBoxSaving] = useState(false);
  const [boxResult, setBoxResult] = useState(null); // { type: "success" | "error", text }

  const loadBoxSettings = useCallback(async () => {
    setBoxLoading(true);
    try {
      const response = await axios.get(`http://${API_HOST}:${API_PORT}/settingsRoutes/getTagBoxSettings`);
      const d = response.data?.data;
      if (!d) throw new Error(response.data?.message || "No settings");
      setBoxSettings(d);
      setBoxDraft({
        MaxCount: String(d.MaxCount ?? ""),
        BoxPrefix: d.BoxPrefix ?? "",
        BoxDateFormat: d.BoxDateFormat || "YYMM",
        BoxDigits: String(d.BoxDigits ?? ""),
      });
    } catch (ex) {
      setBoxSettings(null);
      setBoxResult({
        type: "error",
        text:
          ex.response?.status === 404 && !ex.response?.data?.message
            ? "Tag box settings API not found on the server (settingsRoutes/getTagBoxSettings)."
            : ex.response?.data?.message || "Unable to load tag box settings",
      });
      logError("loadBoxSettings", ex);
    } finally {
      setBoxLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [API_HOST, API_PORT]);

  useEffect(() => {
    if (isSuperAdmin) loadBoxSettings();
  }, [isSuperAdmin, loadBoxSettings]);

  // ---- Browser console on / off (settings.ConsoleSilent) ----
  const [consoleSilent, setConsoleSilent] = useState(null); // null = not loaded
  const [consoleError, setConsoleError] = useState("");
  const [consoleSaving, setConsoleSaving] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) return;
    axios
      .get(`http://${API_HOST}:${API_PORT}/settingsRoutes/getConsoleMode`)
      .then((r) => {
        if (typeof r.data?.ConsoleSilent !== "boolean") throw new Error("Unexpected response");
        setConsoleSilent(r.data.ConsoleSilent);
      })
      .catch((ex) =>
        setConsoleError(
          ex.response?.status === 404
            ? "Console setting API not found on the server (settingsRoutes/getConsoleMode)."
            : "Unable to read the console setting.",
        ),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin]);

  const toggleConsole = async () => {
    const next = !consoleSilent;
    setConsoleSaving(true);
    try {
      const r = await axios.post(`http://${API_HOST}:${API_PORT}/settingsRoutes/updateConsoleMode`, {
        ConsoleSilent: next,
        UserRole: localStorage.getItem("USER_ROLE") || "",
        UserName: localStorage.getItem("USER_USERNAME") || "",
      });
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      const saved = Boolean(r.data.ConsoleSilent);
      setConsoleSilent(saved);
      applyConsoleMode(saved); // this browser at once; others when they open a page
      notify.success(
        saved
          ? "Console silenced. Our pages no longer print anything in the browser console."
          : "Console on again. Messages are printed in the browser console.",
      );
    } catch (ex) {
      notify.error(errorText(ex, "Unable to change the console setting"));
    } finally {
      setConsoleSaving(false);
    }
  };

  // ---- API login check (settings.ApiTokenMode: off | report | enforce) ----
  const [tokenMode, setTokenMode] = useState(null); // null = not loaded
  const [tokenMissing, setTokenMissing] = useState([]);
  const [tokenError, setTokenError] = useState("");
  const [tokenSaving, setTokenSaving] = useState(false);
  const [tokenConfirm, setTokenConfirm] = useState(null); // mode waiting for "Yes"

  const loadTokenMode = useCallback(async () => {
    setTokenError("");
    try {
      const r = await axios.get(`http://${API_HOST}:${API_PORT}/apiAuthRoutes/getMode`);
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      setTokenMode(r.data.mode);
      setTokenMissing(Array.isArray(r.data.missing) ? r.data.missing : []);
    } catch (ex) {
      setTokenMode(null);
      setTokenError(
        ex.response?.status === 404
          ? "API login check not found on the server (apiAuthRoutes). Paste the api_token files and restart."
          : ex.response?.status === 403
            ? "Sign out and sign in again once (your session has no login token yet)."
            : errorText(ex, "Unable to read the API login check"),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [API_HOST, API_PORT]);

  useEffect(() => {
    if (isSuperAdmin) loadTokenMode();
  }, [isSuperAdmin, loadTokenMode]);

  const saveTokenMode = async (mode) => {
    setTokenSaving(true);
    try {
      const r = await axios.post(`http://${API_HOST}:${API_PORT}/apiAuthRoutes/setMode`, { mode });
      if (!r.data?.success) throw Object.assign(new Error(r.data?.message), { response: r });
      setTokenMode(r.data.mode);
      setTokenConfirm(null);
      notify.success(
        {
          off: "API login check is OFF.",
          report: "API login check: Report only. Nothing is blocked; calls without a login are listed below.",
          enforce: "API login check is ENFORCED. Calls without a valid login are refused.",
        }[r.data.mode],
      );
    } catch (ex) {
      notify.error(errorText(ex, "Unable to change the API login check"));
    } finally {
      setTokenSaving(false);
    }
  };

  const clearTokenMissing = async () => {
    try {
      await axios.post(`http://${API_HOST}:${API_PORT}/apiAuthRoutes/clearMissing`, {});
      setTokenMissing([]);
    } catch (ex) {
      notify.error(errorText(ex, "Unable to clear the list"));
    }
  };

  // ---- Auto logout (settings.SessionTimeoutMinutes / SessionTimeoutEnabled) ----
  const TIMEOUT_OPTIONS = [1, 5, 10, 15, 20, 30, 45, 60, 90, 120];
  const [timeoutMinutes, setTimeoutMinutes] = useState(10);
  const [timeoutEnabled, setTimeoutEnabled] = useState(true);
  const [timeoutSaved, setTimeoutSaved] = useState(null); // { timeoutMinutes, enabled } from the server
  const [timeoutLoading, setTimeoutLoading] = useState(false);
  const [timeoutSaving, setTimeoutSaving] = useState(false);
  const [timeoutError, setTimeoutError] = useState("");

  const loadSessionTimeout = useCallback(async () => {
    setTimeoutLoading(true);
    setTimeoutError("");
    try {
      const response = await axios.get(`http://${API_HOST}:${API_PORT}/sessionTimeoutRoutes/getSessionTimeout`);
      const data = response.data || {};
      const minutes = Number(data.timeoutMinutes);
      const saved = {
        timeoutMinutes: Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440 ? minutes : 10,
        enabled: data.enabled !== false && data.enabled !== 0,
      };
      setTimeoutSaved(saved);
      setTimeoutMinutes(saved.timeoutMinutes);
      setTimeoutEnabled(saved.enabled);
    } catch (ex) {
      setTimeoutSaved(null);
      setTimeoutError(errorText(ex, "Unable to load the auto logout setting"));
      logError("loadSessionTimeout", ex);
    } finally {
      setTimeoutLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [API_HOST, API_PORT]);

  useEffect(() => {
    if (isSuperAdmin) loadSessionTimeout();
  }, [isSuperAdmin, loadSessionTimeout]);

  const saveSessionTimeout = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setTimeoutSaving(true);
    try {
      const response = await axios.post(`http://${API_HOST}:${API_PORT}/sessionTimeoutRoutes/saveSessionTimeout`, {
        timeoutMinutes: Number(timeoutMinutes),
        enabled: Boolean(timeoutEnabled),
      });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      const saved = {
        timeoutMinutes: Number(response.data?.timeoutMinutes ?? timeoutMinutes),
        enabled: response.data?.enabled !== false && response.data?.enabled !== 0,
      };
      setTimeoutSaved(saved);
      setTimeoutMinutes(saved.timeoutMinutes);
      setTimeoutEnabled(saved.enabled);
      // the running auto logout timer picks this up at once
      localStorage.setItem("RM_AUTO_LOGOUT_SETTINGS", JSON.stringify(saved));
      window.dispatchEvent(new Event("rm-auto-logout-settings-updated"));
      notify.success(
        saved.enabled
          ? `Auto logout saved: users are logged out after ${saved.timeoutMinutes} minute(s) of no activity.`
          : "Auto logout saved: switched off for all users.",
      );
    } catch (ex) {
      notify.error(errorText(ex, "Unable to save the auto logout setting"));
      logError("saveSessionTimeout", ex);
    } finally {
      setTimeoutSaving(false);
    }
  };

  // example box code for the values typed (today's date, running number 1)
  const boxPreview = () => {
    const now = new Date();
    const yyyy = String(now.getFullYear());
    const yy = yyyy.slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const part = { YYMM: yy + mm, YYYYMM: yyyy + mm, YYMMDD: yy + mm + dd, NONE: "" }[boxDraft.BoxDateFormat] ?? "";
    const digits = Math.min(Math.max(Number(boxDraft.BoxDigits) || 1, 1), 8);
    return `${String(boxDraft.BoxPrefix || "").toUpperCase()}${part}${"1".padStart(digits, "0")}`;
  };

  const saveBoxSettings = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setBoxSaving(true);
    setBoxResult(null);
    try {
      const response = await axios.post(`http://${API_HOST}:${API_PORT}/settingsRoutes/updateTagBoxSettings`, {
        MaxCount: boxDraft.MaxCount,
        BoxPrefix: String(boxDraft.BoxPrefix || "").trim().toUpperCase(),
        BoxDateFormat: boxDraft.BoxDateFormat,
        BoxDigits: boxDraft.BoxDigits,
        UserRole: localStorage.getItem("USER_ROLE") || "",
      });
      if (response.data?.success === false) throw Object.assign(new Error(response.data.message), { response });
      const d = response.data?.data;
      if (d) setBoxSettings(d);
      setBoxResult({
        type: "success",
        text: `Saved. Max ${d?.MaxCount} tags per box; next new box code: ${d?.nextBoxCode || boxPreview()}.`,
      });
    } catch (ex) {
      setBoxResult({ type: "error", text: ex.response?.data?.message || "Unable to save tag box settings" });
      logError("saveBoxSettings", ex);
    } finally {
      setBoxSaving(false);
    }
  };


  return (
    <div>
      <style>{pageStyles}</style>

      <Helmet>
        <title>Settings</title>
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
                      <h4 className="mb-0 font-size-18">Settings</h4>
                      <span className="prm-date">{date}</span>
                    </div>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="#!">Profiles</a>
                        </li>
                        <li className="breadcrumb-item active">Settings</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Tag box settings ---------- */}
              {isSuperAdmin && (
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <form autoComplete="off" onSubmit={saveBoxSettings}>
                      <div className="card prm-card">
                        <div className="card-header">
                          <div>
                            <h5 className="prm-title">Tag box settings</h5>
                            <p className="prm-subtitle">
                              Maximum RFID tags in one box and the format of new tag box codes.
                            </p>
                          </div>
                          {boxSettings && (
                            <span className="prm-badge">
                              <i className="fas fa-box"></i>
                              Next box: {boxSettings.nextBoxCode}
                            </span>
                          )}
                        </div>
                        <div className="card-body">
                          {boxResult && (
                            <div
                              className={`alert ${boxResult.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2`}
                              role={boxResult.type === "success" ? "status" : "alert"}
                            >
                              <div>{boxResult.text}</div>
                              <button type="button" className="btn-close" aria-label="Close" onClick={() => setBoxResult(null)}></button>
                            </div>
                          )}

                          {boxLoading && !boxSettings ? (
                            <div className="prm-muted">Loading...</div>
                          ) : (
                            <>
                              <div className="row">
                                <div className="col-md-4 mb-3">
                                  <label className="prm-label">
                                    Max tags per box <span className="text-danger">*</span>
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={1000}
                                    className="form-control"
                                    value={boxDraft.MaxCount}
                                    onChange={(e) => setBoxDraft({ ...boxDraft, MaxCount: e.target.value })}
                                    disabled={!boxSettings}
                                  />
                                </div>
                                <div className="col-md-4 mb-3">
                                  <label className="prm-label">Box prefix</label>
                                  <input
                                    type="text"
                                    maxLength={10}
                                    className="form-control"
                                    value={boxDraft.BoxPrefix}
                                    onChange={(e) =>
                                      setBoxDraft({ ...boxDraft, BoxPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })
                                    }
                                    placeholder="e.g. B"
                                    disabled={!boxSettings}
                                  />
                                </div>
                                <div className="col-md-4 mb-3">
                                  <label className="prm-label">
                                    Running number digits <span className="text-danger">*</span>
                                  </label>
                                  <input
                                    type="number"
                                    min={3}
                                    max={8}
                                    className="form-control"
                                    value={boxDraft.BoxDigits}
                                    onChange={(e) => setBoxDraft({ ...boxDraft, BoxDigits: e.target.value })}
                                    disabled={!boxSettings}
                                  />
                                </div>
                                <div className="col-md-8 mb-3">
                                  <label className="prm-label">Date part</label>
                                  <select
                                    className="form-select"
                                    value={boxDraft.BoxDateFormat}
                                    onChange={(e) => setBoxDraft({ ...boxDraft, BoxDateFormat: e.target.value })}
                                    disabled={!boxSettings}
                                  >
                                    {BOX_DATE_OPTIONS.map((o) => (
                                      <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="col-md-4 mb-3">
                                  <label className="prm-label">Preview (first box today)</label>
                                  <div className="form-control-plaintext fw-bold">{boxPreview()}</div>
                                </div>
                              </div>
                              <div className="prm-muted">
                                Existing tag boxes keep their codes. New boxes use this format and continue
                                after the highest box already in it. Changing the max count applies to boxes
                                filled from now on.
                              </div>
                            </>
                          )}
                        </div>
                        <div className="card-footer">
                          <div className="prm-actions">
                            <button type="submit" className="btn btn-primary w-md" disabled={!boxSettings || boxSaving}>
                              <i className="fas fa-save me-1"></i>
                              {boxSaving ? "Saving..." : "Save tag box settings"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-light"
                              onClick={() => {
                                setBoxResult(null);
                                loadBoxSettings();
                              }}
                              disabled={boxLoading || boxSaving}
                            >
                              Reset
                            </button>
                          </div>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* ---------- API login check (token on every API) ---------- */}
              {isSuperAdmin && (
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title">API login check</h5>
                          <p className="prm-subtitle">
                            The server checks that every API call comes from a signed-in user (login token).
                          </p>
                        </div>
                        {tokenMode && (
                          <span className="prm-badge">
                            <i className={`fas ${tokenMode === "enforce" ? "fa-lock" : tokenMode === "report" ? "fa-eye" : "fa-lock-open"}`}></i>
                            {{ off: "Off", report: "Report only", enforce: "Enforced" }[tokenMode]}
                          </span>
                        )}
                      </div>
                      <div className="card-body">
                        {tokenMode === null ? (
                          <div className={tokenError ? "text-danger small" : "prm-muted"}>{tokenError || "Loading..."}</div>
                        ) : (
                          <>
                            <div className="btn-group mb-3" role="group" aria-label="API login check">
                              {[
                                { m: "off", label: "Off", icon: "fa-lock-open" },
                                { m: "report", label: "Report only", icon: "fa-eye" },
                                { m: "enforce", label: "Enforce", icon: "fa-lock" },
                              ].map((o) => (
                                <button
                                  key={o.m}
                                  type="button"
                                  className={`btn ${tokenMode === o.m ? (o.m === "enforce" ? "btn-success" : "btn-primary") : "btn-outline-primary"}`}
                                  disabled={tokenSaving}
                                  onClick={() => {
                                    if (o.m === tokenMode) return;
                                    if (o.m === "enforce" || o.m === "off") setTokenConfirm(o.m);
                                    else saveTokenMode(o.m);
                                  }}
                                >
                                  <i className={`fas ${o.icon} me-1`}></i> {o.label}
                                </button>
                              ))}
                            </div>
                            <div className="prm-muted mb-2">
                              {tokenMode === "off" && "No check: anybody who knows an API address can call it."}
                              {tokenMode === "report" && "Nothing is blocked. Calls that came without a valid login are listed below, so you can see what would stop working (for example the Android app). Switch to Enforce when the list stays empty."}
                              {tokenMode === "enforce" && "Calls without a valid login are refused (\"Please sign in again\"). Signed-in users and the login itself work as normal."}
                            </div>

                            {tokenConfirm && (
                              <div className={`alert ${tokenConfirm === "enforce" ? "alert-warning" : "alert-danger"} py-2`}>
                                {tokenConfirm === "enforce" ? (
                                  <>
                                    <b>Enforce now?</b> Calls without a valid login will be refused from now on.
                                    {tokenMissing.length > 0 && <> There are <b>{tokenMissing.length}</b> API(s) in the list that were called without a login.</>}
                                    {" "}Make sure the Android app sends the token too.
                                  </>
                                ) : (
                                  <><b>Switch the check off?</b> Anybody who knows an API address can call it again.</>
                                )}
                                <div className="mt-2 d-flex gap-2">
                                  <button type="button" className="btn btn-sm btn-primary" disabled={tokenSaving} onClick={() => saveTokenMode(tokenConfirm)}>
                                    {tokenSaving ? "Saving..." : "Yes, change it"}
                                  </button>
                                  <button type="button" className="btn btn-sm btn-light" onClick={() => setTokenConfirm(null)}>Cancel</button>
                                </div>
                              </div>
                            )}

                            <div className="d-flex align-items-center justify-content-between mt-3 mb-1">
                              <b style={{ fontSize: 13.5 }}>Calls without a valid login (since the server started)</b>
                              <div className="d-flex gap-2">
                                <button type="button" className="btn btn-sm btn-light" onClick={loadTokenMode}>
                                  <i className="fas fa-sync me-1"></i> Refresh
                                </button>
                                <button type="button" className="btn btn-sm btn-light" onClick={clearTokenMissing} disabled={!tokenMissing.length}>
                                  Clear list
                                </button>
                              </div>
                            </div>
                            {tokenMissing.length === 0 ? (
                              <div className="prm-muted">None so far.</div>
                            ) : (
                              <div className="table-responsive" style={{ maxHeight: 260, overflow: "auto" }}>
                                <table className="table table-sm table-bordered prm-table mb-0">
                                  <thead>
                                    <tr><th>API</th><th>Times</th><th>Why</th><th>Last time</th><th>From</th></tr>
                                  </thead>
                                  <tbody>
                                    {tokenMissing.map((m) => (
                                      <tr key={m.api}>
                                        <td style={{ fontWeight: 600 }}>{m.api}</td>
                                        <td>{m.count}</td>
                                        <td>{m.reason}</td>
                                        <td>{m.lastSeen ? new Date(m.lastSeen).toLocaleString("en-IN") : ""}</td>
                                        <td className="small" title={m.agent}>{/okhttp|android|dalvik/i.test(m.agent || "") ? "Android app" : /mozilla/i.test(m.agent || "") ? "Browser" : (m.agent || "").slice(0, 30)} {m.ip}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------- Browser console on / off ---------- */}
              {isSuperAdmin && (
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <div className="card prm-card">
                      <div className="card-header">
                        <div>
                          <h5 className="prm-title">Browser console</h5>
                          <p className="prm-subtitle">
                            Silence the messages our pages print in the browser console (F12), for every user.
                          </p>
                        </div>
                        {consoleSilent !== null && (
                          <span className="prm-badge">
                            <i className={`fas ${consoleSilent ? "fa-volume-mute" : "fa-volume-up"}`}></i>
                            {consoleSilent ? "Silenced" : "Showing messages"}
                          </span>
                        )}
                      </div>
                      <div className="card-body">
                        {consoleSilent === null ? (
                          <div className={consoleError ? "text-danger small" : "prm-muted"}>{consoleError || "Loading..."}</div>
                        ) : (
                          <>
                            <div className="form-check form-switch d-flex align-items-center gap-2 mb-2">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                id="consoleSilentSwitch"
                                style={{ width: "3em", height: "1.5em", cursor: "pointer" }}
                                checked={consoleSilent}
                                onChange={toggleConsole}
                                disabled={consoleSaving}
                              />
                              <label className="form-check-label fw-semibold ms-1" htmlFor="consoleSilentSwitch" style={{ cursor: "pointer" }}>
                                {consoleSaving ? "Saving..." : consoleSilent ? "Console silenced (ON)" : "Console messages shown (OFF)"}
                              </label>
                            </div>
                            <div className="prm-muted">
                              {consoleSilent
                                ? "Nothing from our pages is printed in the console. Errors are still saved in Monitoring > Error Logs. Switch OFF to see the messages again while checking."
                                : "Our pages print their messages in the console (useful while checking). Switch ON for the live site."}
                            </div>
                            <div className="alert alert-warning py-2 mt-3 mb-0 small">
                              <i className="fas fa-info-circle me-1"></i>
                              The browser itself lists every request (Network tab, and the "XHR" / "Requests" lines in the console).
                              No website can hide that list. The APIs are protected only by the server checking the login.
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------- Auto logout (session timeout) ---------- */}
              {isSuperAdmin && (
                <div className="row">
                  <div className="col-xl-8 col-lg-10">
                    <form autoComplete="off" onSubmit={saveSessionTimeout}>
                      <div className="card prm-card">
                        <div className="card-header">
                          <div>
                            <h5 className="prm-title">Auto logout (session timeout)</h5>
                            <p className="prm-subtitle">
                              Sign users out after a period with no activity. SuperAdmin is never signed out by this.
                            </p>
                          </div>
                          {timeoutSaved && (
                            <span className="prm-badge">
                              <i className="fas fa-clock"></i>
                              {timeoutSaved.enabled ? `On: ${timeoutSaved.timeoutMinutes} min` : "Off"}
                            </span>
                          )}
                        </div>
                        <div className="card-body">
                          {timeoutError && (
                            <div className="prm-error mt-0 mb-3" role="alert">
                              <i className="fas fa-exclamation-circle"></i>
                              {timeoutError}
                            </div>
                          )}
                          {timeoutLoading && !timeoutSaved ? (
                            <div className="prm-muted">Loading...</div>
                          ) : (
                            <div className="row">
                              <div className="col-md-6 mb-3">
                                <label className="prm-label" htmlFor="autoLogoutMinutes">Log out after no activity for</label>
                                <select
                                  id="autoLogoutMinutes"
                                  className="form-select"
                                  value={timeoutMinutes}
                                  onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
                                  disabled={!timeoutSaved || timeoutSaving || !timeoutEnabled}
                                >
                                  {[...new Set([...TIMEOUT_OPTIONS, timeoutMinutes])].sort((a, b) => a - b).map((m) => (
                                    <option key={m} value={m}>
                                      {m} minute{m === 1 ? " (testing)" : "s"}
                                    </option>
                                  ))}
                                </select>
                                <small className="text-muted">The timer starts again whenever the user clicks or types.</small>
                              </div>
                              <div className="col-md-6 mb-3">
                                <label className="prm-label" htmlFor="autoLogoutOn">Auto logout</label>
                                <div className="form-check form-switch mt-2">
                                  <input
                                    id="autoLogoutOn"
                                    className="form-check-input"
                                    type="checkbox"
                                    role="switch"
                                    style={{ width: "2.6em", height: "1.3em", cursor: "pointer" }}
                                    checked={timeoutEnabled}
                                    onChange={(e) => setTimeoutEnabled(e.target.checked)}
                                    disabled={!timeoutSaved || timeoutSaving}
                                  />
                                  <label className="form-check-label ms-1" htmlFor="autoLogoutOn">
                                    {timeoutEnabled ? "ON" : "OFF - users stay signed in"}
                                  </label>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="card-footer">
                          <div className="prm-actions">
                            <button type="submit" className="btn btn-primary w-md" disabled={!timeoutSaved || timeoutSaving}>
                              <i className="fas fa-save me-1"></i>
                              {timeoutSaving ? "Saving..." : "Save auto logout"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-light"
                              onClick={loadSessionTimeout}
                              disabled={timeoutLoading || timeoutSaving}
                            >
                              Reset
                            </button>
                          </div>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default OEMAppSettings;
