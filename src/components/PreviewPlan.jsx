// TASKS.csv #5290 — a small plan picture for a tool's live preview (the Preview slot, #5214): a raster (a block mask, or grades in the
// viridis ramp the app's grids use), the drill traces and an optional outline (a search ellipse), north up, to scale. Drawn on a canvas in the
// theme's own colours (read from the page's CSS variables, so dark mode follows). Decorative: the numbers it explains are in the step's text,
// so it is hidden from assistive technology rather than given new words.
import React, { useEffect, useRef } from "react";
import { colors } from "../lib/theme.js";
import { magColorRGB } from "../lib/layers.js"; // the default viridis ramp, already loaded at startup

const cssColour = (name, fallback) => { try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; } };
// raster: { x0, y0, dx, dy, nx, ny, values, mode: "mask" | "grade", lo?, hi?, log? } — values[ix + nx * iy], iy northward
// traces: [[{ x, y }, …], …]; outline: [{ x, y }, …] (closed); bounds: { xmin, xmax, ymin, ymax } (world)
export default function PreviewPlan({ bounds, raster = null, traces = null, outline = null, along = null /* #5990: { line: [[a, b]], ore: [{ x, y }] }, a surface's line at one level and the ore beside it */, stale = false, width = 300, maxHeight = 220, ...rest }) {
  const ref = useRef(null);
  const w = bounds ? bounds.xmax - bounds.xmin : 0, h = bounds ? bounds.ymax - bounds.ymin : 0;
  const scale = w > 0 && h > 0 ? Math.min(width / w, maxHeight / h) : 0;
  const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
  useEffect(() => {
    const cv = ref.current; if (!cv || !scale) return;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    const g = cv.getContext("2d"); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const X = (x) => (x - bounds.xmin) * scale, Y = (y) => (bounds.ymax - y) * scale;
    if (raster?.values) {
      const { x0, y0, dx, dy, nx, ny, values, mode } = raster;
      const fill = cssColour("--color-accent", colors.accent);
      const t = (v) => { if (raster.log) { const l = Math.log10(Math.max(v, raster.lo)); return (l - Math.log10(raster.lo)) / Math.max(1e-12, Math.log10(raster.hi) - Math.log10(raster.lo)); } return raster.hi > raster.lo ? (v - raster.lo) / (raster.hi - raster.lo) : 0.5; };
      const pw = Math.max(1, dx * scale) + 0.5, ph = Math.max(1, dy * scale) + 0.5;
      if (mode === "soft") g.globalAlpha = 0.4;
      for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
        const v = values[ix + nx * iy];
        if (mode === "mask" || mode === "soft") { if (!v) continue; g.fillStyle = fill; }
        else { if (!Number.isFinite(v)) continue; const [r, gg, b] = magColorRGB(t(v), 0, 1); g.fillStyle = `rgb(${r},${gg},${b})`; }
        g.fillRect(X(x0 + ix * dx), Y(y0 + (iy + 1) * dy), mode === "soft" ? dx * scale : pw, mode === "soft" ? dy * scale : ph);
      }
      g.globalAlpha = 1;
    }
    if (along) {
      g.strokeStyle = "#008a7a"; g.lineWidth = 2.5; g.lineCap = "round"; g.beginPath(); for (const [a, b] of along.line) { g.moveTo(X(a.x), Y(a.y)); g.lineTo(X(b.x), Y(b.y)); } g.stroke();
      g.fillStyle = "#b4480f"; g.strokeStyle = "#ffffff"; g.lineWidth = 1; for (const p of along.ore) { g.beginPath(); g.arc(X(p.x), Y(p.y), 3, 0, 2 * Math.PI); g.fill(); g.stroke(); }
    }
    if (traces?.length) {
      g.strokeStyle = cssColour("--color-text-secondary", colors.textSecondary); g.lineWidth = 1;
      for (const tr of traces) {
        if (!tr?.length) continue;
        g.beginPath(); g.moveTo(X(tr[0].x), Y(tr[0].y));
        for (let k = 1; k < tr.length; k++) g.lineTo(X(tr[k].x), Y(tr[k].y));
        g.stroke();
        g.fillStyle = g.strokeStyle; g.fillRect(X(tr[0].x) - 1.5, Y(tr[0].y) - 1.5, 3, 3); // the collar
      }
    }
    if (outline?.length > 2) {
      g.strokeStyle = cssColour("--color-text", colors.text); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(outline[0].x), Y(outline[0].y));
      for (let k = 1; k < outline.length; k++) g.lineTo(X(outline[k].x), Y(outline[k].y));
      g.closePath(); g.stroke();
    }
  }, [bounds, raster, traces, outline, along, scale, cw, ch]);
  if (!scale) return null;
  return <canvas ref={ref} data-preview-plan="" aria-hidden="true" {...rest} style={{ width: cw, height: ch, display: "block", border: "1px solid var(--color-border)", background: "var(--color-view-bg, var(--color-bg))", opacity: stale ? 0.45 : 1, transition: "opacity 120ms" }} />;
}
