import React, { useEffect, useState } from "react";
import axios from "axios";
import { PageShell, Card, Stat, Empty, apiUrl, apiError, fmtNum } from "../../common/TagJourney.js";

// =====================================================================
// Milling CMR View: for a season, what each rice mill (or godown / MLS point) has sent,
// how much has arrived, and how many trucks still need acknowledging or were flagged on FAQ.
// Pick a season and press "Get details". Excel download of the table.
// API: /dispatchRoutes/options, /dispatchRoutes/cmrSummary?season=&leg=
// =====================================================================

const COLS = [
  ["Code", "code"], ["Name", "name"], ["Trucks", "trucks"], ["Bags", "bags"], ["Quintals", "quintals"], ["Net weight (MT)", "netMT"],
  ["Tags loaded", "tagsLoaded"], ["Tags received", "tagsReceived"], ["Being loaded", "beingLoaded"], ["In transit", "inTransit"],
  ["Delivered", "delivered"], ["Awaiting acknowledgement", "ackDue"], ["Acknowledged", "acknowledged"], ["FAQ flagged", "faqFlagged"], ["Last consignments", "lastConsignments"],
];

function CmrView() {
  const [options, setOptions] = useState(null);
  const [season, setSeason] = useState("");
  const [leg, setLeg] = useState("RM_GD");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/options"))
      .then((r) => { setOptions(r.data); setSeason(r.data.current || ""); })
      .catch((e) => setError(apiError(e, "Unable to load the options.")));
  }, []);

  const getDetails = async () => {
    setLoading(true);
    setError("");
    try {
      const r = await axios.get(apiUrl("dispatchRoutes/cmrSummary"), { params: { season, leg } });
      setResult(r.data);
    } catch (e) {
      setResult(null);
      setError(apiError(e, "Unable to load the CMR details."));
    } finally {
      setLoading(false);
    }
  };

  const download = async () => {
    const XLSX = await import("xlsx");
    const rows = [COLS.map(([h]) => h), ...result.data.map((r) => COLS.map(([, k]) => r[k]))];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CMR view");
    XLSX.writeFile(wb, `CMR_view_${leg}_${season || "all"}.xlsx`);
  };

  const t = result?.totals;
  return (
    <PageShell title="Milling CMR View" crumb="Dispatch" subtitle="Season-wise CMR delivered by each location, with acknowledgement and FAQ status.">
      {options && !options.ready && (
        <div className="tj-alert err">The dispatch tables are missing or old. In the backend folder run <code>node scripts/add-dispatch-tables.mjs</code> and then <code>node scripts/add-dispatch-details.mjs</code>.</div>
      )}
      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card title="Select" bodyStyle={{ padding: 16 }}>
        <div className="row g-3 align-items-end">
          <div className="col-md-3">
            <label className="tj-label" htmlFor="cv-season">Season</label>
            <select id="cv-season" className="form-select" value={season} onChange={(e) => setSeason(e.target.value)}>
              <option value="">All seasons</option>
              {(options?.seasons || []).map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}{s.IsCurrent === "1" ? " (current)" : ""}</option>)}
            </select>
          </div>
          <div className="col-md-5">
            <label className="tj-label" htmlFor="cv-leg">Leg</label>
            <select id="cv-leg" className="form-select" value={leg} onChange={(e) => setLeg(e.target.value)}>
              {(options?.legs || []).map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
            </select>
          </div>
          <div className="col-md-4 d-flex gap-2">
            <button type="button" className="btn btn-primary" disabled={loading || !options?.ready} onClick={getDetails}>
              <i className="fa fa-search me-1"></i>{loading ? "Loading…" : "Get details"}
            </button>
            <button type="button" className="btn btn-outline-secondary" disabled={!result?.data?.length} onClick={download}>
              <i className="fa fa-file-excel me-1"></i>Excel
            </button>
          </div>
        </div>
      </Card>

      {result && (
        <>
          <div className="tj-stats">
            <Stat icon="fa-truck" color="#475467" soft="#f2f4f7" value={t.trucks} label="Trucks" hint={`${fmtNum(t.locations)} locations`} />
            <Stat icon="fa-boxes" color="#067647" soft="#ecfdf3" value={t.bags} label="Bags" hint={`${fmtNum(Number(t.quintals.toFixed(2)))} quintals`} />
            <Stat icon="fa-clipboard-list" color="#b54708" soft="#fff4ed" value={t.ackDue} label="Awaiting acknowledgement" />
            <Stat icon="fa-exclamation-triangle" color="#b42318" soft="#fef3f2" value={t.faqFlagged} label="FAQ flagged" />
          </div>
          <Card title={result.legLabel} subtitle={`Season ${result.season || "all"}`} bodyStyle={{ padding: 0 }}>
            {result.data.length === 0 ? (
              <Empty icon="fa-inbox" title="No dispatches for this season and leg" />
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered tj-table mb-0">
                  <thead><tr>{COLS.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {result.data.map((r) => (
                      <tr key={r.code}>
                        {COLS.map(([h, k]) => (
                          <td key={k} className={k === "code" ? "tj-mono" : ""}>
                            {k === "code" || k === "name" ? r[k] || "–" : k === "faqFlagged" && r[k] ? <span className="tj-badge red">{r[k]}</span> : fmtNum(Number.isInteger(r[k]) ? r[k] : Number(r[k].toFixed(3)))}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={2}>Total</th>
                      {COLS.slice(2).map(([h, k]) => {
                        const s = result.data.reduce((a, r) => a + r[k], 0);
                        return <th key={k}>{fmtNum(Number.isInteger(s) ? s : Number(s.toFixed(3)))}</th>;
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </PageShell>
  );
}

export default CmrView;
