import React, { useEffect, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786

// TASKS.csv #632 — placing control points on a scanned / PDF figure precisely. The dialog shows a big scan at
// ≤ 680 px, so one click was several source pixels (a few metres in the #630 test). Here: scroll to zoom at the
// cursor (×1–×32, pixels shown sharp above ×2), drag to pan, drag a point to fine-tune it, + / − / Fit buttons,
// and crosshair markers centred exactly on each point. Coordinates handed back are source-image pixels (fractions
// allowed — at ×8 a click resolves an eighth of a pixel).
//   image: { bitmap (HTMLImageElement | HTMLCanvasElement), width, height }
//   points: [{ id, px, py }]; onAdd(px, py); onMove(id, px, py)
const ZOOM_MAX = 32;
const HIT_PX = 10; // screen px around a point that grab it instead of adding / panning

// the row over the picture; off: nothing loaded yet; end: a button at its far end
export function ZoomRow({ onZoom, onFit, zoom = null, off = false, tip = false, end = null }) {
  const sq = { width: 28, height: 26, padding: 0 };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
      <button type="button" className="gs-btn gs-btn--sm" style={sq} disabled={off} onClick={() => onZoom(1.5)} aria-label={tr("Zoom in")} title={tr("Zoom in (+)")}>+</button>
      <button type="button" className="gs-btn gs-btn--sm" style={sq} disabled={off} onClick={() => onZoom(1 / 1.5)} aria-label={tr("Zoom out")} title={tr("Zoom out (−)")}>−</button>
      <button type="button" className="gs-btn gs-btn--sm" style={{ height: 26, width: "auto", padding: "0 8px" }} disabled={off} onClick={onFit} title={tr("Whole image (0)")}>{tr("Fit")}</button>
      {zoom != null && <span dir="ltr" title={tip ? undefined : tr("Scroll to zoom, drag to pan, drag a point to move it.")} style={{ fontVariantNumeric: "tabular-nums" }}>×{zoom.toFixed(zoom < 10 ? 1 : 0)}</span>}
      {tip && <span>{tr("· scroll to zoom, drag to pan, drag a point to move it")}</span>}
      {end && <><span style={{ flex: 1 }} />{end}</>}
    </div>
  );
}

// fill (TASKS.csv #5779): the picture takes the room its parent gives it, in place of maxSize; end: at the far end of the row over it
export default function ImageTiePointCanvas({ image, points, onAdd, onMove, maxSize = 680, ariaLabel = "Click to add a control point", overlayLines = [], fill = false, end = null }) { // overlayLines: TASKS.csv #3880 — [{ id, color, dash, runs: [[[px, py], ...]] }] drawn over the picture (the terrain along a section image)
  const [room, setRoom] = useState(null), frameRef = useRef(null);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const see = () => setRoom((r) => { const w = el.clientWidth, h = el.clientHeight; return r && r.w === w && r.h === h ? r : { w, h }; });
    see();
    const ro = new ResizeObserver(see); ro.observe(el);
    return () => ro.disconnect();
  }, [fill]);
  const fit = fill ? Math.min(1, Math.max(60, (room?.w || 400) - 2) / image.width, Math.max(60, (room?.h || 300) - 2) / image.height) : Math.min(1, maxSize / Math.max(image.width, image.height));
  const W = Math.round(image.width * fit), H = Math.round(image.height * fit);
  const [view, setView] = useState({ zoom: 1, cx: image.width / 2, cy: image.height / 2 });
  const canvasRef = useRef(null), boxRef = useRef(null), dragRef = useRef(null);
  useEffect(() => { setView({ zoom: 1, cx: image.width / 2, cy: image.height / 2 }); }, [image]);

  const s = fit * view.zoom; // screen px per source px
  const ox = view.cx - W / (2 * s), oy = view.cy - H / (2 * s);
  const toScreen = (px, py) => [(px - ox) * s, (py - oy) * s];
  const toSource = (x, y) => [ox + x / s, oy + y / s];
  const clampView = (v) => {
    const zoom = Math.min(ZOOM_MAX, Math.max(1, v.zoom)), ss = fit * zoom;
    const hw = W / (2 * ss), hh = H / (2 * ss);
    return { zoom, cx: Math.min(image.width - hw, Math.max(hw, v.cx)), cy: Math.min(image.height - hh, Math.max(hh, v.cy)) };
  };

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = view.zoom < 2; // sharp source pixels when zoomed in, for precise clicks
    ctx.fillStyle = "#ececec"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(image.bitmap, ox, oy, W / s, H / s, 0, 0, W, H);
  }, [image, view, W, H, ox, oy, s]);

  // measured from the canvas (inside the frame's 1 px border), not the frame: the border used to shift every point by a screen pixel
  const local = (e) => { const r = canvasRef.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const zoomAt = (factor, x = W / 2, y = H / 2) => setView((v) => {
    const ss = fit * v.zoom, sx = v.cx - W / (2 * ss) + x / ss, sy = v.cy - H / (2 * ss) + y / ss; // source point under (x, y)
    const zoom = Math.min(ZOOM_MAX, Math.max(1, v.zoom * factor)), ns = fit * zoom;
    return clampView({ zoom, cx: sx - x / ns + W / (2 * ns), cy: sy - y / ns + H / (2 * ns) });
  });

  // wheel needs a non-passive listener to stop the dialog scrolling
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const onWheel = (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const [x, y] = local(e);
    const hit = points.map((p) => { const [sx, sy] = toScreen(p.px, p.py); return { p, d: Math.hypot(sx - x, sy - y) }; }).filter((h) => h.d <= HIT_PX).sort((a, b) => a.d - b.d)[0];
    dragRef.current = { x, y, moved: false, pointId: hit?.p.id || null, start: { ...view } };
    boxRef.current.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const [x, y] = local(e);
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 3) return;
    d.moved = true;
    if (d.pointId) { const [px, py] = toSource(x, y); onMove(d.pointId, clampPx(px, image.width), clampPx(py, image.height)); }
    else { const ss = fit * d.start.zoom; setView(clampView({ zoom: d.start.zoom, cx: d.start.cx - (x - d.x) / ss, cy: d.start.cy - (y - d.y) / ss })); }
  };
  const onPointerUp = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved || d.pointId) return;
    const [x, y] = local(e);
    const [px, py] = toSource(x, y);
    if (px >= 0 && py >= 0 && px <= image.width && py <= image.height) onAdd(round2(px), round2(py));
  };
  const onKeyDown = (e) => {
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(1.5); }
    else if (e.key === "-") { e.preventDefault(); zoomAt(1 / 1.5); }
    else if (e.key === "0") { e.preventDefault(); setView({ zoom: 1, cx: image.width / 2, cy: image.height / 2 }); }
  };

  const row = <ZoomRow onZoom={zoomAt} onFit={() => setView({ zoom: 1, cx: image.width / 2, cy: image.height / 2 })} zoom={view.zoom} tip={!fill} end={end} />;
  const picture = (
      <div ref={boxRef} role="button" tabIndex={0} aria-label={ariaLabel} onKeyDown={onKeyDown}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { dragRef.current = null; }}
        style={{ position: "relative", boxSizing: "content-box", flexShrink: 0, width: W, height: H, cursor: "crosshair", border: "1px solid var(--color-border)", background: "#ececec", overflow: "hidden", touchAction: "none", userSelect: "none" }}>
        <canvas ref={canvasRef} width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
          {overlayLines.map((l) => (l.runs || []).map((run, k) => (
            <g key={`${l.id}_${k}`} fill="none" strokeLinejoin="round">
              <polyline points={run.map(([px, py]) => toScreen(px, py).map((v) => v.toFixed(1)).join(",")).join(" ")} stroke="#fff" strokeWidth="4" opacity="0.8" />
              <polyline points={run.map(([px, py]) => toScreen(px, py).map((v) => v.toFixed(1)).join(",")).join(" ")} stroke={l.color || "#1b7f3b"} strokeWidth="2" strokeDasharray={l.dash || undefined} />
            </g>)))}
          {points.map((p, i) => {
            const [x, y] = toScreen(p.px, p.py);
            if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return null;
            return (
              <g key={p.id} transform={`translate(${x} ${y})`}>
                <circle r="7" fill="none" stroke="#fff" strokeWidth="3" />
                <circle r="7" fill="none" stroke="#c0392b" strokeWidth="1.5" />
                <path d="M-11 0H-3M3 0H11M0 -11V-3M0 3V11" stroke="#c0392b" strokeWidth="1.5" />
                <circle r="1.2" fill="#c0392b" />
                <text x="10" y="-9" fontSize="11" fontWeight="600" fill="#c0392b" stroke="#fff" strokeWidth="3" paintOrder="stroke">{i + 1}</text>
              </g>
            );
          })}
        </svg>
      </div>
  );
  if (!fill) return <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{row}{picture}</div>;
  // the picture is taken out of the flow, so its own size never holds the frame open when the window gets smaller
  return (
    <div style={{ flex: "1 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 7 }}>
      {row}
      <div ref={frameRef} style={{ flex: "1 1 0", minHeight: 160, position: "relative", overflow: "hidden", borderRadius: 6, background: "var(--color-bg-subtle)" }}>
        <div dir="ltr" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{picture}</div>
      </div>
    </div>
  );
}

const round2 = (v) => Math.round(v * 100) / 100;
const clampPx = (v, max) => round2(Math.min(max, Math.max(0, v)));
