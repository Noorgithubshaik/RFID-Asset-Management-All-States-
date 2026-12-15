import React, { useEffect, useState } from "react";
import { CHAIN } from "./GlobalProgress.js";
import CalOnLogo from "./../images/logo-calon.png";
import { getSelectedState, useSelectedState } from "./stateConfig.js";

// Short intro on the sign-in page (taken from the new web): the four stages light up in
// order, then it fades into the sign-in screen. Shown once per browser session; Skip ends it.
// It shows the saved state's logo, or the CAL-ON logo before a state is picked.
const LABELS = ["Rice Mill", "Buffer Godown", "MLS Point", "Fair Price Shop"];
const STEP_GAP = 0.3;
const FIRST_STEP = 0.2;
const FADE_AT = FIRST_STEP + STEP_GAP * (LABELS.length - 1) + 0.5; // about 1.6 s
const DONE_AT = FADE_AT + 0.3;
const SEEN_KEY = "INTRO_SEEN";

const styles = `
  .rm-intro { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center;
    background: radial-gradient(circle at 50% 40%, #ffffff 0%, #eef2fb 70%); transition: opacity .3s ease; }
  .rm-intro.leaving { opacity: 0; pointer-events: none; }
  .rm-intro-inner { text-align: center; padding: 24px; width: min(720px, 100%); }
  .rm-intro-logo { height: 84px; width: auto; max-width: 220px; object-fit: contain; animation: rm-intro-pop .5s ease both; }
  .rm-intro-title { margin: 14px 0 4px; font-size: 22px; font-weight: 800; color: var(--rm-intro-accent, #0b2a5b); }
  .rm-intro-sub { margin: 0 0 28px; color: #475467; font-size: 13px; }
  .rm-intro-track { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; position: relative; }
  .rm-intro-track::before { content: ""; position: absolute; left: 12.5%; right: 12.5%; top: 26px; height: 3px; background: #dbe3f1; border-radius: 3px; }
  .rm-intro-fill { position: absolute; left: 12.5%; top: 26px; height: 3px; width: 0; background: var(--rm-intro-accent, #0b2a5b);
    border-radius: 3px; animation: rm-intro-fill linear forwards; }
  .rm-intro-step { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; opacity: .35;
    animation: rm-intro-on .3s ease forwards; }
  .rm-intro-node { width: 54px; height: 54px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    background: #fff; border: 2px solid var(--rm-intro-accent, #0b2a5b); box-shadow: 0 6px 16px -8px rgba(11,42,91,.5); }
  .rm-intro-node svg, .rm-intro-node img, .rm-intro-node i { max-width: 28px; max-height: 28px; font-size: 24px; }
  .rm-intro-label { font-size: 12px; font-weight: 700; color: #101828; }
  .rm-intro-skip { position: absolute; right: 20px; bottom: 20px; border: 0; background: transparent; color: #475467;
    font-size: 13px; font-weight: 600; cursor: pointer; padding: 8px 12px; }
  .rm-intro-skip:hover { color: #101828; text-decoration: underline; }
  @keyframes rm-intro-on { to { opacity: 1; } }
  @keyframes rm-intro-fill { to { width: 75%; } }
  @keyframes rm-intro-pop { from { transform: scale(.85); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .rm-intro * { animation-duration: 1ms !important; } }
`;

export const introAlreadySeen = () => sessionStorage.getItem(SEEN_KEY) === "1";

export default function IntroSplash({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const picked = getSelectedState();
  const state = useSelectedState();

  const finish = () => {
    sessionStorage.setItem(SEEN_KEY, "1");
    onDone();
  };

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), FADE_AT * 1000);
    const done = setTimeout(finish, DONE_AT * 1000);
    return () => { clearTimeout(fade); clearTimeout(done); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const travel = STEP_GAP * (LABELS.length - 1);

  return (
    <div className={`rm-intro${leaving ? " leaving" : ""}`} role="presentation" style={picked ? { "--rm-intro-accent": state.accent } : undefined}>
      <style>{styles}</style>
      <div className="rm-intro-inner">
        <img src={picked ? state.logo : CalOnLogo} alt="" className="rm-intro-logo" />
        <h1 className="rm-intro-title">RFID Asset Management</h1>
        <p className="rm-intro-sub">{picked ? state.dept : "From the mill to the fair price shop, every bag tracked by RFID"}</p>
        <div className="rm-intro-track">
          <span className="rm-intro-fill" style={{ animationDelay: `${FIRST_STEP}s`, animationDuration: `${travel}s` }} />
          {LABELS.map((label, i) => (
            <div key={label} className="rm-intro-step" style={{ animationDelay: `${FIRST_STEP + i * STEP_GAP}s` }}>
              <span className="rm-intro-node">{CHAIN[i] ? CHAIN[i].icon : null}</span>
              <span className="rm-intro-label">{label}</span>
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="rm-intro-skip" onClick={finish}>Skip</button>
    </div>
  );
}
