import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import {
  PageShell, Card, Empty, StatusBadge, JourneyView, useTagJourney, apiBase, apiError, fmtClock, fmtNum,
} from "../../common/TagJourney.js";

// =====================================================================
// RFID Tracking (ported from "rfid-tracking-system new"): find a tag by EPC,
// QR code, tag box, CMR transaction, UAN or vehicle and see its whole journey.
// API: GET /tagTrackingRoutes/search, /tag, /samples
// =====================================================================

const TYPES = [
  { value: "auto", label: "Any identifier" },
  { value: "epc", label: "EPC (internal RFID)" },
  { value: "qr", label: "QR code / serial" },
  { value: "box", label: "Tag box ID" },
  { value: "cmr", label: "CMR transaction ID" },
  { value: "uan", label: "UAN number" },
  { value: "vehicle", label: "Vehicle number" },
];

function RfidTracking() {
  const location = useLocation();
  const navigate = useNavigate();
  const [type, setType] = useState("auto");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null); // { kind: 'tag' | 'list' | 'none', ... }
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(""); // EPC whose journey is shown
  const [samples, setSamples] = useState([]);
  const journey = useTagJourney(selected);
  const ownUrlChange = useRef(false);

  const run = useCallback(async (raw, forcedType) => {
    const q = String(raw || "").trim();
    if (!q) return;
    setSearching(true);
    setError("");
    try {
      const r = await axios.get(`${apiBase()}/search`, { params: { q, type: forcedType || type } });
      setResult(r.data);
      setSelected(r.data.kind === "tag" ? r.data.tag.epc : r.data.kind === "list" && r.data.tags.length === 1 ? r.data.tags[0].epc : "");
    } catch (e) {
      setError(apiError(e, "Unable to search."));
      setResult(null);
      setSelected("");
    } finally {
      setSearching(false);
    }
  }, [type]);

  // ?q=... (links from Active / Completed Cycles and Cycle History)
  useEffect(() => {
    if (ownUrlChange.current) {
      ownUrlChange.current = false; // set by submit(), which already searched
      return;
    }
    const q = new URLSearchParams(location.search).get("q");
    if (q) {
      setQuery(q);
      setType("auto");
      run(q, "auto");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  useEffect(() => {
    axios.get(`${apiBase()}/samples`).then((r) => setSamples(r.data?.samples || [])).catch(() => setSamples([]));
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    // keep the search in the address bar, so it can be shared / reloaded
    const next = `?q=${encodeURIComponent(q)}`;
    if (location.search !== next) {
      ownUrlChange.current = true;
      navigate(`/oemrfidtracking${next}`, { replace: true });
    }
    run(q);
  };

  const trySample = (s) => {
    setQuery(s.value);
    setType("auto");
    run(s.value, s.type);
  };

  return (
    <PageShell
      title="RFID Tracking"
      crumb="RFID"
      subtitle="Trace any tag from registration to cycle closure, with every assignment, loading and unloading."
    >
      <Card>
        <form onSubmit={submit}>
          <div className="row g-2 align-items-end">
            <div className="col-md-3">
              <label className="tj-label" htmlFor="trk-type">Search by</label>
              <select id="trk-type" className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="col-md-7">
              <label className="tj-label" htmlFor="trk-q">Identifier</label>
              <input id="trk-q" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="EPC, QR code, tag box ID, CMR, UAN or vehicle number" autoComplete="off" maxLength={100} />
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn btn-primary" disabled={!query.trim() || searching}>
                <i className="fa fa-search me-1"></i>{searching ? "Searching…" : "Track"}
              </button>
            </div>
          </div>
          {samples.length > 0 && (
            <div className="tj-samples">
              Try:
              {samples.map((s) => (
                <button key={`${s.type}-${s.value}`} type="button" title={s.label} onClick={() => trySample(s)}>
                  {s.value}
                </button>
              ))}
            </div>
          )}
        </form>
      </Card>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      {!result && !error && (
        <Card>
          <Empty icon="fa-map-marker-alt" title="Search for a tag to see its journey"
            text="Use one of the identifiers above, or paste an EPC or QR code from any list in the application." />
        </Card>
      )}

      {result?.kind === "none" && (
        <Card>
          <Empty icon="fa-search-minus" title={`No tags found for "${result.label}"`}
            text={result.note || "Check the identifier and the search type. Only this state's tags are searched."} />
        </Card>
      )}

      {result?.kind === "list" && (
        <Card title={result.label} subtitle={result.truncated ? "Showing the first 500" : "Pick a tag to see its journey"} bodyStyle={{ padding: 0 }}>
          <div className="table-responsive" style={{ maxHeight: 360 }}>
            <table className="table table-bordered tj-table mb-0">
              <thead>
                <tr><th>EPC</th><th>QR code</th><th>Tag box</th><th>Cycle</th><th>Current location</th><th>Last movement</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {result.tags.map((t) => (
                  <tr key={t.epc} className={t.epc === selected ? "table-active" : ""}>
                    <td className="tj-mono">{t.epc}</td>
                    <td className="tj-mono">{t.qr || "–"}</td>
                    <td className="tj-mono">{t.box || "–"}</td>
                    <td>{t.cycle}</td>
                    <td>{t.locationName || t.locationCode || "–"}</td>
                    <td>{fmtClock(t.lastMove)}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>
                      <button type="button" className="tj-row-btn" onClick={() => setSelected(t.epc)}>
                        <i className="fa fa-map-marker-alt me-1"></i>Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-3 py-2 tj-muted" style={{ fontSize: 12 }}>{fmtNum(result.tags.length)} tags</div>
        </Card>
      )}

      {selected && journey.loading && <Card><Empty icon="fa-spinner" title="Loading the journey…" /></Card>}
      {selected && journey.error && <div className="tj-alert err">{journey.error}</div>}
      {selected && journey.data && <JourneyView data={journey.data} />}
    </PageShell>
  );
}

export default RfidTracking;
