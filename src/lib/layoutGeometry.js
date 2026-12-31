// TASKS.csv #961 — Layout's print-scale geometry, out of LayoutModule.jsx so it can be tested (review #918: every Layout
// defect that review found sat in these unexported helpers). Page px are CSS px at 96 dpi; a captured viewport keeps
// the frame size it was rendered at in capW / capH (#906), which every scale figure must read instead of w / h.
import { sectionTextFactor, sectionTextRequest } from "./sectionTextSize.js"; // #5710
import { t as tr } from "./i18n.js";
import { mapUnitMetres } from "./metreUnits.js";
// TASKS.csv #5334 — the ratio as printed: with the ground in feet, 1 : 5,000 of map units is 1 : 1,524 of the ground
const ratio = (n) => Math.round(n * mapUnitMetres()).toLocaleString();
// TASKS.csv #5608 — the scale controls show and take that printed ratio too; stored scales stay in map units
export const printedScale = (n) => (mapUnitMetres() === 1 ? n : Math.round(n * mapUnitMetres()));
export const scaleFromPrinted = (n) => n / mapUnitMetres();
// TASKS.csv #3961 — the capture's own figures (#398 fixedScaleHalfHeight, #1486 scaleForHalfHeight, #1479 / #2303 captureLongPx) live in
// captureScale.js, which the 3D View loads at startup; re-exported here unchanged
import { M_PER_PAGE_PX, fixedScaleHalfHeight, scaleForHalfHeight, captureLongPx } from "./captureScale.js";
export { fixedScaleHalfHeight, scaleForHalfHeight, captureLongPx };

// #906 — the size the image was captured at (the frame's size until it is resized after the capture)
export const capturedSize = (el) => ({ w: el.capW || el.w, h: el.capH || el.h });
export const roundScale = (n) => { if (!(n > 0)) return null; const p = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; };

// #906 — the capW / capH (and, for an old request without a height, h) store.jsx writes when a capture comes back
export function capturedFrameFields(el, reqW, reqH, aspect, fixedScale) {
  if (reqH) return { capW: reqW, capH: reqH };
  const w = el.w || 700, h = fixedScale ? w / aspect : Math.round(w / aspect);
  return { h, capW: w, capH: h };
}

// ground metres one page px of the image covers, or null before a capture
export function metresPerPagePx(el) {
  const { h } = capturedSize(el);
  return el.worldHeightAtTarget && h ? el.worldHeightAtTarget / h : null;
}

// TASKS.csv #3965 (Matt: "when I resize the view it creates a white frame around the previous view") — a captured 3D view frame whose
// size on the page is no longer the size it was captured at
export const frameResized = (el) => !!(el && el.type === "viewport" && el.src && el.capW > 0 && el.capH > 0 && (Math.round(el.w) !== Math.round(el.capW) || Math.round(el.h) !== Math.round(el.capH)));
// the old picture scaled up just enough to cover the frame (never down: a smaller frame crops it at its scale), until the new capture lands
export const coverScale = (W, H, imgW, imgH) => (imgW > 0 && imgH > 0 ? Math.max(1, W / imgW, H / imgH) : 1);
// the capture a resized frame asks for: its new size, at the scale it had (a fixed 1 : N, else the metres per page px it showed) and centred
// where it was, with the view it was captured with (a frame from the current view: not whatever the 3D View shows now), so a bigger frame
// shows more ground, as in a GIS layout
export function resizeRecaptureOpts(el) {
  const fixed = el.trueScale && el.fixedScale > 0 ? el.fixedScale : null, mPerPx = fixed ? null : metresPerPagePx(el);
  const tw = el.targetWorld && Number.isFinite(el.targetWorld.x) && Number.isFinite(el.targetWorld.y) ? { x: el.targetWorld.x, y: el.targetWorld.y } : null;
  return { fixedScale: fixed || 0, ...(mPerPx ? { mPerPx } : {}), elementW: el.w, elementH: el.h, ...(tw ? { centreWorld: tw } : {}), ...(!el.themeId && el.viewState ? { viewState: el.viewState } : {}) };
}

// the ground a fixed-scale frame shows, w x h metres
export const groundFrameSize = (fixedScale, el) => {
  const { w, h } = capturedSize(el);
  return { w: fixedScale * w * M_PER_PAGE_PX, h: fixedScale * h * M_PER_PAGE_PX };
};

// TASKS.csv #946 — a captured 3D viewport that was not looking straight down (ViewerModule's planView): to scale in the
// view plane only. Captures saved before #399 carry no planView at all and are left as they were.
export const obliqueCapture = (el) => !!(el && el.src && el.planView === false);

// "1 : N" for a viewport: a fixed-scale capture IS that scale (#906: the derived figure read 1 : 5,002 from the image's
// rounded pixel size); otherwise from metres per page px, with "~" for a perspective capture (#69). null before a capture.
export function viewportScaleText(el) {
  if (el.trueScale && el.fixedScale > 0 && el.capturedFixedScale === el.fixedScale) return `1 : ${ratio(el.fixedScale)}`;
  const m = metresPerPagePx(el);
  if (!m) return null;
  return `${el.trueScale ? "" : "≈ "}1 : ${ratio(m / M_PER_PAGE_PX)}`;
}

// TASKS.csv #944 — a cross-section snapshot (an image carrying worldWidthAtCaptureM: the metres its full width shows):
// its horizontal plot scale at its size on the page, and the width that gives 1 : N (the height follows its aspect)
export const isSectionImage = (el) => !!(el && el.type === "image" && el.worldWidthAtCaptureM > 0);
export const sectionScaleDenom = (el) => (isSectionImage(el) && el.w > 0 ? el.worldWidthAtCaptureM / (el.w * M_PER_PAGE_PX) : null);
export const sectionWidthForScale = (el, n) => el.worldWidthAtCaptureM / (n * M_PER_PAGE_PX);
// TASKS.csv #1480 (review #1352) — a strip log (an image carrying depthHeightAtCaptureM: the metres of hole its full height spans at
// its own px per metre, furniture included, since the whole drawing scales together): its depth scale on the page, and the height
// that gives 1 : N (the width follows its aspect)
export const isDepthImage = (el) => !!(el && el.type === "image" && el.depthHeightAtCaptureM > 0);
export const depthScaleDenom = (el) => (isDepthImage(el) && el.h > 0 ? el.depthHeightAtCaptureM / (el.h * M_PER_PAGE_PX) : null);
export const depthHeightForScale = (el, n) => el.depthHeightAtCaptureM / (n * M_PER_PAGE_PX);
// "1 : 1,000 along the section" (+ the vertical exaggeration when it is not 1)
export function sectionScaleText(el) {
  const d = sectionScaleDenom(el);
  if (!d) return null;
  const n = ratio(d), k = mapUnitMetres(), ve = k === 1 ? el.verticalExaggeration || 1 : +((el.verticalExaggeration || 1) * k).toPrecision(2); // #5334: heights are metres
  if (el.planMap) return tr("1 : {n} (a plan: the same scale in both directions)", { n }); // TASKS.csv #1864
  return ve !== 1 ? tr("1 : {n} along the section, {ve}x vertical exaggeration", { n, ve }) : tr("1 : {n} along the section", { n });
}

// the scale one frame is drawn at: { n, ve, text, rank (which frame's words are printed when they agree) } | null
function frameScale(e) {
  if (e?.type === "drillplan") return Number(e.scale) > 0 ? { n: Number(e.scale), ve: 1, rank: 2, text: `1 : ${ratio(Number(e.scale))}` } : null; // #2474
  if (isSectionImage(e)) { const n = sectionScaleDenom(e); return n ? { n, ve: e.planMap ? 1 : e.verticalExaggeration || 1, rank: 1, text: sectionScaleText(e) } : null; } // #944
  if (e?.type !== "viewport") return null;
  const fixed = e.trueScale && e.capturedFixedScale > 0, m = fixed ? null : metresPerPagePx(e), n = fixed ? e.capturedFixedScale : m ? m / M_PER_PAGE_PX : 0;
  if (!(n > 0)) return null;
  const text = `${e.trueScale ? "" : "≈ "}1 : ${ratio(n)}`, oblique = obliqueCapture(e), out = oblique ? tr("{scale} in the view plane (oblique view)", { scale: text }) : text;
  return { n, ve: e.ve > 1 ? e.ve : 1, rank: fixed ? 0 : 3, oblique, text: e.ve > 1 ? tr("{scale}, vertical exaggeration {ve}×", { scale: out, ve: e.ve }) : out }; // #2628 — the snapshot is stretched vertically
}
// TASKS.csv #6092 — a view's or a drill plan's own scale, as its box prints it | null; and the scales of a page's maps in short, each once, the first element's first
export const frameScaleText = (el) => (el?.type === "drillplan" ? frameScale(el)?.text ?? null : el ? viewportScaleText(el) : null);
export const pageScaleTexts = (els) => [...new Set((els || []).map((e) => (isSectionImage(e) ? (sectionScaleDenom(e) ? `1 : ${ratio(sectionScaleDenom(e))}` : null) : e?.type === "drillplan" || e?.type === "viewport" ? frameScaleText(e) : null)).filter(Boolean))];
// the {scale} placeholder. TASKS.csv #6092 (Codex's deliverables review of v0.2.49) — the page's frames say one scale when they share it (and its vertical exaggeration); else no frame's scale is printed as the
// page's: a 1:5,000 plan beside a 1:25,000 map printed whichever came first. 0.5 %: a width rounded to page pixels is no other scale. An oblique view's ratio holds in its view plane only, so it is said
// where nothing else on the page has a scale (#2606, #2139, #946)
export function pageScaleText(els) {
  const all = (els || []).map(frameScale).filter(Boolean), maps = all.filter((f) => !f.oblique), list = (maps.length ? maps : all).sort((a, b) => a.rank - b.rank || a.n - b.n);
  if (!list.length) return "";
  const ns = list.map((f) => f.n);
  return ns.every((n) => ns.every((m) => n <= m * 1.005)) && list.every((f) => f.ve === list[0].ve) ? list[0].text : tr("See individual frames");
}
// a plan sheet's name ("Drill plan {scale}") is that plan's, whatever else is put on the page
export function sheetScaleText(el, els) {
  const stamp = /^sheetname_(.+)$/.exec(String(el?.id))?.[1], own = stamp && (els || []).find((e) => e.id === `drillplan_${stamp}`);
  return own ? pageScaleText([own]) : pageScaleText(els);
}

// TASKS.csv #399 — a top-down, true-scale (orthographic) capture: every pixel is the same size on the ground
export function utmGridReady(el) {
  return !!(el.planView && el.trueScale && el.targetWorld && el.worldHeightAtTarget && el.h && el.w);
}
export function niceGridStep(span) {
  const raw = span / 5, mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
}

// TASKS.csv #1488 (review #1352, Layout) — a typed UTM grid spacing of 30 m at 1:25,000 drew lines 1.2 mm apart on paper and
// smeared every label into the frame's edge. The grid is drawn no closer than MIN_GRID_MM on paper: a tighter spacing is
// raised to the next round step (1, 2, 2.5, 5 x 10^n) that clears it, and the sidebar says so. mPerPx: metres per page px.
export const PAGE_PX_PER_MM = 96 / 25.4; // the Layout page is laid out at 96 px per inch
export const MIN_GRID_MM = 10;
export function legibleGridStep(step, mPerPx, minMm = MIN_GRID_MM) {
  if (!(step > 0) || !(mPerPx > 0)) return { step, bumped: false, mm: null };
  const mm = step / mPerPx / PAGE_PX_PER_MM;
  const min = minMm * PAGE_PX_PER_MM * mPerPx;
  if (step >= min * (1 - 1e-9)) return { step, bumped: false, mm };
  const mag = 10 ** Math.floor(Math.log10(min));
  return { step: [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= min * (1 - 1e-9)), bumped: true, mm };
}
// TASKS.csv #4764 — grid labels were rounded to whole metres ('-0, -0, 0, 0, 0' on a 0.2 m grid). The decimals come from the step,
// one rule for both axes, and a value that rounds to zero prints '0' (never '-0'). gridValues: the grid's line values k·step in
// [lo, hi] (a running sum of 0.2 drifts off the grid and can drop the last line).
export function gridDecimals(step) {
  for (let d = 0; d < 6; d++) { const s = Math.abs(step) * 10 ** d; if (Math.abs(s - Math.round(s)) < 1e-6 * Math.max(1, s)) return d; }
  return 6;
}
export function gridLabel(value, step, locale) {
  const d = gridDecimals(step), r = Math.round(value * 10 ** d) / 10 ** d;
  return (r === 0 ? 0 : r).toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function gridValues(lo, hi, step) {
  if (!(step > 0) || !Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  const out = [];
  for (let k = Math.ceil(lo / step - 1e-9), last = Math.floor(hi / step + 1e-9); k <= last; k++) out.push(k * step);
  return out;
}
// TASKS.csv #4763 — the grid line {p : nx u + ny v = c} (page px from the frame's centre, u right, v down) clipped to a W x H frame:
// its two end points, or null when it misses the frame or only touches a corner. A line through a corner meets two edges there, so
// the hits are deduplicated and the farthest pair kept (taking the first and last hit lost a whole diagonal line at 45°).
export function clipLineToFrame(nx, ny, c, W, H, tol = 1e-6) {
  const hits = [];
  const add = (u, v) => {
    if (!(Math.abs(u) <= W / 2 + tol && Math.abs(v) <= H / 2 + tol)) return;
    if (!hits.some(([a, b]) => Math.abs(a - u) <= tol && Math.abs(b - v) <= tol)) hits.push([u, v]);
  };
  if (Math.abs(ny) > 1e-9) { add(-W / 2, (c + nx * W / 2) / ny); add(W / 2, (c - nx * W / 2) / ny); }
  if (Math.abs(nx) > 1e-9) { add((c + ny * H / 2) / nx, -H / 2); add((c - ny * H / 2) / nx, H / 2); }
  let best = null, far = tol;
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    const d = Math.hypot(hits[j][0] - hits[i][0], hits[j][1] - hits[i][1]);
    if (d > far) { far = d; best = [hits[i], hits[j]]; }
  }
  return best;
}
// Labels that would print over one another: keep each only if its box clears every box kept before it (in order, so pass
// the ones that must stay first). boxes: [{ x, y, w, h }] (page px) -> a parallel array of booleans.
export function keepLabelsApart(boxes, pad = 2) {
  const kept = [];
  return boxes.map((b) => {
    const hit = kept.some((k) => b.x < k.x + k.w + pad && k.x < b.x + b.w + pad && b.y < k.y + k.h + pad && k.y < b.y + b.h + pad);
    if (!hit) kept.push(b);
    return !hit;
  });
}

// TASKS.csv #912 — page px of a viewport's image (from its centre: u right, v down) <-> world E / N, for a top-down,
// true-scale capture (the UtmGridOverlay maths: screen-up points at bearing -azimuth). overviewPolygon: the corners of
// `target`'s image in `overview`'s image px (from its top-left), or null when either is not such a capture.
export function vpToWorld(el, u, v) {
  const m = metresPerPagePx(el), b = (-(el.cameraAzimuthDeg || 0) * Math.PI) / 180, cb = Math.cos(b), sb = Math.sin(b);
  return [el.targetWorld.x + m * (u * cb - v * sb), el.targetWorld.y - m * (u * sb + v * cb)];
}
export function worldToVp(el, E, N) {
  const m = metresPerPagePx(el), b = (-(el.cameraAzimuthDeg || 0) * Math.PI) / 180, cb = Math.cos(b), sb = Math.sin(b);
  const a = (E - el.targetWorld.x) / m, c = -(N - el.targetWorld.y) / m;
  return [a * cb + c * sb, -a * sb + c * cb];
}
// TASKS.csv #1633 (review #1497, Lawyers) — the holes a top-down, true-scale frame shows. null when the frame is not such a capture
// (an oblique view has no ground extent to test).
// TASKS.csv #4765 — a hole counts when any part of its trace in plan crosses the frame (it tested only the collar, middle and end, so a
// long hole crossing the frame was dropped), a dip of 0 is horizontal (it was read as vertical), and `traces` (drillPlan's planTraces:
// hole_id -> [[x, y], ...], the project's desurvey method) is followed where a hole has one; other holes run straight from the collar.
function segmentMeetsBox([x0, y0], [x1, y1], hw, hh) { // Liang-Barsky: does the segment touch the box |x| <= hw, |y| <= hh?
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 + hw], [dx, hw - x0], [-dy, y0 + hh], [dy, hh - y0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}
function straightPlanPath(c) {
  const d = c.dip === "" || c.dip == null ? NaN : Number(c.dip), dip = ((Number.isFinite(d) ? Math.abs(d) : 90) * Math.PI) / 180;
  const az = ((Number(c.azimuth) || 0) * Math.PI) / 180, horiz = (Number(c.length) || 0) * Math.cos(dip);
  return [[c.x, c.y], [c.x + Math.sin(az) * horiz, c.y + Math.cos(az) * horiz]];
}
export function holesInFrame(el, collars, traces = null) {
  if (!utmGridReady(el)) return null;
  const { w, h } = capturedSize(el), out = new Set();
  for (const c of collars || []) {
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    const path = traces?.get?.(String(c.hole_id)) || straightPlanPath(c), pts = path.map(([E, N]) => worldToVp(el, E, N));
    if (pts.some((p, i) => segmentMeetsBox(pts[Math.max(0, i - 1)], p, w / 2, h / 2))) out.add(c.hole_id);
  }
  return out;
}
export function overviewPolygon(overview, target) {
  if (!target || !utmGridReady(overview) || !utmGridReady(target)) return null;
  const { w: tw, h: th } = capturedSize(target), { w: ow, h: oh } = capturedSize(overview);
  return [[-tw / 2, -th / 2], [tw / 2, -th / 2], [tw / 2, th / 2], [-tw / 2, th / 2]].map(([u, v]) => {
    const [E, N] = vpToWorld(target, u, v), [x, y] = worldToVp(overview, E, N);
    return [Math.round((x + ow / 2) * 10) / 10, Math.round((y + oh / 2) * 10) / 10];
  });
}

// TASKS.csv #910 — the nearest snap of any of `vals` to any of `lines` within thr: { delta, at } (at = the line, or null)
export function snapToGuides(vals, lines, thr) {
  let best = null;
  for (const v of vals) for (const l of lines) { const d = l - v; if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.delta))) best = { delta: d, at: l }; }
  return best || { delta: 0, at: null };
}

// TASKS.csv #1479 / #2303 — captureLongPx: lib/captureScale.js (re-exported above, #3961)

// TASKS.csv #1485 (review #1352, Silvertip) — a section snapshot is drawn so that its caption prints at `captionPt` when the image is
// `placedW` page px wide (theme PLACED_W; SectionWindow atPrintSize). Sized to another width on the page (a plot scale), its text
// prints at captionPt x width / placedW; a snapshot taken again with `textFactor` keeps that factor on the element.
// sectionTextPt(el) -> the caption's printed size at the element's width, or null
export function sectionTextPt(el, { captionPt = 7, placedW = 700 } = {}) {
  if (!el || !(el.w > 0)) return null;
  return +((captionPt * el.w * (el.textFactor || 1)) / placedW).toFixed(1);
}
// the factor a new snapshot needs: lib/sectionTextSize.js (#5710: with an upper limit, and the same answer when asked again)
export { sectionTextFactor, sectionTextRequest };

// TASKS.csv #3874 (#3716 (6)) — a section picture's first placement and its scale list. A snapshot arrived 176 mm wide on a 432 mm sheet, right of the title, at no round scale, and the
// scale list offered 1 : 2,500, which is larger than the page. -> the largest picture a round scale gives that fits the room: { n, w, h } (px), or null when no scale in the list fits
export function roundScaleSize({ worldWidthAtCaptureM, aspect }, scales, maxW, maxH) {
  if (!(worldWidthAtCaptureM > 0) || !(aspect > 0)) return null;
  for (const n of [...scales].sort((a, b) => a - b)) {
    const w = sectionWidthForScale({ worldWidthAtCaptureM }, n);
    if (w <= maxW && w / aspect <= maxH) return { n, w, h: w / aspect };
  }
  return null;
}
// TASKS.csv #5228 — the scales a section picture is fitted at when it arrives: finer than the picker's list, whose step from 1 : 2,500 to 1 : 5,000 left a first snapshot at half the room
export const FIT_SCALES = [500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 75000, 100000, 125000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000];
// a section picture whose caption would print too small to read: the text factor to draw it again at 7 pt, else null
export function readableTextFactor(el, minPt = 6) {
  const pt = isSectionImage(el) && el.sectionTabId && !el.keyDrawn && !el.barDrawn /* #5668: drawn for the printed width already */ ? sectionTextPt(el) : null;
  const factor = pt != null && pt < minPt ? sectionTextRequest(el) : null;
  return factor > (el.textFactor || 1) * 1.05 ? factor : null; // #5710: at the limit, asking again gains nothing
}
// drawn again with bigger text the figure spans more metres: its scale steps down when needed to stay in the room it was fitted to (el.autoFit), only while the user has not resized it
export function refitDrawnAgain(el, worldWidthAtCaptureM, aspect) {
  if (!el.autoFit || Math.abs(el.w - el.autoFit.w) > 0.5) return null;
  const from = Math.round(sectionScaleDenom(el) || 0), fit = roundScaleSize({ worldWidthAtCaptureM, aspect }, FIT_SCALES.filter((n) => n >= from), el.autoFit.maxW, el.autoFit.maxH);
  return fit ? { w: fit.w, h: fit.h, autoFit: { ...el.autoFit, w: fit.w } } : null;
}

// does the section picture at 1 : n fit the page (width and height, px)?
export const sectionFitsPage = (el, n, pageW, pageH) => { const aspect = el.aspect || (el.naturalW && el.naturalH ? el.naturalW / el.naturalH : 1), w = sectionWidthForScale(el, n); return w <= pageW && w / aspect <= pageH; };

