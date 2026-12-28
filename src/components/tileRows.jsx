// TASKS.csv #5779 (groups 11 and 18), #5948 — the small rows of a side panel in style A: a name with its control on one line, a box or a list under its small heading, a switch, a colour, a note,
// a figure on its line. Used by Layout's panel and the Maps panels; imported only by lazy panels.
import React from "react";
import NumberInput from "./NumberInput.jsx";

// one line of a card: its name, then its control
export const Row = ({ label, title, children, as: As = "label" }) => <As className="tl-row" title={title}><span>{label}</span>{children}</As>;
// a box or a list with its small heading over it
export const Over = ({ label, title, children, as: As = "label" }) => <As className="tl-field" title={title}><span>{label}</span>{children}</As>;
export const Switch = ({ label, title, children = null, ...input }) => <div className="tl-switch-row"><label className="tl-switch" title={title}><span>{label}</span><input type="checkbox" role="switch" {...input} /></label>{children}</div>;
export const NumBox = ({ unit = "", ...box }) => <div className="tl-box" dir="ltr"><NumberInput {...box} />{unit && <i>{unit}</i>}</div>;
export const Swatch = ({ value, onChange, label, small = false }) => <input type="color" className={small ? "tl-swatch tl-swatch--small" : "tl-swatch"} value={value} aria-label={label} title={label} onChange={(e) => onChange(e.target.value)} />;
export const Note = ({ warn = false, role, children, ...rest }) => <div role={role ?? (warn ? "status" : undefined)} className={warn ? "tl-note tl-note--warn" : "tl-note"} {...rest}>{children}</div>;
export function Line({ label, value, title, level, share = null }) { // a figure on its line; share (0 to 1): a bar under it
  return <div title={title} data-level={level || undefined}><div className="tl-line"><span>{label}</span><b><bdi dir="ltr">{value}</bdi></b></div>{share != null && <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * Math.min(1, Math.max(0, share)))}%` }} /></div>}</div>;
}
