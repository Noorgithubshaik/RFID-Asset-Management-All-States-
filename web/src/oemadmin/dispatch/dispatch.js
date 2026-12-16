import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Link, useLocation } from "react-router-dom";
import { PageShell, Card, Empty, ModalPortal, apiUrl, apiError, fmtNum, fmtClock } from "../../common/TagJourney.js";
import { can } from "../../common/permissions.js";
import { STATUS_TONE } from "./dispatches.js";
import LocationPicker from "./LocationPicker.js";
import DeliveryFields, { deliveryFromDispatch } from "./DeliveryFields.js";
import { downloadDispatchDoc } from "../../common/dispatchDocs.js";

// =====================================================================
// One dispatch: load tags -> dispatch -> receive.
//   Created     : add tags (EPC / QR codes or tag box IDs, e.g. from a reader), remove tags,
//                 edit the truck details, Dispatch, Cancel
//   In Transit  : receive the scanned tags, receive all, or finish (the rest become Missing)
// API: /dispatchRoutes/get, addTags, removeTags, update, dispatch, receive, cancel
// =====================================================================

const STEPS = ["Created", "In Transit", "Received"];
const TAG_TONE = { Loaded: "orange", Received: "green", Missing: "red" };
const splitCodes = (s) => [...new Set(String(s || "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

const printCss = `
  @media print {
    #page-topbar, .vertical-menu, .rightbar-overlay, .no-print, .page-title-right, .breadcrumb { display: none !important; }
    .main-content { margin-left: 0 !important; }
    .page-content { padding: 0 !important; }
    .tj-card { break-inside: avoid; box-shadow: none; }
  }
`;

function Dispatch() {
  const location = useLocation();
  const id = new URLSearchParams(location.search).get("id");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null); // { tone, text }
  const [rejected, setRejected] = useState([]);
  const [codes, setCodes] = useState("");
  const [boxes, setBoxes] = useState("");
  const [receiveCodes, setReceiveCodes] = useState("");
  const [busy, setBusy] = useState(false);
  const [tagFilter, setTagFilter] = useState("");
  const [editing, setEditing] = useState(null);
  const [limits, setLimits] = useState(null); // FAQ limits from the server
  const [ack, setAck] = useState(null); // acknowledgement form values, null = closed
  const [docBusy, setDocBusy] = useState("");
  const canEdit = can("Dispatch", "edit");
  const canCancel = can("Dispatch", "delete");

  const load = useCallback(() => {
    if (!id) return;
    axios.get(apiUrl(`dispatchRoutes/get/${id}`))
      .then((r) => { setData(r.data); setError(""); })
      .catch((e) => setError(apiError(e, "Unable to load the dispatch.")));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/options")).then((r) => setLimits(r.data?.faqLimits || null)).catch(() => {});
  }, []);

  // arriving from the Truck Sheet Acknowledgement list (?ack=1) opens the acknowledgement form once
  const autoAck = useRef(new URLSearchParams(location.search).get("ack") === "1");
  useEffect(() => {
    const dd = data?.dispatch;
    if (autoAck.current && dd) {
      autoAck.current = false;
      if (dd.ack.status === "Pending" && ["In Transit", "Received", "Received Short"].includes(dd.status) && can("Dispatch", "edit")) {
        setAck({ Verified: false, Moisture: "", BrokenPercent: dd.brokenPercent ?? "", ForeignMatter: "", Damaged: "", NetWeightMT: dd.netWeightMT ?? "", Remarks: "" });
      }
    }
  }, [data]);

  const makeDoc = async (kind) => {
    setDocBusy(kind);
    try {
      await downloadDispatchDoc(kind, data, { limits });
    } catch (e) {
      setNotice({ tone: "err", text: `Unable to make the document: ${e?.message || e}` });
    } finally {
      setDocBusy("");
    }
  };

  const post = async (path, body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return null;
    setBusy(true);
    setNotice(null);
    try {
      const r = await axios.post(apiUrl(path), body || {});
      setNotice({ tone: r.data?.warning ? "err" : "info", text: [r.data?.message, r.data?.warning].filter(Boolean).join(" · ") });
      load();
      return r.data;
    } catch (e) {
      const extra = e?.response?.data?.tags?.length ? ` (${e.response.data.tags.slice(0, 10).join(", ")}${e.response.data.tags.length > 10 ? ", …" : ""})` : "";
      setNotice({ tone: "err", text: apiError(e, "The action failed.") + extra });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const addTags = async (e) => {
    e.preventDefault();
    const r = await post(`dispatchRoutes/addTags/${id}`, { codes: splitCodes(codes), boxes: splitCodes(boxes) });
    if (r) {
      setRejected(r.rejected || []);
      setCodes("");
      setBoxes("");
    }
  };
  const receive = async (body, confirmText) => {
    const r = await post(`dispatchRoutes/receive/${id}`, body, confirmText);
    if (r) {
      setReceiveCodes("");
      setRejected((r.unknown || []).map((c) => ({ code: c, reason: "Not a loaded tag of this dispatch" })));
    }
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    const r = await post(`dispatchRoutes/update/${id}`, { ...editing, ExpectedBags: Number(editing.ExpectedBags) });
    if (r) setEditing(null);
  };
  const saveAck = async (e) => {
    e.preventDefault();
    const r = await post(`dispatchRoutes/acknowledge/${id}`, ack);
    if (r) setAck(null);
  };
  // readings above the FAQ limits (the server flags them and asks for a remark)
  const ackOver = ack && limits ? [
    ["moisture", ack.Moisture, limits.moisture], ["broken", ack.BrokenPercent, limits.brokenPercent],
    ["foreign matter", ack.ForeignMatter, limits.foreignMatter], ["damaged / discoloured", ack.Damaged, limits.damaged],
  ].filter(([, v, lim]) => v !== "" && Number(v) > lim).map(([n, v, lim]) => `${n} ${v}% (limit ${lim}%)`) : [];

  const d = data?.dispatch;
  const tags = useMemo(() => (data?.tags || []).filter((t) => !tagFilter || t.status === tagFilter), [data, tagFilter]);
  const stepIdx = d ? (d.status === "Received Short" ? 2 : STEPS.indexOf(d.status)) : -1;

  return (
    <PageShell
      title={d ? `${d.no}` : "Dispatch"}
      crumb={<Link to="/oemdispatches">Dispatches</Link>}
      subtitle={d ? `${d.legLabel} · UAN ${d.uan} · Season ${d.season}` : ""}
      actions={d && (
        <div className="d-flex gap-2 flex-wrap no-print">
          {[["cmr", "fa-file-invoice", d.leg === "RM_GD" ? "CMR" : "Delivery order"], ["truck", "fa-truck", "Truck sheet"], ["waybill", "fa-route", "Way bill"]].map(([k, icon, label]) => (
            <button key={k} type="button" className="btn btn-outline-primary btn-sm" disabled={!!docBusy} onClick={() => makeDoc(k)} title={`Download the ${label} as a PDF`}>
              <i className={`fa ${icon} me-1`}></i>{docBusy === k ? "Making…" : label}
            </button>
          ))}
          {d.ack.status === "Acknowledged" && (
            <button type="button" className="btn btn-outline-success btn-sm" disabled={!!docBusy} onClick={() => makeDoc("ack")}>
              <i className="fa fa-clipboard-check me-1"></i>{docBusy === "ack" ? "Making…" : "Acknowledgement"}
            </button>
          )}
          <button type="button" className="btn btn-light btn-sm" onClick={() => window.print()}><i className="fa fa-print me-1"></i>Print page</button>
        </div>
      )}
    >
      <style>{printCss}</style>
      {!id && <Card><Empty icon="fa-truck" title="No dispatch selected" text={<Link to="/oemdispatches">Open the dispatch list</Link>} /></Card>}
      {error && <div className="tj-alert err" role="alert">{error}</div>}
      {notice && <div className={`tj-alert ${notice.tone}`} role="status">{notice.text}</div>}

      {d && (
        <>
          <Card
            title={<>{d.no} <span className={`tj-badge ${STATUS_TONE[d.status] || "gray"} ms-2`}>{d.status}</span></>}
            subtitle={`UAN ${d.uan}`}
            actions={
              <div className="d-flex gap-2 flex-wrap no-print">
                {d.status === "Created" && canEdit && (
                  <>
                    <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy}
                      onClick={() => setEditing({ Season: d.season, FromCode: d.from.code, ToCode: d.to.code, VehicleNo: d.vehicle || "", DriverName: d.driverName || "", DriverMobile: d.driverMobile || "", Commodity: d.commodity || "", ExpectedBags: d.expectedBags, QuantityQuintals: d.quintals ?? "", Remarks: d.remarks || "", ...deliveryFromDispatch(d) })}>
                      <i className="fa fa-pen me-1"></i>Edit
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" disabled={busy || !d.tagsLoaded}
                      onClick={() => post(`dispatchRoutes/dispatch/${id}`, null,
                        `Dispatch ${d.no} with ${d.tagsLoaded} tags for ${d.expectedBags} bags? The tags will show as In Transit.`)}>
                      <i className="fa fa-shipping-fast me-1"></i>Dispatch truck
                    </button>
                  </>
                )}
                {d.status === "Created" && canCancel && (
                  <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy}
                    onClick={() => { const why = window.prompt(`Cancel ${d.no}? Reason (optional):`, ""); if (why !== null) post(`dispatchRoutes/cancel/${id}`, { reason: why }); }}>
                    Cancel dispatch
                  </button>
                )}
              </div>
            }
          >
            <div className="tj-steps mb-3" aria-label="Dispatch progress">
              {STEPS.map((s, i) => (
                <div key={s} className={`tj-step${i <= stepIdx && d.status !== "Cancelled" ? " done" : ""}${i === stepIdx ? " now" : ""}`}>
                  <div className="dot"><i className={`fa ${["fa-truck-loading", "fa-shipping-fast", "fa-check"][i]}`} aria-hidden="true" /></div>
                  <div className="lbl">{i === 2 && d.status === "Received Short" ? "Received short" : s}</div>
                  <div className="meta">{fmtClock([d.createdOn, d.dispatchedOn, d.receivedOn][i])}</div>
                  <div className="meta">{[d.createdBy, d.dispatchedBy, d.receivedBy][i] || ""}</div>
                </div>
              ))}
            </div>
            {d.status === "Cancelled" && <div className="tj-alert err">Cancelled {fmtClock(d.cancelledOn)} by {d.cancelledBy || "–"}.</div>}
            {(data.warnings || []).map((w) => <div key={w} className="tj-alert info">{w}</div>)}
            <dl className="tj-facts mb-0">
              <div><dt>From ({d.from.partyLabel})</dt><dd>{d.from.name || "–"} <small className="tj-muted">({d.from.code})</small></dd></div>
              <div><dt>To ({d.to.partyLabel})</dt><dd>{d.to.name || "–"} <small className="tj-muted">({d.to.code})</small></dd></div>
              <div><dt>Vehicle</dt><dd>{d.vehicle || "–"}</dd></div>
              <div><dt>Driver</dt><dd>{d.driverName || "–"}{d.driverMobile ? <small className="tj-muted"> {d.driverMobile}</small> : null}</dd></div>
              <div><dt>Commodity</dt><dd>{d.commodity || "–"}</dd></div>
              <div><dt>Bags</dt><dd>{fmtNum(d.expectedBags)}{d.quintals !== null ? <small className="tj-muted"> · {fmtNum(d.quintals)} qtl</small> : null}</dd></div>
              <div><dt>Tags loaded</dt><dd>{fmtNum(d.tagsLoaded)}</dd></div>
              <div><dt>Tags received</dt><dd>{fmtNum(d.tagsReceived)}</dd></div>
              <div><dt>Driver licence</dt><dd>{d.licenceNo || "–"}</dd></div>
              <div><dt>Way bill</dt><dd>{d.wayBillNo ? <>{d.wayBillNo}<small className="tj-muted"> · {d.wayBillDate}</small></> : "–"}</dd></div>
              <div><dt>Grade code</dt><dd>{d.gradeCode || "–"}</dd></div>
              <div><dt>Bag type</dt><dd>{d.bagType || "–"}</dd></div>
              <div><dt>Net weight</dt><dd>{d.netWeightMT !== null ? `${fmtNum(d.netWeightMT)} MT` : "–"}</dd></div>
              <div><dt>Broken</dt><dd>{d.brokenPercent !== null ? `${d.brokenPercent} %` : "–"}</dd></div>
              <div><dt>Flags</dt><dd>{[d.lastConsignment && "Last consignment", d.fineRice && "Fine rice"].filter(Boolean).join(", ") || "–"}</dd></div>
              {d.remarks && <div><dt>Remarks</dt><dd>{d.remarks}</dd></div>}
            </dl>
          </Card>

          {d.status === "Created" && canEdit && (
            <Card title="Load tags" subtitle={`Only tags that are at ${d.from.partyLabel} ${d.from.code} now and not on another truck are accepted.`}>
              <form onSubmit={addTags} className="no-print">
                <div className="row g-3">
                  <div className="col-md-7">
                    <label className="tj-label" htmlFor="dl-codes">Tag EPC or QR codes</label>
                    <textarea id="dl-codes" className="form-control tj-mono" rows={4} value={codes} onChange={(e) => setCodes(e.target.value)}
                      placeholder="Scan or paste, one per line (or separated by spaces / commas)" />
                    <small className="tj-muted">{splitCodes(codes).length} entered</small>
                  </div>
                  <div className="col-md-3">
                    <label className="tj-label" htmlFor="dl-boxes">Or whole tag boxes</label>
                    <textarea id="dl-boxes" className="form-control tj-mono" rows={4} value={boxes} onChange={(e) => setBoxes(e.target.value)} placeholder="Box IDs" />
                    <small className="tj-muted">{splitCodes(boxes).length} entered</small>
                  </div>
                  <div className="col-md-2 d-flex align-items-end">
                    <button type="submit" className="btn btn-primary w-100" disabled={busy || (!splitCodes(codes).length && !splitCodes(boxes).length)}>
                      <i className="fa fa-plus me-1"></i>Load
                    </button>
                  </div>
                </div>
              </form>
            </Card>
          )}

          {d.status === "In Transit" && canEdit && (
            <Card title="Receive at destination" subtitle={`${fmtNum(d.tagsLoaded - d.tagsReceived)} tags still on the way to ${d.to.partyLabel} ${d.to.code}`}>
              <div className="row g-3 no-print">
                <div className="col-md-7">
                  <label className="tj-label" htmlFor="dr-codes">Received tags (scan at the destination)</label>
                  <textarea id="dr-codes" className="form-control tj-mono" rows={4} value={receiveCodes} onChange={(e) => setReceiveCodes(e.target.value)}
                    placeholder="EPC or QR codes of the tags that arrived" />
                  <small className="tj-muted">{splitCodes(receiveCodes).length} entered</small>
                </div>
                <div className="col-md-5 d-flex flex-column justify-content-end gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy || !splitCodes(receiveCodes).length}
                    onClick={() => receive({ codes: splitCodes(receiveCodes) })}>
                    <i className="fa fa-check me-1"></i>Receive these tags
                  </button>
                  <button type="button" className="btn btn-outline-primary" disabled={busy}
                    onClick={() => receive({ all: true }, `Receive all ${d.tagsLoaded - d.tagsReceived} remaining tags at ${d.to.code}?`)}>
                    Receive all remaining
                  </button>
                  <button type="button" className="btn btn-outline-danger" disabled={busy}
                    onClick={() => receive({ finish: true, codes: splitCodes(receiveCodes) },
                      `Finish the receipt? ${splitCodes(receiveCodes).length ? "The entered tags are received and " : ""}every tag not received yet is marked Missing.`)}>
                    Finish receipt (rest missing)
                  </button>
                </div>
              </div>
            </Card>
          )}

          {["In Transit", "Received", "Received Short"].includes(d.status) && (
            <Card
              title="Truck sheet acknowledgement"
              subtitle={d.ack.status === "Acknowledged" ? `Acknowledged ${fmtClock(d.ack.on)} by ${d.ack.by || "–"}` : "Verify the load and record the quality readings at the destination."}
              actions={d.ack.status !== "Acknowledged" && canEdit && (
                <button type="button" className="btn btn-sm btn-primary no-print" disabled={busy}
                  onClick={() => setAck({ Verified: false, Moisture: "", BrokenPercent: d.brokenPercent ?? "", ForeignMatter: "", Damaged: "", NetWeightMT: d.netWeightMT ?? "", Remarks: "" })}>
                  <i className="fa fa-clipboard-check me-1"></i>Acknowledge truck
                </button>
              )}
            >
              {d.ack.status === "Acknowledged" ? (
                <dl className="tj-facts mb-0">
                  <div><dt>FAQ result</dt><dd><span className={`tj-badge ${d.ack.faqOk === false ? "red" : "green"}`}>{d.ack.faqOk === false ? "Outside limits" : "Within limits"}</span></dd></div>
                  <div><dt>Moisture</dt><dd>{d.ack.moisture !== null ? `${d.ack.moisture} %` : "–"}</dd></div>
                  <div><dt>Broken</dt><dd>{d.ack.brokenPercent !== null ? `${d.ack.brokenPercent} %` : "–"}</dd></div>
                  <div><dt>Foreign matter</dt><dd>{d.ack.foreignMatter !== null ? `${d.ack.foreignMatter} %` : "–"}</dd></div>
                  <div><dt>Damaged / discoloured</dt><dd>{d.ack.damaged !== null ? `${d.ack.damaged} %` : "–"}</dd></div>
                  <div><dt>Net weight received</dt><dd>{d.ack.netWeightMT !== null ? `${fmtNum(d.ack.netWeightMT)} MT` : "–"}</dd></div>
                  {d.ack.remarks && <div><dt>Remarks</dt><dd>{d.ack.remarks}</dd></div>}
                </dl>
              ) : (
                <p className="tj-muted mb-0">Not acknowledged yet.</p>
              )}
            </Card>
          )}

          {rejected.length > 0 && (
            <Card title={`${rejected.length} not accepted`} actions={<button type="button" className="btn btn-sm btn-light no-print" onClick={() => setRejected([])}>Hide</button>} bodyStyle={{ padding: 0 }}>
              <div className="table-responsive" style={{ maxHeight: 260 }}>
                <table className="table table-bordered tj-table mb-0">
                  <thead><tr><th>Code</th><th>Reason</th></tr></thead>
                  <tbody>{rejected.map((r) => <tr key={`${r.code}-${r.reason}`}><td className="tj-mono">{r.code}</td><td>{r.reason}</td></tr>)}</tbody>
                </table>
              </div>
            </Card>
          )}

          {(data.boxes || []).length > 0 && (
            <Card title="Tag boxes on this truck" bodyStyle={{ padding: 0 }}>
              <div className="table-responsive">
                <table className="table table-bordered tj-table mb-0">
                  <thead><tr><th>Tag box</th><th>Tags</th><th>Received</th><th>Missing</th><th className="no-print"></th></tr></thead>
                  <tbody>
                    {data.boxes.map((b) => (
                      <tr key={b.box}>
                        <td className="tj-mono"><b>{b.box}</b></td><td>{fmtNum(b.tags)}</td><td>{fmtNum(b.received)}</td>
                        <td>{b.missing ? <span className="tj-badge red">{b.missing}</span> : "0"}</td>
                        <td className="no-print">
                          {d.status === "Created" && canEdit && b.box !== "(no box)" && (
                            <button type="button" className="tj-row-btn" disabled={busy} onClick={() => post(`dispatchRoutes/removeTags/${id}`, { epcs: [b.box] }, `Remove all tags of box ${b.box} from this truck?`)}>
                              Remove box
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card
            title="Tags"
            subtitle={`${fmtNum(tags.length)} shown`}
            actions={
              <select className="form-select form-select-sm no-print" style={{ width: "auto" }} value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} aria-label="Tag status">
                <option value="">All tags</option>
                <option value="Loaded">On the truck</option>
                <option value="Received">Received</option>
                <option value="Missing">Missing</option>
              </select>
            }
            bodyStyle={{ padding: 0 }}
          >
            {tags.length === 0 ? (
              <Empty icon="fa-tags" title={data.tags.length ? "No tag with this status" : "No tags loaded yet"} />
            ) : (
              <div className="table-responsive" style={{ maxHeight: 520 }}>
                <table className="table table-bordered tj-table mb-0">
                  <thead><tr><th>EPC</th><th>QR code</th><th>Tag box</th><th>On this truck</th><th>Loaded</th><th>Received</th><th>Where now</th><th className="no-print"></th></tr></thead>
                  <tbody>
                    {tags.map((t) => (
                      <tr key={t.epc}>
                        <td className="tj-mono">{t.epc}</td>
                        <td className="tj-mono">{t.qr || "–"}</td>
                        <td className="tj-mono">{t.box || "–"}</td>
                        <td><span className={`tj-badge ${TAG_TONE[t.status] || "gray"}`}>{t.status === "Loaded" ? (d.status === "Created" ? "Loaded" : "On the way") : t.status}</span></td>
                        <td>{fmtClock(t.addedOn)}</td>
                        <td>{fmtClock(t.receivedOn)}</td>
                        <td>{t.nowStage}{t.nowLocation ? <small className="tj-muted"> ({t.nowLocation})</small> : null}</td>
                        <td className="no-print" style={{ whiteSpace: "nowrap" }}>
                          <Link className="tj-row-btn me-1" to={`/oemrfidtracking?q=${encodeURIComponent(t.epc)}`}><i className="fa fa-map-marker-alt"></i></Link>
                          {d.status === "Created" && canEdit && (
                            <button type="button" className="tj-row-btn" disabled={busy} onClick={() => post(`dispatchRoutes/removeTags/${id}`, { epcs: [t.epc] })}>
                              <i className="fa fa-times"></i>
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
        </>
      )}

      {ack && d && (
        <ModalPortal>
        <div className="tj-form-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setAck(null); }}>
          <form className="tj-form" style={{ maxWidth: 680 }} onSubmit={saveAck} role="dialog" aria-modal="true" aria-labelledby="da-title">
            <div className="tj-form-head">
              <h5 id="da-title">Acknowledge {d.no}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => !busy && setAck(null)}></button>
            </div>
            <div className="tj-form-body">
              <p className="tj-muted">
                Vehicle <b>{d.vehicle || "–"}</b> · {fmtNum(d.expectedBags)} bags · {fmtNum(d.tagsReceived)} of {fmtNum(d.tagsLoaded)} tags received
                {d.status === "In Transit" ? " · the truck is still In Transit (receive the tags separately)" : ""}
              </p>
              <div className="row g-3">
                {[["Moisture", "Moisture %", true, limits?.moisture], ["BrokenPercent", "Broken %", false, limits?.brokenPercent],
                  ["ForeignMatter", "Foreign matter %", false, limits?.foreignMatter], ["Damaged", "Damaged / discoloured %", false, limits?.damaged]].map(([k, label, req, lim]) => (
                  <div className="col-md-3" key={k}>
                    <label className="tj-label" htmlFor={`da-${k}`}>{label}{req && <span className="tj-req"> *</span>}</label>
                    <input id={`da-${k}`} type="number" min="0" max="100" step="0.01" required={req} className="form-control"
                      value={ack[k]} onChange={(e) => setAck({ ...ack, [k]: e.target.value })} />
                    {lim !== undefined && <small className="tj-muted">limit {lim} %</small>}
                  </div>
                ))}
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="da-net">Net weight received (MT)</label>
                  <input id="da-net" type="number" min="0" step="0.001" className="form-control" value={ack.NetWeightMT} onChange={(e) => setAck({ ...ack, NetWeightMT: e.target.value })} />
                </div>
                <div className="col-md-8">
                  <label className="tj-label" htmlFor="da-rem">Remarks{ackOver.length ? <span className="tj-req"> * required</span> : ""}</label>
                  <input id="da-rem" className="form-control" maxLength={300} required={ackOver.length > 0} value={ack.Remarks} onChange={(e) => setAck({ ...ack, Remarks: e.target.value })} />
                </div>
                {ackOver.length > 0 && <div className="col-12"><div className="tj-alert err mb-0">Outside the FAQ limits: {ackOver.join(", ")}. The truck is flagged when acknowledged.</div></div>}
                <div className="col-12">
                  <div className="form-check">
                    <input id="da-ver" type="checkbox" className="form-check-input" checked={ack.Verified} onChange={(e) => setAck({ ...ack, Verified: e.target.checked })} />
                    <label className="form-check-label" htmlFor="da-ver">I have verified the load against the truck sheet and way bill, and the readings above are correct.</label>
                  </div>
                </div>
              </div>
            </div>
            <div className="tj-form-foot">
              <button type="button" className="btn btn-light" disabled={busy} onClick={() => setAck(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !ack.Verified}>{busy ? "Saving…" : "Acknowledge"}</button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {editing && (
        <ModalPortal>
        <div className="tj-form-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setEditing(null); }}>
          <form className="tj-form" style={{ maxWidth: 720 }} onSubmit={saveEdit} role="dialog" aria-modal="true" aria-labelledby="de-title">
            <div className="tj-form-head">
              <h5 id="de-title">Edit {d.no}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => !busy && setEditing(null)}></button>
            </div>
            <div className="tj-form-body">
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="tj-label" htmlFor="de-from">From: {d.from.partyLabel}</label>
                  <LocationPicker id="de-from" type={d.from.party} value={editing.FromCode} disabled={d.tagsLoaded > 0}
                    onChange={(v) => setEditing((f) => ({ ...f, FromCode: v }))} />
                  {d.tagsLoaded > 0 && <small className="tj-muted d-block">Remove the loaded tags to change it</small>}
                </div>
                <div className="col-md-6">
                  <label className="tj-label" htmlFor="de-to">To: {d.to.partyLabel}</label>
                  <LocationPicker id="de-to" type={d.to.party} value={editing.ToCode} onChange={(v) => setEditing((f) => ({ ...f, ToCode: v }))} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-veh">Vehicle</label>
                  <input id="de-veh" className="form-control" required maxLength={20} value={editing.VehicleNo} onChange={(e) => setEditing({ ...editing, VehicleNo: e.target.value.toUpperCase() })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-drv">Driver</label>
                  <input id="de-drv" className="form-control" maxLength={100} value={editing.DriverName} onChange={(e) => setEditing({ ...editing, DriverName: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-mob">Driver mobile</label>
                  <input id="de-mob" className="form-control" maxLength={20} value={editing.DriverMobile} onChange={(e) => setEditing({ ...editing, DriverMobile: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-bags">Bags</label>
                  <input id="de-bags" type="number" min="1" className="form-control" required value={editing.ExpectedBags} onChange={(e) => setEditing({ ...editing, ExpectedBags: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-qtl">Quintals</label>
                  <input id="de-qtl" type="number" min="0" step="0.01" className="form-control" value={editing.QuantityQuintals} onChange={(e) => setEditing({ ...editing, QuantityQuintals: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tj-label" htmlFor="de-com">Commodity</label>
                  <input id="de-com" className="form-control" maxLength={50} value={editing.Commodity} onChange={(e) => setEditing({ ...editing, Commodity: e.target.value })} />
                </div>
                <div className="col-12"><hr className="my-1" /><div className="tj-label mb-0">Delivery details</div></div>
                <DeliveryFields prefix="de" form={editing} onChange={(p) => setEditing((f) => ({ ...f, ...p }))} />
                <div className="col-12">
                  <label className="tj-label" htmlFor="de-rem">Remarks</label>
                  <input id="de-rem" className="form-control" maxLength={300} value={editing.Remarks} onChange={(e) => setEditing({ ...editing, Remarks: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="tj-form-foot">
              <button type="button" className="btn btn-light" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>Save</button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}
    </PageShell>
  );
}

export default Dispatch;
