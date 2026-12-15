import React, { useMemo, useState } from "react";
import { ALL_STATES, saveSelectedState } from "./stateConfig.js";

// First screen on a browser that has no state saved yet (sign-in page).
// The choice is saved in this browser and is not asked again; only SuperAdmin can clear it
// (Super Admin page > Change state).
const styles = `
  .sp-head { text-align: center; margin-bottom: 14px; }
  .sp-head h1 { font-size: 20px; font-weight: 800; color: #101828; margin: 0 0 4px; }
  .sp-head p { color: #475467; font-size: 13px; margin: 0; }
  .sp-search { width: 100%; height: 40px; border: 1px solid #d0d5dd; border-radius: 8px; padding: 0 12px; font-size: 14px; margin-bottom: 10px; }
  .sp-search:focus { outline: none; border-color: #2f5bd3; box-shadow: 0 0 0 3px rgba(47,91,211,.15); }
  .sp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; max-height: 340px; overflow-y: auto; padding: 2px; }
  .sp-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid #e4e8ef; border-radius: 10px;
    background: #fff; cursor: pointer; text-align: left; font-size: 13px; font-weight: 600; color: #101828; transition: border-color .15s, box-shadow .15s; }
  .sp-item:hover { border-color: #2f5bd3; }
  .sp-item.on { border-color: #2f5bd3; box-shadow: 0 0 0 3px rgba(47,91,211,.18); }
  .sp-item img { width: 34px; height: 34px; object-fit: contain; flex-shrink: 0; }
  .sp-item small { display: block; color: #667085; font-weight: 500; font-size: 11px; }
  .sp-actions { margin-top: 14px; }
  .sp-actions .btn { width: 100%; min-height: 44px; font-weight: 700; }
  .sp-note { margin-top: 8px; color: #667085; font-size: 11.5px; text-align: center; }
`;

export default function StatePicker({ onSaved }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState("");

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ALL_STATES.filter((x) => x.name.toLowerCase().includes(s) || x.code.toLowerCase() === s) : ALL_STATES;
  }, [q]);

  const save = () => {
    const s = saveSelectedState(picked);
    if (s && onSaved) onSaved(s);
  };

  return (
    <>
      <style>{styles}</style>
      <div className="sp-head">
        <h1>Select your state</h1>
        <p>The portal opens with your state's data and logos.</p>
      </div>
      <input
        className="sp-search"
        placeholder="Search state"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search state"
      />
      <div className="sp-grid" role="listbox" aria-label="States">
        {list.map((s) => (
          <button
            type="button"
            key={s.code}
            role="option"
            aria-selected={picked === s.code}
            className={`sp-item${picked === s.code ? " on" : ""}`}
            onClick={() => setPicked(s.code)}
            onDoubleClick={() => { setPicked(s.code); saveSelectedState(s.code) && onSaved && onSaved(s); }}
          >
            <img src={s.emblem} alt="" />
            <span>{s.name}<small>{s.code}</small></span>
          </button>
        ))}
        {!list.length && <div className="sp-note">No state matches "{q}"</div>}
      </div>
      <div className="sp-actions">
        <button type="button" className="btn btn-primary" disabled={!picked} onClick={save}>
          Continue
        </button>
      </div>
      <div className="sp-note">This browser remembers the state. SuperAdmin can change it later.</div>
    </>
  );
}
