import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field, Figures } from "./toolParts.jsx";
import { toExportCsv, crsCell } from "../lib/tabular.js"; // TASKS.csv #444; crsCell: #1053
import { voronoiRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1053 — the project CRS for the CSV
import { saveFile } from "../lib/desktop.js";
import { surveyKey } from "../lib/geophysSurveys.js"; // TASKS.csv #1588 — one survey at a time, its units
import { ASK_FROM, mapTransform, rampColor } from "../lib/voronoiDecluster.js"; // TASKS.csv #3310
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786; fmtNum: #3817
import { isMetricProjectedEpsg } from "../lib/reproject.js"; // TASKS.csv #2247
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

// TASKS.csv #51 — Voronoi tessellation + polygonal declustering panel. Opened from GeophysicsModule
// over whatever geophys_pts point cloud is currently loaded (needs x/y/value, which is exactly that
// layer's shape already — see normGeophysRow there). Kept as its own modal component (same pattern as
// IsoconTool/CorrelationMatrix) rather than inlined in GeophysicsModule, which was already a long file
// before this.
// TASKS.csv #3310 (review #3195, Galore Creek) — on an IP cloud of 245,066 points the click froze the window 16.6 s (heap 1.5 GB) and the
// Survey change to the resistivity cloud 43 s (2.4 GB), with no word and no way to stop it. The cloud's shape, the tessellation, the
// statistics and the map are computed in lib/voronoi.worker.js (lib/voronoiDecluster.js: one pass over flat arrays, the map drawn on a
// canvas, not one SVG polygon and circle per point); a survey above ASK_FROM points, or one cloudShape calls 3D, shows its count and a
// Run button first, a 3D cloud with an elevation range to tessellate one level; a run shows its progress and can be cancelled.
const PAD = 16, SIDE = 290; // SIDE: the figures and the colour bar beside the map
// TASKS.csv #5779 — the map takes the height the window leaves it (the shape it always had, 560 x 460), read as the window opens
const mapRoom = (taken) => { const bump = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-bump")) || 0 /* the text size */, h = Math.round(Math.max(260, Math.min(640, window.innerHeight * 0.92 - 250 - bump * 9 - taken, (window.innerWidth * 0.96 - SIDE - 74) / 1.217))); return { w: Math.round(h * 1.217), h }; };

// TASKS.csv #1588 (review #1497, Lawyers) — surveys: [{ key, count, units, method }] of the loaded point surveys. Two mag surveys
// and a VLF survey used to become one tessellation with a 'declustered mean 55,226.635' and no unit: the panel takes ONE
// survey (a Survey select when there are several, as Grid to raster does), says its units, and colours on a 2-98 % stretch.
export default function SpatialAnalysis({ points, surveys = [], onClose }) {
  const { project } = useStore();
  const [hoverIdx, setHoverIdx] = useState(null);
  const [survey, setSurvey] = useState("");
  const key = surveys.some((s) => s.key === survey) ? survey : surveys[0]?.key || null;
  const meta = surveys.find((s) => s.key === key) || null;
  const units = meta?.units || "";
  const own = useMemo(() => (key != null && surveys.length ? points.filter((p) => surveyKey(p) === key) : points), [points, surveys, key]);

  const valid = useMemo(
    () => own.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.value)),
    [own]
  );

  // #3310 — the worker: one per open dialog (Cancel ends it; the next run starts another); messages routed by type
  const workerRef = useRef(null), handlers = useRef({}), seqRef = useRef(0);
  const worker = () => {
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL("../lib/voronoi.worker.js", import.meta.url), { type: "module" });
      workerRef.current.onmessage = (e) => handlers.current[e.data?.type]?.(e.data);
      workerRef.current.onerror = (e) => { e?.preventDefault?.(); handlers.current.failed?.({ error: tr("The background task could not start.") }); };
    }
    return workerRef.current;
  };
  useEffect(() => () => workerRef.current?.terminate(), []);

  // the cloud's shape (#1783), read in the worker: a 3D cloud is asked about before it is tessellated
  const [shapeOf, setShapeOf] = useState(null); // { of: valid, shape }
  const shape = shapeOf?.of === valid ? shapeOf.shape : null, shapeReady = shapeOf?.of === valid || valid.length < 20;
  const { w: SVG_W, h: SVG_H } = useMemo(() => mapRoom(shape?.is3D ? 48 : 0), [shape?.is3D]); // a 3D cloud's note stands over the map; its shape is known before anything is drawn
  useEffect(() => {
    if (valid.length < 20) return undefined;
    const id = ++seqRef.current;
    handlers.current.shape = (d) => { if (d.id === id) setShapeOf({ of: valid, shape: d.shape }); };
    const xs = Float64Array.from(valid, (p) => p.x), ys = Float64Array.from(valid, (p) => p.y), zs = Float64Array.from(valid, (p) => (Number.isFinite(p.z) ? p.z : NaN));
    worker().postMessage({ type: "prepare", id, xs, ys, zs }, [xs.buffer, ys.buffer, zs.buffer]);
    return undefined;
  }, [valid]);

  // a 3D cloud: an elevation range, to tessellate one level (the gridder's slice, #1783)
  const [zFrom, setZFrom] = useState(""), [zTo, setZTo] = useState("");
  const lo = shape?.is3D && zFrom !== "" && Number.isFinite(Number(zFrom)) ? Number(zFrom) : -Infinity;
  const hi = shape?.is3D && zTo !== "" && Number.isFinite(Number(zTo)) ? Number(zTo) : Infinity;
  const sliced = useMemo(() => (lo === -Infinity && hi === Infinity ? valid : valid.filter((p) => Number.isFinite(p.z) && p.z >= lo && p.z <= hi)), [valid, lo, hi]);
  const askFirst = sliced.length > ASK_FROM || !!shape?.is3D;

  const [result, setResult] = useState(null); // { of: sliced, stats, bounds, stretch, areas, bitmap }
  const [progress, setProgress] = useState(null); // { of, done, total, phase }
  const [error, setError] = useState(null);
  const shown = result?.of === sliced ? result : null, running = progress?.of === sliced;
  const run = () => {
    const list = sliced, id = ++seqRef.current;
    setError(null); setHeld(false); setHoverIdx(null); setProgress({ of: list, done: 0, total: list.length, phase: "triangulate" });
    handlers.current.progress = (d) => { if (d.id === id) setProgress({ of: list, done: d.done, total: d.total, phase: d.phase }); };
    handlers.current.done = (d) => { if (d.id !== id) return; setResult({ of: list, stats: d.stats, bounds: d.bounds, stretch: d.stretch, areas: d.areas, vs: d.vs, bitmap: d.bitmap }); setProgress(null); };
    handlers.current.failed = (d) => { if (d.id != null && d.id !== id) return; setError(d.error); setProgress(null); };
    const xs = Float64Array.from(list, (p) => p.x), ys = Float64Array.from(list, (p) => p.y), vs = Float64Array.from(list, (p) => p.value);
    const scale = Math.min(2, window.devicePixelRatio || 1);
    worker().postMessage({ type: "run", id, xs, ys, vs, map: { w: SVG_W, h: SVG_H, pad: PAD, scale } }, [xs.buffer, ys.buffer, vs.buffer]);
  };
  const [held, setHeld] = useState(false); // cancelled: nothing runs again until Run
  const cancel = () => { workerRef.current?.terminate(); workerRef.current = null; setProgress(null); setHeld(true); };
  // a small surface survey runs on open, as before
  useEffect(() => { if (shapeReady && !askFirst && sliced.length >= 3 && !shown && !running && !error && !held) run(); }, [shapeReady, askFirst, sliced]);

  const stats = shown?.stats || null;
  const fmt = (v) => (v == null ? "" : `${v.toLocaleString(undefined, { maximumFractionDigits: 3 })}${units ? ` ${units}` : ""}`); // #1588 — the survey's units on every number

  // the map: the worker's picture; the hover asks the worker which cell is under the pointer
  const canvasRef = useRef(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !shown?.bitmap) return;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(shown.bitmap, 0, 0, c.width, c.height);
  }, [shown]);
  const tf = shown ? mapTransform(shown.bounds, SVG_W, SVG_H, PAD) : null;
  const pending = useRef(false);
  const onMove = (e) => {
    if (!tf || !workerRef.current || pending.current) return;
    const r = e.currentTarget.getBoundingClientRect(), [x, y] = tf.toWorld(e.clientX - r.left, e.clientY - r.top), seq = ++seqRef.current;
    pending.current = true;
    handlers.current.found = (d) => { pending.current = false; if (d.seq === seq) setHoverIdx(d.index >= 0 && shown.areas[d.index] > 0 ? d.index : null); };
    workerRef.current.postMessage({ type: "find", seq, x, y });
  };
  const valueOf = (p, i) => (shown.vs ? { ...p, value: shown.vs[i] } : p); // TASKS.csv #5550 — the mean at its plan position
  const hp = shown && hoverIdx != null ? valueOf(shown.of[hoverIdx], hoverIdx) : null;

  const exportCSV = () => {
    if (!shown) return;
    const cells = [];
    shown.of.forEach((p0, i) => { const p = valueOf(p0, i), a = shown.areas[i]; if (a > 0 && Number.isFinite(p.value)) cells.push({ point: p, area: a, weight: a / shown.stats.totalArea }); }); // #3310 — the cells with a value and an area, as before
    const rows = voronoiRows(cells, { crs: crsCell(project) /* #1053 — the CRS of x / y, as a column (#1064) */ }); // #1083 — rows in lib, tested
    // TASKS.csv #444 — through the normal Save dialog (was a blob download that bypassed it).
    saveFile({ suggestedName: "voronoi_decluster.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(rows) });
  };

  const phaseText = (p) => (p.phase === "triangulate" ? tr("Triangulating {n} points…", { n: p.total.toLocaleString() }) : p.phase === "draw" ? tr("Drawing the map…") : tr("Measuring the cells: {done} of {total}", { done: p.done.toLocaleString(), total: p.total.toLocaleString() }));
  // TASKS.csv #5779 — an area in km² from a million m² up; a CRS that is not in metres has no unit to give (#2247)
  const metric = isMetricProjectedEpsg(project?.epsg);
  const areaText = (a) => (metric && a >= 1e4 ? tr("{a} km²", { a: fmtNum(Number((a / 1e6).toPrecision(a >= 1e9 ? 4 : 2))) }) : fmtNum(a, { maximumFractionDigits: a < 100 ? 1 : 0 }) + (metric ? " m²" : ""));
  const weightText = (i) => { const w = (shown.areas[i] / stats.totalArea) * 100; return w >= 0.01 ? w.toFixed(2) : w.toPrecision(2); }; // #3310 — this cell's own weight; 0.0012 %, not 0.00 %, among 270,000
  const num = (v) => <bdi dir="ltr">{v == null ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: 3 })}</bdi>, ltr = (s) => `\u2066${s}\u2069`; // a minus sign keeps its side in Arabic
  const inp = { width: 100, padding: "4px 6px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, color: "var(--color-text)", fontSize: "var(--font-size-base)", minHeight: 30, boxSizing: "border-box" };
  const line = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }, amber = { ...line, color: "var(--color-warn-text)" }, chip = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", whiteSpace: "nowrap" };
  const levels = { lo: Math.round(shape?.zMin || 0).toLocaleString(), hi: Math.round(shape?.zMax || 0).toLocaleString() };

  // what stands in the map's place until there is a map
  const waiting = valid.length < 3 ? <div style={line}>{tr("Need at least 3 points with valid x, y and value: currently {valid}.", { valid: valid.length })}</div> : (
    <div style={{ ...line, fontSize: "var(--font-size-base)", display: "flex", flexDirection: "column", gap: 10, alignItems: "center", textAlign: "center", maxWidth: 420 }}>
      {!shapeReady && <div>{tr("Reading the survey ({n} points)…", { n: valid.length.toLocaleString() })}</div>}
      {shapeReady && askFirst && !running && <div>{tr("{n} points to tessellate: it runs in the background and can take a while on a large survey.", { n: sliced.length.toLocaleString() })}</div>}
      {shapeReady && !running && (askFirst || error || held) && <button type="button" onClick={run} disabled={sliced.length < 3} className="gs-btn" style={{ minWidth: 120 }}>{tr("Run")}</button>}
      {running && (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
          <progress value={progress.phase === "cells" ? progress.done : undefined} max={progress.total || 1} style={{ width: 220 }} />
          <span>{phaseText(progress)}</span>
          <button type="button" onClick={cancel} className="gs-btn" style={{ minWidth: 120 }}>{tr("Cancel")}</button>
        </div>
      )}
      {error && <div role="alert" style={{ color: "var(--color-danger-fg)" }}>{tr("The tessellation failed: {error}", { error })}</div>}
    </div>
  );

  const help = <DialogHelpCard page="point-survey" lines={[tr("Each point's Voronoi cell area is its declustering weight (polygonal method): clustered points get low weight, isolated ones high, correcting a naive mean's bias toward over-sampled areas."), tr("Surveys are never mixed: each has its own units and spacing.")]} />;
  const body = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", minWidth: 0 }}>
      <div style={{ display: "flex", gap: "8px 12px", flexWrap: "wrap", alignItems: "flex-end" }}>
        {surveys.length > 0 && <Field label={tr("Survey")}>
          <select value={key || ""} onChange={(e) => { setSurvey(e.target.value); setHoverIdx(null); setZFrom(""); setZTo(""); }} aria-label={tr("Survey to analyse")} style={{ ...inp, width: 340, maxWidth: "100%" }}>
            {surveys.map((s) => <option key={s.key} value={s.key}>{s.key} ({s.count.toLocaleString()}{s.units ? `, ${s.units}` : ""})</option>)}
          </select></Field>}
        {shape?.is3D && <Field label={tr("Elevation from (m)")}><NumberInput allowEmpty value={zFrom === "" || zFrom == null ? null : zFrom} placeholder={levels.lo} onChange={(n) => setZFrom(n == null ? "" : String(n))} disabled={running} style={inp} /></Field>}
        {shape?.is3D && <Field label={tr("to (m)")}><NumberInput allowEmpty value={zTo === "" || zTo == null ? null : zTo} placeholder={levels.hi} onChange={(n) => setZTo(n == null ? "" : String(n))} disabled={running} style={inp} /></Field>}
      </div>
      {shape?.is3D && <div role="note" style={amber}>{shown ? tr("A 3D point cloud ({lo} to {hi} m elevation): cells and means use its plan projection, as if on one surface. Points at the same plan position are averaged.", levels) : tr("A 3D point cloud ({lo} to {hi} m elevation): a plan tessellation treats every point as lying on one surface. Give an elevation range for one level, or run the whole cloud.", levels)}</div>}{/* #1783 */}
      {(shown || shape?.is3D) && (
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          {shape?.is3D && <span className="ge-stat" style={chip}>{tr("{n} of {all} points in the range", { n: sliced.length.toLocaleString(), all: valid.length.toLocaleString() })}</span>}{/* #3310 */}
          {shown && <span className="ge-stat" style={chip}>{tr("Points")} <b>{fmtNum(stats.n) /* #3817 (#3815 (2)) — with its separators */}</b></span>}
          {shown && stats.shared > 0 && <span className="ge-stat" style={chip} title={tr("Averaged (same plan position)")}>{tr("Averaged at one place")} <b>{fmtNum(stats.shared)}</b></span>}{/* #1783 — said, not silent; averaged: #5550 */}
          {shown && <span className="ge-stat" style={chip} title={tr("Total tessellated area")}>{tr("Area")} <b>{areaText(stats.totalArea)}</b></span>}
        </div>
      )}
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <div>
          {!shown ? <div data-map-place="" style={{ width: SVG_W, height: SVG_H, maxWidth: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtle)" }}>{waiting}</div> : (
            <div style={{ position: "relative", width: SVG_W, height: SVG_H }}>
              <canvas ref={canvasRef} width={Math.round(SVG_W * Math.min(2, window.devicePixelRatio || 1))} height={Math.round(SVG_H * Math.min(2, window.devicePixelRatio || 1))} onMouseMove={onMove} onMouseLeave={() => setHoverIdx(null)}
                aria-label={tr("Voronoi cells coloured by value")} style={{ width: SVG_W, height: SVG_H, background: "var(--color-bg)", borderRadius: 6, border: "1px solid var(--color-border)", display: "block" }} />
              {hp && (() => { const [x, y] = tf.toPx(hp.x, hp.y); return <svg width={SVG_W} height={SVG_H} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}><circle cx={x} cy={y} r={3.5} fill="#ffffff" stroke="#1a2028" strokeWidth={1} /></svg>; })()}
            </div>
          )}
          <div data-cell-line="" style={{ ...line, marginTop: 6, minHeight: "1.45em" }}>{hp && [hp.label ? tr("Point {name}", { name: hp.label }) : null, ltr(fmt(hp.value) /* #1588 */ || hp.value.toLocaleString()), tr("cell {area}", { area: areaText(shown.areas[hoverIdx]) }), tr("weight {w} %", { w: weightText(hoverIdx) })].filter(Boolean).join(" · ")}</div>
        </div>
        {shown && (
          <div style={{ flex: `0 1 ${SIDE}px`, display: "flex", flexDirection: "column", gap: 14 }}>
            <div><Figures tiles={[[tr("Naive mean"), num(stats.naiveMean), units], [tr("Declustered mean"), num(stats.declusteredMean), units, "main"], stats.declusteredStd !== null && [tr("Declustered std dev"), num(stats.declusteredStd), units], stats.declusteredMean != null && stats.naiveMean != null && [tr("Difference"), num(stats.declusteredMean - stats.naiveMean), units, null, tr("Declustered mean less naive mean")]]} /></div>
            {shown.stretch && <div data-colour-bar="" style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }} title={tr("The colours run from the 2 % to the 98 % value; what lies past an end takes its colour.")}>{units || tr("Value")}
              <div dir="ltr" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}><span>≤ {fmt3(shown.stretch.min)}</span><span style={{ flex: 1, height: 12, borderRadius: 3, opacity: 0.85 /* the map's own (drawDecluster) */, background: `linear-gradient(90deg, ${rampColor(0)}, ${rampColor(0.5)}, ${rampColor(1)})` }} /><span>≥ {fmt3(shown.stretch.max)}</span></div>
            </div>}
          </div>
        )}
      </div>
    </div>
  );
  const steps = [{ key: "map", label: tr("Spatial analysis"), primary: { label: <><Download size={14} /> {tr("Export cells (CSV)")}</>, onClick: exportCSV, disabled: !shown }, render: body }];
  return <StepDialog title={tr("Spatial analysis")} width={`min(${SVG_W + SIDE + 74}px, 96vw)`} onClose={onClose} steps={steps} at={0} onAt={() => {}} help={help} cancelLabel={tr("Close")} inlineHint />;
}

const fmt3 = (v) => fmtNum(Number(v.toPrecision(3)), { maximumFractionDigits: 10 }); // the bar's ends
