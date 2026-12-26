// TASKS.csv #5296 — the strip log's Photos track: an interval of the hole with a photo is a box on the depth axis; when the box is tall enough the photo's small copy is drawn in it,
// and a camera tick marks it when it is not. A click opens the viewer at that photo. The small copies are DATA URLs inside the SVG (not blob URLs): "Add to Layout" and the PNG
// export draw this SVG through an <img>, where a blob URL cannot be read. They load nearest the middle of the window first, two at a time (lib/corePhotos/thumbs.js); the export
// buttons wait (onPending) so a figure is never saved with half its photos. A folder that is not open yet (project files name it) draws the boxes only.
import React, { useEffect, useMemo, useState } from "react";
import { loadThumb, peekThumb } from "../lib/corePhotos/thumbs.js";
import { useRootAccess } from "../lib/corePhotos/rootAccess.js";

const TALL = 20; // px: a box this tall shows its photo
const CAP = 400; // photos drawn at once in one log

export default function StripLogPhotos({ x0, w, sy, rows, roots, scrollRef, onOpen, onPending, zoom = 1 /* #5835: the drawing is enlarged on screen */ }) {
  const state = useRootAccess();
  const [, setTick] = useState(0);
  const rotateOf = (id) => roots.find((r) => r.id === id)?.rotate || 0;
  const lanes = useMemo(() => [...new Set(rows.map((r) => r.label || ""))].slice(0, 3), [rows]); // a dry and a wet photo of one interval sit side by side, not on top of each other
  const laneW = (w - 2) / Math.max(1, lanes.length);
  const tall = useMemo(() => rows.filter((r) => sy(r.to) - sy(r.from) >= TALL && state(r.root) === "ok").slice(0, CAP), [rows, sy, state]);  
  const want = tall.filter((r) => !peekThumb(r, "thumb", rotateOf(r.root)));
  useEffect(() => {
    const el = scrollRef?.current, mid = el ? (el.scrollTop + el.clientHeight / 2 - 16 /* the pane's padding */) / zoom : 0; // in the figure's own px
    const order = [...want].sort((a, b) => Math.abs(sy((a.from + a.to) / 2) - mid) - Math.abs(sy((b.from + b.to) / 2) - mid)).reverse(); // the queue serves the newest first: the nearest goes last
    let live = true;
    for (const r of order) loadThumb(r, "thumb", rotateOf(r.root)).then(() => { if (live) setTick((n) => n + 1); });
    return () => { live = false; };
  }, [tall.map((r) => `${r.root}/${r.rel}`).join("|"), roots.map((r) => r.rotate || 0).join(",")]);  
  useEffect(() => { onPending?.(want.length > 0); }, [want.length]);  
  useEffect(() => () => onPending?.(false), []);  
  return (
    <g data-photo-track="">
      {rows.map((r, i) => {
        const lane = Math.max(0, lanes.indexOf(r.label || "")), lx = x0 + 1 + lane * laneW, lw = laneW - (lanes.length > 1 ? 1 : 0);
        const y = sy(r.from), h = Math.max(2, sy(r.to) - sy(r.from)), th = h >= TALL ? peekThumb(r, "thumb", rotateOf(r.root)) : null, ok = state(r.root) === "ok";
        const title = `${r.from}–${r.to} m${r.label ? ` · ${r.label}` : ""} · ${r.rel.split("/").pop()}${th?.error ? ` — ${th.error}` : ""}`;
        return (
          <g key={`${r.root}/${r.rel}/${i}`} style={{ cursor: "pointer" }} onClick={() => onOpen?.(r)} data-photo-row="">
            <rect x={lx} y={y} width={lw} height={h} fill={th?.error ? "#fbe9e7" : "#eef1f5"} stroke={th?.error ? "#c0392b" : "#b9c2cd"} strokeDasharray={th?.error ? "3 2" : undefined}><title>{title}</title></rect>
            {th?.url && <image href={th.url} x={lx} y={y} width={lw} height={h} preserveAspectRatio="xMidYMid slice" style={{ pointerEvents: "none" }} />}
            {!th?.url && h >= 8 && ok && !th?.error && h >= TALL && <text x={lx + lw / 2} y={y + h / 2 + 3} fontSize="10" textAnchor="middle" fill="#65717e" style={{ pointerEvents: "none" }}>…</text>}
            {!th?.url && h < TALL && <g style={{ pointerEvents: "none" }} fill="#4a5565"><rect x={lx + lw / 2 - 5} y={y + h / 2 - 3} width="10" height="6" rx="1" /><circle cx={lx + lw / 2} cy={y + h / 2} r="1.8" fill="#eef1f5" /></g>}
          </g>
        );
      })}
    </g>
  );
}
