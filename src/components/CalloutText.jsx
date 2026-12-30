// TASKS.csv #6063 — what is on the screen only of a Report figure's call-outs: the box a text is typed in, the cross that takes a call-out off, the note under
// one whose result changed. None of it is in a printed or exported figure.
import React, { useRef } from "react";
import { t as tr, currentLanguage, RTL } from "../lib/i18n.js";
import { arrMax } from "../lib/arrayStats.js";
import { plainText } from "../lib/callouts.js";

// the text being typed, over the place it is drawn in. onDone(text | null, meant): null for Escape; meant: closed with the keys, not by a click elsewhere
export function TextEditor({ x, y, w, h, size, text, oneLine = false, most = undefined, onDone, onNext = null }) {
  const over = useRef(false);
  const done = (value, meant) => { if (over.current) return; over.current = true; onDone(value, meant); };
  const keys = (e) => {
    e.stopPropagation(); // the section's own keys (Space, Ctrl+Z) are not for a text being typed
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") { e.preventDefault(); done(null, true); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey || (oneLine && !e.shiftKey))) { e.preventDefault(); done(e.currentTarget.value, true); }
    else if (e.key === "Tab" && onNext) { e.preventDefault(); done(e.currentTarget.value, false); onNext(e.shiftKey ? -1 : 1); }
  };
  return (
    <foreignObject className="sr-screen" x={x} y={y} width={w} height={h}>
      <textarea className="sr-type" maxLength={most} autoFocus dir="auto" defaultValue={text} aria-label={tr("Edit")} style={{ fontSize: size }} onKeyDown={keys} onBlur={(e) => done(e.currentTarget.value, false)}
        onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)} />
    </foreignObject>
  );
}

export const RemoveCross = ({ x, y, r, onClick }) => (
  <g className="sr-x" data-remove-callout="" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={onClick}>
    <title>{tr("Remove")}</title>
    <circle cx={x} cy={y} r={r} />
    <path d={`M${x - r * 0.4} ${y - r * 0.4}l${r * 0.8} ${r * 0.8}m0 ${-r * 0.8}l${-r * 0.8} ${r * 0.8}`} />
  </g>
);

const nowText = (v) => { const t = tr("Now: {v}", { v }); return RTL.has(currentLanguage()) ? `\u2067${t}\u2069` : t; };
export const NowTitle = ({ text }) => <title>{nowText(text)}</title>;

// under, over or beside a typed call-out whose result changed: what it is now. Where it covers no other call-out, if there is such a place
export function NowNote({ box, others, fs, colour, paper, lines, bounds }) {
  const h = fs(6) + lines.length * fs(14), w = arrMax(lines.map((l) => plainText(l).length)) * fs(6) + fs(44), g = fs(3);
  const spots = [[box.x, box.y + box.h + g], [box.x, box.y - h - g], [box.x + box.w + g, box.y], [box.x - w - g, box.y]].map(([x, y]) => ({ x, y }));
  const free = ({ x, y }) => x >= bounds.x && y >= bounds.y && x + w <= bounds.x + bounds.w && y + h <= bounds.y + bounds.h && !others.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  const at = spots.find(free) || spots[0];
  return (
    <g className="sr-screen" data-changed="" pointerEvents="none">
      <rect x={at.x} y={at.y} width={w} height={h} rx="3" fill={paper} stroke={colour} strokeDasharray="4 3" />
      {lines.map((l, i) => <text key={i} x={at.x + fs(6)} y={at.y + fs(14) + i * fs(14)} fontSize={fs(11)} fontWeight="600" fill={colour}>{i ? l : nowText(l)}</text>)}
    </g>
  );
}
