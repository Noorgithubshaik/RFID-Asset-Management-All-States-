import React, { useState, useEffect } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import Button from "react-bootstrap/Button";

import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { getEntitySession, saveEntitySession, loadEntityPermissions } from "./../../common/permissions.js";
import { EntityTagsModal } from "./../../common/entityTags.js";

// Home page of a Department / Rice Mill / Godown / MLS Point / Fair Price Shop user:
// their account and their own tags only.
const CARDS = [
  { key: "totalTags", label: "Total Tags", icon: "fa-tags", color: "#1d4ed8", soft: "#e8efff" },
  { key: "activeTags", label: "Active Tags", icon: "fa-check-circle", color: "#15803d", soft: "#e7f6ec" },
  { key: "inactiveTags", label: "Inactive Tags", icon: "fa-times-circle", color: "#b91c1c", soft: "#fdecec" },
];

function EntityHome() {
  const navigate = useNavigate();
  const api = `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}`;
  const [session, setSession] = useState(getEntitySession());
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [showTags, setShowTags] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1. is the login still valid? (token, not blocked, entity still active)
      try {
        const me = await axios.get(`${api}/entityAuthRoutes/me`, {
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (cancelled) return;
        if (me.data?.user) {
          saveEntitySession(session.token, me.data.user);
          // pick up permission changes made by SuperAdmin since sign in (side menu)
          await loadEntityPermissions(me.data.user.EntityType, localStorage.getItem("API_HOST"), localStorage.getItem("API_PORT"));
          if (cancelled) return;
          setSession(getEntitySession());
          // changing the password is optional: never send the user away from here
        }
      } catch (e) {
        if (!cancelled && (e.response?.status === 401 || e.response?.status === 403)) {
          navigate("/oemlogout", { replace: true });
        }
        return;
      }
      // 2. tag counts of this entity
      try {
        const r = await axios.get(`${api}/tagsDatasRoutes/getEntityTags/${session.type}`, {
          params: { ids: session.code, page: 1, limit: 1 },
        });
        if (!cancelled) setSummary(r.data?.summary || { totalTags: 0, activeTags: 0, inactiveTags: 0 });
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.message || "Unable to load your tag counts");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-IN"));

  return (
    <div>
      <EntityTagsModal
        entityType={session.type}
        entityLabel={session.label}
        entity={showTags ? { ids: session.code, name: session.name, code: session.code } : null}
        onClose={() => setShowTags(false)}
        // their own tags: entity users may always export / print them
        canExport
        canPrint
      />

      <Helmet>
        <title>My Account | {session.label || "RFID"}</title>
      </Helmet>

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
                    <h4 className="mb-sm-0 font-size-18">My Account</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item"><a href="#!">{session.label}</a></li>
                        <li className="breadcrumb-item active">My Account</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col-xl-5 col-lg-6">
                  <div className="card">
                    <div className="card-body">
                      <div className="d-flex align-items-center gap-3 mb-3">
                        <span
                          style={{
                            width: 52, height: 52, borderRadius: 12, background: "#eef2ff", color: "#1d4ed8",
                            display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 22,
                          }}
                        >
                          <i className="fa fa-building" aria-hidden="true" />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="text-muted small">{session.label}</div>
                          <h5 className="mb-0" style={{ wordBreak: "break-word" }}>{session.name || session.code}</h5>
                        </div>
                      </div>
                      <table className="table table-sm table-borderless mb-0">
                        <tbody>
                          <tr><th style={{ width: 130 }}>Code</th><td>{session.code}</td></tr>
                          <tr><th>User name</th><td>{session.userName}</td></tr>
                          <tr><th>Type</th><td>{session.label}</td></tr>
                        </tbody>
                      </table>
                      <div className="d-flex gap-2 mt-3">
                        <Button size="sm" variant="outline-primary" onClick={() => navigate("/entitypassword")}>
                          <i className="fa fa-key me-1" /> Change password
                        </Button>
                      </div>
                      <div className="text-muted small mt-2">
                        {session.defaultPassword
                          ? "Your password is your PCC code. You can change it any time with Change password (optional)."
                          : "You use your own password. You can change it any time with Change password."}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-xl-7 col-lg-6">
                  <div className="card">
                    <div className="card-body">
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                        <h5 className="mb-0">My RFID tags</h5>
                        <Button size="sm" onClick={() => setShowTags(true)} disabled={!summary}>
                          <i className="fa fa-list me-1" /> View my tags
                        </Button>
                      </div>
                      {error && <div className="alert alert-danger py-2">{error}</div>}
                      <div className="row g-2">
                        {CARDS.map((c) => (
                          <div className="col-md-4" key={c.key}>
                            <div
                              style={{
                                display: "flex", alignItems: "center", gap: 10, padding: "12px 14px",
                                border: "1px solid #e3e8ef", borderLeft: `4px solid ${c.color}`, borderRadius: 8,
                              }}
                            >
                              <span
                                style={{
                                  width: 36, height: 36, borderRadius: 8, background: c.soft, color: c.color,
                                  display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                                }}
                              >
                                <i className={`fa ${c.icon}`} aria-hidden="true" />
                              </span>
                              <div>
                                <div className="text-muted small text-uppercase fw-semibold">{c.label}</div>
                                <div style={{ fontSize: 22, fontWeight: 750, color: c.color }}>
                                  {fmt(summary ? summary[c.key] : null)}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default EntityHome;
