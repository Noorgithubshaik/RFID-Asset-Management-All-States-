import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, apiUrl, apiError, fmtNum } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";

// =====================================================================
// Location-wise Stock (ported from "rfid-tracking-system new"): for every department,
// rice mill, godown, MLS point and fair price shop - tags and boxes held now, tags
// received and dispatched, and tags in transit to / from it. One tag = one bag.
// API: GET /inventoryRoutes/summary, POST /inventoryRoutes/locationStock
// =====================================================================

const TYPES = [
  { value: "DEPT", stage: "dept", label: "Departments", icon: "fa-building" },
  { value: "RM", stage: "ricemill", label: "Rice Mills", icon: "fa-industry" },
  { value: "GD", stage: "godown", label: "Buffer Godowns", icon: "fa-warehouse" },
  { value: "ML", stage: "mls", label: "MLS Points", icon: "fa-map-marker-alt" },
  { value: "FPS", stage: "fps", label: "Fair Price Shops", icon: "fa-store" },
];

const COLUMNS = [
  { data: "code", render: (v, t, r) => `${mono(v)}${r.unknown ? '<div class="tj-muted">Not in the master list</div>' : ""}` },
  { data: "name", render: (v) => esc(v || "–") },
  { data: "active", render: (v) => (v === null ? badge("Unknown", "gray") : v ? badge("Enabled", "green") : badge("Disabled", "red")) },
  { data: "tagsHeld", render: (v) => `<b>${numCell(v)}</b>` },
  { data: "boxesHeld", render: numCell },
  { data: "received", render: numCell },
  { data: "dispatched", render: numCell },
  { data: "inTransitIn", render: numCell },
  { data: "inTransitOut", render: numCell },
  { data: null, render: (v, t, r) => (r.tagsHeld ? btn("tags", "Tags", "fa-tags") : "") },
];
const HEADERS = ["Code", "Name", "Status", "Tags held", "Boxes held", "Received", "Dispatched", "In transit to", "In transit from", "Action"];

function LocationStock() {
  const navigate = useNavigate();
  const [type, setType] = useState("RM");
  const [holding, setHolding] = useState("");
  const [status, setStatus] = useState("");
  const [summary, setSummary] = useState(null);
  const [totals, setTotals] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(apiUrl("inventoryRoutes/summary")).then((r) => setSummary(r.data)).catch((e) => setError(apiError(e, "Unable to load the summary.")));
  }, []);

  const stageInfo = (v) => summary?.stages?.find((s) => s.party === v);
  const current = TYPES.find((t) => t.value === type);

  return (
    <PageShell title="Location-wise Stock" crumb="Inventory Management"
      subtitle="Tags and tag boxes held at each location now, with everything received, dispatched and in transit. One tag is one bag.">
      <div className="tj-stats">
        {TYPES.map((t) => {
          const s = stageInfo(t.value);
          return (
            <Stat key={t.value} icon={t.icon} color="#1a4f9c" soft="#eef4ff" value={s ? s.tags : null} label={t.label}
              hint={s ? `${fmtNum(s.boxes)} boxes · ${fmtNum(s.activeLocations)} of ${fmtNum(s.locations)} enabled` : ""}
              onClick={() => setType(t.value)} on={t.value === type} />
          );
        })}
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title={`${current.label}: stock`}
        subtitle={totals
          ? `${fmtNum(totals.tagsHeld)} tags and ${fmtNum(totals.boxesHeld)} boxes held · ${fmtNum(totals.received)} received · ${fmtNum(totals.dispatched)} dispatched · ${fmtNum(totals.inTransitIn)} on the way in (listed locations)${totals.noCode ? ` · ${fmtNum(totals.noCode)} more on the way with no destination recorded` : ""}`
          : "Loading…"}
        actions={
          <div className="d-flex gap-2 flex-wrap">
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={holding} onChange={(e) => setHolding(e.target.value)} aria-label="Which locations">
              <option value="">All locations</option>
              <option value="holding">Holding tags now</option>
              <option value="activity">With any tag activity</option>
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
          url={apiUrl("inventoryRoutes/locationStock")}
          headers={HEADERS}
          columns={COLUMNS}
          filters={{ Type: type, Holding: holding === "holding" ? "1" : "", Activity: holding === "activity" ? "1" : "", Status: status }}
          sortable={["code", "name", "tagsHeld", "boxesHeld", "received", "dispatched", "inTransitIn", "inTransitOut"]}
          defaultSort={["tagsHeld", "desc"]}
          searchPlaceholder="Code or name"
          emptyText="No locations"
          onData={(json) => setTotals(json.totals ? { ...json.totals, noCode: json.transitInNoCode || 0 } : null)}
          onError={setError}
          onAction={(act, row) => {
            if (act === "tags") navigate(`/oemrfidstock?stage=${current.stage}&q=${encodeURIComponent(row.code)}`);
          }}
        />
      </Card>
    </PageShell>
  );
}

export default LocationStock;
