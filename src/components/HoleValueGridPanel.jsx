// TASKS.csv #2658 — Maps plan > Collars > Grid a per-hole value: one value per hole (highest, length-weighted mean, or depth of the first
// interval at or over a threshold, of an assay element or a numeric log; lib/holeValueGrid.js) gridded at the collars with the
// surface-sample gridding (lib/sampleGrid.js, #1622), so the raster is contoured and shown in the plan's figure like a soil grid.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { gridSamples, logByDefault, samplePoints, suggestSampleGrid, MINCURV_MAX_CELLS } from "../lib/sampleGrid.js";
import { holeValueSources, holeValueRows, perHoleValue, holeValueMeta, perHoleSpan, holeSamplesAt, perHoleCoded, placementAdvice, holeSites, FEW_SITES } from "../lib/holeValueGrid.js"; // perHoleSpan, holeSamplesAt: #2745; perHoleCoded: #2991
import { preferredElement } from "../lib/preferredElement.js"; // TASKS.csv #3353 (7) — opens on the lead commodity, not the suite's first element
import { useLeadCommodity } from "../lib/useLeadCommodity.js";
import { LAYER_META } from "../lib/layers.js"; // TASKS.csv #2991 — a built-in log's name
import { rasterColourFields } from "../lib/rasterColour.js";
import { f32ToB64 } from "../lib/inversion.js";
import { defaultDrapeElevation } from "../lib/drapeElevation.js";
import StepPane from "./StepPane.jsx"; // TASKS.csv #4088
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Grid3x3 } from "./icons.js";
import { PanelFigures, PickBox, StepBox, UnitBox } from "./tileParts.jsx"; // TASKS.csv #5779 (group 11), style A
import { useMcpHoleGrid } from "./useMcpValueGrid.js"; // TASKS.csv #4093 (batch 5): grid_hole_values
import { across, acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

const KEY = "value";

// TASKS.csv #2991 — what a coded-log grid stands for, in English (project data: the raster's name). -> { unit: "m", what }
function codedMeta(layer, codes, st, vertical) {
  const c = `${layer} ${codes.join(" + ")}`;
  const what = st === "thick" ? `${c} thickness` : st === "topRL" ? `RL of the top of ${c}` : st === "baseRL" ? `RL of the base of ${c}` : `${vertical ? "vertical depth" : "depth"} to the ${st === "base" ? "base" : "top"} of ${c}`;
  return { unit: "m", what };
}

// TASKS.csv #4275 — the grid's range beside the holes' own: a grid of few holes need not reach the highest of them (IDW at nodes, not at the holes)
const sig4 = (v) => Number(v.toPrecision(4)).toLocaleString();
function rangeRows(values, samples) {
  let gLo = Infinity, gHi = -Infinity, hLo = Infinity, hHi = -Infinity;
  for (const v of values) if (Number.isFinite(v)) { if (v < gLo) gLo = v; if (v > gHi) gHi = v; }
  for (const s of samples) { const v = s.values?.[KEY]; if (Number.isFinite(v)) { if (v < hLo) hLo = v; if (v > hHi) hHi = v; } }
  if (!Number.isFinite(gHi) || !Number.isFinite(hHi)) return [];
  const short = hHi > gHi * (1 + 1e-3) + 1e-9;
  return [{ label: tr("Grid"), value: `${sig4(gLo)} – ${sig4(gHi)}` }, { label: tr("Hole values"), value: `${sig4(hLo)} – ${sig4(hHi)}`, level: short ? "some" : undefined }]; // short: the grid misses the highest hole
}

export default function HoleValueGridPanel() {
  const { collars = [], assays = [], assayElements = [], layers = {}, customLayers = [], addRaster, rasters = [], voxelModels, surfaceSamples, survey = [], desurveyMethod, project } = useStore(); // survey, desurveyMethod: #2745; project: #3116
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [stat, setStat] = useState("max");
  const [threshold, setThreshold] = useState("");
  const [logChoice, setLogChoice] = useState(null); // null: the unit's default
  const [method, setMethod] = useState("idw");
  const [cell, setCell] = useState("");
  const [blank, setBlank] = useState("");
  const [msg, setMsg] = useState(null);
  const [done, setDone] = useState(null); // the last run's numbers (TASKS.csv #4088)
  // TASKS.csv #2745 — each value where its interval lies down the desurveyed hole (an inclined hole's intercept is not under its collar), and a
  // threshold depth as vertical depth below the collar
  const [placeAtChoice, setPlaceAtChoice] = useState(null); // TASKS.csv #3826 — null: the intercept when the holes are fans, else the collar
  const [depthAs, setDepthAs] = useState("along");
  const sources = useMemo(() => (open ? holeValueSources({ assayElements, layers, customLayers, labelOf: (k) => LAYER_META[k]?.label || k, logValidRange: project?.logValidRange || null }) : []), [open, assayElements, layers, customLayers, project?.logValidRange]); // #3116
  const lead = useLeadCommodity();
  const leadSource = useMemo(() => { const assay = sources.filter((x) => x.kind === "assay"); const sym = preferredElement(assay.map((x) => x.symbol), null, lead); return assay.find((x) => x.symbol === sym) || null; }, [sources, lead]);
  const source = sources.find((s) => s.id === sourceId) || leadSource || sources[0] || null; // TASKS.csv #3353 (7)
  // TASKS.csv #2991 (WA iron review) — a coded log (a strand, a lithology): the chosen code(s), and thickness, depth or RL of their top / base
  const coded = source?.kind === "coded";
  const [codes, setCodes] = useState([]);
  const codesOn = coded ? (codes.filter((c) => source.codes.some((x) => x.code === c)).length ? codes.filter((c) => source.codes.some((x) => x.code === c)) : [source.codes[0].code]) : [];
  const CODED_STATS = ["thick", "top", "base", "topRL", "baseRL"];
  const st = coded ? (CODED_STATS.includes(stat) ? stat : "thick") : CODED_STATS.includes(stat) ? "max" : stat;
  const codedBase = st === "topRL" ? "top" : st === "baseRL" ? "base" : st;
  const codedRes = useMemo(() => (coded ? perHoleCoded(source.rows, codesOn, codedBase) : null), [coded, source, codesOn.join("\u0001"), codedBase]);
  const values = useMemo(() => (coded ? codedRes.values : source ? perHoleValue(holeValueRows(source, { assays, layers, customLayers }), source.symbol, st, { threshold }) : new Map()), [coded, codedRes, source, st, threshold, assays, layers, customLayers]);
  const rows = useMemo(() => (source && !coded ? holeValueRows(source, { assays, layers, customLayers }) : []), [source, coded, assays, layers, customLayers]);
  const isDepth = st === "firstOver" || st === "top" || st === "base";
  const vertical = isDepth && depthAs === "vertical";
  const rl = st === "topRL" || st === "baseRL";
  const spans = useMemo(() => (coded ? codedRes.spans : source ? perHoleSpan(rows, source.symbol, st, { threshold }) : new Map()), [coded, codedRes, rows, source, st, threshold]);
  const placedAt = (at) => holeSamplesAt(collars, values, spans, { key: KEY, survey, desurveyMethod, verticalDepth: vertical, at, rl });
  // TASKS.csv #3826 — both placements are worked out (the advice compares them); the grid uses the one chosen, or the intercept when the holes are fans
  const pCollar = useMemo(() => (open ? placedAt("collar") : null), [open, collars, values, spans, survey, desurveyMethod, vertical, rl]);
  const pIntercept = useMemo(() => (open ? placedAt("intercept") : null), [open, collars, values, spans, survey, desurveyMethod, vertical, rl]);
  const collarGrid = useMemo(() => (pCollar && pCollar.samples.length >= 3 ? suggestSampleGrid(samplePoints(pCollar.samples, KEY).points) : null), [pCollar]);
  const advice = useMemo(() => (pCollar && pIntercept ? placementAdvice(pCollar.samples, pIntercept.samples, Number(cell) > 0 ? Number(cell) : collarGrid?.cellM) : null), [pCollar, pIntercept, cell, collarGrid]);
  const placeAt = placeAtChoice || (advice?.intercept ? "intercept" : "collar");
  const placed = (placeAt === "intercept" ? pIntercept : pCollar) || { samples: [], atCollar: 0, noRl: 0 };
  const samples = placed.samples;
  const log = st === "firstOver" || coded ? false : logChoice ?? logByDefault(source?.unit);
  const suggestion0 = useMemo(() => (samples.length >= 3 ? suggestSampleGrid(samplePoints(samples, KEY).points) : null), [samples]);
  // TASKS.csv #4275 — the holes as sites at the cell; under FEW_SITES the blanking default is kept to the sites (lib/holeValueGrid.js holeSites)
  const sites = useMemo(() => (suggestion0 ? holeSites(samples, Number(cell) > 0 ? Number(cell) : suggestion0.cellM) : null), [samples, cell, suggestion0]);
  const fewSites = !!sites && sites.sites < FEW_SITES;
  const suggestion = suggestion0 && fewSites && sites.blankM != null ? { ...suggestion0, blankM: Math.min(suggestion0.blankM, sites.blankM) } : suggestion0;
  // opened or closed by a person, the keyboard goes with it: the button and the form stand in each other's place
  const box = useRef(null), pressed = useRef(false), toggle = (o) => { pressed.current = true; setOpen(o); setMsg(null); };
  useEffect(() => { if (pressed.current) { pressed.current = false; box.current?.querySelector(".ge-pane-title, button")?.focus(); } }, [open]);
  // TASKS.csv #4093 (batch 5): grid_hole_values runs the pane's own Grid to raster, driven as a person would (components/useMcpValueGrid.js)
  useMcpHoleGrid(() => ({ collars, open, setOpen, sources, source, setSourceId, setLogChoice, setCodes, stat: st, setStat, setThreshold, setPlaceAtChoice, setDepthAs, method, setMethod, setCell, setBlank, msg, setMsg, rasters, done, busy: false }));
  if (!collars.length) return null;
  const amber = { fontSize: "var(--font-size-xs)", lineHeight: 1.4, color: "var(--color-warn-text)" }, grey = { ...amber, color: "var(--color-text-muted)" };
  const run = () => {
    setMsg(null);
    if (st === "firstOver" && !Number.isFinite(Number(threshold === "" ? NaN : threshold))) { setMsg({ err: true, text: tr("Type the threshold the depth is measured to.") }); return; }
    const res = gridSamples(samples, KEY, { log, cellM: cell === "" ? suggestion?.cellM : Number(cell), blankM: blank === "" ? suggestion?.blankM : Number(blank), method });
    if (res.error === "few") { setMsg({ err: true, text: tr("Too few holes with a value to grid ({n}): at least 3 are needed.", { n: res.n }) }); return; }
    if (res.error === "mincurvCells") { setMsg({ err: true, text: tr("Minimum curvature takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size, or IDW.", { max: MINCURV_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny }) }); return; }
    if (res.error === "natneighWork") { setMsg({ err: true, text: tr("Natural neighbour at this cell size is far finer than the sample spacing ({gridW}×{gridH} cells): use a bigger cell size.", { gridW: res.nx, gridH: res.ny }) }); return; }
    if (res.error === "cells") { setMsg({ err: true, text: tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW: res.nx, gridH: res.ny }) }); return; }
    const { grid, bbox } = res;
    const { unit, what } = coded ? codedMeta(source.symbol, codesOn, st, vertical) : holeValueMeta(source, st, threshold, { verticalDepth: vertical }); // #2991
    const colour = rasterColourFields(grid.values, grid.nx, grid.ny, { palette: "viridis", stretch: log ? "log" : "p2-98", invert: false });
    const how = method === "mincurv" ? "min. curvature T0.25" : method === "natneigh" ? "nat. neighbour" : "IDW";
    const drape = defaultDrapeElevation({ collars, voxelModels, surfaceSamples, bbox });
    addRaster({
      name: `${what} per hole${unit ? ` (${source?.symbol ? gradeUnitLabel(source.symbol, unit) : unit})` : ""}${placeAt === "intercept" ? " at intercepts" : ""} ${how}${log ? " log10" : ""} ${across(res.cellM)}`, bbox, ...colour, elevation: drape.z, // at intercepts: #3350
      grid: { nx: grid.nx, ny: grid.ny, x0: grid.x0, yTop: grid.yTop, dx: grid.dx, dy: grid.dy, values: f32ToB64(grid.values), valid: res.valid },
      // source "holes": the figure draws the collars with their values, not surface samples (MapsPlanView)
      geochem: { symbol: source.symbol, unit, log, medium: null, samples: res.points, cellM: res.cellM, method, ...(method === "mincurv" ? { tension: 0.25 } : method === "natneigh" ? {} : { power: 2 }), blankM: res.blankM, source: "holes", placeAt, sourceId: source.id, stat: st, ...(st === "firstOver" ? { threshold: Number(threshold) } : {}), ...(coded ? { codes: codesOn } : {}), ...(vertical ? { verticalDepth: true } : {}) },
      provenance: { tool: `Per-hole value gridding (${what}, at the ${placeAt === "intercept" ? "intercepts, on the desurveyed holes" : "collars"}; ${method === "mincurv" ? "minimum curvature with tension" : method === "natneigh" ? "natural neighbour, discrete Sibson" : "inverse distance weighting"})` },
    });
    // TASKS.csv #4088 — the result in numbers, as the soil grid's (the long sentence is gone: its facts are rows, its explanations tooltips)
    const rowsOut = [
      { label: tr("Holes gridded"), value: res.points.toLocaleString(), title: coded && st === "thick" ? tr("A hole logged without the chosen code(s) counts as 0 m thick; a hole not logged in the layer has no value.") : undefined },
      { label: acrossLabel(tr("Cell (m)")), value: res.cellM, folded: true }, // in the choices' line
      { label: tr("Cells with a value"), value: `${res.valid.toLocaleString()} / ${(grid.nx * grid.ny).toLocaleString()}` },
      log && res.nonPositive ? { label: tr("Left out of the log10 grid"), value: res.nonPositive, level: "some", title: tr("Zero or negative values.") } : null,
      placeAt === "collar" && advice && advice.padHoles > 0 ? { label: tr("Holes sharing a collar point"), value: advice.padHoles.toLocaleString(), level: "some", title: tr("Their values are combined there, one cell for each pad.") } : null,
      placed.noRl ? { label: tr("Holes left out"), value: placed.noRl.toLocaleString(), level: "some", title: tr("No collar elevation, or no trace that deep.") } : null,
      fewSites ? { label: tr("Sites"), value: sites.sites.toLocaleString(), level: "some" } : null,
      ...rangeRows(grid.values, samples).map((r) => ({ ...r, unit: source?.symbol && !coded ? gradeUnitLabel(source.symbol, unit) : unit })),
      collars.length > res.points ? { label: tr("Holes without a value"), value: (collars.length - res.points).toLocaleString(), level: "muted", title: tr("Not a zero.") } : null,
    ];
    setDone({ key: Date.now(), rows: rowsOut, line: choices(res.cellM) });
  };
  const per = coded ? [["thick", tr("Thickness of the code(s)"), tr("Thickness")], ["top", tr("Depth to their top (the cover)"), tr("Top")], ["base", tr("Depth to their base"), tr("Base")], ["topRL", tr("RL of their top"), `${tr("Top")} (RL)`], ["baseRL", tr("RL of their base"), `${tr("Base")} (RL)`]] /* TASKS.csv #2991 */
    : [["max", tr("Highest value"), tr("highest")], ["mean", tr("Length-weighted mean"), tr("mean")], ["firstOver", tr("Depth of the first value over a threshold"), `${tr("Depth")} ≥ ${threshold}`]];
  const methods = [["idw", tr("IDW")], ["mincurv", tr("Minimum curvature")], ["natneigh", tr("Natural neighbour")]];
  // what was gridded, in one line: the choices fold into it after a run
  const choices = (cellM) => <><b title={per.find(([k]) => k === st)[1]}>{coded ? codesOn.join(" + ") : source.symbol}, {per.find(([k]) => k === st)[2]}</b> <span>{methods.find(([k]) => k === method)[1]} · {placeAt === "intercept" && `${tr("The intercept")} · `}<bdi dir="ltr">{across(cellM)}{log && " · log10"}</bdi></span></>;
  // TASKS.csv #5779 (group 11, Matt's yes 2026-12-26) — one form in style A, where it was three steps and a Result (#4088): what is gridded, how, Grid to raster, then the figures under it
  const unitOf = (s) => s.unitLabel || gradeUnitLabel(s.symbol, s.unit), nameOf = (s) => s.label || s.symbol; // label: #3116 — a log's range / despike said
  const whatCard = () => (<>
    <div className="tl-two">
      <PickBox label={tr("Value")} name={tr("Per-hole value source")} value={source.id} onChange={(v) => { setSourceId(v); setLogChoice(null); }} short={nameOf(source)} unit={source.unit ? unitOf(source) : ""}
        options={sources.map((s) => [s.id, s.unit ? `${nameOf(s)} (${unitOf(s)})` : nameOf(s)])} />
      <PickBox label={tr("Per hole")} name={tr("Per-hole statistic")} value={st} onChange={setStat} options={per} />
    </div>
    {coded && <label className="tl-field"><span>{tr("Code(s)")}</span><select multiple size={Math.min(5, source.codes.length)} value={codesOn} onChange={(e) => setCodes([...e.target.selectedOptions].map((o) => o.value))} aria-label={tr("Codes of the layer")}
      style={{ boxSizing: "border-box", padding: 4, border: "1px solid var(--color-border-light)", borderRadius: 8, background: "var(--color-bg)", color: "var(--color-text)", fontSize: "var(--font-size-sm)" }}>
      {source.codes.map((c) => <option key={c.code} value={c.code}>{`${c.code} (${c.n.toLocaleString()})`}</option>)}
    </select></label>}
    {isDepth && <div className="tl-two">
      {st === "firstOver" && <UnitBox label={tr("Threshold ({unit})", { unit: source.unit || tr("as logged") })} value={threshold} onChange={(v) => { setThreshold(v == null ? "" : String(v)); setMsg(null); }} />}
      <PickBox label={tr("Depth")} name={tr("How the depth is measured")} value={depthAs} onChange={setDepthAs} options={[["along", tr("Down the hole")], ["vertical", tr("Vertical")]]} />
    </div>}
    {st === "firstOver" && threshold === "" && <div role="note" style={amber}>{tr("Type the threshold.")}</div>}{/* TASKS.csv #3459 */}
    <div className="tl-two">
      <PickBox label={tr("Placed at")} name={tr("Where each hole's value is placed")} value={placeAt} onChange={setPlaceAtChoice} options={[["collar", tr("The collar")], ["intercept", tr("The intercept")]]} />
      <PickBox label={tr("Method")} name={tr("Gridding method")} value={method} onChange={setMethod} options={methods} />
    </div>
  </>);
  const typed = (set) => (v) => set(v == null ? "" : String(v)); // emptied: the suggested number again
  const howCard = () => (<>
    <div className="tl-two">
      <StepBox label={acrossLabel(tr("Cell (m)"))} note={cell === "" && suggestion && tr("suggested")} allowEmpty suggested={cell === ""} min="1" value={cell === "" ? suggestion?.cellM ?? null : Number(cell)} onChange={typed(setCell)} />
      <StepBox label={acrossLabel(tr("Blank beyond (m)"))} title={blank === "" && suggestion ? tr("suggested") : undefined} allowEmpty suggested={blank === ""} min="0" value={blank === "" ? suggestion?.blankM ?? null : Number(blank)} onChange={typed(setBlank)} />
    </div>
    {st !== "firstOver" && !coded && <label title={tr("Interpolate log10 of the values")} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", cursor: "pointer" }}><input type="checkbox" checked={log} onChange={(e) => setLogChoice(e.target.checked)} />{tr("log10")}</label>}
  </>);
  const n = samples.length, all = collars.length, pads = advice?.padHoles > 0 && { n: advice.padHoles.toLocaleString(), total: advice.holes.toLocaleString(), k: advice.pads.toLocaleString() };
  const lines = [
    placeAt === "intercept" && placed.atCollar > 0 && [tr("{m} stay at the collar: no trace there.", { m: placed.atCollar.toLocaleString() })],
    pads && (placeAt === "intercept" ? !placeAtChoice && [tr("{n} of {total} holes share {k} collar points and their values part by over a cell, so they are placed at their intercepts.", pads)] // TASKS.csv #3826
      : [advice.pads === 1 ? tr("{n} of {total} holes share one collar point.", pads) /* #4290 (6) */ : tr("{n} of {total} holes share {k} collar points.", pads), advice.apart > 0]),
    fewSites && [tr("{k} sites: few for a grid.", { n: n.toLocaleString(), k: sites.sites.toLocaleString() }), true], // TASKS.csv #4275
  ].filter(Boolean);
  const figure = (r) => { const [a, b] = String(r.value).split(" / "); return [r.label, <bdi key="v" dir="ltr">{a.replace(" – ", "–")}{b && <i style={{ fontStyle: "normal", fontWeight: 400, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}> / {b}</i>}{r.unit && ` ${r.unit}`}</bdi>, null, r.level, r.title]; };
  if (!open || !source) return (
    <div ref={box}>
      <button className="gs-btn gs-btn--block gs-btn--sm" style={{ marginBottom: 0 }} onClick={() => toggle(!open)} aria-expanded={open}>{tr("Grid a per-hole value…")}</button>
      {open && <div style={{ fontSize: "var(--font-size-xs)", marginTop: 4 }}>{tr("No assays or numeric downhole logs.")}</div>}
    </div>
  );
  return (
    <div ref={box} className="tl-inset" data-hole-grid="">
      <TaskPaneHeader icon={Grid3x3} title="Grid a per-hole value" helpId="grid-element" onClose={() => toggle(false)}
        sub={<small data-level={n === all ? "ok" : undefined} title={placeAt === "intercept" ? tr("Each is placed at the middle of its interval down the desurveyed hole.") : tr("Each is placed at its collar, not at the intercept.")}>{tr("{n} of {m} holes", { n: n.toLocaleString(), m: all.toLocaleString() })}</small>} />
      <StepPane id="maps-hole-value" label={tr("Grid a per-hole value")} column steps={[{ key: "what", body: whatCard() }, { key: "how", body: howCard() }]}
        fineTune={(lines.length > 0 || msg) && <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {lines.map(([text, warn]) => <div key={text} role="note" style={warn ? amber : grey}>{text}</div>)}
          {msg && <div role={msg.err ? "alert" : "status"} style={{ ...grey, ...(msg.err ? { color: "var(--color-danger-fg)" } : {}) }}>{msg.text}</div>}
        </div>}
        action={{ label: tr("Grid to raster"), icon: <Grid3x3 size={17} />, onClick: run, disabled: n < 3, attrs: { "data-grid-run": "", "data-mcp": "hole-grid-run" } }}
        fold={done?.line || " "} result={{ key: done?.key ?? null, body: done && <PanelFigures tiles={done.rows.filter((r) => r && !r.folded).map(figure)} /> }} />
    </div>
  );
}
