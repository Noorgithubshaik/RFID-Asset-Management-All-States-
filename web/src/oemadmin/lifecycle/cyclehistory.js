import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import {
  PageShell, Card, Empty, CycleCards, StageStrip, EventTable, TagSummary, StatusBadge, useTagJourney, apiBase, fmtClock, fmtNum,
} from "../../common/TagJourney.js";

// =====================================================================
// Cycle History (ported from "rfid-tracking-system new"): every cycle one tag has
// been through. A tag starts a new cycle only after the previous one is closed,
// and the old cycles stay as they were.
// API: GET /tagTrackingRoutes/reusedTags, GET /tagTrackingRoutes/tag?id=
// =====================================================================

function CycleHistory() {
  const [query, setQuery] = useState("");
  const [id, setId] = useState("");
  const [reused, setReused] = useState([]);
  const [cycleNo, setCycleNo] = useState(null); // which cycle's events are shown
  const { loading, data, error } = useTagJourney(id);

  useEffect(() => {
    axios.get(`${apiBase()}/reusedTags`).then((r) => {
      const tags = r.data?.tags || [];
      setReused(tags);
      if (tags[0]) {
        setQuery(tags[0].epc);
        setId(tags[0].epc);
      }
    }).catch(() => setReused([]));
  }, []);

  // show the current cycle when a tag loads
  useEffect(() => {
    if (data?.cycles?.length) setCycleNo(data.cycles[data.cycles.length - 1].cycle);
  }, [data]);

  const submit = (e) => {
    e.preventDefault();
    if (query.trim()) setId(query.trim());
  };

  const cycles = data?.cycles || [];
  const shown = cycles.find((c) => c.cycle === cycleNo) || cycles[cycles.length - 1];
  const shownIndex = shown ? cycles.indexOf(shown) + 1 : 0; // events are numbered by position

  return (
    <PageShell
      title="Cycle History"
      crumb="RFID Lifecycle"
      subtitle="Every cycle a tag has been through. Closed cycles stay as they were when the tag starts again."
    >
      <Card>
        <form onSubmit={submit}>
          <div className="row g-2 align-items-end">
            <div className="col-md-10">
              <label className="tj-label" htmlFor="ch-q">EPC or QR code</label>
              <input id="ch-q" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="E2801191A5040078B540A6F0 or APRFID-00001600" autoComplete="off" maxLength={100} />
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn btn-primary" disabled={!query.trim()}>
                <i className="fa fa-history me-1"></i>Show cycles
              </button>
            </div>
          </div>
          {reused.length > 0 && (
            <div className="tj-samples">
              Re-used tags:
              {reused.map((t) => (
                <button key={t.epc} type="button" title={`${t.closed} closed cycle${t.closed === 1 ? "" : "s"}, last closed ${fmtClock(t.lastClose, false)}`}
                  onClick={() => { setQuery(t.epc); setId(t.epc); }}>
                  {t.qr || t.epc} · {t.closed}×
                </button>
              ))}
            </div>
          )}
        </form>
      </Card>

      {!id && <Card><Empty icon="fa-history" title="Search for a tag" text="No tag has closed a cycle in this state yet. Search any EPC or QR code to see its cycles." /></Card>}
      {loading && <Card><Empty icon="fa-spinner" title="Loading…" /></Card>}
      {error && <div className="tj-alert err" role="alert">{error}</div>}

      {data && (
        <>
          <Card
            title="Cycles of this tag"
            subtitle={<span className="tj-mono">{data.tag.qr || data.tag.epc}</span>}
            actions={
              <Link className="btn btn-sm btn-outline-primary" to={`/oemrfidtracking?q=${encodeURIComponent(data.tag.epc)}`}>
                <i className="fa fa-map-marker-alt me-1"></i>Open in RFID Tracking
              </Link>
            }
          >
            <TagSummary tag={data.tag} />
            <hr />
            <CycleCards cycles={cycles} />
          </Card>

          <Card title={`Cycle ${data.tag.cycle} timeline`} subtitle="Stages of the current cycle" actions={<StatusBadge status={data.tag.status} />}>
            <StageStrip steps={data.steps} />
          </Card>

          <Card
            title={shown ? `Cycle ${shown.cycle} history` : "History"}
            subtitle={`${fmtNum(data.events.filter((e) => e.cycle === shownIndex).length)} events`}
            actions={cycles.length > 1 && (
              <span className="btn-group btn-group-sm" role="group" aria-label="Cycle">
                {cycles.map((c) => (
                  <button key={`${c.cycle}-${c.closeId || "now"}`} type="button"
                    className={`btn ${shown === c ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setCycleNo(c.cycle)}>
                    Cycle {c.cycle}{c.current ? " (current)" : ""}
                  </button>
                ))}
              </span>
            )}
            bodyStyle={{ padding: 0 }}
          >
            <EventTable events={data.events} cycle={shownIndex} />
          </Card>
        </>
      )}
    </PageShell>
  );
}

export default CycleHistory;
