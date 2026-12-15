import React, { useEffect, useState } from "react";
import axios from "axios";
import { useLocation } from "react-router-dom";
import { PageShell, Card, apiUrl, fmtNum } from "../../common/TagJourney.js";
import ServerTable, { esc, mono } from "../../common/ServerTable.js";
import { currentState } from "../../common/stateConfig.js";

// =====================================================================
// District Master (ported from "rfid-tracking-system new"): the districts / cities of the
// `cities` table (used for the address of users, FCI, ML stores and ration shops). Shared by
// all states, read-only. Opens on this portal's state; /oemdistrictmaster?state=KA for another.
// API: GET /masterRoutes/states, POST /masterRoutes/districts
// =====================================================================

const COLUMNS = [
  { data: "CityCode", render: mono },
  { data: "CityName", render: (v) => `<b>${esc(v)}</b>` },
  { data: "StateCode", render: (v, t, r) => `${esc(r.StateName || "")} <span class="tj-muted">(${esc(v)})</span>` },
];

function DistrictMaster() {
  const location = useLocation();
  const [stateCode, setStateCode] = useState(new URLSearchParams(location.search).get("state") || currentState().code);
  const [states, setStates] = useState([]);
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(apiUrl("masterRoutes/states")).then((r) => setStates(r.data?.states || [])).catch(() => setStates([]));
  }, []);

  return (
    <PageShell title="District Master" crumb="Master Management" subtitle="Districts and cities, shared by every state of the portal (read-only).">
      {error && <div className="tj-alert err" role="alert">{error}</div>}
      <Card
        title="Districts / cities"
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} shown`}
        actions={
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={stateCode} onChange={(e) => setStateCode(e.target.value)} aria-label="State">
            <option value="">All states</option>
            {states.map((s) => <option key={s.StateCode} value={s.StateCode}>{s.StateName} ({fmtNum(s.districts)})</option>)}
          </select>
        }
      >
        <ServerTable
          url={apiUrl("masterRoutes/districts")}
          headers={["Code", "District / city", "State"]}
          columns={COLUMNS}
          filters={{ StateCode: stateCode }}
          searchPlaceholder="Name or code"
          emptyText="No districts"
          onData={(json) => setCount(json.recordsFiltered)}
          onError={setError}
        />
      </Card>
    </PageShell>
  );
}

export default DistrictMaster;
