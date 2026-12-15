import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { PageShell, Card, Empty, ModalPortal, apiUrl, apiError, fmtNum, fmtClock } from "../../common/TagJourney.js";
import { can } from "../../common/permissions.js";

// =====================================================================
// Season Master (ported from "rfid-tracking-system new"): the procurement seasons of
// this state (KMS-26, RMS-26, ...). One season is "current". A season that records
// already use cannot be deleted or renamed, only disabled.
// API: /masterRoutes/seasons (list, create, update, status, current, delete)
// Permissions: Roles & Permissions > Masters > Season Master
// =====================================================================

const EMPTY = { SeasonCode: "", SeasonName: "", SeasonType: "KMS", StartDate: "", EndDate: "", Remarks: "" };

// KMS-26 -> Kharif Marketing Season 2026-27, 1 Oct 2026 - 30 Sep 2027 (filled in when the code is typed)
const suggest = (code) => {
  const m = /^(KMS|RMS)-?(\d{2})$/i.exec(code.trim());
  if (!m) return null;
  const y = 2000 + Number(m[2]);
  const span = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  return m[1].toUpperCase() === "KMS"
    ? { SeasonType: "KMS", SeasonName: `Kharif Marketing Season ${span}`, StartDate: `${y}-10-01`, EndDate: `${y + 1}-09-30` }
    : { SeasonType: "RMS", SeasonName: `Rabi Marketing Season ${span}`, StartDate: `${y}-04-01`, EndDate: `${y + 1}-03-31` };
};

function SeasonMaster() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null); // null closed, 0 new, id edit
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const canAdd = can("Seasons", "add");
  const canEdit = can("Seasons", "edit");
  const canDelete = can("Seasons", "delete");
  const canStatus = can("Seasons", "status");

  const load = useCallback(() => {
    axios.get(apiUrl("masterRoutes/seasons"))
      .then((r) => { setData(r.data); setError(""); })
      .catch((e) => setError(apiError(e, "Unable to load seasons.")));
  }, []);
  useEffect(() => { load(); }, [load]);

  const openNew = (code = "") => {
    setForm({ ...EMPTY, SeasonCode: code, ...(suggest(code) || {}) });
    setFormError("");
    setEditing(0);
  };
  const openEdit = (s) => {
    setForm({
      SeasonCode: s.SeasonCode, SeasonName: s.SeasonName || "", SeasonType: s.SeasonType || "",
      StartDate: s.StartDate || "", EndDate: s.EndDate || "", Remarks: s.Remarks || "",
    });
    setFormError("");
    setEditing(s.SeasonID);
  };
  const onCode = (code) => {
    const next = { ...form, SeasonCode: code.toUpperCase() };
    const s = editing === 0 ? suggest(code) : null;
    setForm(s ? { ...next, ...s } : next);
  };

  const save = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!/^[A-Za-z]{2,6}-?\d{2,4}$/.test(form.SeasonCode.trim())) return setFormError("Season code must look like KMS-26 or RMS-2026.");
    if (form.StartDate && form.EndDate && form.EndDate < form.StartDate) return setFormError("End date must be on or after the start date.");
    setSaving(true);
    try {
      const url = editing ? `masterRoutes/seasons/update/${editing}` : "masterRoutes/seasons/create";
      const r = await axios.post(apiUrl(url), form);
      setNotice(r.data?.message || "Saved");
      setEditing(null);
      load();
    } catch (err) {
      setFormError(apiError(err, "Unable to save the season."));
    } finally {
      setSaving(false);
    }
  };

  const act = async (path, body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setNotice("");
    try {
      const r = await axios.post(apiUrl(path), body || {});
      setNotice(r.data?.message || "Done");
      setError("");
      load();
    } catch (err) {
      setError(apiError(err, "The change was not saved."));
    }
  };

  const seasons = data?.seasons || [];
  const current = seasons.find((s) => s.IsCurrent === "1");

  return (
    <PageShell
      title="Season Master"
      crumb="Master Management"
      subtitle="Procurement seasons of this state. The current season is the default wherever a season is chosen."
      actions={canAdd && <button type="button" className="btn btn-primary btn-sm" onClick={() => openNew()}><i className="fa fa-plus me-1"></i>Add season</button>}
    >
      {error && <div className="tj-alert err" role="alert">{error}</div>}
      {notice && <div className="tj-alert info" role="status">{notice}</div>}
      {data?.missing?.length > 0 && (
        <div className="tj-alert info">
          Records use {data.missing.length === 1 ? "a season" : "seasons"} that {data.missing.length === 1 ? "is" : "are"} not in this list: <b>{data.missing.join(", ")}</b>.
          {canAdd && data.missing.map((m) => (
            <button key={m} type="button" className="btn btn-sm btn-outline-primary ms-2" onClick={() => openNew(m)}>Add {m}</button>
          ))}
        </div>
      )}

      <Card title="Seasons" subtitle={current ? `Current season: ${current.SeasonCode}` : "No current season yet"} bodyStyle={{ padding: 0 }}>
        {!data && !error && <Empty icon="fa-spinner" title="Loading…" />}
        {data && seasons.length === 0 && <Empty icon="fa-calendar" title="No seasons yet" text={canAdd ? "Add the first season with the button above." : ""} />}
        {seasons.length > 0 && (
          <div className="table-responsive">
            <table className="table table-bordered tj-table mb-0">
              <thead>
                <tr>
                  <th>Code</th><th>Name</th><th>Type</th><th>From</th><th>To</th><th>Used by</th><th>Status</th><th>Updated</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {seasons.map((s) => (
                  <tr key={s.SeasonID}>
                    <td>
                      <b className="tj-mono">{s.SeasonCode}</b>
                      {s.IsCurrent === "1" && <span className="tj-badge blue ms-2">Current</span>}
                    </td>
                    <td>{s.SeasonName || "–"}{s.Remarks ? <div className="tj-muted">{s.Remarks}</div> : null}</td>
                    <td>{s.SeasonType || "–"}</td>
                    <td>{fmtClock(s.StartDate, false)}</td>
                    <td>{fmtClock(s.EndDate, false)}</td>
                    <td>
                      {s.used
                        ? `${fmtNum(s.usage.cmr)} CMR · ${fmtNum(s.usage.history)} movements · ${fmtNum(s.usage.uans)} UANs`
                        : <span className="tj-muted">Not used yet</span>}
                    </td>
                    <td>{s.Status === "1" ? <span className="tj-badge green">Enabled</span> : <span className="tj-badge red">Disabled</span>}</td>
                    <td>{fmtClock(s.Updated_On || s.Added_On)}<div className="tj-muted">{s.Updated_By || s.Added_By || ""}</div></td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {canEdit && <button type="button" className="tj-row-btn me-1" onClick={() => openEdit(s)}><i className="fa fa-pen"></i> Edit</button>}
                      {canStatus && s.IsCurrent !== "1" && s.Status === "1" && (
                        <button type="button" className="tj-row-btn me-1" onClick={() => act(`masterRoutes/seasons/current/${s.SeasonID}`, null, `Make ${s.SeasonCode} the current season?`)}>
                          <i className="fa fa-star"></i> Make current
                        </button>
                      )}
                      {canStatus && s.IsCurrent !== "1" && (
                        <button type="button" className="tj-row-btn me-1" onClick={() => act(`masterRoutes/seasons/status/${s.SeasonID}`, { Status: s.Status === "1" ? "0" : "1" })}>
                          {s.Status === "1" ? "Disable" : "Enable"}
                        </button>
                      )}
                      {canDelete && !s.used && s.IsCurrent !== "1" && (
                        <button type="button" className="tj-row-btn" onClick={() => act(`masterRoutes/seasons/delete/${s.SeasonID}`, null, `Delete season ${s.SeasonCode}?`)}>
                          <i className="fa fa-trash"></i>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing !== null && (
        <ModalPortal>
        <div className="tj-form-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setEditing(null); }}>
          <form className="tj-form" onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="sm-title">
            <div className="tj-form-head">
              <h5 id="sm-title">{editing ? `Edit season ${form.SeasonCode}` : "Add season"}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => !saving && setEditing(null)}></button>
            </div>
            <div className="tj-form-body">
              {formError && <div className="tj-alert err" role="alert">{formError}</div>}
              <div className="row g-3">
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="sm-code">Code <span className="tj-req">*</span></label>
                  <input id="sm-code" className="form-control" required maxLength={20} placeholder="KMS-26" value={form.SeasonCode} onChange={(e) => onCode(e.target.value)} />
                </div>
                <div className="col-md-8">
                  <label className="tj-label" htmlFor="sm-name">Name</label>
                  <input id="sm-name" className="form-control" maxLength={100} value={form.SeasonName} onChange={(e) => setForm({ ...form, SeasonName: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="sm-type">Type</label>
                  <select id="sm-type" className="form-select" value={form.SeasonType} onChange={(e) => setForm({ ...form, SeasonType: e.target.value })}>
                    <option value="KMS">KMS (Kharif)</option>
                    <option value="RMS">RMS (Rabi)</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="sm-start">Start date</label>
                  <input id="sm-start" type="date" className="form-control" value={form.StartDate} onChange={(e) => setForm({ ...form, StartDate: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="sm-end">End date</label>
                  <input id="sm-end" type="date" className="form-control" value={form.EndDate} onChange={(e) => setForm({ ...form, EndDate: e.target.value })} />
                </div>
                <div className="col-12">
                  <label className="tj-label" htmlFor="sm-rem">Remarks</label>
                  <input id="sm-rem" className="form-control" maxLength={300} value={form.Remarks} onChange={(e) => setForm({ ...form, Remarks: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="tj-form-foot">
              <button type="button" className="btn btn-light" disabled={saving} onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add season"}</button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}
    </PageShell>
  );
}

export default SeasonMaster;
