import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, apiUrl, fmtNum } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";
import { can } from "../../common/permissions.js";

// =====================================================================
// Location Master (ported from "rfid-tracking-system new"): departments, rice mills,
// buffer godowns, MLS points and fair price shops in one list. Read-only: each type is
// still added / enabled on its own page (Open).
// API: POST /masterRoutes/locations
// =====================================================================

const TYPES = [
  { value: "", label: "All types", icon: "fa-sitemap" },
  { value: "DEPT", label: "Departments", icon: "fa-building", stage: "dept", perm: "Department" },
  { value: "RM", label: "Rice Mills", icon: "fa-industry", stage: "ricemill", perm: "RiceMills" },
  { value: "GD", label: "Buffer Godowns", icon: "fa-warehouse", stage: "godown", perm: "FCI" },
  { value: "ML", label: "MLS Points", icon: "fa-map-marker-alt", stage: "mls", perm: "MLStore" },
  { value: "FPS", label: "Fair Price Shops", icon: "fa-store", stage: "fps", perm: "RationShop" },
];
const typeOf = (v) => TYPES.find((t) => t.value === v) || TYPES[0];

const COLUMNS = [
  { data: "typeLabel", render: (v) => esc(v) },
  { data: "code", render: (v, t, r) => `${mono(v)}${r.altCode && r.altCode !== v ? `<div class="tj-muted">Code ${esc(r.altCode)}</div>` : ""}` },
  { data: "name", render: (v) => `<b>${esc(v || "–")}</b>` },
  { data: "userId", render: mono },
  { data: "active", render: (v) => (v ? badge("Enabled", "green") : badge("Disabled", "red")) },
  { data: "tagsHeld", render: numCell },
  {
    data: null,
    render: (v, t, r) => `${can(typeOf(r.type).perm) ? btn("open", "Open", "fa-external-link-alt") : ""}${r.tagsHeld ? btn("tags", "Tags", "fa-tags") : ""}`,
  },
];
const HEADERS = ["Type", "Code", "Name", "User ID", "Status", "Tags held now", "Action"];

function LocationMaster() {
  const navigate = useNavigate();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [counts, setCounts] = useState(null);
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");

  return (
    <PageShell title="Location Master" crumb="Master Management"
      subtitle="Every location of this state in one list. Add, edit or enable locations on their own pages (Open).">
      <div className="tj-stats">
        {TYPES.filter((t) => t.value).map((t) => {
          const c = counts?.find((x) => x.type === t.value);
          return (
            <Stat key={t.value} icon={t.icon} color="#1a4f9c" soft="#eef4ff" value={c ? c.total : null} label={t.label}
              hint={c ? `${fmtNum(c.active)} enabled` : ""} onClick={() => setType(type === t.value ? "" : t.value)} on={type === t.value} />
          );
        })}
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title={typeOf(type).label}
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} locations`}
        actions={
          <div className="d-flex gap-2 flex-wrap">
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Enabled and disabled</option>
              <option value="1">Enabled only</option>
              <option value="0">Disabled only</option>
            </select>
          </div>
        }
      >
        <ServerTable
          url={apiUrl("masterRoutes/locations")}
          headers={HEADERS}
          columns={COLUMNS}
          filters={{ Type: type, Status: status }}
          sortable={["typeLabel", "code", "name", "tagsHeld"]}
          searchPlaceholder="Code, name or user ID"
          emptyText="No locations"
          // the per-type counts are complete only when no type is picked
          onData={(json) => { setCount(json.recordsFiltered); if (!type) setCounts(json.counts); }}
          onError={setError}
          onAction={(act, row) => {
            if (act === "open") navigate(row.page);
            if (act === "tags") navigate(`/oemrfidstock?stage=${typeOf(row.type).stage}&q=${encodeURIComponent(row.code)}`);
          }}
        />
      </Card>
    </PageShell>
  );
}

export default LocationMaster;
