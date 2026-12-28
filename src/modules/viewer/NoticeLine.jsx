// TASKS.csv #4070 part 5 — one line of the sidebar's "Recent messages": a long notice (a loaded sample's first notice runs to forty words) is shown as two lines, its
// full text in the tooltip and on a click, so the Basic path's sidebar is not a wall of text. A short one is shown as it was.
import React, { useState } from "react";
import { AlertTriangle } from "../../components/icons.js";
import { activateOnKey } from "../../lib/a11y.js";
import { copyText } from "../../lib/desktop.js";
import { noticeLevel, noticeText } from "../../lib/notices.js";
import { t as tr } from "../../lib/i18n.js";

const clamp = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" };
export const LONG_NOTICE = 140; // characters

export default function NoticeLine({ text, error = false, more = null, action = null }) { // TASKS.csv #4102 — more: a notice's own details (#3986), behind a closed More
  const [open, setOpen] = useState(false);
  const long = String(text).length > LONG_NOTICE;
  const toggle = long ? { role: "button", tabIndex: 0, onKeyDown: activateOnKey, onClick: () => setOpen((o) => !o), "aria-expanded": open, style: { cursor: "pointer", ...(open ? null : clamp) }, title: open ? undefined : String(text) } : null;
  return (
    // #5217 B4 — an error is two columns (icon, then everything else): in one row an open More with a long path squeezed the words to a narrow strip
    <div className={error ? "msg-row msg-row--error" : "msg-row"}>
      {error && <AlertTriangle size={12} aria-hidden="true" />}
      <span {...(toggle || {})}>{text}</span>
      {action && <> <span className="msg-act"><button type="button" className="gs-btn gs-btn--sm" onClick={action.run}>{action.label}</button></span></>}{/* TASKS.csv #5253 — a notice's one action (Undo) */}
      {more && <details data-more-fold="" className="msg-more"><summary>{tr("More")}</summary><div>{more}</div></details>}
    </div>
  );
}

// TASKS.csv #5952 (style A) — the messages at the foot of a side panel: the last 6, or all of them with Copy (#1542). all: the whole list is shown
export function RecentMessages({ notices, all, onAll }) {
  return (
    <div role="region" aria-label={tr("Recent messages")} className="msg-card" data-all={all || undefined}>
      {notices.length > 6 && <div className="msg-bar">
        <button type="button" data-btn-own="" className="mp-link" onClick={onAll}>{all ? tr("Show the last 6") : tr("Show all {n}", { n: notices.length })}</button>
        <button type="button" data-btn-own="" className="mp-link" onClick={() => copyText(notices.map(noticeText).join("\n"))}>{tr("Copy")}</button>
      </div>}
      {notices.slice(all ? -500 : -6).map((n, i) => <NoticeLine key={i} text={noticeText(n)} error={noticeLevel(n) === "error"} more={n?.more} action={n?.action} />)}{/* #4070 part 5 — a long one as two lines, the rest on a click */}
    </div>
  );
}
