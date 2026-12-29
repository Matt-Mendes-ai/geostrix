// TASKS.csv #1792 / #1864 (review #1646, Kodiak) — Geochem > Plan map: surface samples at their X / Y, classed by the element's saved
// threshold (anomalyClasses, the same classes the 3D view draws), optionally over a level slice of a block model (chargeability at an
// elevation), with a scale bar, a north arrow and the legend drawn in. "Send to Layout" adds it as an image that carries its
// real-world width (a scale bar binds to it) and its legend rows; "Save PNG" writes it. Soils rarely carry an elevation, so this plan
// is where a soil anomaly is read against the IP. Map text is English, as every export is.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field } from "./toolParts.jsx";
import { useStore } from "../lib/store.jsx";
import { anomalyClasses } from "../lib/anomalyMap.js";
import { colorForVoxelValue, isGreyed, bandOf, UNMEASURED_GREY } from "../lib/layers.js";
import { stripeCanvas, stripeCss, stripeSwatch } from "../lib/stripes.js"; // TASKS.csv #5877
import { voxelCellSupported } from "../lib/viewer/geomath.js"; // TASKS.csv #5863
import { planExtent, fitTransform, modelLevels, defaultPlanLevel, modelSliceAt, niceScaleBar, modelFootprint, padBox, inBox, planClassOf, BDL_COLOUR } from "../lib/surfacePlan.js";
import { isBelowDetection } from "../lib/assayFlags.js"; // TASKS.csv #4229
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #2902 — a model slice can hold 10^5 cells: no spread
import { saveFile } from "../lib/desktop.js";
import { backdropProps, sel } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js";

const W = 1000, H = 750;
const bandsOf = (band, [lo, hi]) => Array.from({ length: 9 }, (_, i) => band(lo + (i / 8) * (hi - lo))); // #5877
const stripedKey = (band, range) => { const stripes = bandsOf(band, range).filter((_, i) => i % 3 === 0 || i === 8); return { stripes, svg: stripeSwatch(stripes) }; };
const fmtV = (v) => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : +v.toPrecision(3));

export default function SurfacePlanMap({ onClose }) {
  const { surfaceSamples = [], surfaceElements = [], geochemThresholds = [], mapLayers = [], voxelModels = [], addLayoutImage, goToModule } = useStore();
  const units = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  const saved = new Set(geochemThresholds.filter((t) => t.source !== "drill").map((t) => t.symbol)); // #2196
  const elements = useMemo(() => [...surfaceElements].sort((a, b) => (saved.has(b.symbol) ? 1 : 0) - (saved.has(a.symbol) ? 1 : 0)), [surfaceElements, geochemThresholds]);
  const media = useMemo(() => [...new Set(surfaceSamples.map((s) => s.medium).filter(Boolean))], [surfaceSamples]);
  const [symbol, setSymbol] = useState(() => elements[0]?.symbol || "");
  const [medium, setMedium] = useState(() => (media.includes("soil") ? "soil" : ""));
  // TASKS.csv #3753 (Scottie Gold) — the plan of surface samples opens on the samples: a block model goes under them only when it is one the 3D View shows (an IP slice hidden there
  // opened this map framed on 10 of 266 samples); the Under it list still offers every model
  const [modelId, setModelId] = useState(() => voxelModels.find((m) => m.visible !== false)?.id || "");
  const model = voxelModels.find((m) => m.id === modelId) || null;
  const levels = useMemo(() => (model ? modelLevels(model) : []), [model]);
  const [level, setLevel] = useState(null);
  useEffect(() => { setLevel(model ? defaultPlanLevel(model) : null); }, [model]);
  const [opacity, setOpacity] = useState(0.7);
  const footprint = useMemo(() => (model ? modelFootprint(model) : null), [model]);
  const [frame, setFrame] = useState("model"); // "model": the block model's footprint (when one is chosen); "samples": all of them
  const [msg, setMsg] = useState(null);
  const canvasRef = useRef(null), boxRef = useRef(null);
  const [box, setBox] = useState(null); // the room the map has on screen
  useEffect(() => {
    const el = boxRef.current; if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { const w = Math.floor(el.clientWidth), h = Math.floor(el.clientHeight); setBox((o) => (o?.w === w && o?.h === h ? o : { w, h })); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const a = useMemo(() => (symbol ? anomalyClasses(surfaceSamples, { mode: "element", symbol, scheme: "threshold" }, { units, mapLayers, thresholds: geochemThresholds }) : null), [surfaceSamples, symbol, units, mapLayers, geochemThresholds]);
  const ofMedium = useMemo(() => surfaceSamples.map((s, i) => ({ s, i })).filter(({ s }) => Number.isFinite(s.x) && Number.isFinite(s.y) && (!medium || s.medium === medium)), [surfaceSamples, medium]);
  const extent = useMemo(() => (frame === "model" && footprint ? padBox(footprint, 0.08) : planExtent(ofMedium.map(({ s }) => s))), [frame, footprint, ofMedium]);
  const shown = useMemo(() => (extent ? ofMedium.filter(({ s }) => inBox(extent, s.x, s.y)) : []), [ofMedium, extent]);
  const slice = useMemo(() => (model && level != null ? modelSliceAt(model, level).filter((c) => voxelCellSupported(model, c)) : []), [model, level]); // hidden blocks left out: #5863
  const seen = useMemo(() => slice.filter((c) => !isGreyed(model, c)), [slice, model]), grey = seen.length < slice.length, band = useMemo(() => (model ? bandOf(model) : null), [model]);
  const unit = units[symbol] || "ppm";
  const title = `${symbol} (${gradeUnitLabel(symbol, unit)}) in ${medium || "all surface samples"}${model && level != null ? ` over ${model.name}${model.property ? ` (${model.property})` : ""} at ${fmtV(level)} m` : ""}`;

  // TASKS.csv #4229 — a result below detection is its own class (the detection floor is not a mid-range value)
  const pc = useMemo(() => planClassOf(a, surfaceSamples, symbol, isBelowDetection), [a, surfaceSamples, symbol]);
  // the counts per class of the samples drawn, for the legend
  const counts = useMemo(() => {
    const c = new Map();
    for (const { i } of shown) { const k = pc.classOf ? pc.classOf[i] : -1; c.set(k, (c.get(k) || 0) + 1); }
    return c;
  }, [shown, pc]);

  // TASKS.csv #5779 — drawn twice: the picture that is saved or sent to Layout (its title and key inside, as ever) and the map on screen, at the size there is, its key beside it.
  // Returns the metres in a pixel.
  const drawPlan = (ctx, W, H, picture) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
    if (!extent) return null; // the line in the map's place says so, in the interface's language (#5785)
    const T = fitTransform(extent, W, H);
    // the block-model slice under the samples
    if (slice.length) {
      ctx.globalAlpha = opacity;
      const striped = [];
      for (const c of slice) {
        const [x0, y0] = T.toPx(c.x - c.dx / 2, c.y + c.dy / 2), [x1, y1] = T.toPx(c.x + c.dx / 2, c.y - c.dy / 2);
        const out = band && isGreyed(model, c), box = [x0, y0, Math.max(1, x1 - x0 + 0.5), Math.max(1, y1 - y0 + 0.5)];
        ctx.fillStyle = out ? band(c.value) : colorForVoxelValue(model, c.value, c);
        ctx.fillRect(...box);
        if (out) striped.push(box);
      }
      stripeCanvas(ctx, striped); // #5877
      ctx.globalAlpha = 1;
    }
    // samples: background first, anomalous on top
    const rank = (i) => (pc.classOf ? (pc.classOf[i] === pc.bdlK ? -0.5 : pc.classOf[i]) : 0); // below detection under the real classes
    const order = [...shown].sort((p, q) => rank(p.i) - rank(q.i));
    for (const { s, i } of order) {
      const k = pc.classOf ? pc.classOf[i] : -1, top = a ? a.classes.length - 1 : 0, bdl = k === pc.bdlK;
      const r = k < 0 ? 2.2 : bdl ? 2.6 : k >= top ? 5.5 : k >= top - 1 ? 4 : 3;
      const [px, py] = T.toPx(s.x, s.y);
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = k < 0 ? a?.noDataColor || "#e6e6e6" : bdl ? BDL_COLOUR : a.classes[k].color; ctx.fill();
      ctx.lineWidth = 0.6; ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.stroke();
    }
    if (picture) { // title
      ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(0, 0, W, 30);
      ctx.fillStyle = "#222"; ctx.font = "bold 15px sans-serif"; ctx.fillText(title, 12, 20);
    }
    // north arrow
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.moveTo(W - 34, 48); ctx.lineTo(W - 44, 76); ctx.lineTo(W - 34, 70); ctx.lineTo(W - 24, 76); ctx.closePath(); ctx.fill();
    ctx.font = "bold 13px sans-serif"; ctx.fillText("N", W - 39, 44);
    // scale bar
    const sb = niceScaleBar(T.mPerPx, 180);
    const sx = W - 30 - sb.px, sy = H - 28;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(sx - 8, sy - 22, sb.px + 16, 34);
    ctx.fillStyle = "#222"; ctx.fillRect(sx, sy, sb.px, 5); ctx.fillStyle = "#fff"; ctx.fillRect(sx + sb.px / 2, sy + 1, sb.px / 2 - 1, 3);
    ctx.fillStyle = "#222"; ctx.font = "12px sans-serif"; ctx.fillText("0", sx - 3, sy - 6); ctx.fillText(sb.label, sx + sb.px - ctx.measureText(sb.label).width / 2, sy - 6);
    if (!picture) return T.mPerPx;
    // legend
    const rows = [];
    if (a) a.classes.forEach((c, k) => rows.push([`${pc.labels[k]} (${(counts.get(k) || 0).toLocaleString("en-US")})`, c.color]));
    if (counts.get(pc.bdlK)) rows.push([`below detection (${counts.get(pc.bdlK).toLocaleString("en-US")})`, BDL_COLOUR]);
    if (counts.get(-1)) rows.push([`no value (${counts.get(-1).toLocaleString("en-US")})`, a?.noDataColor || "#e6e6e6"]);
    if (seen.length) { const vs = seen.map((c) => c.value); const lo = arrMin(vs), hi = arrMax(vs); rows.push([`${model.name} ${fmtV(lo)}`, colorForVoxelValue(model, lo)], [`${model.name} ${fmtV(hi)}`, colorForVoxelValue(model, hi)]); }
    if (grey) rows.push([`${model.name} extrapolated`, UNMEASURED_GREY]); // English, as this picture's other rows
    ctx.font = "12px sans-serif";
    if (!rows.length) return T.mPerPx;
    const lw = Math.min(W - 40, 44 + Math.max(...rows.map(([t]) => ctx.measureText(t).width))), lh = 18 * rows.length + 14;
    ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(10, H - lh - 10, lw, lh); ctx.strokeStyle = "#999"; ctx.strokeRect(10, H - lh - 10, lw, lh);
    rows.forEach(([t, col], k) => { const y = H - lh + 4 + 18 * k; ctx.fillStyle = col; ctx.fillRect(20, y, 12, 12); if (band && col === UNMEASURED_GREY) { ctx.fillStyle = band(arrMax(slice.map((c) => c.value))); ctx.fillRect(20, y, 12, 12); stripeCanvas(ctx, [[20, y, 12, 12]]); } ctx.strokeStyle = "#555"; ctx.strokeRect(20, y, 12, 12); ctx.fillStyle = "#222"; ctx.fillText(t, 40, y + 10); });
    return T.mPerPx;
  };
  useEffect(() => {
    const cv = canvasRef.current; if (!cv || !box?.w || !box?.h) return;
    const k = window.devicePixelRatio || 1;
    cv.width = Math.round(box.w * k); cv.height = Math.round(box.h * k);
    const ctx = cv.getContext("2d"); ctx.scale(k, k);
    drawPlan(ctx, box.w, box.h, false);
  }, [box, shown, extent, a, slice, opacity, model, pc]);
  const picture = () => { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; return { cv, mPerPx: drawPlan(cv.getContext("2d"), W, H, true) }; };

  const legendItems = () => {
    const g = `${symbol} in ${medium || "surface samples"}`, out = [];
    if (a) a.classes.forEach((c, k) => out.push([`${g}: ${pc.labels[k]}`, c.color]));
    if (counts.get(pc.bdlK)) out.push([`${g}: below detection`, BDL_COLOUR]);
    if (seen.length) { const vs = seen.map((c) => c.value); const lo = arrMin(vs), hi = arrMax(vs); out.push([`${model.name} at ${fmtV(level)} m: ${fmtV(lo)}`, colorForVoxelValue(model, lo)], [`${model.name} at ${fmtV(level)} m: ${fmtV(hi)}`, colorForVoxelValue(model, hi)]); }
    if (grey) out.push([`${model.name} at ${fmtV(level)} m: extrapolated`, UNMEASURED_GREY, ...(band ? [stripedKey(band, range)] : [])]);
    return out;
  };
  const sendToLayout = () => {
    const { cv, mPerPx } = picture();
    addLayoutImage({ label: title, src: cv.toDataURL("image/png"), naturalW: W, naturalH: H, worldWidthAtCaptureM: W * (mPerPx || 0) || null, planMap: true, legendItems: legendItems() });
    goToModule("layout");
    onClose();
  };
  const savePng = () => {
    picture().cv.toBlob(async (b) => { if (!b) return; const res = await saveFile({ suggestedName: `plan_${symbol}_${medium || "samples"}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: new Uint8Array(await b.arrayBuffer()) }); if (res && !res.ok && res.error) setMsg(res.error); }, "image/png");
  };

  // the key beside the map: the strongest class first, in the interface's language
  const keyRows = a ? a.classes.map((c, k) => [tr(pc.labels[k]), c.color, counts.get(k) || 0]).reverse() : [];
  if (counts.get(pc.bdlK)) keyRows.push([tr("Below detection"), BDL_COLOUR, counts.get(pc.bdlK)]);
  if (counts.get(-1)) keyRows.push([tr("no value"), a?.noDataColor || "#e6e6e6", counts.get(-1)]);
  const range = useMemo(() => { const vs = slice.map((c) => c.value); return vs.length ? [arrMin(vs), arrMax(vs)] : null; }, [slice]);
  const ramp = range && Array.from({ length: 9 }, (_, i) => colorForVoxelValue(model, range[0] + (i / 8) * (range[1] - range[0]))).join(", ");
  const outside = ofMedium.length - shown.length;
  const screen = () => (
    <div data-plan-map="" style={{ flex: "1 1 100%", minWidth: 0, height: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <Field label={tr("Element")}><select style={sel} value={symbol} onChange={(e) => setSymbol(e.target.value)}>{elements.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol} ({gradeUnitLabel(e.symbol, e.unit)}){saved.has(e.symbol) ? ` — ${tr("threshold saved")}` : ""}</option>)}</select></Field>
        <Field label={tr("Medium")}><select style={{ ...sel, minWidth: 120 }} value={medium} onChange={(e) => setMedium(e.target.value)}><option value="">{tr("All")}</option>{media.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
        <Field label={tr("Under it")}><select style={{ ...sel, maxWidth: 230 }} value={modelId} onChange={(e) => setModelId(e.target.value)}><option value="">{tr("No block model")}</option>{voxelModels.map((m) => <option key={m.id} value={m.id}>{m.name}{m.property ? ` (${m.property})` : ""}</option>)}</select></Field>
        {model && levels.length > 0 && <Field label={tr("Elevation")}><select dir="ltr" style={sel} value={level ?? ""} onChange={(e) => setLevel(Number(e.target.value))}>{levels.map((z) => <option key={z} value={z}>{fmtV(z)} m</option>)}</select></Field>}
        {model && footprint && <Field label={tr("Frame")}><select style={sel} value={frame} onChange={(e) => setFrame(e.target.value)}><option value="model">{tr("The block model")}</option><option value="samples">{tr("All the samples")}</option></select></Field>}
        {model && <Field label={tr("Opacity")}><input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} style={{ width: 104, height: 30, margin: 0 }} /></Field>}
      </div>
      {a?.notes?.length > 0 && <div style={{ ...small, color: "var(--color-warn-text)" }}>{a.notes.map((n) => tr(n.text, n.params)).join(" ")}</div>}
      {model && level != null && !slice.length && <div style={small}>{tr("No cell of the model has a value at this elevation.")}</div>}
      <div style={{ flex: "1 1 0", minHeight: 200, display: "flex", gap: 14 }}>
        <div ref={boxRef} dir="ltr" style={{ flex: "1 1 0", minWidth: 0, position: "relative", border: "1px solid var(--color-border)", borderRadius: 6, overflow: "hidden", background: "#fff" }}>
          {extent ? <canvas ref={canvasRef} role="img" aria-label={title} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /> : <div dir="auto" style={{ ...small, padding: 12 }}>{tr("No surface samples with coordinates.")}</div>}
        </div>
        <div data-plan-key="" style={{ flex: "0 0 222px", minWidth: 0, overflowY: "auto", fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>
          <div style={{ margin: "4px 0 10px" }}><span className="ge-stat">{tr("Samples")} <b>{shown.length.toLocaleString()}</b></span></div>
          {outside > 0 && <div style={{ ...small, marginBottom: 8 }}>{tr("{n} of {m} sample(s) in the frame", { n: shown.length.toLocaleString(), m: ofMedium.length.toLocaleString() }) + (frame === "model" ? " " + tr("{k} more are outside it: set Frame to All the samples.", { k: outside.toLocaleString() }) : "") /* #3753 */}</div>}
          {keyRows.length > 0 && <div style={small}>{symbol} ({gradeUnitLabel(symbol, unit)})</div>}
          {keyRows.map(([l, c, n], i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 7, padding: "2px 0" }}><i style={{ flex: "none", width: 11, height: 11, borderRadius: 6, border: "1px solid rgba(0,0,0,0.45)", background: c }} /><span style={{ flex: 1, minWidth: 0 }}>{l}</span><b>{n.toLocaleString()}</b></div>)}
          {range && <><div style={{ ...small, marginTop: 14, marginBottom: 4 }}>{model.name}{model.property ? ` (${model.property})` : ""}</div><div dir="ltr" style={{ height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${ramp})` }} /><div dir="ltr" style={{ display: "flex", justifyContent: "space-between" }}><span>{fmtV(range[0])}</span><span>{fmtV(range[1])}</span></div>{grey && band && <><div dir="ltr" data-striped-bar="" style={{ height: 10, borderRadius: 3, marginTop: 6, background: stripeCss(bandsOf(band, range)) }} /><div>{tr("Extrapolated")}</div></>}</>}
        </div>
      </div>
    </div>
  );
  const steps = [{ key: "map", label: tr("Map"), render: screen, secondary: { label: tr("Save PNG"), onClick: savePng, disabled: !extent }, primary: { label: tr("Send to Layout"), onClick: sendToLayout, disabled: !shown.length } }];
  return <StepDialog title={tr("Plan map of surface samples")} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} error={msg} width="min(1200px, 95vw)" panelStyle={{ height: "90vh" }} overlayProps={backdropProps(onClose)} help={<DialogHelpCard lines={[tr("The saved picture and the one in Layout include title and key.")]} />} />;
}

const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
