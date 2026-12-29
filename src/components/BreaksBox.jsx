// TASKS.csv #4846 — a box of class breaks ('50, 100, 200'), read as #3050's breaks are (a decimal comma too, lib/collarMapStyle.js readBreaks);
// stored when left or on Enter; an emptied box hands back [] (the caller's default); unreadable entries are named, the rest kept.
import React, { useEffect, useState } from "react";
import { readBreaks } from "../lib/collarMapStyle.js";
import { t as tr } from "../lib/i18n.js";

export default function BreaksBox({ label, labelStyle, breaks, onCommit, rowStyle, inputStyle }) {
  const shown = breaks.map((b) => b.toLocaleString("en-US", { maximumSignificantDigits: 6, useGrouping: false })).join(", ");
  const [text, setText] = useState(shown), [bad, setBad] = useState([]);
  useEffect(() => { setText(shown); }, [shown]);
  const commit = () => { const { values, rejected } = readBreaks(text); setBad(rejected || []); if (values.join(", ") !== breaks.join(", ")) onCommit(values); else setText(shown); };
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", ...rowStyle }}><span style={labelStyle}>{label ?? tr("Breaks")}</span>
      <input data-numbers="" type="text" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} placeholder="50, 100, 200" style={{ ...inputStyle, flex: 1, minWidth: 90 }} />
      {bad.length > 0 && <span style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-xs)" }}>{tr("Not read: {list}", { list: bad.join(", ") })}</span>}
    </label>
  );
}
// a colour picker per class, low to high; onPick(index, "#rrggbb")
export function ClassColours({ colours, onPick }) {
  return colours.map((c, i) => <input key={i} type="color" value={c} aria-label={tr("Colour of class {n}", { n: i + 1 })} onChange={(e) => onPick(i, e.target.value)} style={{ width: 22, height: 18, padding: 0, border: "1px solid var(--color-border)", background: "none" }} />);
}
