// TASKS.csv #2852 (review GSC geophysics) — rasters of one survey read 'bathurst_megatem…' three times (ten times in the 3D View, 'bathurst_me…'):
// the part that differs (cond / tau / mag_res, '— Tilt derivative') was what the end ellipsis cut. The name's tail stays whole and the
// head is cut instead, and the full name is on hover.
// TASKS.csv #4278 — drop: the start the list's names share (lib/middleName.js sharedHead), shown as '…' so the rest has the room; onRename: a
// double-click edits the name in place (Enter or leaving the box keeps it, Escape does not)
import React, { useState } from "react";
import { nameTail } from "../lib/middleName.js";
import { t as tr } from "../lib/i18n.js";

export default function MiddleName({ name, style = null, drop = "", onRename = null }) {
  const full = String(name ?? ""), [edit, setEdit] = useState(null);
  if (edit != null) {
    const done = (keep) => { const v = edit.trim(); setEdit(null); if (keep && v && v !== full) onRename(v); };
    return <input autoFocus value={edit} aria-label={tr("Name")} onChange={(e) => setEdit(e.target.value)} onBlur={() => done(true)}
      onKeyDown={(e) => { if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); }} style={{ flex: 1, minWidth: 0, fontSize: "inherit", ...(style || {}) }} />;
  }
  const own = drop && full.startsWith(drop) ? full.slice(drop.length) : full, no = / \(\d{1,3}\)$/.exec(own)?.[0] || ""; // TASKS.csv #5963 — " (2)" is all that tells it from the first: never cut
  const s = own.slice(0, own.length - no.length), tail = nameTail(s), head = tail ? s.slice(0, s.length - tail.length) : s;
  return (
    <span title={onRename ? tr("{name} (double-click to rename)", { name: full }) : full} dir="auto" data-middle-name="" onDoubleClick={onRename ? () => setEdit(full) : undefined} style={{ flex: 1, minWidth: 0, display: "flex", overflow: "hidden", whiteSpace: "nowrap", ...(style || {}) }}>
      {own !== full && <span style={{ flexShrink: 0 }}>…</span>}
      {/* whiteSpace "pre": a flex item drops the space where head and tail meet ("Potassium(K) 50 m", found live for #4278) */}
      {/* #5365 — both can shrink (a long suffix kept whole spilled under the row's buttons); the head gives way first, down to a readable start; 0.6: a letter is narrower than the 0 of "ch", and a short start got a gap after it (#5948) */}
      <span style={{ flex: "0 1000 auto", minWidth: tail ? `${Math.min(Math.floor(head.length * 0.6), 7)}ch` : 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "pre" }}>{head}</span>
      {tail && <span style={{ flex: "0 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "pre" }}>{tail}</span>}
      {no && <span style={{ flexShrink: 0, whiteSpace: "pre" }}>{no}</span>}
    </span>
  );
}
