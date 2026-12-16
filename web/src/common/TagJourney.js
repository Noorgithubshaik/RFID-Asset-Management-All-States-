// Shared pieces of RFID Tracking and RFID Lifecycle (ported from "rfid-tracking-system new"):
//   PageShell      top bar + side menu + page title, like every admin page
//   useTagJourney  loads GET /tagTrackingRoutes/tag?id=
//   TagSummary     EPC, QR, box, cycle, location, status
//   StageStrip     Registered -> Department -> Rice Mill -> Godown -> MLS -> Fair Price Shop
//   CycleCards     closed cycles + the current one
//   EventTable     every assignment, load, unload and cycle close
//   JourneyModal   all of the above in a pop-up (used by the lifecycle lists)
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import "../assets/css/admin-page-theme.css";
import SideMenu from "../includes/oemadmin/sidemenu";
import TopMenu from "../includes/oemadmin/topbar.js";
import ModalPortal from "./ModalPortal.js";

export { ModalPortal };

export const journeyStyles = `
  .tj-card { border: 1px solid #e9ecef; border-radius: 10px; box-shadow: 0 1px 2px rgba(16,24,40,.04); margin-bottom: 18px; background: #fff; }
  .tj-card > .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .tj-card h5 { font-size: 15px; font-weight: 700; margin: 0; color: #1f2937; }
  .tj-card .sub { margin: 2px 0 0; font-size: 12.5px; color: #6b7280; }
  .tj-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; }
  .tj-muted { color: #9ca3af; }
  .tj-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px 22px; }
  .tj-facts dt { font-size: 11.5px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: .3px; }
  .tj-facts dd { margin: 3px 0 0; font-size: 14px; font-weight: 600; color: #1f2937; word-break: break-all; }
  .tj-badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .tj-badge.green { background: #ecfdf3; color: #067647; } .tj-badge.blue { background: #eef4ff; color: #3538cd; }
  .tj-badge.orange { background: #fff4ed; color: #b93815; } .tj-badge.red { background: #fef3f2; color: #b42318; }
  .tj-badge.gray { background: #f2f4f7; color: #475467; } .tj-badge.violet { background: #f4f3ff; color: #5925dc; }
  .tj-steps { display: flex; gap: 0; overflow-x: auto; padding: 6px 2px 2px; }
  .tj-step { flex: 1 1 0; min-width: 120px; text-align: center; position: relative; }
  .tj-step:not(:last-child)::after { content: ""; position: absolute; top: 15px; left: calc(50% + 17px); right: calc(-50% + 17px); height: 3px; background: #e4e7ec; }
  .tj-step.done:not(:last-child)::after { background: #12b76a; }
  .tj-step .dot { width: 32px; height: 32px; border-radius: 50%; margin: 0 auto 6px; display: flex; align-items: center; justify-content: center;
    background: #f2f4f7; color: #98a2b3; border: 2px solid #e4e7ec; font-size: 13px; position: relative; z-index: 1; }
  .tj-step.done .dot { background: #12b76a; border-color: #12b76a; color: #fff; }
  .tj-step.now .dot { background: var(--ui-primary, #0f7a5f); border-color: var(--ui-primary, #0f7a5f); color: #fff; box-shadow: 0 0 0 4px rgba(15,122,95,.18); }
  .tj-step .lbl { font-size: 12.5px; font-weight: 700; color: #344054; }
  .tj-step .meta { font-size: 11.5px; color: #667085; margin-top: 2px; }
  .tj-cycles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .tj-cycle { border: 1px solid #e4e7ec; border-radius: 10px; padding: 12px 14px; }
  .tj-cycle.current { border-color: var(--ui-primary, #0f7a5f); box-shadow: 0 0 0 3px rgba(15,122,95,.08); }
  .tj-cycle .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .tj-cycle .head b { font-size: 14px; }
  .tj-cycle .body { font-size: 12.5px; color: #667085; margin-top: 6px; }
  .tj-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 12.5px; white-space: nowrap; }
  .tj-table tbody td { font-size: 12.5px; vertical-align: middle; }
  .tj-kind { display: inline-flex; width: 26px; height: 26px; border-radius: 50%; align-items: center; justify-content: center; font-size: 11px; color: #fff; }
  .tj-stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; margin-bottom: 18px; }
  .tj-stat { border: 1px solid #e9ecef; border-radius: 10px; background: #fff; padding: 14px 16px; display: flex; gap: 12px; align-items: center; }
  .tj-stat i { width: 40px; height: 40px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
  .tj-stat b { display: block; font-size: 22px; font-weight: 800; line-height: 1.1; color: #101828; }
  .tj-stat span { font-size: 12.5px; color: #475467; font-weight: 600; }
  .tj-stat small { display: block; font-size: 11.5px; color: #98a2b3; }
  .tj-alert { border-radius: 8px; padding: 10px 14px; font-size: 13px; margin-bottom: 16px; }
  .tj-alert.err { color: #b42318; background: #fef3f2; border: 1px solid #fecdca; }
  .tj-alert.info { color: #175cd3; background: #eff8ff; border: 1px solid #b2ddff; }
  .tj-empty { text-align: center; padding: 34px 16px; color: #667085; }
  .tj-empty i { font-size: 30px; color: #98a2b3; display: block; margin-bottom: 8px; }
  .tj-empty b { display: block; color: #344054; font-size: 15px; margin-bottom: 4px; }
  .tj-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .tj-samples { margin-top: 10px; font-size: 12.5px; color: #667085; display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .tj-samples button { border: 1px solid #d0d5dd; background: #fff; border-radius: 14px; padding: 2px 10px; font-size: 12px; }
  .tj-samples button:hover { border-color: var(--ui-primary, #0f7a5f); color: var(--ui-primary, #0f7a5f); }
  .tj-row-btn { border: 1px solid #d0d5dd; background: #fff; border-radius: 6px; padding: 2px 9px; font-size: 12px; }
  .tj-row-btn:hover { border-color: var(--ui-primary, #0f7a5f); color: var(--ui-primary, #0f7a5f); }
  .tj-modal-back { position: fixed; inset: 0; background: rgba(16,24,40,.45); z-index: 1060; display: flex; justify-content: flex-end; }

  .tj-modal { background: #f6f7fb; width: 100%; max-width: 980px; height: 100%; overflow-y: auto; box-shadow: -12px 0 40px rgba(16,24,40,.25); }
  .tj-modal-head { position: sticky; top: 0; z-index: 2; background: #fff; display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 22px; border-bottom: 1px solid #e9ecef; }
  .tj-modal-head h5 { margin: 0; font-size: 16px; font-weight: 700; }
  .tj-modal-body { padding: 18px 22px; }
  .tj-stat.clickable { cursor: pointer; transition: border-color .15s, box-shadow .15s; }
  .tj-stat.clickable:hover { border-color: var(--ui-primary, #0f7a5f); }
  .tj-stat.on { border-color: var(--ui-primary, #0f7a5f); box-shadow: 0 0 0 3px rgba(15,122,95,.15); }
  .tj-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; }
  .tj-tabs button { border: 1px solid #d0d5dd; background: #fff; border-radius: 20px; padding: 6px 14px; font-size: 13px; font-weight: 600; color: #344054; }
  .tj-tabs button.on { background: var(--ui-primary, #0f7a5f); border-color: var(--ui-primary, #0f7a5f); color: #fff; }
  .tj-tabs button small { opacity: .75; margin-left: 4px; }
  .tj-form-back { position: fixed; inset: 0; background: rgba(16,24,40,.45); z-index: 1060; display: flex; align-items: flex-start; justify-content: center; overflow-y: auto; padding: 24px 12px; }
  /* margin: auto = centred when it fits, top-aligned and scrollable when it is taller than the window */
  .tj-form { background: #fff; border-radius: 12px; width: 100%; max-width: 640px; margin: auto; box-shadow: 0 20px 48px rgba(16,24,40,.25); }
  .tj-form-head { display: flex; justify-content: space-between; align-items: center; padding: 16px 24px; border-bottom: 1px solid #e9ecef; }
  .tj-form-head h5 { margin: 0; font-size: 17px; font-weight: 700; }
  .tj-form-body { padding: 20px 24px; }
  .tj-form-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 24px; border-top: 1px solid #e9ecef; }
  .tj-req { color: #d92d20; }

  /* ---- Gov Pro: theme colours, dark mode ---- */
  .tj-card { border-color: var(--ui-border, #e2e7ed); border-radius: 12px; background: var(--ui-card, #fff); }
  .tj-card > .card-header { background: var(--ui-card, #fff); border-bottom-color: var(--ui-border, #e2e7ed); }
  .tj-card h5 { color: var(--ui-ink, #0f1c2d); font-weight: 750; }
  .tj-stat { border-color: var(--ui-border, #e2e7ed); background: var(--ui-card, #fff); border-radius: 12px; box-shadow: 0 1px 2px rgba(15,28,45,.04); }
  .tj-stat b { color: var(--ui-ink, #0f1c2d); }
  .tj-stat.clickable:hover { box-shadow: 0 6px 16px -10px rgba(15,28,45,.35); }
  .tj-facts dd { color: var(--ui-ink, #0f1c2d); }
  .tj-tabs button { background: var(--ui-card, #fff); border-color: var(--ui-border-strong, #cfd6df); color: var(--ui-text, #334155); }
  .tj-tabs button:hover { border-color: var(--ui-primary, #0f7a5f); }
  .tj-step.done .dot { background: var(--ui-primary, #0f7a5f); border-color: var(--ui-primary, #0f7a5f); }
  .tj-step.done:not(:last-child)::after { background: var(--ui-primary, #0f7a5f); }
  .tj-step.now .dot { background: var(--ui-primary-700, #143497); border-color: var(--ui-primary-700, #143497); box-shadow: 0 0 0 4px var(--ui-primary-soft, #e8edfb); }
  .tj-card, .tj-stat { border-radius: 10px; box-shadow: none; }
  .tj-tabs button { border-radius: 8px; font-weight: 500; }
  .tj-tabs button.on { background: var(--ui-primary-soft, #e8edfb); border-color: var(--ui-primary, #1d4ed8); color: var(--ui-primary-700, #143497); font-weight: 600; }
  .tj-stat i { border-radius: 10px; background-image: linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,0)) !important; }
  .tj-stat b { color: var(--brand-700, #0b2a5b); }
  .tj-stat.clickable { position: relative; padding-right: 30px; transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease; }
  .tj-stat.clickable::after { content: "›"; position: absolute; right: 14px; top: 50%; transform: translateY(-50%); font-size: 22px; line-height: 1; color: #94a3b8; }
  .tj-stat.clickable:hover { transform: translateY(-2px); border-color: var(--brand-400, #7b98e8); box-shadow: 0 12px 24px -14px rgba(var(--brand-rgb, 11, 42, 91), .55); }
  .tj-stat.clickable:hover::after { color: var(--brand, #0b2a5b); }
  .tj-stat.on { border-color: var(--brand, #0b2a5b); box-shadow: 0 0 0 3px rgba(var(--brand-rgb, 11, 42, 91), .15); }
  [data-theme="dark"] .tj-stat b { color: #f0f3f6; }
  .tj-form, .tj-form-head, .tj-form-foot { background: var(--ui-card, #fff); }
  .tj-form-head, .tj-form-foot, .tj-modal-head { border-color: var(--ui-border, #e2e7ed); }
  .tj-form-foot { background: var(--ui-th-bg, #f4f6f8); border-radius: 0 0 12px 12px; }
  .tj-form-head h5 { color: var(--ui-ink, #0f1c2d); }
  .tj-label { color: var(--ui-text, #334155); }
  .tj-modal { background: var(--ui-page, #f3f5f7); }
  .tj-modal-head { background: var(--ui-card, #fff); }
  .tj-row-btn { background: var(--ui-card, #fff); border-color: var(--ui-border-strong, #cfd6df); color: var(--ui-text, #334155); }
  [data-theme="dark"] .tj-badge.green { background: #0f2e26; color: #5fd4ad; }
  [data-theme="dark"] .tj-badge.orange { background: #3a2410; color: #fdba74; }
  [data-theme="dark"] .tj-badge.red { background: #3a1414; color: #fca5a5; }
  [data-theme="dark"] .tj-badge.gray { background: #1c2a3d; color: #b3c1d1; }
  [data-theme="dark"] .tj-badge.blue { background: #16264a; color: #a5b8fc; }
  [data-theme="dark"] .tj-alert.info { background: #12233c; border-color: #1f3b63; color: #9cc3ff; }
  [data-theme="dark"] .tj-alert.err { background: #3a1414; border-color: #5c2121; color: #fca5a5; }
`;

// "2026-11-28 14:43:47" -> "28-11-2026 02:43 PM" (no time zone change: the server already sends IST)
export const fmtClock = (s, withTime = true) => {
  if (!s) return "–";
  const [d, t = ""] = String(s).split(" ");
  const [y, m, dd] = d.split("-");
  if (!y || !m || !dd) return String(s);
  if (!withTime || !t) return `${dd}-${m}-${y}`;
  const [hh, mm] = t.split(":").map(Number);
  const h12 = ((hh + 11) % 12) + 1;
  return `${dd}-${m}-${y} ${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`;
};
export const fmtNum = (n) => (n === null || n === undefined || n === "" ? "–" : Number(n).toLocaleString("en-IN"));

export const statusTone = (status = "") => {
  if (/transit/i.test(status)) return "orange";
  if (/inactive|damaged/i.test(status)) return "red";
  if (/closed/i.test(status)) return "green";
  if (/fair price|awaiting/i.test(status)) return "violet";
  if (/not issued|not in tags data/i.test(status)) return "gray";
  return "blue";
};
export const StatusBadge = ({ status }) => <span className={`tj-badge ${statusTone(status)}`}>{status || "–"}</span>;

// http://host:port/<path> of our API
export const apiUrl = (path) => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}/${path}`;
export const apiBase = () => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}/tagTrackingRoutes`;
export const apiError = (e, fallback) =>
  e?.response?.data?.message || (e?.response ? fallback : "Could not reach the server. Check that the backend is running.");

export function PageShell({ title, crumb, subtitle, actions, children }) {
  return (
    <div>
      <style>{journeyStyles}</style>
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
                    <div>
                      <h4 className="mb-0 font-size-18">{title}</h4>
                      {subtitle && <p className="text-muted mb-0 mt-1" style={{ fontSize: 13 }}>{subtitle}</p>}
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      {actions}
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">{crumb}</li>
                        <li className="breadcrumb-item active">{title}</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export function Card({ title, subtitle, actions, children, bodyStyle }) {
  return (
    <div className="card tj-card">
      {(title || actions) && (
        <div className="card-header">
          <div>
            <h5>{title}</h5>
            {subtitle && <p className="sub">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="card-body" style={bodyStyle}>{children}</div>
    </div>
  );
}

export const Stat = ({ icon, color, soft, value, label, hint, onClick, on }) => (
  <div
    className={`tj-stat${onClick ? " clickable" : ""}${on ? " on" : ""}`}
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
  >
    {/* solid tile with a white icon, like the dashboard cards */}
    <i className={`fa ${icon}`} style={{ background: color, color: "#fff", boxShadow: `0 6px 12px -6px ${color}` }} data-soft={soft} aria-hidden="true" />
    <div>
      <b>{fmtNum(value)}</b>
      <span>{label}</span>
      {hint && <small>{hint}</small>}
    </div>
  </div>
);

export const Empty = ({ icon = "fa-search", title, text }) => (
  <div className="tj-empty">
    <i className={`fa ${icon}`} aria-hidden="true" />
    <b>{title}</b>
    {text}
  </div>
);

export function useTagJourney(id) {
  const [state, setState] = useState({ loading: false, data: null, error: "" });
  useEffect(() => {
    if (!id) {
      setState({ loading: false, data: null, error: "" });
      return undefined;
    }
    let alive = true;
    setState({ loading: true, data: null, error: "" });
    axios
      .get(`${apiBase()}/tag`, { params: { id } })
      .then((r) => { if (alive) setState({ loading: false, data: r.data, error: "" }); })
      .catch((e) => { if (alive) setState({ loading: false, data: null, error: apiError(e, "Unable to load the tag journey.") }); });
    return () => { alive = false; };
  }, [id]);
  return state;
}

export function TagSummary({ tag }) {
  if (!tag) return null;
  return (
    <dl className="tj-facts mb-0">
      <div><dt>EPC (internal RFID)</dt><dd className="tj-mono">{tag.epc}</dd></div>
      <div><dt>QR code</dt><dd className="tj-mono">{tag.qr || "–"}</dd></div>
      <div><dt>Tag box</dt><dd className="tj-mono">{tag.box || "–"}</dd></div>
      <div><dt>Cycle</dt><dd>Cycle {tag.cycle}</dd></div>
      <div><dt>Current location</dt><dd>{tag.locationName || tag.locationCode || "–"}{tag.locationName && tag.locationCode ? <small className="tj-muted"> ({tag.locationCode})</small> : null}</dd></div>
      <div><dt>Status</dt><dd><StatusBadge status={tag.status} /></dd></div>
      <div><dt>Registered</dt><dd>{fmtClock(tag.createdDate)}{tag.addedBy ? <small className="tj-muted"> by {tag.addedBy}</small> : null}</dd></div>
      <div><dt>Last movement</dt><dd>{fmtClock(tag.lastMove)}</dd></div>
      {(tag.uanRmToGodown || tag.uanGodownToMls) && (
        <div><dt>UAN</dt><dd className="tj-mono">{[tag.uanRmToGodown, tag.uanGodownToMls].filter(Boolean).join(" / ")}</dd></div>
      )}
      {tag.push && (
        <div><dt>TCS push</dt><dd><span className={`tj-badge ${tag.push.ok ? "green" : "red"}`} title={tag.push.message || ""}>{tag.push.ok ? "Pushed" : "Failed"}</span> <small className="tj-muted">{fmtClock(tag.push.date)}</small></dd></div>
      )}
    </dl>
  );
}

const STEP_ICONS = { registered: "fa-tag", dept: "fa-building", ricemill: "fa-industry", godown: "fa-warehouse", mls: "fa-map-marker-alt", fps: "fa-store" };

export function StageStrip({ steps }) {
  if (!steps?.length) return null;
  return (
    <div className="tj-steps" role="list" aria-label="Stages of the current cycle">
      {steps.map((s) => (
        <div key={s.key} role="listitem" className={`tj-step${s.reached ? " done" : ""}${s.current ? " now" : ""}`}>
          <div className="dot"><i className={`fa ${s.reached ? (s.current ? STEP_ICONS[s.key] : "fa-check") : STEP_ICONS[s.key]}`} aria-hidden="true" /></div>
          <div className="lbl">{s.label}</div>
          <div className="meta">{s.reached ? fmtClock(s.date, false) : "Pending"}</div>
          {s.name || s.code ? <div className="meta" title={s.code}>{s.name || s.code}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function CycleCards({ cycles }) {
  if (!cycles?.length) return null;
  return (
    <>
      <div className="tj-cycles">
        {cycles.map((c) => (
          <div key={`${c.cycle}-${c.closeId || "now"}`} className={`tj-cycle${c.current ? " current" : ""}`}>
            <div className="head">
              <b>Cycle {c.cycle}</b>
              <StatusBadge status={c.current ? c.status : "Cycle Closed"} />
            </div>
            <div className="body">
              {fmtClock(c.start, false)} to {c.end ? fmtClock(c.end, false) : "in progress"}
              {c.durationDays !== null && c.durationDays !== undefined ? ` · ${c.durationDays} days` : ""}
              {` · ${fmtNum(c.locations)} locations · ${fmtNum(c.events)} events`}
            </div>
            <div className="body">
              {c.box ? <>Box <span className="tj-mono">{c.box}</span></> : "No box"}
              {c.closeId ? <> · Close ID <span className="tj-mono">{c.closeId}</span></> : null}
            </div>
            {!c.current && <div className="body tj-muted">Read-only record of the closed cycle</div>}
          </div>
        ))}
      </div>
      {cycles.length === 1 && (
        <div className="tj-alert info mt-3 mb-0">
          This tag is on its first cycle. When the cycle is closed (Reports &gt; Tag Cycle Details &gt; Close cycle) the same tag can start cycle 2, and this cycle stays here as a record.
        </div>
      )}
    </>
  );
}

const KIND = {
  registered: { icon: "fa-tag", bg: "#667085", label: "Registered" },
  assigned: { icon: "fa-link", bg: "var(--ui-primary, #0f7a5f)", label: "Assigned" },
  load: { icon: "fa-arrow-up", bg: "#b54708", label: "Load" },
  unload: { icon: "fa-arrow-down", bg: "#067647", label: "Unload" },
  closed: { icon: "fa-check", bg: "#5925dc", label: "Cycle closed" },
};

const placeText = (p) => (p && (p.code || p.name) ? `${p.name || p.code}${p.name && p.code ? ` (${p.code})` : ""}` : "");

export function EventTable({ events, cycle }) {
  const rows = cycle ? events.filter((e) => e.cycle === cycle) : events;
  if (!rows.length) return <Empty icon="fa-stream" title="No movements recorded" text="Assignments, loads and unloads appear here as they happen." />;
  return (
    <div className="table-responsive">
      <table className="table table-bordered tj-table mb-0">
        <thead>
          <tr>
            <th style={{ width: 44 }}></th><th>Date &amp; time</th><th>Cycle</th><th>Operation</th><th>Location</th>
            <th>CMR / UAN</th><th>Vehicle</th><th>Box</th><th>Season</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => {
            const k = KIND[e.kind] || KIND.assigned;
            const where = e.kind === "load"
              ? [placeText(e.from) && `From ${e.from.partyLabel}: ${placeText(e.from)}`, placeText(e.to) && `To ${e.to.partyLabel}: ${placeText(e.to)}`].filter(Boolean).join(" → ")
              : e.kind === "unload" ? placeText(e.to) : placeText(e);
            return (
              <tr key={`${e.kind}-${e.date}-${e.historyId || i}`}>
                <td><span className="tj-kind" style={{ background: k.bg }} title={k.label}><i className={`fa ${k.icon}`} aria-hidden="true" /></span></td>
                <td style={{ whiteSpace: "nowrap" }}>{fmtClock(e.date)}</td>
                <td>{e.cycle}</td>
                <td><b>{e.title}</b>{e.detail ? <div className="tj-muted">{e.detail}</div> : null}</td>
                <td>{where || <span className="tj-muted">–</span>}</td>
                <td className="tj-mono">{[e.cmr, e.uan].filter(Boolean).join(" / ") || <span className="tj-muted">–</span>}</td>
                <td>{e.vehicle || <span className="tj-muted">–</span>}</td>
                <td className="tj-mono">{e.box || <span className="tj-muted">–</span>}</td>
                <td>{e.season || <span className="tj-muted">–</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// the whole journey of one tag (RFID Tracking body, and the lifecycle pop-up)
export function JourneyView({ data, trackLink = false }) {
  const { tag, steps, cycles, events } = data;
  const current = cycles[cycles.length - 1];
  return (
    <>
      <Card title="RFID details" actions={<StatusBadge status={tag.status} />}>
        {tag.former && (
          <div className="tj-alert info">This tag is no longer in Tags Data. Its closed cycles and recorded movements are shown below.</div>
        )}
        <TagSummary tag={tag} />
        <hr />
        <StageStrip steps={steps} />
      </Card>
      <Card
        title="Cycle history"
        subtitle="Closed cycles are kept as they were; the current cycle is outlined"
        actions={trackLink ? <Link className="btn btn-sm btn-outline-primary" to={`/oemrfidtracking?q=${encodeURIComponent(tag.epc)}`}><i className="fa fa-map-marker-alt me-1"></i>Open in RFID Tracking</Link> : null}
      >
        <CycleCards cycles={cycles} />
      </Card>
      <Card
        title="Loading, unloading and assignment details"
        subtitle={`${fmtNum(events.length)} events in ${fmtNum(cycles.length)} cycle${cycles.length === 1 ? "" : "s"}${current ? ` · current: cycle ${current.cycle}` : ""}`}
        bodyStyle={{ padding: 0 }}
      >
        <EventTable events={events} />
      </Card>
    </>
  );
}

export function JourneyModal({ id, onClose }) {
  const { loading, data, error } = useTagJourney(id);
  useEffect(() => {
    if (!id) return undefined;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, onClose]);
  if (!id) return null;
  return (
    <ModalPortal>
    <style>{journeyStyles}</style>
    <div className="tj-modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tj-modal" role="dialog" aria-modal="true" aria-labelledby="tj-modal-title">
        <div className="tj-modal-head">
          <div>
            <h5 id="tj-modal-title">{data ? `Cycle ${data.tag.cycle} of ${data.tag.qr || data.tag.epc}` : "Tag journey"}</h5>
            <div className="tj-mono tj-muted">{id}</div>
          </div>
          <button type="button" className="btn-close" aria-label="Close" onClick={onClose}></button>
        </div>
        <div className="tj-modal-body">
          {loading && <Empty icon="fa-spinner" title="Loading…" />}
          {error && <div className="tj-alert err">{error}</div>}
          {data && <JourneyView data={data} trackLink />}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
