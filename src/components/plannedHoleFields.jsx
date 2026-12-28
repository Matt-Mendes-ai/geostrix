// TASKS.csv #5946 (style A, "Tiles") — the small parts Planned holes' own files share: a number box with its unit inside, a text box, a note, a line with a figure, the way back.
import React from "react";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { RightMark } from "./foldMarks.jsx";

// "Length m", "Az°", "Az° grid", "Cost (€/m)" → the name, and the unit that stands in the box. The whole label is what a screen reader says.
const UNIT = /^(.*?\S)\s*(°\/\d+ [mم]|°| [mم]|\((?:[mم]|(?:\p{Lu}{0,3}[^()\s\p{L}/]{1,2}|[A-Z]{3})(?:\/[mم])?)\))$/u;
export const nameAndUnit = (label) => { const m = UNIT.exec(label); if (m) return [m[1], m[2].replace(/[()]/g, "").trim()]; const d = /^([^°]+)°(\s.+)$/.exec(label); return d ? [d[1] + d[2], "°"] : [label, ""]; };

// value "" or null: empty (onChange gives ""); limit: what a value is held to once the box is left (#3824)
export function NumField({ label, value, onChange, placeholder, limit, disabled = false, title }) {
  const [name, unit] = nameAndUnit(label);
  return (
    <label className="tl-field" title={title}><span>{name}</span>
      <div className="tl-box" dir="ltr">
        {/* #3926 — '0,05' read as 0.05; the value arrives when the box commits (blur / Enter), with the azimuth wrapped / the dip held then (#3824) */}
        <NumberInput allowEmpty aria-label={label} value={value === "" ? null : value} placeholder={placeholder} onChange={(v) => onChange(v == null ? "" : limit && limit(v) !== v ? Math.round(limit(v) * 1000) / 1000 : v)} disabled={disabled} />
        {unit && <i>{unit}</i>}
      </div>
    </label>
  );
}
export const TextField = ({ label, rows = 0, children, ...box }) => <label className="tl-field"><span>{label}</span><div className="tl-box">{rows ? <textarea rows={rows} aria-label={label} dir={box.value ? "auto" : undefined} {...box} /> : <input type="text" aria-label={label} dir={box.value ? "auto" : undefined} {...box} />}{children}</div></label>;
export const Note = ({ warn = false, children, ...rest }) => <div role="note" className={warn ? "tl-note tl-note--warn" : "tl-note"} {...rest}>{children}</div>;
export const Fact = ({ name, value, note = null, title, warn = false }) => <div className="sp-kv" title={title}><span>{name}</span><b dir="ltr" style={warn ? { color: "var(--color-danger-fg)" } : undefined}>{value}{note && <small> {note}</small>}</b></div>;
export const BackLine = ({ children, onBack, back }) => <button type="button" data-btn-own="" className="sp-back" autoFocus aria-label={`${back}: ${children}`} onClick={onBack}><span className="sp-flip-back" style={{ display: "flex" }}><RightMark /></span><span>{children}</span></button>;

const Mark = ({ children }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
export const BranchMark = () => <Mark><path d="M7 3v18M7 9c0 6 4 7 10 11" /><path d="M12.5 20H17v-4.5" /></Mark>;
// what each way to a target does, from the collar on the ground to the target
const ground = <path d="M2 6c6-2 12 1 20-1" opacity="0.55" />;
export const AimMark = () => <Mark>{ground}<path d="M6 6l9 10" /><circle cx="17" cy="18" r="2.5" /></Mark>;
export const MoveMark = () => <Mark><path d="M2 9c6-2 12 1 20-1" opacity="0.55" /><path d="M10 9l6 8M3 3.5h8M8.5 1.5l2.5 2-2.5 2" /><circle cx="17.5" cy="19" r="2.5" /></Mark>;
export const VerticalMark = () => <Mark>{ground}<path d="M12 6v10" /><circle cx="12" cy="18.5" r="2.5" /></Mark>;
