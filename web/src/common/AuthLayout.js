import React from "react";

import "./../assets/css/auth-portal.css";

import CalOnLogo from "./../images/logo-calon.png";
import NationalEmblem from "./../images/states/IN.png";
import { CHAIN } from "./GlobalProgress.js";
import { getSelectedState, useSelectedState, currentState } from "./stateConfig.js";

// Rice Mill -> Buffer Godown -> MLS Point -> Fair Price Shop -> back to Rice Mill.
// The icons are the same ones used by the page loader.
const LOOP_LABELS = ["Rice Mill", "Buffer Godown", "MLS Point", "Fair Price Shop"];

/*
 * Shared layout for the sign-in and sign-out screens of the
 * RFID Asset Management web application.
 * To change a logo, replace the file in src/images/ with one of the same name.
 */
export const PORTAL = {
  company: "CAL-ON",
  product: "RFID Asset Management",
  tagline: "Paddy procurement • CMR tracking • Public distribution",
  // the department of the state picked on the sign-in screen (common/stateConfig.js)
  get client() { return currentState().dept; },
};

const FEATURES = [
  { icon: "bx bx-chip", text: "RFID-tagged bag tracking" },
  { icon: "bx bx-buildings", text: "Rice mills to Fair Price Shops" },
  { icon: "bx bx-line-chart", text: "Live reports & tag cycle audit" },
];

export default function AuthLayout({ children }) {
  const year = new Date().getFullYear();
  // before a state is picked: national emblem and a neutral title
  const picked = getSelectedState();
  const state = useSelectedState();
  const logo = picked ? state.logo : NationalEmblem;
  const client = picked ? state.dept : "Public Distribution System · All States";

  return (
    // The state colour is only an accent (stripe under the header, state badge on the card).
    // The page itself keeps the CAL-ON navy: mixing a state colour such as Telangana's
    // maroon into the blue gradients turned the whole screen pink.
    <div className="ap-auth" style={picked ? { "--ap-state": state.accent } : undefined}>
      <div className="ap-accent" aria-hidden="true" />

      {/* ---------- Header: government logo (left, big), CAL-ON (right, small) ---------- */}
      <header className="ap-header">
        <div className="ap-brand">
          <img src={logo} alt={picked ? `${state.dept} logo` : "Emblem of India"} className="ap-brand-logo" />
          <div className="ap-brand-text">
            <strong>{PORTAL.product}</strong>
            <span>{client}</span>
          </div>
        </div>
        <div className="ap-client">
          {picked && (
            <span className="ap-state-pill" title={state.govt}>
              <i className="bx bx-map" /> {state.name}
            </span>
          )}
          <img src={CalOnLogo} alt={PORTAL.company} className="ap-client-calon" />
        </div>
      </header>
      {picked && <div className="ap-state-bar" aria-hidden="true" />}

      {/* ---------- Body ---------- */}
      <div className="ap-body">
        <section className="ap-hero">
          {/* background animation: the supply chain repeats in a circle */}
          <div className="ap-loop" aria-hidden="true">
            <svg className="ap-loop-ring" viewBox="0 0 400 400">
              <circle cx="200" cy="200" r="140" />
            </svg>
            <div className="ap-loop-orbit" />
            {CHAIN.map((step, i) => (
              <div key={step.label} className={`ap-loop-node ap-loop-node-${i}`}>
                <div className="ap-loop-icon" style={{ animationDelay: `${i * 3}s` }}>{step.icon}</div>
                <span>{LOOP_LABELS[i]}</span>
              </div>
            ))}
          </div>
          <div className="ap-hero-text">
            <span className="ap-chip"><i className="bx bx-chip" /> {PORTAL.company} RFID platform</span>
            <h2>{PORTAL.product}</h2>
            <p>{PORTAL.tagline}</p>
          </div>

          <ul className="ap-features">
            {FEATURES.map((f) => (
              <li key={f.text}><span className="ap-feature-icon"><i className={f.icon} /></span>{f.text}</li>
            ))}
          </ul>
        </section>

        <main className="ap-panel">
          <div className="ap-card">
            {children}
          </div>
        </main>
      </div>

      {/* ---------- Footer ---------- */}
      <footer className="ap-footer">
        <span>© {year} {PORTAL.company}. All rights reserved.</span>
      </footer>
    </div>
  );
}
