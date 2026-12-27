// TASKS.csv #3926 — a number box that reads what a person types: '0,05' and '0.05' both give 0.05, an entry it cannot read is shown with a plain
// line (not dropped, as <input type="number"> did with a comma), and '1.234,5' is refused rather than guessed. Parses on blur and on Enter.
// value: the number (or null / ''); onChange(number) (null when emptied and allowEmpty); min / max / step as the native box (step: the arrow keys).
import React, { useEffect, useRef, useState } from "react";
import { parseDecimal, decimalText } from "../lib/parseDecimal.js";
import { t as tr } from "../lib/i18n.js";

// wrapStyle (#3926 G2): the wrapper's own style, for a box that fills a row (flex: 1) or a fixed column; the input fills the wrapper's width then
// TASKS.csv #5883 — a box in which nobody typed writes nothing: it may show a rounded number, or one that follows its source. suggested: the number shown is not the
// user's own yet, or its box also picks the choice it stands beside; Enter takes it then. A number typed counts, the one shown too.
// onInvalid(bool) (TASKS.csv #4260 (3)): true while the box holds an entry it refused, false once it reads one (the old value stays the value meanwhile)
export default function NumberInput({ value, onChange, min = null, max = null, step = null, allowEmpty = false, placeholder, style, wrapStyle = null, "aria-label": ariaLabel, title, id, disabled = false, suggested = false, onInvalid = null }) {
  const [text, setText] = useState(decimalText(value)), [error, setError] = useState(null), editing = useRef(false);
  const bad = useRef(false);
  useEffect(() => { const b = !!error; if (b !== bad.current) { bad.current = b; if (onInvalid) onInvalid(b); } }, [error]); // onInvalid: the owner's, read when the error changes
  useEffect(() => { if (!editing.current) { setText(decimalText(value)); setError(null); } }, [value]);
  const commit = (raw, take = false) => {
    if (!editing.current && raw === text && !take) return; // #5883
    editing.current = false;
    const r = parseDecimal(raw);
    if (!r.ok) { setError(r.error === "ambiguous" ? tr("Write the number with one decimal mark and no thousands separator, e.g. 1234.5") : tr("This is not a number: use digits and one decimal mark, e.g. 0.05 or 0,05")); return; }
    if (r.empty) { if (allowEmpty) { setError(null); setText(""); onChange?.(null); } else { setText(decimalText(value)); setError(null); } return; }
    if ((min != null && r.value < min) || (max != null && r.value > max)) { setError(min != null && max != null ? tr("Enter a number from {min} to {max}", { min, max }) : min != null ? tr("Enter a number of {min} or more", { min }) : tr("Enter a number of {max} or less", { max })); return; }
    setError(null); setText(decimalText(r.value)); onChange?.(r.value);
  };
  const nudge = (dir) => { const r = parseDecimal(text), base = r.ok && !r.empty ? r.value : Number(value) || 0, s = step || 1, v = +(base + dir * s).toPrecision(12); commit(String(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))); };
  // #3926 G6 — a box styled width: 100% (Layout's and the dialogs' full-row boxes) took its own line at full width; inside an inline wrapper it shrank
  // beside its label, so the wrapper fills the row then. wrapStyle still has the last word.
  const fullRow = style?.width === "100%";
  // TASKS.csv #5433 — a flex given for the box is the wrapper's: on the input, inside the wrapper's column, a 70 px basis was its height.
  // A box that grows or shrinks with its row then fills the wrapper; "none" keeps the width given.
  const { flex, flexBasis, flexGrow, flexShrink, ...box } = style || {};
  const flexOf = Object.fromEntries(Object.entries({ flex, flexBasis, flexGrow, flexShrink }).filter(([, v]) => v != null));
  const follows = flex != null ? flex !== "none" && flex !== "0 0 auto" : flexGrow > 0;
  const own = follows ? { ...flexOf, minWidth: error ? 140 : box.minWidth ?? 0 /* room for the refusal's sentence */ } : flexOf;
  return (
    <span style={{ display: fullRow ? "flex" : "inline-flex", flexDirection: "column", gap: 2, ...(fullRow ? { width: "100%" } : {}), ...own, ...(wrapStyle || {}) }}>
      <input id={id} type="text" inputMode="decimal" value={text} placeholder={placeholder} disabled={disabled} title={title} aria-label={ariaLabel} aria-invalid={error ? true : undefined}
        onChange={(e) => { editing.current = true; setText(e.target.value); if (error) setError(null); }} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(e.currentTarget.value, suggested); } else if (e.key === "ArrowUp") { e.preventDefault(); nudge(1); } else if (e.key === "ArrowDown") { e.preventDefault(); nudge(-1); } }}
        style={{ ...box, ...(follows ? { width: "100%", boxSizing: "border-box" } : {}), ...(error ? { borderColor: "var(--color-danger-solid)" } : {}) }} />
      {error && <span role="alert" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-solid)", lineHeight: 1.3, maxWidth: 220 }}>{error}</span>}
    </span>
  );
}
