// "Load data" button for the Rice Mill and Godown pages.
// Calls tcsRiceMillRoutes/syncRMGDdata/KMS-25: the backend fetches rice mills AND
// godowns from APSCSCL and adds the ones that are not in the database yet
// (existing rows are kept as they are).
import React, { useState, useEffect } from "react";
import axios from "axios";
import Button from "react-bootstrap/Button";
import { hasApscsclLink } from "./stateConfig.js";

const SEASON = "KMS-25";

export default function SyncRMGDButton({ onDone }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { type: "success" | "error", text }

  // a success message closes by itself after 10 s; an error stays until closed
  useEffect(() => {
    if (!result || result.type !== "success") return undefined;
    const t = setTimeout(() => setResult(null), 10000);
    return () => clearTimeout(t);
  }, [result]);

  // the APSCSCL connection exists for Andhra Pradesh only (the server refuses it too)
  if (!hasApscsclLink()) return null;

  const load = async () => {
    const host = localStorage.getItem("API_HOST");
    const port = localStorage.getItem("API_PORT");
    setLoading(true);
    setResult(null);
    try {
      const response = await axios.get(
        `http://${host}:${port}/tcsRiceMillRoutes/syncRMGDdata/${encodeURIComponent(SEASON)}`,
      );
      const d = response.data || {};
      if (d.success === false) throw Object.assign(new Error(d.message), { response });
      const mills = Number(d.millsInserted) || 0;
      const godowns = Number(d.godownsInserted) || 0;
      setResult({
        type: "success",
        text:
          `Data loaded from APSCSCL (${SEASON}): ${mills.toLocaleString("en-IN")} rice mills and ` +
          `${godowns.toLocaleString("en-IN")} godowns received. New ones were added; existing ones were kept.`,
      });
      if (onDone) onDone();
    } catch (e) {
      console.log(e);
      setResult({
        type: "error",
        text: e.response?.data?.message || e.message || "Unable to load data from APSCSCL",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="primary"
        size="sm"
        onClick={load}
        disabled={loading}
        title="Get the latest rice mills and godowns from APSCSCL"
      >
        <i className={`fa ${loading ? "fa-spinner fa-spin" : "fa-cloud-download-alt"} me-1`}></i>
        {loading ? "Loading..." : "Load data"}
      </Button>
      {result && (
        <div
          className={`alert ${result.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2 mb-0 shadow`}
          role={result.type === "success" ? "status" : "alert"}
          style={{ position: "fixed", top: 84, right: 24, zIndex: 1060, maxWidth: 440 }}
        >
          <div>{result.text}</div>
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setResult(null)}></button>
        </div>
      )}
    </>
  );
}
