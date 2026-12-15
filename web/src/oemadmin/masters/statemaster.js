import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { PageShell, Card, Empty, Stat, apiUrl, apiError, fmtNum } from "../../common/TagJourney.js";
import { ALL_STATES, currentState } from "../../common/stateConfig.js";

// =====================================================================
// State Master (ported from "rfid-tracking-system new"): the states and union
// territories of the `states` table, with their districts. The table is shared by all
// states, so this list is read-only. "Portal state" = can be picked on the sign-in screen.
// API: GET /masterRoutes/states
// =====================================================================

function StateMaster() {
  const [states, setStates] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [onlyPortal, setOnlyPortal] = useState(false);
  const here = currentState().code;
  const portal = useMemo(() => new Set(ALL_STATES.map((s) => s.code)), []);

  useEffect(() => {
    axios.get(apiUrl("masterRoutes/states")).then((r) => setStates(r.data?.states || [])).catch((e) => setError(apiError(e, "Unable to load states.")));
  }, []);

  const list = (states || []).filter((s) => {
    if (onlyPortal && !portal.has(s.StateCode)) return false;
    const q = search.trim().toLowerCase();
    return !q || s.StateName.toLowerCase().includes(q) || s.StateCode.toLowerCase() === q;
  });
  const districts = (states || []).reduce((a, s) => a + s.districts, 0);

  return (
    <PageShell title="State Master" crumb="Master Management" subtitle="States and union territories, shared by every state of the portal (read-only).">
      <div className="tj-stats">
        <Stat icon="fa-flag" color="#1a4f9c" soft="#eef4ff" value={states ? states.length : null} label="States and UTs" hint="In the states table" />
        <Stat icon="fa-th" color="#0e7490" soft="#e6f6f8" value={states ? districts : null} label="Districts / cities" hint="In the cities table" />
        <Stat icon="fa-desktop" color="#5925dc" soft="#f4f3ff" value={states ? states.filter((s) => portal.has(s.StateCode)).length : null} label="Portal states" hint="Can be picked at sign-in" />
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title="States"
        subtitle={states ? `${fmtNum(list.length)} shown` : "Loading…"}
        actions={
          <div className="d-flex gap-2 align-items-center flex-wrap">
            <input className="form-control form-control-sm" style={{ width: 200 }} placeholder="Search name or code" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search states" />
            <label className="d-flex align-items-center gap-1 mb-0" style={{ fontSize: 13 }}>
              <input type="checkbox" checked={onlyPortal} onChange={(e) => setOnlyPortal(e.target.checked)} /> Portal states only
            </label>
          </div>
        }
        bodyStyle={{ padding: 0 }}
      >
        {!states && !error && <Empty icon="fa-spinner" title="Loading…" />}
        {states && list.length === 0 && <Empty icon="fa-search" title="No state matches" />}
        {list.length > 0 && (
          <div className="table-responsive">
            <table className="table table-bordered tj-table mb-0">
              <thead>
                <tr><th>Code</th><th>Name</th><th>Districts / cities</th><th>Portal</th><th></th></tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.StateCode} className={s.StateCode === here ? "table-active" : ""}>
                    <td className="tj-mono"><b>{s.StateCode}</b></td>
                    <td>{s.StateName}{s.StateCode === here && <span className="tj-badge blue ms-2">This portal</span>}</td>
                    <td>{fmtNum(s.districts)}</td>
                    <td>{portal.has(s.StateCode) ? <span className="tj-badge green">Yes</span> : <span className="tj-muted">–</span>}</td>
                    <td>
                      {s.districts > 0 && (
                        <Link className="tj-row-btn" to={`/oemdistrictmaster?state=${s.StateCode}`}><i className="fa fa-list me-1"></i>Districts</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageShell>
  );
}

export default StateMaster;
