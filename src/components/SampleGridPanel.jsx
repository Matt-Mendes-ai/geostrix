// TASKS.csv #1622 — Geochem > Surface samples > Grid to raster: one element of one medium as an IDW raster (lib/sampleGrid.js),
// log10 by default for ppm / ppb, blanked away from the samples, coloured with the log stretch so the legend reads in the unit.
import React, { useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import { useStore } from "../lib/store.jsx";
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the grid lands only in the project it was made for
import { t as tr } from "../lib/i18n.js";
import { gridSamples, logByDefault, samplePoints, suggestSampleGrid, MINCURV_MAX_CELLS, SPLINE_MAX_CELLS, splineRequest, splineFinish } from "../lib/sampleGrid.js";
import { rasterColourFields } from "../lib/rasterColour.js";
import { f32ToB64, b64ToF32 } from "../lib/inversion.js";
import { runPfieldsJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js
import { defaultDrapeElevation } from "../lib/drapeElevation.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import AdvancedFold from "./AdvancedFold.jsx";
import { Field, Figures } from "./toolParts.jsx"; // TASKS.csv #5779
import { CardHead } from "./GeochemSideCard.jsx";
import { useMcpSampleGrid } from "./useMcpValueGrid.js"; // TASKS.csv #4093 (batch 5): grid_hole_values (source: surface)
import { across, acrossFilled, acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340
import { errorNotice } from "../lib/notices.js"; // TASKS.csv #5351

export default function SampleGridPanel({ setNotices: setNoticesOf }) {
  const { surfaceSamples, surfaceElements, addRaster, rasters = [], collars, voxelModels, startProjectJob /* #3953 */ } = useStore();
  // TASKS.csv #4093: what the pane says last is kept for an AI app's grid_hole_values (the pane's own refusal comes back in its words); the notice goes to the Geochem tab as before
  const lastNote = useRef("");
  const setNotices = (fn) => { try { const next = typeof fn === "function" ? fn([]) : fn; const last = Array.isArray(next) ? next[next.length - 1] : null; if (last) lastNote.current = typeof last === "string" ? last : String(last?.message ?? last?.text ?? ""); } catch { /* the updater needs the list */ } setNoticesOf(fn); };
  const [open, setOpen] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [medium, setMedium] = useState("");
  const [logChoice, setLogChoice] = useState(null); // null: the unit's default
  const [cell, setCell] = useState("");
  const [blank, setBlank] = useState("");
  const [power, setPower] = useState(2);
  const [method, setMethod] = useState("idw"); // TASKS.csv #1622 — or "mincurv", "natneigh"; #1985 "spline" (Verde, in the Python engine)
  const [busy, setBusy] = useState(null);
  const [tension, setTension] = useState(0.25);
  const [done, setDone] = useState(null); // the last run's numbers (TASKS.csv #4070 part 4)
  const el = surfaceElements.find((e) => e.symbol === symbol) || surfaceElements[0];
  const media = useMemo(() => [...new Set(surfaceSamples.map((s) => s.medium).filter(Boolean))].sort(), [surfaceSamples]);
  const log = logChoice ?? logByDefault(el?.unit);
  const suggestion = useMemo(() => (open && el ? suggestSampleGrid(samplePoints(surfaceSamples, el.symbol, { medium, log: false }).points) : null), [open, el, surfaceSamples, medium]);
  useMcpSampleGrid(() => ({ surfaceSamples, surfaceElements, open, setOpen, symbol: el?.symbol, setSymbol, medium, setMedium, media, setLogChoice, method, setMethod, setCell, setBlank, busy, rasters, done, lastNote: lastNote.current, clearNote: () => { lastNote.current = ""; } }));
  if (!surfaceSamples.length || !surfaceElements.length) return null;
  const inp = { width: "100%", height: 30, boxSizing: "border-box", fontSize: "var(--font-size-sm)", padding: "3px 6px", border: "1px solid var(--color-border)", borderRadius: 5, background: "var(--color-bg)", color: "var(--color-text)" };
  const run = async () => {
    const opts = { medium, log, cellM: cell === "" ? suggestion?.cellM : Number(cell), power, blankM: blank === "" ? suggestion?.blankM : Number(blank), method, tension };
    let res;
    if (method === "spline") {
      const sp = splineRequest(surfaceSamples, el.symbol, opts);
      if (sp.error) res = sp;
      else {
        setBusy(tr("Starting the Python engine…"));
        const ac = new AbortController(), pj = startProjectJob ? startProjectJob({ label: tr("Grid to raster"), cancel: () => ac.abort() }) : noJob(tr("Grid to raster")); // TASKS.csv #3953 — closing its project stops the engine
        const job = await runPfieldsJob(sp.request, { signal: ac.signal, onProgress: (q) => setBusy(q.message || tr("Working…")) });
        setBusy(null);
        if (!(await landed(pj))) return; // TASKS.csv #3953 — into the project it started in
        pj.end();
        if (!job.ok) { setNotices((p) => [...p, tr("The spline failed: {message}", { message: job.error })]); return; }
        res = splineFinish(sp.plan, b64ToF32(job.data.values), job.data);
      }
    } else res = gridSamples(surfaceSamples, el.symbol, opts);
    if (res.error === "few") { setNotices((p) => [...p, errorNotice(tr("Too few {el} values to grid ({n}): at least 3 samples with a value are needed.", { el: el.symbol, n: res.n }))]); return; }
    if (res.error === "mincurvCells") { setNotices((p) => [...p, errorNotice(tr("Minimum curvature takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size, or IDW.", { max: MINCURV_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny }))]); return; }
    if (res.error === "splineCells") { setNotices((p) => [...p, errorNotice(tr("The spline takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size.", { max: SPLINE_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny }))]); return; }
    if (res.error === "natneighWork") { setNotices((p) => [...p, errorNotice(tr("Natural neighbour at this cell size is far finer than the sample spacing ({gridW}×{gridH} cells): use a bigger cell size.", { gridW: res.nx, gridH: res.ny }))]); return; }
    if (res.error === "cells") { setNotices((p) => [...p, errorNotice(tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW: res.nx, gridH: res.ny }))]); return; }
    const { grid, bbox } = res;
    const style = { palette: "viridis", stretch: log ? "log" : "p2-98", invert: false };
    const colour = rasterColourFields(grid.values, grid.nx, grid.ny, style);
    const how = method === "mincurv" ? `min. curvature T${tension}` : method === "natneigh" ? "nat. neighbour" : method === "spline" ? "spline" : "IDW";
    const spl = method === "spline" ? { damping: res.damping, cvR2: res.cvScore, splinePoints: res.splinePoints, blockM: res.blockM, cvBlockM: res.cvBlockM } : {};
    const name = `${el.symbol} (${gradeUnitLabel(el.symbol, el.unit)})${medium ? ` ${medium}` : ""} ${how}${log ? " log10" : ""} ${across(res.cellM)}`;
    const drape = defaultDrapeElevation({ collars, voxelModels, surfaceSamples, bbox });
    addRaster({
      name, bbox, ...colour, elevation: drape.z,
      grid: { nx: grid.nx, ny: grid.ny, x0: grid.x0, yTop: grid.yTop, dx: grid.dx, dy: grid.dy, values: f32ToB64(grid.values), valid: res.valid },
      geochem: { symbol: el.symbol, unit: el.unit, log, medium: medium || null, samples: res.points, cellM: res.cellM, method, ...(method === "mincurv" ? { tension } : method === "natneigh" ? {} : method === "spline" ? spl : { power }), blankM: res.blankM },
      provenance: { tool: method === "mincurv" ? "Surface sample gridding (minimum curvature with tension)" : method === "natneigh" ? "Surface sample gridding (natural neighbour, discrete Sibson)" : method === "spline" ? "Surface sample gridding (Verde biharmonic spline on block medians, damping by blocked cross-validation)" : "Surface sample gridding (IDW)", element: el.symbol, unit: el.unit, medium: medium || "all", log10: log, samples: res.points, cellM: res.cellM, ...(method === "mincurv" ? { tension, iterations: res.iterations } : method === "natneigh" ? {} : method === "spline" ? spl : { power }), blankingM: res.blankM },
    });
    setNotices((p) => [...p, acrossFilled(tr("Gridded {el} ({unit}) from {n} sample(s){m} at {cell} m cells, {how}{lg}{bl}: {valid} of {cells} cells have a value. It is in Maps > GeoTIFF / GXF and StrixViewer."), {
      el: el.symbol, unit: el.unit, n: res.points.toLocaleString(), m: medium ? tr(" ({medium})", { medium }) : "", cell: res.cellM, how: method === "mincurv" ? tr("minimum curvature, tension {t}", { t: tension }) : method === "natneigh" ? tr("natural neighbour") : method === "spline" ? tr("spline") : tr("IDW power {pw}", { pw: power }),
      lg: log ? tr(", on log10 values (shown back in {unit})", { unit: el.unit }) + (res.nonPositive ? tr("; {n} zero or negative value(s) left out", { n: res.nonPositive }) : "") : "",
      bl: res.blankM ? acrossLabel(tr(", blank beyond {d} m of a sample", { d: res.blankM })) : "", valid: res.valid.toLocaleString(), cells: (grid.nx * grid.ny).toLocaleString() })]);
    if (method === "spline") setNotices((p) => [...p, acrossFilled(tr("Spline: fitted to {pts} block median(s) {b} m across; damping {d} chosen by cross-validation on {cv} m blocks, R² {r} on the held-out blocks."), {
      pts: (res.splinePoints ?? 0).toLocaleString(), b: Math.round(res.blockM ?? res.cellM), d: res.damping == null ? tr("none") : String(res.damping), cv: Math.round(res.cvBlockM ?? 5 * (res.blockM ?? res.cellM)), r: Number.isFinite(res.cvScore) ? res.cvScore.toFixed(2) : "–" })]);
    setDone({ key: Date.now(), rows: [ // TASKS.csv #4070 part 4 — the Result step, in numbers (the panel stays open on it)
      { label: tr("Samples"), value: res.points.toLocaleString() },
      { label: tr("Cell size"), value: acrossLabel(tr("{cell} m", { cell: res.cellM })) },
      { label: tr("Cells with a value"), value: res.valid.toLocaleString() },
      { label: tr("Cells in the grid"), value: (grid.nx * grid.ny).toLocaleString() },
    ] });
  };
  // TASKS.csv #5779 (group 6, approved as drawn) — one form in the Surface samples card: element, medium, method and cell in view, the rest under Fine-tune; the last run's numbers stay under the button
  const own = <span style={{ color: "var(--color-success-fg)" }}> {tr("suggested")}</span>;
  const pair = (a, b) => <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, alignItems: "end" }}>{a}{b}</div>;
  const changed = [log !== logByDefault(el?.unit) && "log10", method === "idw" && power !== 2 && tr("Power"), method === "mincurv" && tension !== 0.25 && tr("Tension"), blank !== "" && acrossLabel(tr("Blank beyond (m)"))].filter(Boolean);
  if (!open || !el) return <div><button type="button" className="gs-btn gs-btn--sm" data-grid-open="" onClick={() => setOpen(true)} aria-expanded={false}>{tr("Grid to raster…")}</button></div>;
  return (
    <div data-grid-form="" style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--color-border-subtle)", paddingTop: 8 }}>
      <CardHead title={tr("Grid to raster")} page="grid-element" onClose={() => setOpen(false)}
        lines={[...(suggestion ? [acrossLabel(tr("Samples about {s} m apart: {c} m cells, blank beyond {b} m.", { s: Math.round(suggestion.spacingM), c: suggestion.cellM, b: suggestion.blankM }))] : [])]} />
      {pair(
        <Field label={tr("Element")}><select value={el.symbol} onChange={(e) => { setSymbol(e.target.value); setLogChoice(null); }} style={inp}>{surfaceElements.map((e) => <option key={e.symbol} value={e.symbol}>{`${e.symbol} (${gradeUnitLabel(e.symbol, e.unit)})`}</option>)}</select></Field>,
        <Field label={tr("Medium")}><select value={medium} onChange={(e) => setMedium(e.target.value)} style={inp}><option value="">{tr("All")}</option>{media.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>)}
      {pair(
        <Field label={tr("Method")}><select value={method} onChange={(e) => setMethod(e.target.value)} style={inp} aria-label={tr("Gridding method")}
          title={tr("IDW: bullseyes on lone highs. Minimum curvature: smooth, may overshoot (tension 1 does not). Natural neighbour: no overshoot. Spline (Python engine): smooth fit to block medians, may overshoot.")}>
          <option value="idw">{tr("IDW")}</option><option value="mincurv">{tr("Minimum curvature")}</option><option value="natneigh">{tr("Natural neighbour")}</option><option value="spline">{tr("Spline (Python engine)")}</option></select></Field>,
        <Field label={<span>{acrossLabel(tr("Cell (m)"))}{cell === "" && suggestion && own}</span>}><NumberInput suggested={cell === ""} min="1" allowEmpty value={cell === "" ? suggestion?.cellM ?? null : cell} onChange={(n) => setCell(n == null ? "" : String(n))} style={inp} aria-label={acrossLabel(tr("Cell (m)"))} /></Field>)}
      <AdvancedFold data-fine-tune="grid" changes={changed} summary={changed.length ? tr("Fine-tune…") : tr("Fine-tune… (log10, power, blanking)")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {pair(
            method === "mincurv" ? <Field label={tr("Tension")}><NumberInput min="0" max="1" step="0.05" value={tension} onChange={(n) => setTension(n)} style={inp} /></Field>
              : method === "idw" ? <Field label={tr("Power")}><NumberInput min="1" max="4" step="0.5" value={power} onChange={(n) => setPower(n)} style={inp} /></Field> : <span />,
            <Field label={<span>{acrossLabel(tr("Blank beyond (m)"))}{blank === "" && suggestion && own}</span>}><NumberInput suggested={blank === ""} min="0" allowEmpty value={blank === "" ? suggestion?.blankM ?? null : blank} onChange={(n) => setBlank(n == null ? "" : String(n))} style={inp} aria-label={acrossLabel(tr("Blank beyond (m)"))} /></Field>)}
          <label title={tr("Trace elements are lognormal.")} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" checked={log} onChange={(e) => setLogChoice(e.target.checked)} />{tr("Interpolate log10 of the values")}</label>
        </div>
      </AdvancedFold>
      <button type="button" className="gs-btn gs-btn--primary" data-grid-run="" data-mcp="sample-grid-run" onClick={run} disabled={!!busy}><span role={busy ? "status" : undefined}>{busy || tr("Grid to raster")}</span></button>
      {done && <div key={done.key} data-grid-result=""><Figures tiles={done.rows.map((r) => [r.label, r.value])} /></div>}
    </div>
  );
}
