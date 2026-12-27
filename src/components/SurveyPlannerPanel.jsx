// TASKS.csv #844 — the survey planner: a soil grid over an area, or stream-sediment sites above confluences from the
// terrain, numbered with the program's own QC slots, drawn on the map and exported for the crew (GPX, KML, CSV and a
// printable field sheet). Maths in lib/surveyPlan.js; stream routing shared with the Catchments panel (#845).
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useEffect, useMemo, useState } from "react";
import { Download } from "./icons.js";
import { useStore } from "../lib/store.jsx";
import { mainClusters } from "../lib/dataClusters.js"; // TASKS.csv #1385
import { sampleAreas, coverage } from "../lib/sampleAreas.js"; // TASKS.csv #1795
import { soilGrid, streamSites, numberSamples, planGpx, planKml, planCsvRows, planFieldSheet } from "../lib/surveyPlan.js";
import { routeTerrainAsync } from "../lib/hydrologyClient.js";
import { pointTransform, crsName } from "../lib/reproject.js";
import { loadIgrf, gridBearingAsTrueMagnetic, bearingPhrase } from "../lib/azimuthRef.js"; // TASKS.csv #1024
import { exportCrs, exportXY, bearingToWorld } from "../lib/tiedExport.js"; // TASKS.csv #1021; a tied local grid: #2322
import { saveFile } from "../lib/desktop.js";
import { backdropProps, sel } from "../lib/modalStyles.js";
import { openHelp } from "../lib/help.js"; // TASKS.csv #4042
import { t as tr } from "../lib/i18n.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4087 — the shared step shell (Escape and the focus trap)
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { localDate } from "../lib/localDate.js"; // TASKS.csv #2358
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

const DEFAULT_QC = [{ kind: "standard", every: 20, label: "standard", on: true }, { kind: "blank", every: 30, label: "blank", on: true }, { kind: "duplicate", every: 20, label: "field duplicate", on: true }];
const LS = "geostrix.surveyPlanner";
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } };

export default function SurveyPlannerPanel({ onClose, initialMode = null }) { // initialMode: TASKS.csv #4042 ("streams" from the terrain)
  const { boundaries = [], terrain, surfaceSamples = [], project, addBoundary } = useStore();
  const prefs = useMemo(loadPrefs, []);
  const [mode, setMode] = useState(initialMode || prefs.mode || "soil");
  const [areaId, setAreaId] = useState("");
  const [rect, setRect] = useState({ x0: "", y0: "", x1: "", y1: "" });
  const [grid, setGrid] = useState({ azimuth: 0, lineSpacing: 100, stationSpacing: 25, stagger: false, serpentine: true, ...(prefs.grid || {}) }); // serpentine: #1046
  const [streams, setStreams] = useState({ orders: [1, 2], minAreaKm2: 0.5, maxAreaKm2: 20, ...(prefs.streams || {}) });
  const [num, setNum] = useState({ prefix: "", start: 1, digits: 5, perDay: 40, ...(prefs.num || {}) });
  const [qc, setQc] = useState(prefs.qc || DEFAULT_QC);
  const [route, setRoute] = useState(null);
  const [routeErr, setRouteErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [surveyDate, setSurveyDate] = useState(() => localDate()); // #1024 — the declination's date; #2358: the local calendar's, not UTC
  const [igrfReady, setIgrfReady] = useState(false);
  useEffect(() => { if (mode === "soil") loadIgrf().then(() => setIgrfReady(true)).catch(() => {}); }, [mode]);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify({ mode, grid, streams, num, qc })); } catch { /* private window */ } }, [mode, grid, streams, num, qc]);
  useEffect(() => { if (mode !== "streams" || !terrain || route) return; routeTerrainAsync(terrain).then(setRoute).catch((e) => setRouteErr(failedNotice(tr("Couldn't route the terrain."), e))); }, [mode, terrain, route]);

  // the area: a boundary's first ring, the terrain or the samples' extent, or typed corners (project CRS)
  const areas = useMemo(() => {
    const out = [];
    // closed outlines only: open lines (a stream network, follow-up reaches, a survey line) are not areas
    boundaries.forEach((b) => { const ring = (b.polylines || []).find((l, i) => l.length >= 3 && b.closedFlags?.[i] !== false); if (ring) out.push({ id: `b:${b.id}`, label: tr("Boundary: {name}", { name: b.name }), ring: ring.map((p) => [p.x, p.y]) }); });
    const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    if (terrain?.bbox) out.push({ id: "terrain", label: tr("The terrain's extent"), ring: box(...terrain.bbox) });
    const core = mainClusters(surfaceSamples).keep; // #1385 — not the 5 rocks 45 km south (50,001 soil sites, 1,251 field days on Silvertip)
    const pts = surfaceSamples.filter((s, i) => core[i] && Number.isFinite(s.x) && Number.isFinite(s.y));
    // #1795 — one area per grid (a Target-like column, else spatial clusters), before the box around them all
    const grids = sampleAreas(pts);
    (grids?.areas || []).forEach((a, i) => out.push({ id: `grid:${i}`, label: grids.by === "cluster" ? tr("Around sample cluster {name} ({n} samples)", { name: a.name, n: a.n.toLocaleString() }) : tr("Around the samples of {name} ({n})", { name: a.name, n: a.n.toLocaleString() }), ring: box(...a.box), box: a.box }));
    if (pts.length) { const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), b = [arrMin(xs) - 200, arrMin(ys) - 200, arrMax(xs) + 200, arrMax(ys) + 200]; out.push({ id: "samples", label: grids ? tr("Around all the surface samples") : tr("Around the surface samples"), ring: box(...b), box: b }); }
    const r = rect; if ([r.x0, r.y0, r.x1, r.y1].every((v) => v !== "" && Number.isFinite(Number(v))) && Number(r.x1) > Number(r.x0) && Number(r.y1) > Number(r.y0)) out.push({ id: "rect", label: tr("Typed corners"), ring: box(Number(r.x0), Number(r.y0), Number(r.x1), Number(r.y1)) });
    return out;
  }, [boundaries, terrain, surfaceSamples, rect]);
  const area = areas.find((a) => a.id === areaId) || null;
  // #1795 — how much of a samples box is near a sample (a box spanning several grids is mostly empty ground)
  const areaCover = useMemo(() => (area?.box && (area.id === "samples" || area.id.startsWith("grid:")) ? coverage(area.box, surfaceSamples) : null), [area, surfaceSamples]);
  const pickArea = (id) => { setAreaId(id); const a = areas.find((x) => x.id === id); if (a?.box) setRect({ x0: Math.round(a.box[0]), y0: Math.round(a.box[1]), x1: Math.round(a.box[2]), y1: Math.round(a.box[3]) }); }; // the corners show the extent used

  const plan = useMemo(() => {
    if (mode === "soil") {
      if (!area) return null;
      const g = soilGrid(area.ring, grid);
      return { sites: g.stations, lines: g.lines, lineKm: g.lineKm, truncated: g.truncated };
    }
    if (!route || !terrain) return null;
    const sites = streamSites(route, terrain, { ...streams, polygon: area?.ring || null }).map((s, i) => ({ ...s, name: `Site ${i + 1} (order ${s.order}, ${s.areaKm2.toFixed(2)} km²)` }));
    return { sites, lines: [], lineKm: null };
  }, [mode, area, grid, route, terrain, streams]);
  const rows = useMemo(() => (plan ? numberSamples(plan.sites, { prefix: num.prefix, start: Number(num.start) || 1, digits: Number(num.digits) || 5, qc: qc.filter((q) => q.on) }) : []), [plan, num, qc]);
  const nQc = rows.filter((r) => r.kind !== "sample").length;
  // TASKS.csv #1024 — the line bearing as grid, true and magnetic at the area's centre (a crew on a compass walking the
  // grid bearing drifted 250-300 m per km at Harry / Woodjam); in the title (KML / GPX name, field sheet heading) and CSV
  const centre = area ? [area.ring.reduce((s, p) => s + p[0], 0) / area.ring.length, area.ring.reduce((s, p) => s + p[1], 0) / area.ring.length] : null;
  // tie (#2322): on a tied local grid the bearing is turned to the tie CRS's grid and taken at the centre's place in it
  const bearingFor = (epsg, tie = null) => {
    if (!(mode === "soil" && centre && epsg && igrfReady)) return null;
    const c = exportXY(tie)(centre[0], centre[1]);
    return gridBearingAsTrueMagnetic(bearingToWorld(tie, grid.azimuth), c[0], c[1], epsg, surveyDate);
  };
  const shownEpsg = project?.crsSet !== false && project?.epsg ? Number(project.epsg) : null;
  const bearing = bearingFor(shownEpsg);
  const titleFor = (b, tie = null) => (mode === "soil" ? `Soil grid: ${grid.lineSpacing} x ${grid.stationSpacing} m, lines at ${bearingPhrase(b, bearingToWorld(tie, grid.azimuth))}` : title);
  const title = mode === "soil" ? `Soil grid: ${grid.lineSpacing} x ${grid.stationSpacing} m, lines at ${grid.azimuth}° grid` : `Stream sites: order ${streams.orders.join(", ")}, ${streams.minAreaKm2}-${streams.maxAreaKm2} km²`;

  const draw = () => {
    if (mode === "soil") addBoundary({ name: title, polylines: plan.lines.map((l) => l.map(([x, y]) => ({ x, y }))), closedFlags: plan.lines.map(() => false), color: "#8a6a45", drapeMode: terrain ? "terrain" : "flat", lift: 2 });
    else {
      const r = Math.max(15, ...(terrain ? [(terrain.bbox[2] - terrain.bbox[0]) / 250] : [15]));
      addBoundary({ name: title, polylines: plan.sites.flatMap((s) => [[{ x: s.x - r, y: s.y - r }, { x: s.x + r, y: s.y + r }], [{ x: s.x - r, y: s.y + r }, { x: s.x + r, y: s.y - r }]]), closedFlags: plan.sites.flatMap(() => [false, false]), color: "#2f7fc1", drapeMode: terrain ? "terrain" : "flat", lift: 4 });
    }
    setMsg(tr("Added the plan to the map as lines ({n} sites).", { n: plan.sites.length }));
  };
  // TASKS.csv #1021 — the coordinate system is asked for if it was never chosen (the GPS files and the CSV's lat / lon
  // used the placeholder), and raw x / y are never written as latitude / longitude
  const save = async (ext, build, kind) => {
    // TASKS.csv #5512 — the CSV on a grid with no CRS: its own x / y, latitude / longitude left blank
    if (ext === "csv" && project?.crsSet === false && !project.localGrid?.tie) { saveFile({ suggestedName: "survey_plan.csv", threeD: false, filters: [{ name: kind, extensions: [ext] }], content: build(() => null, null) }); return; }
    const ex = await exportCrs(project); if (!ex) return; // #2322 — a tied local grid: through its tie
    const { epsg, tie } = ex, T = pointTransform(epsg, 4326), P = exportXY(tie);
    if (!T) { setMsg(tr("EPSG:{epsg} could not be converted to latitude / longitude, so no GPS file was written.", { epsg })); return; }
    const b = bearingFor(epsg, tie); // #1024 — with the CRS just chosen, if it was asked for
    saveFile({ suggestedName: `survey_plan.${ext}`, threeD: false, filters: [{ name: kind, extensions: [ext] }], content: build((x, y) => T(...P(x, y)), epsg, titleFor(b, tie), b) });
  };

  // TASKS.csv #5779 (group 6, approved as drawn) — one screen on the shared shell: Area, Grid or Streams, Numbering and QC inserts as rows, the plan's counts and the
  // line bearing following every change, and the files for the crew beside Show on the map. The notes are on the Help card.
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Survey planner")}</summary>
      <div style={note}>{tr("A soil grid or stream-sediment sites, numbered with your QC inserts, for the field crew")}</div>
      <div style={{ ...note, marginTop: 6 }}>{mode === "soil"
        ? tr("Lines usually run across the expected strike; a target should be crossed by at least two or three stations, so set the station spacing from the anomaly width you expect (Rose, Hawkes & Webb 1979).")
        : tr("One site per tributary, just above its confluence with an equal or larger stream, so it samples that catchment only. Regional programs often use one site per few square kilometres; check access in the field.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("A soil grid's KML shows the lines (stations in a folder that starts hidden); its GPX has the lines as tracks and the stations as waypoints. Stream sites are points. The CSV and field sheet list QC inserts in sample order; duplicates are taken at the site of the sample they follow.")}</div>
      <button data-btn-own="" type="button" data-dialog-help-page="survey-planner" onClick={() => openHelp("survey-planner")} style={{ background: "none", border: "none", padding: 0, marginTop: 6, cursor: "pointer", color: "var(--color-accent-dark)", fontSize: "var(--font-size-sm)", textDecoration: "underline" }}>{tr("Help: {name}", { name: tr("Survey planner") })}</button>{/* TASKS.csv #4042 */}
    </details>
  );
  const row = (key, name, children, first = false) => (
    <div data-planner-row={key} style={{ display: "flex", gap: 14, ...(first ? null : { borderTop: "1px solid var(--color-border-subtle)", paddingTop: 10 }) }}>
      <div style={{ flex: "0 0 84px", paddingTop: 20, fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{name}</div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", gap: "10px 12px", flexWrap: "wrap", alignItems: "flex-end" }}>{children}</div>
    </div>
  );
  const chip = (key, name, value) => <span key={key} className="ge-stat">{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const tick = (checked, onChange, name, title) => <label title={title} style={{ ...ctl, display: "flex", alignItems: "center", gap: 5, height: 30 }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{name}</label>;
  const file = (key, name, onClick) => <button key={key} type="button" className="gs-btn" style={{ flexShrink: 0, whiteSpace: "nowrap" }} onClick={onClick} disabled={!rows.length}><Download size={14} />{name}</button>;
  const screen = () => (
    <div data-survey-planner="" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 11 }}>
      {row("area", tr("Area"), <>
        <Segmented label={tr("Plan")} value={mode} onChange={setMode} options={[["soil", tr("Soil grid")], ["streams", tr("Stream sites")]]} />
        <Field label={mode === "soil" ? tr("Area") : tr("Area (optional)")}><select value={areaId} onChange={(e) => pickArea(e.target.value)} style={{ ...sel, width: 280, maxWidth: "100%" }}>
          <option value="">{mode === "soil" ? tr("— choose —") : tr("Whole terrain")}</option>
          {areas.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select></Field>
        {["x0", "y0", "x1", "y1"].map((k) => <Field key={k} label={{ x0: tr("West (E)"), y0: tr("South (N)"), x1: tr("East (E)"), y1: tr("North (N)") }[k]}><NumberInput suggested={areaId !== "rect"} allowEmpty value={rect[k] === "" ? null : rect[k]} onChange={(v) => { setRect((r) => ({ ...r, [k]: v == null ? "" : String(v) })); setAreaId("rect"); }} style={{ ...sel, width: 76 }} wrapStyle={{ display: "flex" }} /></Field>)}
        {areaCover != null && areaCover < 0.25 && <div style={{ ...warn, flexBasis: "100%" }}>{tr("Only {pct} % of this area lies within 250 m of a sample: it spans the ground between separate grids. Pick one grid's area, or type the corners.", { pct: Math.round(areaCover * 100) })}</div>}{/* #1795 */}
      </>, true)}
      {mode === "soil" ? row("grid", tr("Grid"), <>
        <Field label={tr("Line azimuth (°)")}><NumberInput value={grid.azimuth} onChange={(v) => setGrid((g) => ({ ...g, azimuth: ((v % 360) + 360) % 360 }))} style={inp} wrapStyle={{ display: "flex" }} />{/* #3926 — wrapped to 0-359 as before, not refused */}</Field>
        <Field label={acrossLabel(tr("Line spacing (m)"))}><NumberInput min={5} value={grid.lineSpacing} onChange={(v) => setGrid((g) => ({ ...g, lineSpacing: v }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
        <Field label={acrossLabel(tr("Station spacing (m)"))}><NumberInput min={1} value={grid.stationSpacing} onChange={(v) => setGrid((g) => ({ ...g, stationSpacing: v }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
        <Field label={tr("Survey date (declination)")}><input type="date" value={surveyDate} onChange={(e) => setSurveyDate(e.target.value)} style={{ ...inp, width: 140 }} /></Field>
        {tick(grid.stagger, (on) => setGrid((g) => ({ ...g, stagger: on })), tr("Stagger alternate lines"))}
        {tick(grid.serpentine !== false, (on) => setGrid((g) => ({ ...g, serpentine: on })), tr("Serpentine numbering"), tr("Number the samples up one line and down the next, the way a crew walks the grid. Off: every line from the same end."))}
      </>) : row("streams", tr("Streams"), <>
        <div role="group" aria-label={tr("Strahler orders")} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Strahler orders")}
          <div style={{ display: "flex", gap: 14 }}>{[1, 2, 3, 4].map((o) => <React.Fragment key={o}>{tick(streams.orders.includes(o), (on) => setStreams((s) => ({ ...s, orders: on ? [...s.orders, o].sort() : s.orders.filter((x) => x !== o) })), o)}</React.Fragment>)}</div>
        </div>
        <Field label={tr("Catchment from (km²)")}><NumberInput min={0.01} step={0.1} value={streams.minAreaKm2} onChange={(v) => setStreams((s) => ({ ...s, minAreaKm2: v }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
        <Field label={tr("to (km²)")}><NumberInput min={0.1} step={1} value={streams.maxAreaKm2} onChange={(v) => setStreams((s) => ({ ...s, maxAreaKm2: v }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
      </>)}
      {row("numbers", tr("Numbering"), <>
        <Field label={tr("Prefix")}><input value={num.prefix} onChange={(e) => setNum((n) => ({ ...n, prefix: e.target.value }))} placeholder="SL24-" style={inp} /></Field>
        <Field label={tr("First number")}><NumberInput allowEmpty min={0} step={1} value={num.start === "" ? null : num.start} onChange={(v) => setNum((n) => ({ ...n, start: v == null ? "" : String(v) }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
        <Field label={tr("Digits")}><NumberInput allowEmpty min={1} max={9} step={1} value={num.digits === "" ? null : num.digits} onChange={(v) => setNum((n) => ({ ...n, digits: v == null ? "" : String(v) }))} style={{ ...inp, width: 60 }} wrapStyle={{ display: "flex" }} /></Field>
        <Field label={tr("Samples a day (crew)")}><NumberInput min={1} value={num.perDay} onChange={(v) => setNum((n) => ({ ...n, perDay: v }))} style={inp} wrapStyle={{ display: "flex" }} /></Field>
      </>)}
      {row("qc", tr("QC inserts"), <>
        {qc.map((q, i) => (
          <span key={i} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)" }}>
            <input type="checkbox" checked={q.on} onChange={(e) => setQc((l) => l.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} aria-label={tr("Use this insert")} />
            <input value={q.label} onChange={(e) => setQc((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} style={{ ...sel, width: `${Math.min(18, Math.max(6, q.label.length)) + 2.5}ch` }} aria-label={tr("Insert name")} />
            {tr("every")}<NumberInput min={2} step={1} value={q.every} onChange={(v) => setQc((l) => l.map((x, j) => (j === i ? { ...x, every: v } : x)))} style={{ ...sel, width: 46 }} aria-label={tr("Every N samples")} />
            <button data-btn-own="" type="button" style={linkBtn} onClick={() => setQc((l) => l.filter((_, j) => j !== i))} aria-label={tr("Remove this insert")}>×</button>
          </span>
        ))}
        <select value="" onChange={(e) => { if (e.target.value) setQc((l) => [...l, { kind: e.target.value, every: 25, label: e.target.value === "duplicate" ? "duplicate" : e.target.value, on: true }]); }} style={{ ...sel, width: 138 }} aria-label={tr("Add an insert")}>
          <option value="">{tr("+ add an insert")}</option><option value="standard">{tr("standard")}</option><option value="blank">{tr("blank")}</option><option value="duplicate">{tr("duplicate (same site)")}</option>
        </select>
      </>)}
      <div data-planner-plan="" style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: 11, display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" }}>
        {plan && [
          chip("sites", tr("Sites"), plan.sites.length.toLocaleString()), chip("numbers", tr("Sample numbers"), rows.length.toLocaleString()), chip("qc", tr("QC inserts"), nQc.toLocaleString()),
          plan.lineKm != null && chip("km", tr("Line-km"), plan.lineKm.toFixed(1)), chip("days", tr("Field days"), Math.ceil(plan.sites.length / num.perDay).toLocaleString()),
        ]}
        {mode === "streams" && terrain && !route && !routeErr && <span style={note}>{tr("Routing the terrain…")}</span>}
        <span style={{ flex: 1 }} />
        {mode === "soil" && <span className="ge-stat" data-line-bearing="" title={bearing
          ? (bearing.magnetic != null
            ? tr("Line bearing: {g}° grid, {t}° true, {m}° magnetic (declination {d}° on {date}, IGRF-14). A crew on a compass walks the magnetic bearing.", { g: bearing.grid, t: bearing.true, m: bearing.magnetic, d: bearing.declination, date: bearing.date })
            : tr("Line bearing: {g}° grid, {t}° true (no magnetic bearing for this date).", { g: bearing.grid, t: bearing.true }))
          : tr("The line azimuth is a grid bearing (project CRS). Choose an area to see it as true and magnetic bearings.")}>
          {tr("Line bearing: grid")} <b><bdi dir="ltr">{bearing ? bearing.grid : grid.azimuth}°</bdi></b>
          {bearing && <> {tr("true")} <b><bdi dir="ltr">{bearing.true}°</bdi></b></>}
          {bearing && (bearing.magnetic != null ? <> {tr("magnetic")} <b><bdi dir="ltr">{bearing.magnetic}°</bdi></b></> : <> {tr("no magnetic bearing for this date")}</>)}
        </span>}
      </div>
      {plan?.truncated && <div style={warn}>{tr("Stopped at 50,000 stations: widen the spacing.")}</div>}
      {mode === "streams" && !terrain && <div style={{ padding: "9px 12px", borderRadius: 6, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", ...warn }}>{tr("Stream sites come from the terrain: load or fetch terrain over the area first, or build one offline from points or contours (Maps > Terrain).")}</div>}
      {msg && <div role="status" style={note}>{msg}</div>}
    </div>
  );
  const files = (<>
    <span style={{ ...note, alignSelf: "center", flexShrink: 0, whiteSpace: "nowrap" }} title={tr("GPX and KML are WGS 84, for a handheld GPS or phone.")}>{tr("GPX, KML: WGS 84")}</span>
    {file("gpx", "GPX", () => save("gpx", (ll, _e, t) => planGpx(rows, plan.sites, ll, t), "GPX"))}
    {file("kml", "KML", () => save("kml", (ll, _e, t) => planKml(rows, plan.sites, ll, t), "KML"))}
    {file("csv", "CSV", () => save("csv", (ll, e, _t, b) => toExportCsv(planCsvRows(rows, plan.sites, ll).map((r) => ({ ...r, crs: e ? `EPSG:${e}` : "local grid, no CRS" /* #1064 — x / y; #5512 */, ...(mode === "soil" ? { line_bearing_grid: grid.azimuth, line_bearing_true: b?.true ?? "", line_bearing_magnetic: b?.magnetic ?? "", declination_date: b?.date ?? "" } : {}) }))), "CSV"))}
    {file("sheet", tr("Field sheet"), () => save("html", (_ll, epsg, t) => planFieldSheet(rows, plan.sites, { title: t, crs: `${crsName(epsg) || ""} (EPSG:${epsg})` }), "HTML"))}
  </>);
  const steps = [{ key: "plan", label: tr("Plan"), primary: { label: tr("Show on the map"), onClick: draw, disabled: !plan?.sites.length }, hint: mode === "soil" && !area ? tr("Choose an area.") : "", footer: files, render: screen }];
  return <StepDialog title={tr("Survey planner")} onClose={onClose} steps={steps} at={0} onAt={() => {}} cancelLabel={tr("Close")} inlineHint help={help} error={mode === "streams" && routeErr ? <PaneMsg msg={routeErr} /> : null} width="min(1040px, 95vw)" overlayProps={backdropProps(onClose)} />;
}

const ctl = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const warn = { fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45 };
const inp = { ...sel, width: 100 };
const linkBtn = { background: "none", border: "none", padding: "0 2px", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
