import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { apiUrl } from "../../common/TagJourney.js";

// Search-as-you-type location field (GET /dispatchRoutes/locations?type=RM&q=...).
// value = the location code; the name of the chosen location is shown under the field.
export default function LocationPicker({ id, type, value, onChange, disabled, required, placeholder }) {
  const [options, setOptions] = useState([]);
  const [text, setText] = useState(value || "");
  const listId = `${id}-list`;
  const timer = useRef(null);

  useEffect(() => { setText(value || ""); }, [value, type]);

  useEffect(() => {
    if (!type) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      axios.get(apiUrl("dispatchRoutes/locations"), { params: { type, q: text } })
        .then((r) => setOptions(r.data?.locations || []))
        .catch(() => setOptions([]));
    }, 250);
    return () => clearTimeout(timer.current);
  }, [type, text]);

  const chosen = options.find((o) => String(o.code) === String(value));
  return (
    <>
      <input
        id={id}
        className="form-control"
        list={listId}
        value={text}
        disabled={disabled || !type}
        required={required}
        placeholder={placeholder || "Type a code or name"}
        autoComplete="off"
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          // a picked suggestion fills in the code; otherwise keep what was typed as the code
          const hit = options.find((o) => String(o.code) === v);
          onChange(hit ? hit.code : v.trim());
        }}
      />
      <datalist id={listId}>
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </datalist>
      <small className="tj-muted">{chosen ? chosen.name : value ? "Code not in the suggestions yet" : ""}</small>
    </>
  );
}
