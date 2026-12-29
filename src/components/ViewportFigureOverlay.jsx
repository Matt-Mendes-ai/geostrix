// TASKS.csv #311 — figure furniture (title / legend / scale bar) drawn OVER the 3D viewport.
//
// WHY THIS EXISTS. GeoStrix already has a good figure pipeline — the Layout tab's A4 page, north
// arrow, real px-per-metre scale bar and viewport-synced legend. This row is not about replacing any
// of that. It is about the path people actually take: an exploration geologist snips the 3D View
// with the OS snipping tool at 11pm and pastes it into a deck. That snip previously contained no
// key, no scale and no title, which reads as a working view rather than a figure next to a Leapfrog
// or Micromine screenshot in the same document. This puts the minimum figure furniture into the view
// itself, and defers to Layout for anything more (page templates, north arrow, PDF export).
//
// THREE THINGS THIS FILE IS DELIBERATE ABOUT:
//
// 1. IT COSTS NOTHING PER FRAME. #312 took the 3D view from 5.6 fps to 142.9 fps and performance is
//    this project's standing priority above features, so an overlay that forced a re-render or a
//    repaint per frame would be a bad trade even if it looked perfect. This is plain absolutely-
//    positioned DOM (no WebGL geometry, no extra draw calls, nothing in the render loop). The one
//    piece that must track the camera — the scale bar — is updated IMPERATIVELY through
//    `camSignalRef`, which ViewerModule's updateCamera()/resize() call. updateCamera runs on real
//    camera CHANGES (drag/wheel/fit/reset), NOT every frame, and the update below early-returns
//    without touching the DOM whenever the rounded bar and its label are unchanged — so an idle or
//    merely-rotating view does zero layout work. No React state is involved in that path at all, so
//    a camera move never re-renders this component.
//
// 2. THE SCALE BAR IS HONEST ABOUT PERSPECTIVE. A perspective camera has no single scale: the
//    frustum widens with distance, so a bar that is correct at the orbit target is wrong at the near
//    and far planes. Rather than print an authoritative-looking bar that is quietly wrong at the
//    depth the reader cares about, the bar states the depth it is valid at ("at view centre") right
//    on the figure, and the popover that toggles it explains the drift and points at Layout's
//    orthographic true-scale capture (#69) for a figure where the scale must hold everywhere. All of
//    its arithmetic comes from src/lib/figureScale.js, the same module LayoutModule now uses — there
//    is deliberately only ONE metres-per-pixel derivation in the app.
//
// 3. THE LEGEND SHOWS WHAT IS SWITCHED ON, NOT THE WHOLE PROJECT. See buildOverlayLegend in
//    ViewerModule for the derivation and its one documented limit (it does not frustum-cull).
import React, { useRef, useEffect, useCallback, useLayoutEffect, useState } from "react";
import { metresPerPixelAtTarget, chooseScaleBar } from "../lib/figureScale.js";
import { setVerticalExaggeration, veOf } from "../modules/viewer/verticalExaggeration.js"; // TASKS.csv #2623
import { COLLAR_MARKER_UNIFORMS } from "../lib/viewer/collarMarkerShader.js"; // TASKS.csv #2623
import { setTubeSizes } from "../lib/viewer/tubeShader.js"; // TASKS.csv #3668 — the interval tubes' size choice; per layer: #3876
// TASKS.csv #305 — an SVG font-size PRESENTATION ATTRIBUTE cannot resolve a var(), so the scale-bar
// labels below take the type scale in its JS-mirror form instead of "var(--font-size-sm)". Same
// CSS-vs-JS boundary theme.js documents for colour.
import { fontSizes } from "../lib/theme.js";
import { textBump } from "../lib/textSize.js"; // TASKS.csv #4010
import { useTextSize } from "../lib/useTextSize.js"; // TASKS.csv #4010 — the tick labels are measured again at a new text size
import { rampTickLabels, endLabelsFit } from "../lib/legendScale.js"; // TASKS.csv #736; endLabelsFit: #4010
import { allocateLegendRows, foldLegendGroups } from "../lib/legendGroups.js"; // TASKS.csv #1398; fold: #3398
import { swatchShape } from "../lib/legendGroups.js"; // TASKS.csv #948
import { pickColour, codesOfRow, recolourable } from "../lib/pickColour.js"; // TASKS.csv #5636
import { LAYER_META } from "../lib/layers.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { MAX_LEGEND_ITEMS, legendLayout } from "../lib/legendLayout.js"; // startup size: apart from this component

// TASKS.csv #736 — the legend's tick text measured in its real font (the xs step), one cached canvas, memoised per
// string: called when the legend renders, never per frame. Falls back to the old 6 px per character without a canvas.
// TASKS.csv #4010 — at the size it is drawn: the xs step plus the window's text size (#3900: 12 px at Large, the default). Measured at 10 px,
// a log ramp's '10' was kept beside the '22.8' end label and the two read as '1022.8'.
const textWidthCache = new Map();
let measureCtx;
export const legendTextPx = () => fontSizes.xs + (Number(textBump()) || 0);
function legendTextWidth(text) {
  const px = legendTextPx(), s = String(text), key = `${px}|${s}`;
  if (textWidthCache.has(key)) return textWidthCache.get(key);
  let w = s.length * 0.6 * px;
  try {
    measureCtx ??= document.createElement("canvas").getContext("2d");
    if (measureCtx) { measureCtx.font = `${px}px 'Exo 2', system-ui, sans-serif`; w = measureCtx.measureText(s).width; }
  } catch { /* no canvas: keep the estimate */ }
  textWidthCache.set(key, w);
  return w;
}

const MAX_BAR_PX = 190;
// The AxisGizmo occupies the bottom-left 76px + 12px margin of the canvas (see AxisGizmo.js's own
// getRect), so the scale bar starts to the right of it rather than on top of it.
const SCALE_LEFT_PX = 12 + 76 + 14;
// A legend longer than this stops being figure furniture and starts being a data panel. Truncating
// SILENTLY would be the dishonest option (a reader would assume the key is complete), so the
// remainder is stated explicitly instead.
// MAX_LEGEND_ITEMS and legendLayout live in lib/legendLayout.js (the 3D view's toolbar needs them at startup, this component loads with the figure); re-exported for the importers of this file
export { MAX_LEGEND_ITEMS, legendLayout };

const card = {
  background: "var(--color-bg)",
  border: "1px solid var(--color-border)",
  borderRadius: 6,
  boxShadow: "0 1px 4px rgba(0,0,0,0.10)",
  fontFamily: "'Exo 2', system-ui, sans-serif",
};

// TASKS.csv #3280 (1) (Galore review; Matt's decision, 2026-11-14) — a project opened with every layer on showed a 250 x 650 px legend of
// twelve groups over a view of specks. Shortly after a project opens (openKey: the viewer's New / Open sequence), a legend that would cover
// more than a quarter of the view starts collapsed to a 'Legend (n rows)' bar, one click opens it; small legends open as before, and once
// the user opens or collapses it themselves it stays as they left it.
export const LEGEND_AUTO_MS = 8000;
export const legendTooBig = (w, h, boxW, boxH) => boxW > 0 && boxH > 0 && w * h > 0.25 * boxW * boxH;
// 'would cover': the whole legend, before the fit below cuts it to the view's height (#1534) — cut, it is rarely a quarter of any view (a
// 974 x 543 view held WA gold's 80 rows as 250 x 417 px, 20 %). A row is about 17 px, a heading one row, a colour ramp about two, 250 px wide.
export const legendFullSize = (groups) => { let rows = 1; for (const g of groups || []) rows += g.ramp ? 2 + (g.after?.length || 0) : (g.items?.length || 0) + 1; return [250, rows * 17 + 16]; };

// TASKS.csv #3398 (Matt: 'make the legend in the 3d view always collapsable') — the legend's collapse and each group's fold are the user's,
// kept in the figure settings (config.legendCollapsed, config.legendFolded: saved with the view, per project, and with its themes) through
// onConfig; a saved choice also stops #3280 (1)'s collapse at open.
export default function ViewportFigureOverlay({ config, title, legendGroups: allGroups, camStateRef, cameraRef, mountRef, camSignalRef, openKey = 0, onConfig = null, recolour = null }) {
  useTextSize(); // TASKS.csv #4010 — a new text size measures the tick labels again
  const legendGroups = foldLegendGroups(allGroups, config.legendFolded); // #3398
  const barRectRef = useRef(null);
  const barTextRef = useRef(null);
  const atCentreRef = useRef(null), nothingRef = useRef(null); // TASKS.csv #3927 — which caption shows (switched here, never through React state)
  const barMidRef = useRef(null);
  const barSvgRef = useRef(null);
  const barHalfRef = useRef(null);
  const lastRef = useRef({ px: -1, label: "" });
  const heightRef = useRef(0); // cached canvas pixel height — see updateBar for why this is cached rather than read each time

  const showScale = config.enabled && config.scale;

  // Imperative, DOM-diffed scale-bar update. Called by ViewerModule on every real camera change and
  // on canvas resize — never from a rAF loop, and never through React state (see this file's header).
  const updateBar = useCallback((sizeChanged) => {
    const svg = barSvgRef.current;
    if (!svg) return; // scale bar switched off, or not mounted
    const cam = cameraRef.current, cs = camStateRef.current, mount = mountRef.current;
    if (!cam || !cs || !mount) return;
    // MEASURED, not assumed. mount.clientHeight is a LAYOUT READ, and this function runs right after
    // the previous call may have written SVG attributes — so reading it every time forced a
    // synchronous whole-document layout flush on each camera change that moved the bar: 0.47 ms per
    // change, against ~0.001 ms for all five DOM writes put together. (The writes were the obvious
    // suspect and were NOT the cost; that was checked directly before this cache was added, in the
    // spirit of #304/#238's "don't ship an unmeasured optimisation".) The canvas height only changes
    // when the canvas is resized, and ViewerModule's resize() is the one caller that passes
    // sizeChanged — so the cache cannot go stale without being invalidated.
    if (sizeChanged || !(heightRef.current > 0)) heightRef.current = mount.clientHeight;
    // TASKS.csv #3927 — the point at the view centre closer than the near plane is cut away: the bar would measure nothing on screen (it read 1 cm)
    const clipped = !(cs.radius > (cam.near || 0));
    if (atCentreRef.current) atCentreRef.current.style.display = clipped ? "none" : "";
    if (nothingRef.current) nothingRef.current.style.display = clipped ? "" : "none";
    if (clipped) { lastRef.current = { px: -1, label: "" }; if (barTextRef.current) barTextRef.current.textContent = "—"; return; }
    const mpp = metresPerPixelAtTarget(cam.fov, cs.radius, heightRef.current);
    const bar = chooseScaleBar(mpp, MAX_BAR_PX);
    if (!bar) return;
    const px = Math.round(bar.px);
    if (px === lastRef.current.px && bar.label === lastRef.current.label) return; // nothing changed — no DOM write, no repaint
    lastRef.current = { px, label: bar.label };
    // The card shrink-wraps the bar (a fixed-width box leaves an obvious empty gutter to the right of
    // a short bar, which looks wrong in a figure). That is affordable because each of these six DOM
    // writes measures ~0.001 ms — they were never the expensive part of this function; see the
    // layout-read note above for what actually was.
    svg.setAttribute("width", String(px + 2));
    barRectRef.current?.setAttribute("width", String(px));
    barHalfRef.current?.setAttribute("width", String(px / 2));
    barMidRef.current?.setAttribute("x", String(1 + px / 2));
    barMidRef.current?.setAttribute("width", String(px / 2)); // the light half is painted explicitly, not left to the card background showing through
    if (barTextRef.current) {
      barTextRef.current.setAttribute("x", String(px + 1));
      barTextRef.current.textContent = bar.label;
    }
  }, [cameraRef, camStateRef, mountRef]);

  useEffect(() => {
    if (!camSignalRef) return undefined;
    camSignalRef.current = showScale ? updateBar : null;
    if (showScale) { lastRef.current = { px: -1, label: "" }; heightRef.current = 0; updateBar(true); }
    return () => { if (camSignalRef.current === updateBar) camSignalRef.current = null; };
  }, [camSignalRef, updateBar, showScale]);

  // TASKS.csv #1534 (review #1497, Lawyers) — the legend ran under the scale-bar card (Mag. susc., Specific gravity behind it). After
  // each layout it is measured against the scale bar (or the view's foot) and gives up one row at a time, the ramps last, into the
  // '+ N more' line; it starts again from the full count when its contents, the view's height or the title / scale bar change.
  const rootRef = useRef(null), legendRef = useRef(null), scaleRef = useRef(null);
  const [fit, setFit] = useState({ items: MAX_LEGEND_ITEMS, ramps: 6 });
  const [boxW, setBoxW] = useState(0); // #2044
  const shownLenRef = useRef(0); // #2173 — the item rows of the last render
  const [boxH, setBoxH] = useState(0);
  const [autoCollapsed, setCollapsed] = useState(false), auto = useRef({ key: null, until: 0, user: false }); // #3280 (1)
  if (auto.current.key !== openKey) auto.current = { key: openKey, until: Date.now() + LEGEND_AUTO_MS, user: false };
  const saved = typeof config.legendCollapsed === "boolean" ? config.legendCollapsed : null, collapsed = saved ?? autoCollapsed; // #3398
  const toggleLegend = (v) => { auto.current.user = true; setCollapsed(v); onConfig?.((f) => ({ ...f, legendCollapsed: v })); };
  const toggleGroup = (key) => onConfig?.((f) => { const set = new Set(f.legendFolded || []); if (!set.delete(key)) set.add(key); return { ...f, legendFolded: [...set] }; }); // #3398
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { setBoxH(el.clientHeight); setBoxW(el.clientWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [config.enabled]); // the root exists only while the overlay is on
  // a string, not the array: legendGroups may be a new array every render, and a reset on every render would never settle
  const legendKey = (legendGroups || []).map((g) => `${g.key}:${(g.items || []).length}:${g.ramp ? 1 : 0}${g.note ? 1 : 0}`).join("|");
  const itemTotal = (allGroups || []).reduce((n, g) => n + (g.items?.length || 0), 0); // #3398: all of them, folded or not
  const lay = legendLayout(boxH, boxW, itemTotal); // #2044
  useLayoutEffect(() => { setFit({ items: lay.cap, ramps: 6 }); }, [legendKey, boxH, boxW, config.title, config.legend, config.enabled, showScale, collapsed]); // collapsed: #3280 (1)
  useLayoutEffect(() => {
    const lg = legendRef.current;
    if (!lg) return;
    const a = auto.current; // #3280 (1) — collapsed when it would cover a quarter of the view, only shortly after an open and before the user chose
    if (saved == null && !a.user && Date.now() < a.until && legendTooBig(...legendFullSize(legendGroups), boxW, boxH)) { a.until = 0; setCollapsed(true); return; } // saved: #3398
    const limit = scaleRef.current ? scaleRef.current.getBoundingClientRect().top - 6 : (rootRef.current?.getBoundingClientRect().bottom ?? Infinity) - 12;
    const over = lg.getBoundingClientRect().bottom - limit;
    if (over <= 0) return;
    // #2173 — from the rows actually shown, and as many as the overflow needs (a row is about 17 px) in one step: one row per layout from
    // MAX_LEGEND_ITEMS made a dozen forced layouts, most of them changing nothing on screen
    const k = Math.max(1, Math.ceil(over / 17)) * lay.cols, shownNow = Math.max(1, shownLenRef.current); // two columns: two items a row (#2044)
    setFit((f) => (f.items > 1 && shownNow > 1 ? { ...f, items: Math.max(1, Math.min(f.items, shownNow) - k) } : f.ramps > 1 ? { ...f, ramps: f.ramps - 1 } : f)); // bounded: stops at 1 + 1
    // TASKS.csv #2173 — measured when the fit step or what the legend holds changes, not after every render: getBoundingClientRect forced a
    // layout of the whole page on each store update (1.3 s while a 10,544-hole project opened)
  }, [fit, legendKey, boxH, boxW, config.title, config.legend, config.enabled, showScale, collapsed]);

  // TASKS.csv #2623 — vertical exaggeration: the camera's view matrix (verticalExaggeration.js), the collar markers' uniforms, a redraw.
  // Here because this component holds the camera and orbit refs and the figure settings (saved with the view and its themes), and stays
  // mounted while the overlay is off.
  const ve = veOf(config.ve);
  useEffect(() => {
    setVerticalExaggeration(cameraRef.current, camStateRef, ve);
    COLLAR_MARKER_UNIFORMS.uVE.value = ve;
    cameraRef.current?.__update?.();
  }, [ve, cameraRef, camStateRef]);
  // TASKS.csv #3668 — the tubes' pixel floor / width from the view's setting (Auto: 1.5 px), then a redraw
  // TASKS.csv #3876 — and each hole layer's own choice (tubeSize.byLayer)
  const tubeKey = JSON.stringify(config.tubeSize || null);
  useEffect(() => {
    setTubeSizes(JSON.parse(tubeKey));
    cameraRef.current?.__update?.();
  }, [tubeKey, cameraRef]);
  useEffect(() => {
    const m = mountRef.current;
    if (!m) return undefined;
    const set = () => { if (m.clientHeight > 0) COLLAR_MARKER_UNIFORMS.uViewportH.value = m.clientHeight; }; // the marker floor's pixels
    set();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(set); ro.observe(m);
    return () => ro.disconnect();
  }, [mountRef]);
  const swatchClick = (it, e) => { // #5636
    const { layers, labelOf, colorOf, set } = recolour, codes = codesOfRow(layers[it.gkey], it.gkey, it.label, it.color, labelOf, colorOf);
    if (codes.length) pickColour(it.color, (c) => codes.forEach((v) => set(it.gkey, v, c)), { x: e.clientX, y: e.clientY });
  };
  const veTag = ve > 1 ? tr("VE {v}x", { v: ve }) : null;

  if (!config.enabled) return veTag ? <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true"><div style={{ ...card, position: "absolute", bottom: 12, left: SCALE_LEFT_PX, padding: "4px 9px", fontSize: "var(--font-size-sm)", fontWeight: 600, color: "var(--color-text)" }}>{veTag}</div></div> : null; // #2623 — stated even with the overlay off

  // TASKS.csv #1398 (review #1352) — the rows are shared out between the groups in turn (allocateLegendRows), in their own order:
  // #381 sorted short groups first so grade classes were not pushed out, but that pushed Lithology, the colour of every hole, out
  // instead ("+ 51 more", no Lithology, on Silvertip). Each group's first row carries its heading; #843 alwaysHead, #948 kind.
  const { rows: shown, total, omitted = [] } = allocateLegendRows(legendGroups, Math.min(lay.cap, fit.items));
  const twoCols = lay.cols === 2 && shown.length > lay.cap / 2; // #2044 — the second column only when one would not hold the rows
  shownLenRef.current = shown.length;
  // TASKS.csv #381 — continuous keys (block models, geophysics points, #1398 the numeric hole layers): gradient bar + min/max
  const allRamps = (allGroups || []).filter((g) => g.ramp);
  const ramps = allRamps.slice(0, Math.min(6, fit.ramps));
  const hiddenCount = total - shown.length + (allRamps.length - ramps.length); // #1534 — ramps left out are counted too
  // TASKS.csv #2747 — a picture raster's attached colour bar (legendImage), drawn as the image itself
  const images = (allGroups || []).filter((g) => g.image?.src).slice(0, 2);
  const showLegend = config.legend && (shown.length > 0 || ramps.length > 0 || images.length > 0);
  const fmtR = (v) => (Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : Math.abs(v) >= 0.1 ? v.toFixed(2) : v.toPrecision(2));
  const showTitle = config.title && !!title;
  const joined = showTitle && showLegend && !collapsed; // TASKS.csv #5706 — the name heads the legend's own card
  const titleLine = { fontSize: "var(--font-size-lg)", fontWeight: 600, color: "var(--color-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

  return (
    // pointerEvents: none on every layer of this overlay. #304's hover picking and every orbit drag
    // go to the canvas underneath; an overlay that swallowed pointer events would break hovering
    // silently, which is exactly the failure this project's picking harness exists to catch.
    <div ref={rootRef} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {showTitle && !joined && (
        <div aria-hidden="true" style={{ ...card, ...titleLine, position: "absolute", top: 12, left: 12, maxWidth: 340, padding: "6px 11px" }}>
          {title}
        </div>
      )}
      {showLegend && collapsed && ( /* #3280 (1) */
        <button data-btn-own="" type="button" onClick={() => toggleLegend(false)} aria-expanded={false} title={tr("Show the legend")} style={{ ...card, position: "absolute", top: showTitle ? 48 : 12, left: 12, padding: "5px 10px", pointerEvents: "auto", cursor: "pointer", fontSize: "var(--font-size-xs)", fontWeight: 700, letterSpacing: 0.5, color: "var(--color-text-caption)" }}>
          {tr("Legend ({n} rows)", { n: itemTotal + allRamps.length + images.length })} ▸
        </button>
      )}
      {showLegend && !collapsed && (
        <div ref={legendRef} style={{ ...card, position: "absolute", top: showTitle && !joined ? 48 : 12, left: 12, padding: "7px 11px 8px", maxWidth: twoCols ? 480 : 250 }}>
          {joined && <div aria-hidden="true" style={{ ...titleLine, borderBottom: "1px solid var(--color-border)", paddingBottom: 5, marginBottom: 6 }}>{title}</div>}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: "var(--font-size-xs)", fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--color-text-caption)", marginBottom: 5 }}><span aria-hidden="true">{tr("Legend")}</span>
            <button data-btn-own="" type="button" onClick={() => toggleLegend(true)} aria-expanded={true} aria-label={tr("Collapse the legend")} title={tr("Collapse the legend")} style={{ pointerEvents: "auto", cursor: "pointer", background: "none", border: "none", padding: "0 2px", color: "var(--color-text-caption)", fontSize: "var(--font-size-sm)", lineHeight: 1 }}>▾</button>{/* #3280 (1) */}
          </div>
          <div style={twoCols ? { columnCount: 2, columnGap: 14 } : undefined}>{/* #2044 — a heading stays with its first row */}
          {shown.map((it, i) => (
            <div key={`${it.group}|${it.label}|${i}`} style={{ breakInside: "avoid" }}>
            {it.head && <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", fontWeight: 600, marginTop: i ? 4 : 0, marginBottom: 2 }}>
              {onConfig && it.gkey && <button data-btn-own="" type="button" onClick={() => toggleGroup(it.gkey)} aria-expanded={!it.folded} aria-label={it.folded ? tr("Show {group} in the legend", { group: (it.gtr ? it.group : tr(it.group)) }) : tr("Fold {group} to its heading", { group: (it.gtr ? it.group : tr(it.group)) })} title={it.folded ? tr("Show {group} in the legend", { group: (it.gtr ? it.group : tr(it.group)) }) : tr("Fold {group} to its heading", { group: (it.gtr ? it.group : tr(it.group)) })} style={{ pointerEvents: "auto", cursor: "pointer", background: "none", border: "none", padding: 0, width: 12, color: "var(--color-text-caption)", fontSize: "var(--font-size-xs)", lineHeight: 1 }}>{it.folded ? "▸" : "▾"}</button>}{/* #3398 */}
              <span>{(it.gtr ? it.group : tr(it.group))}{it.folded ? " " + tr("({n} rows)", { n: Number(it.label) }) : it.classesShown ? " " + tr("({n} of {m} classes)", { n: it.classesShown[0], m: it.classesShown[1] }) : ""}</span></div>}{/* classesShown: #2039 */}
            {it.note && !it.folded && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginBottom: 2 }}>{it.note}</div>}{/* #5863 */}
            {!it.folded && <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 2.5 }}>
              <span style={{ width: 18, display: "inline-flex", justifyContent: "center", flexShrink: 0 }}>{it.svg ? <span style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: it.svg }} /> /* #3066 — a USGS structure symbol */ : recolour && recolourable(it.gkey, recolour.layers, recolour.styles, LAYER_META) ? <button data-btn-own="" data-legend-swatch="" type="button" onClick={(e) => swatchClick(it, e)} title={tr("Colour")} aria-label={tr("Colour of {name}", { name: it.label })} style={{ borderRadius: 2, padding: 0, ...swatchShape(it.kind, 12), background: it.color, opacity: it.opacity ?? 1, border: "1px solid var(--color-border-light)", pointerEvents: "auto", cursor: "pointer" }} /> /* #5636 */ : <span style={{ borderRadius: 2, ...swatchShape(it.kind, 12), background: it.color, opacity: it.opacity ?? 1 /* #1122 */, border: it.kind === "line" ? "none" : "1px solid var(--color-border-light)" }} />}</span>{/* #948 — square / line / dot */}
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 /* #4261 (#4256 (2)) — a long name is cut at its column, not drawn over the next */ }} title={it.value ? tr("{group}: {label}, values {range}", { group: (it.gtr ? it.group : tr(it.group)), label: it.label, range: it.value }) : `${(it.gtr ? it.group : tr(it.group))}: ${it.label}`}>{it.label}</span>
              {it.value && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", whiteSpace: "nowrap", flexShrink: 0 }}>{it.value}</span>}{/* #3332 — a mineral's values (Total min) */}
            </div>}
            </div>
          ))}
          </div>
          {hiddenCount > 0 && (
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-caption)", marginTop: 4 }}>{omitted.length ? tr("+ {hiddenCount} more not shown, among them {names} — filter categories, or build the figure in Layout", { hiddenCount, names: omitted.slice(0, 4).join(", ") + (omitted.length > 4 ? "…" : "") }) : tr("+ {hiddenCount} more not shown — filter categories, or build the figure in Layout", { hiddenCount })}{/* #3775 (8) */}</div>
          )}
          {ramps.map((g) => (
            <div key={g.key} style={{ marginTop: 6 }}>
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={(g.translated ? g.label : tr(g.label))}>{(g.translated ? g.label : tr(g.label)) /* #3625 — the layer's name in the interface language ('Peso específico'), as the sidebar says it */}{g.unit ? ` (${g.unit})` : "" /* TASKS.csv #3529 */}{g.ramp.log ? tr(" · log scale") : ""}</div>
              {g.note && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginBottom: 2 }}>{g.note}</div>}{/* #5865 */}
              {/* TASKS.csv #498 — the model's own colours (log-sampled for a log model), decade ticks on a log bar */}
              <div style={{ position: "relative", height: 9, width: 180, borderRadius: 2, border: "1px solid var(--color-border-light)", background: `linear-gradient(to right, ${g.ramp.colors.join(", ")})` }}>
                {(g.ramp.ticks || []).map((t) => <span key={t.label} style={{ position: "absolute", left: `${t.at * 100}%`, top: 5, width: 1, height: 4, background: "var(--color-text)" }} />)}
              </div>
              {(() => { const lo = g.ramp.minLabel ?? fmtR(g.ramp.min), hi = g.ramp.maxLabel ?? fmtR(g.ramp.max), split = !endLabelsFit(lo, hi, 180, legendTextWidth); /* #4010 — two long end labels: the max one on a line of its own */ return (
              <div style={{ position: "relative", height: split ? 28 : 14, width: 180, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                <span style={{ position: "absolute", left: 0 }}>{lo}</span>
                {/* a tick label that would touch the min/max label or the previous one is left out (its tick mark stays);
                    #736 measured in the real font, and the end labels use the ticks' format */}
                {(split ? [] : rampTickLabels(g.ramp.ticks, lo, hi, 180, legendTextWidth))
                  .map((t) => <span key={t.label} style={{ position: "absolute", left: `${t.at * 100}%`, transform: "translateX(-50%)" }}>{t.label}</span>)}
                <span style={{ position: "absolute", right: 0, ...(split ? { top: 14 } : {}) }}>{hi}</span>
              </div>); })()}
              {(g.after || []).map(([name, colour, opt]) => <div key={name} style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{opt?.svg ? <span style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: opt.svg }} /> /* #5877 */ : <span style={{ width: 11, height: 11, borderRadius: 2, background: colour, border: "1px solid var(--color-border-light)" }} />}{name}</div>)}{/* #5863 */}
            </div>
          ))}
          {images.map((g) => ( /* #2747 */
            <div key={g.key} style={{ marginTop: 6 }}>
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={g.label}>{g.label}</div>
              <img src={g.image.src} alt="" style={{ display: "block", maxWidth: 180, maxHeight: 110 }} draggable={false} />
            </div>
          ))}
        </div>
      )}
      {showScale && (
        <div ref={scaleRef} style={{ ...card, position: "absolute", bottom: 12, left: SCALE_LEFT_PX, padding: "6px 9px 4px" }}>
          <svg ref={barSvgRef} width={MAX_BAR_PX + 2} height="26" style={{ display: "block", overflow: "visible" }}>
            {/* Alternating half-bar, the same idiom Layout's own scale element draws. Colours are
                hard-coded rather than var()-driven ONLY where the swatch must read as ink on paper;
                the surrounding card uses the design tokens. */}
            <rect ref={barHalfRef} x="1" y="2" width={MAX_BAR_PX / 2} height="7" style={{ fill: "var(--color-text)" }} />
            <rect ref={barMidRef} x={1 + MAX_BAR_PX / 2} y="2" width="0" height="7" style={{ fill: "var(--color-bg)" }} />
            <rect ref={barRectRef} x="1" y="2" width={MAX_BAR_PX} height="7" strokeWidth="1" style={{ fill: "none", stroke: "var(--color-text)" }} />
            <text x="1" y="21" fontSize={fontSizes.sm} fontFamily="'Exo 2', system-ui, sans-serif" style={{ fill: "var(--color-text-secondary)" }}>0</text>
            <text ref={barTextRef} x={MAX_BAR_PX + 1} y="21" fontSize={fontSizes.sm} textAnchor="end" fontFamily="'Exo 2', system-ui, sans-serif" style={{ fill: "var(--color-text)" }}>—</text>
          </svg>
          {/* The honesty label. This is not decoration: without it the bar claims a single scale for
              a perspective projection that does not have one. See figureScale.js's header. */}
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-caption)", marginTop: 1, letterSpacing: 0.2 }}><span ref={atCentreRef}>{tr("at view centre")}</span><span ref={nothingRef} style={{ display: "none" }}>{tr("nothing under the view centre")}</span>{veTag && <> · <b style={{ color: "var(--color-text)" }}>{veTag}</b></>}</div>
        </div>
      )}
      {veTag && !showScale && <div style={{ ...card, position: "absolute", bottom: 12, left: SCALE_LEFT_PX, padding: "4px 9px", fontSize: "var(--font-size-sm)", fontWeight: 600, color: "var(--color-text)" }}>{veTag}</div>}{/* #2623 */}
    </div>
  );
}
