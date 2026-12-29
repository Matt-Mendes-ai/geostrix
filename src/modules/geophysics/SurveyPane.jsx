// TASKS.csv #5947 — Magnetics, Gravity, Radiometrics and Point survey as cards: the pane's grids, the surveys (or the import picker), Colours, Grid, and what else its points are for.
// One gold button at a time: Import, then Generate raster. The boxes of the grid show the numbers it will run with (#5932). Out of GeophysicsModule.jsx, which keeps the state that an AI
// app's grid (useMcpGrid) and the importers share; g: that state and its setters.
import React, { useEffect } from "react";
import { ArrowRight, MapPin, Radar as RRadar, Trash2, Triangle, Upload, Waypoints } from "../../components/icons.js";
import { t as tr } from "../../lib/i18n.js";
import AdvancedFold, { changedOf } from "../../components/AdvancedFold.jsx";
import CardPane, { FoldCard } from "../../components/CardPane.jsx";
import MoreFold from "../../components/MoreFold.jsx";
import ShortNote from "../../components/ShortNote.jsx";
import SourceCrsField, { ownGridText } from "../../components/SourceCrsField.jsx"; // TASKS.csv #488
import SurveyCard from "../../components/SurveyCard.jsx"; // TASKS.csv #5706
import { MetresNote } from "../../components/MetresOnly.jsx";
import { TaskPaneHeader } from "../../components/Ribbon.jsx";
import { PickBox, StepBox, UnitBox } from "../../components/tileParts.jsx";
import { askConfirm } from "../../lib/confirmDialog.js";
import { acrossLabel, mapUnit, mapUnitMetres } from "../../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5340
import { mineSourceOf } from "../../lib/mineGrid.js"; // #2684
import { onLocalGrid } from "../../lib/projectTarget.js";
import { decadesBetween, isLogSpaced, logViridisStops } from "../../lib/pointSurveyScale.js"; // TASKS.csv #1787
import { crsName } from "../../lib/reproject.js";
import SurveyCards from "./SurveyCards.jsx";
import SurveyPicker from "./SurveyPicker.jsx";
import { runLevelGrids, runSurveyGrid } from "./surveyGridRun.js";

const METHOD_NAMES = () => ({ idw: tr("IDW"), mincurv: tr("Minimum curvature"), spline: tr("Spline (Python engine)") });
const typed = (set) => (v) => set(v == null ? "" : String(v)); // an emptied box goes back to the pane's own number

export default function SurveyPane({ g }) {
  const { methodHint, setMethodHint, paneRasters, paneSurveys, inMethodPane, surveyList, geophysSurveys, terrain, updateRaster, removeRaster, goToModule, rows, xyzPending, xyzError, error, addOpen, project } = g;
  const loaded = paneRasters.length > 0 || paneSurveys.length > 0, picking = !!xyzPending, folded = loaded && !addOpen && !picking, gridSaid = error?.at === "grid" ? error : null;
  useEffect(() => g.setAddOpen(false), [rows.length, picking]); // the survey is in: the import choices fold back to Add survey
  const grid = String(project?.localGrid?.name || "").trim(), projectCrs = onLocalGrid(project) ? (grid ? tr("the mine grid \"{name}\"", { name: grid }) : tr("the mine grid")) /* #6016 */ : project?.crsSet === false ? tr("not chosen yet") /* #2242: never the placeholder as the project's */ : crsName(project?.epsg) || `EPSG:${project?.epsg ?? "?"}`;
  // #5706: line — one short line that does not promise the project CRS for a file carrying its own
  const crsField = (line) => <SourceCrsField line={line} value={g.geophysSourceEpsg} onChange={(c) => g.setGeophysSourceEpsg(c === "" ? "" : String(c)) /* #2871 */} mineGrid={mineSourceOf(project)}
    defaultText={line ? tr("from the file, else {crs}", { crs: projectCrs }) : ownGridText(project) || (project?.crsSet === false ? tr("The project CRS — not chosen yet") : tr("Same as project — {crs} (longitude/latitude columns: WGS 84)", { crs: projectCrs }))}
    title={tr("The CRS these points' x/y are in. They are reprojected into the project CRS on import.")} />;
  const survey = <>
    {picking && <SurveyPicker g={g} crs={crsField(true)} />}
    {inMethodPane && surveyList.length > 0 && !paneSurveys.length && !picking && <div role="status" className="cp-note">{methodHint === "mag" ? tr("No magnetic survey yet.") : methodHint === "grav" ? tr("No gravity survey yet.") : tr("No radiometric survey yet.")}</div>}{/* TASKS.csv #3814 */}
    <SurveyCards g={g} folded={picking} />
    {folded ? <>
      <button type="button" className={`gs-btn gs-btn--block${paneSurveys.length ? "" : " gs-btn--primary"}`} style={{ justifyContent: "center", marginBottom: 0 }} data-add-survey="" onClick={() => g.setAddOpen(true)}><Upload size={14} />{" "}{tr("Add survey (CSV, XYZ)")}</button>
      {crsField(true)}
    </> : <div className="tl-card">
      {!picking && crsField(false)}
      <ImportButtons g={g} gold={!picking && !paneSurveys.length} />
    </div>}
  </>;
  return (<>
    {/* TASKS.csv #3400 — the pane opened by a method button says so, with that method's help page */}
    {methodHint === "mag" ? <TaskPaneHeader title="Magnetics" helpId="magnetics" />
      : methodHint === "grav" ? <TaskPaneHeader title="Gravity" helpId="gravity" />
        : methodHint === "rad" ? <TaskPaneHeader title="Radiometrics" helpId="radiometrics" />
          : <TaskPaneHeader title="Point survey (CSV / XYZ)" icon={RRadar} tone="data" />}
    <input ref={g.xyzInput} type="file" accept=".xyz,.fld,.bse,.txt,.gpx,.wpt,.dfn,.dat,.vs" multiple style={{ display: "none" }} onChange={(e) => { g.importXYZFiles(e.target.files); e.target.value = ""; }} />
    <CardPane id="points" label={tr("Point survey")}
      top={<>
        {paneRasters.map((r) => <SurveyCard key={r.id} raster={r} surveys={geophysSurveys} terrain={terrain} updateRaster={updateRaster} removeRaster={removeRaster} goToModule={goToModule} />)}
        {methodHint && !paneRasters.length /* #5706: said until that survey is in */ && <div role="note" className="cp-note">
          {methodHint === "mag" ? tr("Imported as magnetics (total field), or as its columns say.")
            : methodHint === "grav" ? tr("Imported as gravity (Bouguer anomaly), or as its column says.")
              : methodHint === "rad" ? tr("Imported as radiometrics: each K, eTh, eU or total-count column its own survey.")
                : tr("Imported as a TEM channel (dB/dt), or what its column names.")}
          {" "}<button data-btn-own="" type="button" onClick={() => setMethodHint(null)} style={{ border: "none", background: "none", padding: 0, color: "var(--color-link)", cursor: "pointer", fontSize: "inherit", textDecoration: "underline" }}>{tr("Import without a method")}</button>
        </div>}
        <Said note={xyzError} />
        {!gridSaid && <Said note={error} />}
      </>}
      steps={[
        { key: "survey", label: tr("Survey"), open: "always", plain: true, body: <div className="cp-body">{survey}</div> },
        ...(rows.length > 0 ? [
          { key: "colours", label: tr("Colours"), open: false, sum: g.min == null ? null : rangeOf(g), body: <Colours g={g} /> },
          { key: "grid", label: tr("Grid"), open: !picking && (!paneRasters.length || !!gridSaid || !!g.idwBusy), sum: `${METHOD_NAMES()[g.idwMethod]} · ${g.idwCellSize} ${mapUnit()}`, body: <Grid g={g} said={gridSaid} /> },
        ] : []),
      ]}
      after={rows.length > 0 && <AlongHoles g={g} />} />
  </>);
}

// gold: nothing is loaded yet, so this is the pane's one next step
const ImportButtons = ({ g, gold }) => <>
  <button type="button" className={gold ? "gs-btn gs-btn--primary gs-btn--block" : "gs-btn gs-btn--block"} style={{ marginBottom: 0, justifyContent: "center" }} onClick={() => g.fileInput.current.click()}><Upload size={14} />{" "}{tr("Import CSV…")}</button>
  {/* a Geosoft .xyz line file carries a dozen channels in no fixed order, so it opens the picker */}
  <button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} onClick={() => g.xyzInput.current.click()}><MapPin size={14} />{" "}{tr("Import survey .xyz (one or many)…")}</button>
</>;

// what an import or a tool said: a refusal or a failure in red, what it did in grey, the raw message behind More
function Said({ note }) {
  if (!note) return null;
  const n = typeof note === "string" ? { text: note } : note;
  return (
    <div role={n.info ? "status" : "alert"} style={{ padding: "8px 10px", background: n.info ? "var(--color-bg)" : "var(--color-danger-bg)", border: `1px solid ${n.info ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 10, fontSize: "var(--font-size-sm)", color: n.info ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.45, overflowWrap: "anywhere" /* #4253 (6) */ }}>
      {n.text}{n.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{n.more}</div></MoreFold>}
    </div>
  );
}

const rangeOf = ({ manySurveys, legendRange, legendKey, geophysSurveys, min, max }) => {
  const r = manySurveys ? legendRange : { min, max };
  return r.min == null ? null : tr("Value range: {min} – {max}", { min: r.min.toLocaleString(), max: r.max.toLocaleString() }) + (manySurveys && geophysSurveys[legendKey]?.units ? ` ${geophysSurveys[legendKey].units}` : "");
};

function Colours({ g }) {
  const { rows, manySurveys, measuredList, geophysSurveys, legendKey, legendRows, legendRange, legendMeta, legendDrawn, drawnRange, ownLegend, min, geophysPtsMin, geophysPtsMax, geophysPtsStops, geophysPtsColorMode, ptsLegendUpdate, VoxelLegendEditor } = g;
  // #1587 — this survey's own legend (#3323: also as the only survey)
  const own = () => ({ min: legendMeta?.min ?? legendDrawn.min, max: legendMeta?.max ?? legendDrawn.max, stops: legendMeta?.stops || [] }), all = () => ({ min: geophysPtsMin ?? drawnRange.min, max: geophysPtsMax ?? drawnRange.max, stops: geophysPtsStops });
  const range = rangeOf(g);
  // TASKS.csv #1787 — Linear / Log colour scale for a positive survey (log: viridis on log-spaced stops)
  const cur = min === null ? null : ownLegend ? own() : all(), positive = cur && (manySurveys ? legendRange.min : min) > 0 && cur.min > 0 && cur.max > cur.min;
  const isLog = positive && isLogSpaced(cur.stops), dec = positive ? decadesBetween(cur.min, cur.max) : 0;
  return <>
    <div style={{ fontSize: "var(--font-size-sm)" }}>{tr("{rows} {v} loaded", { rows: rows.length.toLocaleString() /* #4253 (2) */, v: tr(rows.length === 1 ? "point" : "points") })}</div>
    {manySurveys && <PickBox label={tr("Survey")} name={tr("Survey whose legend to edit")} value={legendKey} onChange={(v) => { g.setLegendSurvey(v); g.setIdwSurvey(v); /* #2562 — one choice for the pane */ }}
      options={measuredList.map((s) => [s.key, `${s.key} (${s.count.toLocaleString()}${geophysSurveys[s.key]?.units ? `, ${geophysSurveys[s.key].units}${geophysSurveys[s.key].unitsGuessed ? `, ${tr("assumed")}` : ""}` : ""})`])} />}
    {range && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{range}</div>}
    {manySurveys && <div className="cp-note">{tr("Each survey is coloured on its own 2–98 percentile range until its legend below is edited.")}</div>}
    {min !== null && (ownLegend ? legendMeta?.min == null && legendMeta?.max == null : geophysPtsMin == null && geophysPtsMax == null) && <div className="cp-note">{tr("Colours span the 2–98 percentile, so a few extreme readings don't wash out the map. Edit a limit to change it.")}</div>/* #1177 */}
    {positive && <PickBox label={tr("Colour scale")} name={tr("Colour scale of the point survey")} value={isLog ? "log" : "linear"} onChange={(v) => ptsLegendUpdate("geophys_pts", v === "log" ? { stops: logViridisStops(cur.min, cur.max), colorMode: "continuous" } : { stops: [] })}
      options={[["linear", tr("Linear")], ["log", tr("Log (each decade the same share of the colours)")]]} />}
    {positive && !isLog && dec >= 2 && <div className="cp-warn">{tr("These values span {d} decades: on a linear scale most points share the lowest colours. A log scale spreads them.", { d: dec.toFixed(1) })}</div>}
    {/* TASKS.csv #122 — the block models' own legend editor, on a model of the points; ptsLegendUpdate writes to the survey or the layer (#1787) */}
    {min !== null && <div style={{ fontSize: "var(--font-size-sm)" }}><VoxelLegendEditor key={manySurveys ? legendKey : "all"} onUpdate={ptsLegendUpdate}
      model={manySurveys ? { id: "geophys_pts", ...own(), colorMode: legendMeta?.colorMode || "continuous", cells: legendRows } : { id: "geophys_pts", ...all(), colorMode: geophysPtsColorMode, cells: rows }} /></div>}
    <div className="cp-go">
      <button type="button" className="gs-btn" style={{ justifyContent: "center" }} onClick={() => g.goToModule("viewer")}>{tr("View in 3D")}{" "}<ArrowRight size={14} /></button>
      <button type="button" className="gs-btn gs-btn--danger" style={{ justifyContent: "center" }}
        onClick={async () => { if (await askConfirm(tr("Clear all {rows} geophysics point(s)?", { rows: rows.length }))) { g.replaceLayer("geophys_pts", []); g.setError(null); g.setXyzError(null); /* #2871 — no 'Imported 7809 point(s)' left on screen */ } }}><Trash2 size={14} />{" "}{tr("Clear")}</button>
    </div>
  </>;
}

function Grid({ g, said }) {
  const { measuredList, idwKey, idwMethod, idwShape, idwSliceProp, idwZAuto, idwZ, setIdwZ, idwSlice, idwCellText, idwAutoCell, idwSuggest: from, idwCellSize, idwPower, idwTension, idwBlank, idwAutoBlank, idwStretch, idwBusy } = g;
  const cellAuto = idwCellText === "", blankAuto = idwBlank === "", round = idwAutoBlank == null ? "" : Math.round(idwAutoBlank), sliceAt = (own, prop) => own === "" && prop != null;
  const loAuto = idwZAuto ? idwSliceProp.lo : idwShape && Math.round(idwShape.zMin), hiAuto = idwZAuto ? idwSliceProp.hi : idwShape && Math.round(idwShape.zMax);
  const cellWhy = !from || !cellAuto ? null : acrossLabel(from.capped ? tr("Cell {c} m by default: the smallest round cell under 4 million cells ({s} m, a quarter of the median spacing, would be too many).", { c: idwAutoCell, s: from.spacingCell }) /* #3322 */
    : from.basis === "plan density" ? tr("Cell {c} m by default: about the slice's spacing in plan, {s} m ({n} points over {a} km²). The points are stacked in depth, so neighbours don't give it.", { c: idwAutoCell, s: from.spacing.toFixed(1), n: from.n.toLocaleString(), a: +(from.areaM2 * mapUnitMetres() ** 2 / 1e6).toPrecision(2) }) /* #3810 */
      : tr("Cell {c} m by default: a quarter to a half of the median spacing ({s} m).", { c: idwAutoCell, s: from.spacing.toFixed(1) })); // #2562; acrossLabel: a project in feet said m here beside a box in ft
  const blankWhy = !from || !blankAuto ? null : acrossLabel(idwAutoBlank > from.distance + 1e-9 ? tr("Default {v} m: 1.5 cells of {c} m (the spacing alone would give {d} m, which leaves most cells empty at this cell size).", { v: round, c: idwCellSize, d: Math.round(from.distance) }) /* #3322 */
    : from.linesEstimated ? tr("Default {v} m: 1.5 × the line spacing, about {spacing} m (estimated from stations {along} m apart: the file has no line column).", { v: round, spacing: Math.round(from.spacing), along: +from.alongSpacing.toFixed(1) }) /* #3322 */
      : from.basis === "plan density" ? tr("Default {v} m: twice the slice's spacing in plan, {spacing} m.", { v: round, spacing: from.spacing.toFixed(1) }) /* #3810 */
        : from.basis === "line spacing" ? tr("Default {v} m: 1.5 times the median line spacing, {spacing} m.", { v: round, spacing: from.spacing.toFixed(1) }) : tr("Default {v} m: twice the median station spacing, {spacing} m.", { v: round, spacing: from.spacing.toFixed(1) }));
  return <>
    {measuredList.length > 1 && <PickBox label={tr("Survey")} name={tr("Survey to grid")} value={idwKey} onChange={(v) => { g.setIdwSurvey(v); g.setLegendSurvey(v); /* #2562 */ }} options={measuredList.map((s) => [s.key, `${s.key} (${s.count.toLocaleString()})`])} />}{/* TASKS.csv #538 */}
    <PickBox label={tr("Method")} name={tr("Gridding method")} value={idwMethod} onChange={g.setIdwMethod} options={Object.entries(METHOD_NAMES())} />{/* TASKS.csv #2846 */}
    <div className="cp-note">{idwMethod === "mincurv" ? tr("Tensioned minimum curvature, the usual gridder for gravity and magnetic stations: smooth between them, so derivatives show geology, not station pattern. Tension 0.25 is usual.") : idwMethod === "spline" ? tr("Verde's biharmonic spline on block medians, damping chosen by cross-validation, in the Python engine: smooth, slower than minimum curvature on a large survey.") : tr("Inverse-distance grid over the cloud's extent: a quick look at trend and coverage, not a geostatistical grid (no kriging) and not for resource estimation.")}</div>
    {idwShape?.is3D && <>{/* #1783 */}
      <div className="cp-warn">{tr("A 3D point cloud: {n} points from {lo} to {hi} m (spread {k}× the cell). A raster flattens depth, so grid one depth slice at a time.", { n: idwShape.n.toLocaleString(), lo: Math.round(idwShape.zMin).toLocaleString(), hi: Math.round(idwShape.zMax).toLocaleString(), k: idwShape.spread.toFixed(0) })}</div>
      <div className="tl-field"><span>{tr("Slice z (m)")}</span>
        <div className="tl-pair">
          <UnitBox label="" title={tr("Lowest elevation of the slice")} aria-label={tr("Lowest elevation of the slice")} value={sliceAt(idwZ.lo, loAuto) ? loAuto : idwZ.lo} suggested={sliceAt(idwZ.lo, loAuto)} onChange={(v) => setIdwZ((z) => ({ ...z, lo: v == null ? "" : String(v) }))} />
          <UnitBox label="" title={tr("Highest elevation of the slice")} aria-label={tr("Highest elevation of the slice")} value={sliceAt(idwZ.hi, hiAuto) ? hiAuto : idwZ.hi} suggested={sliceAt(idwZ.hi, hiAuto)} onChange={(v) => setIdwZ((z) => ({ ...z, hi: v == null ? "" : String(v) }))} />
        </div></div>
      <div className="cp-note">{tr("{n} points in the slice", { n: idwSlice.length.toLocaleString() })}{idwZAuto && <>. {/* #3322 */}{idwSliceProp.layered ? tr("Proposed: the level at {z} m, the one with the most points ({n}); the levels are {g} m apart. Type other elevations to grid another slice.", { z: idwSliceProp.z.toLocaleString(), n: idwSliceProp.n.toLocaleString(), g: +idwSliceProp.gap.toFixed(2) }) : tr("Proposed: the {t} m band with the most points. Type other elevations to grid another slice.", { t: idwSliceProp.thickness.toLocaleString() })}</>}</div>
    </>}
    <StepBox label={acrossLabel(tr("Cell size (m)"))} name={tr("Cell size")} min={0.1} allowEmpty suggested={cellAuto} note={cellAuto ? tr("suggested") : null} value={cellAuto ? idwAutoCell : idwCellText} onChange={typed(g.setIdwCellText)} />
    {cellWhy && <div className="cp-note">{cellWhy}</div>}
    <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="grid" style={{ marginBottom: 0 }} note={blankAuto && round !== "" ? acrossLabel(tr("Blank > (m)")).replace(/\((.*)\)$/, `${round} $1`) : ""}
      changes={changedOf([["Power", idwMethod === "idw" ? idwPower : 2, 2], ["Tension", idwMethod === "mincurv" ? idwTension : 0.25, 0.25], ["Blanking distance", idwBlank, ""], ["Colours", idwStretch, "p2-98"]])}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {idwMethod === "idw" && <StepBox label={tr("Power")} title={tr("How sharply influence falls off with distance — higher means nearer points dominate more.")} min={0.5} value={idwPower} onChange={g.setIdwPower} />}
        {idwMethod === "mincurv" && <StepBox label={tr("Tension")} title={tr("0 is pure minimum curvature (smoothest; overshoots most between stations), 1 a membrane (no overshoot, tent-shaped between stations).")} min={0} max={1} value={idwTension} onChange={g.setIdwTension} />}{/* #2846 */}
        {/* TASKS.csv #538 — how far from the data a cell may be */}
        <StepBox label={acrossLabel(tr("Blank > (m)"))} name={tr("Blanking distance")} title={tr("Cells farther than this from every point stay empty, not extrapolated. Default: 1.5× the line spacing (2× station spacing if scattered). 0 = fill all.")}
          allowEmpty suggested={blankAuto} note={blankAuto && from ? tr("suggested") : null} placeholder={tr("none")} value={blankAuto ? round : idwBlank} onChange={typed(g.setIdwBlank)} />
        {blankWhy && <div className="cp-note">{blankWhy}</div>}
        <PickBox label={tr("Colours")} name={tr("Colour stretch")} title={tr("Percentile clip (default): 2nd-98th percentile, extremes saturate. Equalize: each colour covers as many cells (texture, not value). Linear: min to max.")} value={idwStretch} onChange={g.setIdwStretch}
          options={[["p2-98", tr("2-98% percentile clip")], ["equalise", tr("Histogram equalized")], ["linear", tr("Linear min-max")]]} />{/* TASKS.csv #372 */}
      </div>
    </AdvancedFold>
    {idwBusy && <div role="status" className="cp-note" style={{ display: "flex", gap: 6, alignItems: "center" }}><span style={{ flex: 1 }}>{idwBusy}</span>{idwMethod !== "spline" && <button className="gs-btn gs-btn--sm" type="button" onClick={() => g.idwCancel.current?.()}>{tr("Cancel")}</button>}</div>}
    <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} disabled={!!idwBusy} data-mcp="grid-run" onClick={() => runSurveyGrid(g)}>{tr("Generate raster")}</button>
    {said && (said.info && said.body ? <>
      <ShortNote text={said.body} style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: "var(--color-text-secondary)" }} />
      {said.warn && <div className="tl-caution">{said.warn}</div>}
    </> : <Said note={said} />)}
    {idwShape?.is3D && idwMethod === "idw" && <Levels g={g} />}
  </>;
}

// TASKS.csv #3420 — a grid for every level of the cloud
function Levels({ g }) {
  const { levelSet, setLevelSet, levelStepAuto, idwShape, idwBusy } = g;
  const box = (key, label, name, own, more = {}) => <UnitBox label={label} aria-label={name} value={levelSet[key] === "" ? own : levelSet[key]} suggested={levelSet[key] === ""} onChange={(v) => setLevelSet((q) => ({ ...q, [key]: v == null ? "" : String(v) }))} {...more} />;
  return (
    <div style={{ paddingTop: 8, borderTop: "1px solid var(--color-border-light)", display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="cp-note">{tr("Or a grid for every level of the cloud: one IDW grid per window, at this cell size and blanking.")}</div>
      <div className="cp-three">
        {box("step", tr("Every"), tr("Level thickness"), levelStepAuto != null ? +levelStepAuto.toFixed(2) : "", { min: 0.1 })}
        {box("lo", tr("m, from"), tr("Lowest elevation of the levels"), Math.round(idwShape.zMin))}
        {box("hi", tr("to"), tr("Highest elevation of the levels"), Math.round(idwShape.zMax))}
      </div>
      <button className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} type="button" disabled={!!idwBusy} onClick={() => runLevelGrids(g)}>{tr("Generate a grid per level")}</button>
    </div>
  );
}

function AlongHoles({ g }) {
  const { holeOpen, setHoleOpen, holeShape, holeOpts, setHoleOpts, holeSuggest, holeBusy, legendKey } = g, blocked = metresBlock();
  const box = (key, label, name, own) => <UnitBox label={label} aria-label={name} min={0.1} value={holeOpts[key] === "" ? own : holeOpts[key]} suggested={holeOpts[key] === ""} onChange={(v) => setHoleOpts((o) => ({ ...o, [key]: v == null ? "" : String(v) }))} />;
  return (
    <FoldCard label={<span style={{ whiteSpace: "normal" }}>{tr("Spatial analysis, values along the holes…")}</span>} data-more-points="">
      {/* TASKS.csv #51 — Voronoi / Delaunay tessellation and polygonal declustering over the loaded points */}
      <button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} onClick={() => g.setSpatialOpen(true)}><Triangle size={14} />{" "}{tr("Spatial analysis (Voronoi / declustering)…")}</button>
      {/* TASKS.csv #3324 — the survey's value along the holes, as a downhole layer */}
      <button type="button" className="gs-btn gs-btn--block" aria-expanded={holeOpen} style={{ marginBottom: 0, justifyContent: "center", background: holeOpen ? "var(--color-selected-bg)" : undefined }} onClick={() => setHoleOpen((v) => !v)} title={tr("The survey's value along each drillhole (nearest point or inverse-distance mean, within a distance), as a downhole layer for Downhole logs and strip logs.")}><Waypoints size={14} />{" "}{tr("Sample along the drillholes…")}</button>
      {holeOpen && (!holeShape?.is3D ? <div className="cp-note">{tr("\"{key}\" is a surface survey: only a hole's top passes near it. Sampling along holes is for 3D clouds (inversion models, pseudo-sections as points).", { key: legendKey })}</div> : <>
        <div className="cp-note">{tr("\"{key}\" along each hole: at every step, the nearest point's value within the distance (or the inverse-distance mean). Steps beyond every point stay empty.", { key: legendKey })}</div>
        <div className="tl-pair">
          {box("dist", tr("Distance (m)"), tr("Search distance from the hole"), holeSuggest ? holeSuggest.maxDist : 25)}
          {box("step", tr("Step (m)"), tr("Step down the hole"), holeSuggest ? holeSuggest.step : 5)}
        </div>
        <PickBox label={tr("Value")} name={tr("Value taken at each step")} value={holeOpts.mode} onChange={(v) => setHoleOpts((o) => ({ ...o, mode: v }))} options={[["nearest", tr("Nearest point")], ["idw", tr("Inverse-distance mean")]]} />
        {holeSuggest && <div className="cp-note">{holeSuggest.sectionSpacing ? tr("Defaults from the cloud: sections about {l} m apart, so the distance is three quarters of that; the step, a quarter of the {s} m spacing.", { l: Math.round(holeSuggest.sectionSpacing), s: +holeSuggest.spacing.toFixed(1) }) : tr("Defaults from the cloud's spacing ({s} m): a distance of 1.5 spacings and a step of a quarter spacing.", { s: +holeSuggest.spacing.toFixed(1) })}</div>}
        {blocked && <MetresNote />}
        <button type="button" className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center" }} disabled={holeBusy || !!blocked} onClick={() => g.sampleSurveyAlongHoles(legendKey)}>{holeBusy ? tr("Sampling…") : tr("Add as a downhole layer")}</button>
      </>)}
    </FoldCard>
  );
}
