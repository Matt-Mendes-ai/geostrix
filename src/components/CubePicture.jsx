// TASKS.csv #5927 — the picture of a hyperspectral file: a click, or the arrow keys, choose a pixel of the file; + and - zoom, a drag moves the zoomed picture,
// and the project's map units lie over it. Screen pixels here are the box's, from its top left; the picture never mirrors in Arabic.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js";

const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// picture: lib/cubeView.js cubePictures; cols, rows: the file's pixels; at: { col, row } | null; k: 1 or 3, the pixels read round it; outlines: lib/cubeOutlines.js; w, h: the box; label: its name
export default function CubePicture({ picture, cols, rows, at, k, outlines, w, h, label, onPick }) {
  const canvas = useRef(null), box = useRef(null), drag = useRef(null);
  const [view, setView] = useState({ z: 1, x: cols / 2, y: rows / 2 }); // the zoom, and the file's pixel in the middle of the box
  const s = (w / cols) * view.z, most = Math.max(1, Math.min(32, Math.ceil((24 * cols) / w)));
  const inside = (v, z = view.z) => { const hx = cols / 2 / z, hy = rows / 2 / z; return { z, x: clamp(v.x, hx, cols - hx), y: clamp(v.y, hy, rows - hy) }; };
  const px = (c) => w / 2 + (c - view.x) * s, py = (r) => h / 2 + (r - view.y) * s;
  const zoom = (by, about = null) => setView((v) => {
    const z = clamp(v.z * by, 1, most), a = about || (at ? { x: at.col + 0.5, y: at.row + 0.5 } : v), keep = about ? v.z / z : 0;
    return inside({ x: a.x + (v.x - a.x) * keep, y: a.y + (v.y - a.y) * keep }, z);
  });
  useEffect(() => { const c = canvas.current; c.width = picture.width; c.height = picture.height; c.getContext("2d").putImageData(new ImageData(picture.data, picture.width, picture.height), 0, 0); }, [picture]);
  useEffect(() => { if (document.activeElement === document.body) box.current.focus({ preventScroll: true }); }, []); // the button that brought it here is gone: the keyboard goes on from the picture
  useEffect(() => { // the arrow keys may walk out of the zoomed view
    if (!at) return;
    const x = px(at.col + 0.5), y = py(at.row + 0.5);
    if (x < 8 || y < 8 || x > w - 8 || y > h - 8) setView((v) => inside({ x: at.col + 0.5, y: at.row + 0.5 }, v.z));
  }, [at]);
  const spot = (e) => { const r = box.current.getBoundingClientRect(); return { x: view.x + (e.clientX - r.left - w / 2) / s, y: view.y + (e.clientY - r.top - h / 2) / s }; };
  const wheel = useRef(null); wheel.current = (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.25 : 0.8, spot(e)); };
  useEffect(() => { const el = box.current, on = (e) => wheel.current(e); el.addEventListener("wheel", on, { passive: false }); return () => el.removeEventListener("wheel", on); }, []); // not passive: the dialog must not scroll
  const down = (e) => { if (e.button !== 0) return; drag.current = { x: e.clientX, y: e.clientY, from: view, moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4)) return;
    d.moved = true;
    setView(inside({ x: d.from.x - (e.clientX - d.x) / s, y: d.from.y - (e.clientY - d.y) / s }));
  };
  const up = (e) => {
    const d = drag.current; drag.current = null;
    if (!d || d.moved) return;
    const p = spot(e), col = Math.floor(p.x), row = Math.floor(p.y);
    if (col >= 0 && row >= 0 && col < cols && row < rows) onPick(col, row);
  };
  const key = (e) => {
    const m = MOVES[e.key];
    if (m) { const n = e.shiftKey ? 10 : 1; e.preventDefault(); if (at) onPick(clamp(at.col + m[0] * n, 0, cols - 1), clamp(at.row + m[1] * n, 0, rows - 1)); else onPick(Math.floor(view.x), Math.floor(view.y)); }
    else if (e.key === "+" || e.key === "=" || e.key === "-") { e.preventDefault(); zoom(e.key === "-" ? 0.5 : 2); }
  };
  const names = useMemo(() => { // the largest units first; a name that would lie on another is left out
    const done = [];
    for (const o of [...(outlines || [])].sort((a, b) => b.size - a.size)) {
      if (!o.name || done.length >= 60) continue;
      const half = o.name.length * 3.6 + 4, x = px(o.label[0]), y = py(o.label[1]) + (o.under ? 15 : 4);
      if (x < 0 || y < 0 || x > w || y > h || done.some((d) => Math.abs(d.x - x) < d.half + half && Math.abs(d.y - y) < 15)) continue;
      done.push({ x: clamp(x, half, Math.max(half, w - half)), y, half, name: o.name });
    }
    return done;
  }, [outlines, view, w, h]);
  const path = useMemo(() => (outlines || []).map((o) => o.rings.map((r) => `M${r.map(([c, y]) => `${px(c).toFixed(1)} ${py(y).toFixed(1)}`).join("L")}Z`).join("")).join(""), [outlines, view, w, h]);
  const half = Math.max(3, (k * s) / 2), cx = at && px(at.col + 0.5), cy = at && py(at.row + 0.5);
  const cross = at && [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => `M${cx + a * (half + 3)} ${cy + b * (half + 3)}L${cx + a * (half + 14)} ${cy + b * (half + 14)}`).join("");
  const small = { width: 28, height: 28, padding: 0, justifyContent: "center", background: "var(--color-bg)" };
  return (
    <div dir="ltr" style={{ position: "relative", width: w, height: h, flex: "none" }}>
      <div ref={box} tabIndex={0} role="application" aria-label={label} data-cube-picture="" onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}
        style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 6, border: "1px solid var(--color-border)", background: "#dfe3e8", cursor: "crosshair", touchAction: "none" }}>
        <canvas ref={canvas} style={{ position: "absolute", left: px(0), top: py(0), width: picture.width * picture.step * s, height: picture.height * picture.step * s, imageRendering: "pixelated", pointerEvents: "none" }} />
        <svg width={w} height={h} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
          {path && <><path d={path} fill="none" stroke="#ffffff" strokeWidth="3.2" /><path d={path} fill="none" stroke="#b3261e" strokeWidth="1.6" /></>}
          {names.map((n, i) => <text key={i} x={n.x} y={n.y} fontSize="13" textAnchor="middle" fill="#7a1a14" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke">{n.name}</text>)}
          {at && [["#ffffff", 3.2], ["#111111", 1.4]].map(([c, width]) => <g key={c} fill="none" stroke={c} strokeWidth={width}><rect x={cx - half} y={cy - half} width={2 * half} height={2 * half} /><path d={cross} /></g>)}
        </svg>
      </div>
      <div style={{ position: "absolute", top: 8, right: 8, display: "flex", flexDirection: "column", gap: 4 }}>
        <button type="button" className="gs-btn" title={tr("Zoom in")} disabled={view.z >= most} onClick={() => zoom(2)} style={small}><span aria-hidden="true">+</span></button>
        <button type="button" className="gs-btn" title={tr("Zoom out")} disabled={view.z <= 1} onClick={() => zoom(0.5)} style={small}><span aria-hidden="true">−</span></button>
      </div>
    </div>
  );
}
