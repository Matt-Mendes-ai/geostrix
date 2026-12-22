// TASKS.csv #4070 part 5 — one line of the sidebar's "Recent messages": a long notice (a loaded sample's first notice runs to forty words) is shown as two lines, its
// full text in the tooltip and on a click, so the Basic path's sidebar is not a wall of text. A short one is shown as it was.
import React, { useState } from "react";
import { AlertTriangle } from "../../components/icons.js";
import { activateOnKey } from "../../lib/a11y.js";
import { t as tr } from "../../lib/i18n.js";

const clamp = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" };
export const LONG_NOTICE = 140; // characters

export default function NoticeLine({ text, error = false, more = null, action = null }) { // TASKS.csv #4102 — more: a notice's own details (#3986), behind a closed More
  const [open, setOpen] = useState(false);
  const long = String(text).length > LONG_NOTICE;
  const toggle = long ? { role: "button", tabIndex: 0, onKeyDown: activateOnKey, onClick: () => setOpen((o) => !o), "aria-expanded": open, style: { cursor: "pointer", ...(open ? null : clamp) }, title: open ? undefined : String(text) } : null;
  return (
    // #5217 B4 — an error is two columns (icon, then everything else): in one row an open More with a long path squeezed the words to a narrow strip
    <div style={{ marginBottom: 4, ...(error ? { color: "var(--color-danger-fg)", display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 5, alignItems: "start" } : null) }}>
      {error && <AlertTriangle size={12} aria-hidden="true" style={{ marginTop: 2 }} />}
      <span {...(toggle || {})}>{text}</span>
      {action && <> <span style={{ gridColumn: 2 }}><button type="button" className="gs-btn gs-btn--sm" onClick={action.run}>{action.label}</button></span></>}{/* TASKS.csv #5253 — a notice's one action (Undo) */}
      {more && <details data-more-fold="" style={{ marginTop: 2, gridColumn: 2 }}><summary style={{ cursor: "pointer", color: "var(--color-info)" }}>{tr("More")}</summary><div style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{more}</div></details>}
    </div>
  );
}
