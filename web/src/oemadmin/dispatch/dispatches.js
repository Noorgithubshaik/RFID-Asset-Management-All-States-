import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, ModalPortal, apiUrl, apiError, fmtNum, fmtClock } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";
import { can } from "../../common/permissions.js";
import LocationPicker from "./LocationPicker.js";
import DeliveryFields, { emptyDelivery } from "./DeliveryFields.js";

// =====================================================================
// Dispatches: our own CMR / UAN generation and truck tracking (no outside system).
//   Rice mill -> godown (CMR), godown -> MLS point, MLS point -> fair price shop.
// Create a dispatch here (the CMR / document number and UAN are generated), then load
// tags, dispatch and receive it on its own page.
// API: /dispatchRoutes (options, summary, list, create)
// =====================================================================

export const STATUS_TONE = { Created: "gray", "In Transit": "orange", Received: "green", "Received Short": "red", Cancelled: "gray" };

const COLUMNS = [
  { data: "DispatchNo", render: (v, t, r) => `<b>${mono(v)}</b><div class="tj-muted">UAN ${esc(r.UanNo)}${r.WayBillNo ? ` · WB ${esc(r.WayBillNo)}` : ""}</div>` },
  { data: "Leg", render: (v, t, r) => esc(r.legLabel) },
  { data: "Season", render: (v) => esc(v) },
  { data: "FromCode", render: (v, t, r) => `${esc(r.fromName || "")} <span class="tj-muted">(${esc(v)})</span>` },
  { data: "ToCode", render: (v, t, r) => `${esc(r.toName || "")} <span class="tj-muted">(${esc(v)})</span>` },
  { data: "VehicleNo", render: (v) => esc(v || "–") },
  { data: "ExpectedBags", render: numCell },
  { data: "TagsLoaded", render: (v, t, r) => `${numCell(v)}${r.Status !== "Cancelled" && Number(v) !== Number(r.ExpectedBags) ? ' <span class="tj-badge orange" title="Tags loaded differ from the bags">≠</span>' : ""}` },
  { data: "TagsReceived", render: (v, t, r) => (["Received", "Received Short"].includes(r.Status) || Number(v) > 0 ? numCell(v) : '<span class="tj-muted">–</span>') },
  { data: "Status", render: (v, t, r) => `${badge(v, STATUS_TONE[v] || "gray")}${r.AckStatus === "Acknowledged" ? `<div>${badge(r.AckFaqOk === "0" ? "Ack · FAQ flag" : "Acknowledged", r.AckFaqOk === "0" ? "red" : "green")}</div>` : ""}` },
  { data: "CreatedOn", render: (v, t, r) => `${esc(fmtClock(v))}${r.DispatchedOn ? `<div class="tj-muted">Left ${esc(fmtClock(r.DispatchedOn))}</div>` : ""}` },
  { data: null, render: () => btn("open", "Open", "fa-folder-open") },
];
const HEADERS = ["Document / UAN", "Leg", "Season", "From", "To", "Vehicle", "Bags", "Tags loaded", "Tags received", "Status", "Created", "Action"];

const EMPTY = { Leg: "RM_GD", Season: "", FromCode: "", ToCode: "", VehicleNo: "", DriverName: "", DriverMobile: "", Commodity: "CMR rice", ExpectedBags: "", QuantityQuintals: "", Remarks: "", ...emptyDelivery };

function Dispatches() {
  const navigate = useNavigate();
  const [options, setOptions] = useState(null);
  const [summary, setSummary] = useState(null);
  const [leg, setLeg] = useState("");
  const [status, setStatus] = useState("");
  const [season, setSeason] = useState("");
  const [error, setError] = useState("");
  const [count, setCount] = useState(null);
  const [form, setForm] = useState(null); // null = closed
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const canAdd = can("Dispatch", "add");

  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/options")).then((r) => setOptions(r.data)).catch((e) => setError(apiError(e, "Unable to load the options.")));
  }, []);
  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/summary"), { params: { season } }).then((r) => setSummary(r.data)).catch((e) => setError(apiError(e, "Unable to load the summary.")));
  }, [season]);

  const legOf = (k) => options?.legs?.find((l) => l.key === k);
  const openForm = () => {
    setForm({ ...EMPTY, Season: options?.current || options?.seasons?.[0]?.SeasonCode || "" });
    setFormError("");
  };
  const save = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.FromCode || !form.ToCode) return setFormError("Choose where the truck starts and where it goes.");
    if (!(Number(form.ExpectedBags) >= 1)) return setFormError("Enter the number of bags.");
    setSaving(true);
    try {
      const r = await axios.post(apiUrl("dispatchRoutes/create"), { ...form, ExpectedBags: Number(form.ExpectedBags) });
      navigate(`/oemdispatch?id=${r.data.id}`);
    } catch (err) {
      setFormError(apiError(err, "Unable to create the dispatch."));
    } finally {
      setSaving(false);
    }
  };

  const st = summary?.status || {};
  const cnt = (k) => (summary ? st[k]?.count || 0 : null);
  const l = form ? legOf(form.Leg) : null;

  return (
    <PageShell
      title="Dispatches (CMR / UAN)"
      crumb="Dispatch"
      subtitle="Our own truck documents: generate the CMR / dispatch number and UAN, load the tags, dispatch and receive."
      actions={canAdd && options?.ready && (
        <button type="button" className="btn btn-primary btn-sm" onClick={openForm}><i className="fa fa-plus me-1"></i>New dispatch</button>
      )}
    >
      {options && !options.ready && (
        <div className="tj-alert err">The dispatch tables are missing or old. In the backend folder run <code>node scripts/add-dispatch-tables.mjs</code> and then <code>node scripts/add-dispatch-details.mjs</code>.</div>
      )}
      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <div className="tj-stats">
        <Stat icon="fa-truck-loading" color="#475467" soft="#f2f4f7" value={cnt("Created")} label="Being loaded" hint="Created, not dispatched yet"
          onClick={() => setStatus(status === "Created" ? "" : "Created")} on={status === "Created"} />
        <Stat icon="fa-shipping-fast" color="#b54708" soft="#fff4ed" value={cnt("In Transit")} label="In transit"
          hint={summary ? `${fmtNum(summary.tags.onRoad)} tags on the road` : ""} onClick={() => setStatus(status === "In Transit" ? "" : "In Transit")} on={status === "In Transit"} />
        <Stat icon="fa-check-double" color="#067647" soft="#ecfdf3" value={cnt("Received")} label="Received"
          onClick={() => setStatus(status === "Received" ? "" : "Received")} on={status === "Received"} />
        <Stat icon="fa-exclamation-triangle" color="#b42318" soft="#fef3f2" value={cnt("Received Short")} label="Received short"
          hint={summary ? `${fmtNum(summary.tags.missing)} tags missing` : ""} onClick={() => setStatus(status === "Received Short" ? "" : "Received Short")} on={status === "Received Short"} />
        <Stat icon="fa-clipboard-check" color="#175cd3" soft="#eff8ff" value={summary ? summary.ackDue : null} label="Awaiting acknowledgement"
          hint="Open the truck sheet acknowledgement" onClick={() => navigate("/oemtruckack")} />
      </div>

      <div className="tj-tabs" role="tablist">
        <button type="button" className={!leg ? "on" : ""} onClick={() => setLeg("")}>All legs</button>
        {(summary?.legs || options?.legs || []).map((x) => (
          <button key={x.leg || x.key} type="button" className={leg === (x.leg || x.key) ? "on" : ""} onClick={() => setLeg(x.leg || x.key)}>
            {x.label}{x.open !== undefined && <small>{x.open} open</small>}
          </button>
        ))}
      </div>

      <Card
        title="Dispatches"
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} dispatches`}
        actions={
          <div className="d-flex gap-2 flex-wrap">
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season">
              <option value="">All seasons</option>
              {(options?.seasons || []).map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}{s.IsCurrent === "1" ? " (current)" : ""}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Any status</option>
              <option value="open">Open (being loaded or in transit)</option>
              {Object.keys(STATUS_TONE).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        }
      >
        {options?.ready && (
          <ServerTable
            url={apiUrl("dispatchRoutes/list")}
            headers={HEADERS}
            columns={COLUMNS}
            filters={{ Leg: leg, Status: status, Season: season }}
            sortable={["DispatchNo", "CreatedOn", "ExpectedBags", "TagsLoaded", "TagsReceived"]}
            defaultSort={["CreatedOn", "desc"]}
            searchPlaceholder="Document, UAN, vehicle, location"
            emptyText="No dispatches yet"
            onData={(json) => setCount(json.recordsFiltered)}
            onError={setError}
            onAction={(act, row) => { if (act === "open") navigate(`/oemdispatch?id=${row.DispatchID}`); }}
          />
        )}
      </Card>

      {form && (
        <ModalPortal>
        <div className="tj-form-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setForm(null); }}>
          <form className="tj-form" style={{ maxWidth: 760 }} onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="nd-title">
            <div className="tj-form-head">
              <h5 id="nd-title">New dispatch</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => !saving && setForm(null)}></button>
            </div>
            <div className="tj-form-body">
              {formError && <div className="tj-alert err" role="alert">{formError}</div>}
              <div className="row g-3">
                <div className="col-md-8">
                  <label className="tj-label" htmlFor="nd-leg">Leg <span className="tj-req">*</span></label>
                  <select id="nd-leg" className="form-select" value={form.Leg}
                    onChange={(e) => setForm({ ...form, Leg: e.target.value, FromCode: "", ToCode: "", Commodity: e.target.value === "RM_GD" ? "CMR rice" : "PDS rice" })}>
                    {(options?.legs || []).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-season">Season <span className="tj-req">*</span></label>
                  <select id="nd-season" className="form-select" required value={form.Season} onChange={(e) => setForm({ ...form, Season: e.target.value })}>
                    {(options?.seasons || []).length === 0 && <option value="">Add a season in Season Master</option>}
                    {(options?.seasons || []).map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}{s.IsCurrent === "1" ? " (current)" : ""}</option>)}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="tj-label" htmlFor="nd-from">From: {l?.fromLabel} <span className="tj-req">*</span></label>
                  <LocationPicker id="nd-from" type={l?.from} value={form.FromCode} required onChange={(v) => setForm((f) => ({ ...f, FromCode: v }))} />
                </div>
                <div className="col-md-6">
                  <label className="tj-label" htmlFor="nd-to">To: {l?.toLabel} <span className="tj-req">*</span></label>
                  <LocationPicker id="nd-to" type={l?.to} value={form.ToCode} required onChange={(v) => setForm((f) => ({ ...f, ToCode: v }))} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-veh">Vehicle number <span className="tj-req">*</span></label>
                  <input id="nd-veh" className="form-control" required maxLength={20} placeholder="TS09AB1234" value={form.VehicleNo}
                    onChange={(e) => setForm({ ...form, VehicleNo: e.target.value.toUpperCase() })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-drv">Driver name</label>
                  <input id="nd-drv" className="form-control" maxLength={100} value={form.DriverName} onChange={(e) => setForm({ ...form, DriverName: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-mob">Driver mobile</label>
                  <input id="nd-mob" className="form-control" maxLength={20} inputMode="tel" value={form.DriverMobile} onChange={(e) => setForm({ ...form, DriverMobile: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-bags">Bags <span className="tj-req">*</span></label>
                  <input id="nd-bags" type="number" min="1" step="1" className="form-control" required value={form.ExpectedBags}
                    onChange={(e) => setForm({ ...form, ExpectedBags: e.target.value })} />
                  <small className="tj-muted">One RFID tag per bag</small>
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-qtl">Quantity (quintals)</label>
                  <input id="nd-qtl" type="number" min="0" step="0.01" className="form-control" value={form.QuantityQuintals}
                    onChange={(e) => setForm({ ...form, QuantityQuintals: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="nd-com">Commodity</label>
                  <input id="nd-com" className="form-control" maxLength={50} value={form.Commodity} onChange={(e) => setForm({ ...form, Commodity: e.target.value })} />
                </div>
                <div className="col-12"><hr className="my-1" /><div className="tj-label mb-0">Delivery details</div></div>
                <DeliveryFields prefix="nd" form={form} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
                <div className="col-12">
                  <label className="tj-label" htmlFor="nd-rem">Remarks</label>
                  <input id="nd-rem" className="form-control" maxLength={300} value={form.Remarks} onChange={(e) => setForm({ ...form, Remarks: e.target.value })} />
                </div>
              </div>
              <p className="tj-muted mt-3 mb-0" style={{ fontSize: 12.5 }}>
                The {l?.prefix === "CMR" ? "CMR" : "dispatch"} number and the UAN are generated when you save. You load the tags on the next screen.
              </p>
            </div>
            <div className="tj-form-foot">
              <button type="button" className="btn btn-light" disabled={saving} onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Creating…" : "Create and generate numbers"}</button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}
    </PageShell>
  );
}

export default Dispatches;
