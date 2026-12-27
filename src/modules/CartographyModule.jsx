// TASKS.csv #485 / #486 / #487 — Cartography: the project's coordinate reference system in one place, QGIS
// style. User request (2026-09-27): "we need a better way of setting up the epsg for the project ... all data
// that is imported will be reprojected to that CRS set by the user ... create its own tab ... called
// cartography. and let's add tools like reproject a layer or file or voxel".
//   * Project CRS — pick it by name; with data loaded, either move everything into it (projectReproject.js)
//     or only relabel (the data was already in it and the label was wrong).
//   * Reproject a layer — one object imported in the wrong CRS ("it was really EPSG:X") moved into the
//     project CRS.
//   * Reproject a file — a CSV's x/y columns from one CRS to another, saved as a new CSV; or (#487) a zipped
//     shapefile, every layer and vertex, saved as a new zip with a .prj for the new CRS; or a GeoTIFF, warped
//     and saved as a new GeoTIFF (nothing imported).
// Every importer still reprojects INTO the project CRS on import (its Source CRS box); #488 moves those boxes
// onto the same picker.
import { retryLazy } from "../lib/lazyRetry.js";
import { confirmDestructive } from "../lib/confirmDestructive.js"; // TASKS.csv #528
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "../components/PaneMsg.jsx"; // TASKS.csv #5288
import React, { useEffect, useMemo, useState } from "react";
import { Globe2, Layers, FileSpreadsheet, Loader2, CheckCircle2 } from "../components/icons.js";
import { useStore } from "../lib/store.jsx";
import { Ribbon, RibbonGroup, RibbonButton, TaskPaneHeader } from "../components/Ribbon.jsx";
import StepPane from "../components/StepPane.jsx"; // TASKS.csv #4070 part 2
import DataCreditField from "../components/DataCreditField.jsx"; // TASKS.csv #4155
import CrsPicker from "../components/CrsPicker.jsx";
import SidebarResizeHandle from "../components/SidebarResizeHandle.jsx";
import { useSidebarWidth } from "../lib/useSidebarWidth.js";
import { crsName, isMetricProjectedEpsg, pointTransform, getProj4DefSync, isGeographicCrs, datumNote, nadCsrsNote, crsAreaOf, loadEpsgRegistry, onEpsgRegistry } from "../lib/reproject.js"; // datumNote: #2467; area, registry: #3339
import { crsMapArea, inCrsArea, areaText } from "../lib/crsMapArea.js"; // TASKS.csv #3339
import { trueNorthBearingInGridDeg } from "../lib/inversion.js";
import { parseTableFile, toExportCsv } from "../lib/tabular.js";
import { saveFile } from "../lib/desktop.js";
import SourceCrsField from "../components/SourceCrsField.jsx";
import { readShapefileLayers, reprojectShapefileZip, reportShapefileText, readGeoTiffInfo, reprojectGeoTiff, reportGeoTiffText, reprojectTableRows, degreesOutOfRange, utmOutOfRange, isUtmCrs, fileXYColumns, fromForGridPrefix , sridColumnEpsg, rowsToGeoJSON /* #2130 */ } from "../lib/fileReproject.js"; // #487; degreesOutOfRange: #2461; utmOutOfRange ... fromForGridPrefix: #2588
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786 — messages in the interface language
import { collarCentreLonLat, collarSpread, formatLonLat, medianPoint, crsCandidatesAt, offsetFrom } from "../lib/projectCrs.js"; // TASKS.csv #2291; medianPoint: #2463; crsCandidatesAt: #2465
import { smallGridCoordinates, gridFrameFromRows } from "../lib/crsFromColumns.js"; // TASKS.csv #2291; gridFrameFromRows: #3446
import { tieOf } from "../lib/localGridTie.js"; // TASKS.csv #2587
import { tableToMine, layerBearingColumns } from "../lib/mineGridExport.js"; // TASKS.csv #5305 — 'To' the mine grid
import { rlOffsetOf } from "../lib/localGridDatum.js";
import { guessGeophysColumns } from "../lib/geophysColumns.js";
import { gridElevation } from "../lib/gridColumns.js";
import { gridToCrsChoice, isMineSource, MINE_SOURCE, mineGridOf, mineToProject } from "../lib/mineGrid.js"; // TASKS.csv #2812 — 'A file' from the mine grid; mineToProject: #3503
import { layerCentre, distanceM, eastNorth, distanceText } from "../lib/layerCentre.js"; // TASKS.csv #3503
import { inFeet } from "../lib/metreUnits.js"; import { FEET_DEPTHS } from "../lib/withoutFigures.js"; // TASKS.csv #5334
const LocalGridPanel = retryLazy(() => import("../components/LocalGridPanel.jsx")); // TASKS.csv #2288 — on demand
const MineGridPanel = retryLazy(() => import("../components/MineGridPanel.jsx")); // TASKS.csv #2586 — on demand

const btn = { display: "flex", alignItems: "center", justifyContent: "center", gap: 7, width: "100%", padding: "8px 10px", marginTop: 8, background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, color: "var(--color-text)", fontSize: "var(--font-size-base)", cursor: "pointer", fontFamily: "inherit" };
const noCrsText = () => tr("The project's coordinate system is not chosen yet, so there is no CRS to reproject a layer into. Choose it under Project CRS first."); // TASKS.csv #5288 — one string, said where it is shown
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5, marginTop: 8 };
const box = (ok) => ({ marginTop: 10, padding: "8px 10px", borderRadius: 6, fontSize: "var(--font-size-base)", lineHeight: 1.5, background: ok ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${ok ? "var(--color-border)" : "var(--color-danger-border)"}`, color: ok ? "var(--color-text-secondary)" : "var(--color-danger-text)" });
const selectStyle = { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 7px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const nameOf = (epsg) => `${crsName(epsg) || tr("Unrecognized CRS")} (EPSG:${epsg})`;

function reportText(report, verb) {
  // #5891 — the name, then its count: no singular to build (#1473: '1 boundaries'), and the name can be translated
  const parts = Object.entries(report.counts || {}).map(([k, n]) => `${tr(k)} ${n.toLocaleString()}`);
  return `${verb}${parts.length ? `: ${parts.join(", ")}` : ""}.${report.notes?.length ? ` ${report.notes.join(" ")}` : ""}`;
}

// TASKS.csv #749 — embedded: inside the Maps tab, whose ribbon picks the pane (crs / layer / file); no ribbon of its own.
export default function CartographyModule({ embedded = false, forcePane = null } = {}) {
  const store = useStore();
  const { project, setEpsg, reprojectProjectTo, reprojectObjectTo, collars, layers, voxelModels, generatedSurfaces, rasters, boundaries, mapLayers, surfaceStructures, omfObjects, terrain, plannedHoles, surfaceSamples, sections } = store;
  const [paneState, setPane] = useState("crs");
  const pane = forcePane || paneState; // #749
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setMsg(null); }, [pane]); // #1473 — the Maps ribbon picks the pane (forcePane): one pane's result stayed on the next
  const run = async (fn) => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ ok: false, notice: failedNotice(tr("The action failed."), e) }); } finally { setBusy(false); } };

  // ---- what's loaded (and where) ----
  const inventory = useMemo(() => {
    const items = [];
    if (collars.length) items.push({ key: "drillholes", kind: "drillholes", label: tr("Drillholes ({n} collars, their surveys and structure picks)", { n: collars.length }) });
    if (plannedHoles?.length) items.push({ key: "plannedHoles", kind: "plannedHoles", label: `${tr("Planned holes")} (${plannedHoles.length})` });
    const surveys = new Map();
    (layers.geophys_pts || []).forEach((r) => surveys.set(r._src || "unnamed", (surveys.get(r._src || "unnamed") || 0) + 1));
    surveys.forEach((n, src) => items.push({ key: `survey:${src}`, kind: "survey", id: src, label: `${tr("Point survey")}: ${src === "unnamed" ? tr(src) : src} (${tr("{n} points", { n: n.toLocaleString() })})` }));
    if (surfaceSamples?.length) items.push({ key: "surfaceSamples", kind: "surfaceSamples", label: `${tr("Surface samples")} (${surfaceSamples.length})` });
    (voxelModels || []).forEach((m) => items.push({ key: `voxelModels:${m.id}`, kind: "voxelModels", id: m.id, label: `${tr("Block model")}: ${m.name}` }));
    (generatedSurfaces || []).forEach((s) => items.push({ key: `generatedSurfaces:${s.id}`, kind: "generatedSurfaces", id: s.id, label: `${tr("Surface")}: ${s.name}` }));
    (rasters || []).forEach((r) => items.push({ key: `rasters:${r.id}`, kind: "rasters", id: r.id, label: `${tr("Raster")}: ${r.name}` }));
    if (terrain) items.push({ key: "terrain", kind: "terrain", label: `${tr("Terrain")}: ${terrain.name || tr("surface")}` });
    (boundaries || []).forEach((b) => items.push({ key: `boundaries:${b.id}`, kind: "boundaries", id: b.id, label: `${b.kind === "claim" ? tr("Claim") : tr("Boundary")}: ${b.name}` /* TASKS.csv #3471 */ }));
    (mapLayers || []).forEach((l) => items.push({ key: `mapLayers:${l.id}`, kind: "mapLayers", id: l.id, label: `${tr("Map layer")}: ${l.name}` }));
    (surfaceStructures || []).forEach((st) => items.push({ key: `surfaceStructures:${st.id}`, kind: "surfaceStructures", id: st.id, label: `${tr("Outcrop structures")}: ${st.name}` }));
    (omfObjects || []).forEach((o) => items.push({ key: `omfObjects:${o.id}`, kind: "omfObjects", id: o.id, label: `${tr("OMF object")}: ${o.name}` }));
    return items;
  }, [collars, plannedHoles, layers.geophys_pts, surfaceSamples, voxelModels, generatedSurfaces, rasters, terrain, boundaries, mapLayers, surfaceStructures, omfObjects]);
  const hasData = inventory.length > 0 || (sections?.length || 0) > 0;

  // a representative location for the summary (first collar, else the first survey point)
  const anchor = useMemo(() => medianPoint(collars.length ? collars : layers.geophys_pts || []), [collars, layers.geophys_pts]); // #2463 — the collars' median, as the landing note uses (was the first collar)
  const lonLat = useMemo(() => {
    if (!anchor) return null;
    const t = pointTransform(project.epsg, 4326);
    return t ? t(anchor.x, anchor.y) : null;
  }, [anchor, project.epsg]);
  const convergence = anchor ? trueNorthBearingInGridDeg(anchor.x, anchor.y, project.epsg) : null;
  const metric = isMetricProjectedEpsg(project.epsg);
  const isGeographic = (epsg) => /\+proj=longlat/.test(getProj4DefSync(epsg) || ""); // #613

  // ---- project CRS pane ----
  const [newCrs, setNewCrs] = useState(null);
  const [rotate, setRotate] = useState(true);
  const changing = newCrs && Number(newCrs) !== Number(project.epsg);
  // TASKS.csv #3339 — the CRS's area of use, from the EPSG registry (loaded on use), for the landing note
  const [, setRegTick] = useState(0);
  useEffect(() => { if (!newCrs) return undefined; const off = onEpsgRegistry(() => setRegTick((n) => n + 1)); loadEpsgRegistry().catch(() => {}); return off; }, [!!newCrs]);
  // TASKS.csv #5333 — a metre project is not moved into a foot CRS: depths and heights stay metres, so a 200 m hole at -45 drew 141 ft east, not 464
  const offMetric = !!changing && metric === true && !isGeographic(newCrs) && isMetricProjectedEpsg(newCrs) === false;
  const setOnly = () => { setEpsg(Number(newCrs)); setMsg({ ok: true, text: [tr("Project CRS set to {v}.", { v: nameOf(newCrs) }), project.crsSet === false && mapLayers?.some((l) => l.sourceEpsg) ? "" : tr("No coordinates were changed.")].filter(Boolean).join(" ") }); setNewCrs(null); };
  const moveAll = async () => {
    // TASKS.csv #528 — one click moved every object and cleared Undo, picked from a long list of look-alike names
    const from = project.epsg, to = Number(newCrs);
    if (!await confirmDestructive(tr("Move every loaded object from {v} to {v2}?", { v: nameOf(from), v2: nameOf(to) }), { recover: tr("Undo history is cleared; moving back re-samples the terrain and raster images (slightly coarser).") + (inFeet(project) ? ` ${tr(FEET_DEPTHS)}` : "") })) return;
    return run(async () => {
    const report = await reprojectProjectTo(to, { rotateAzimuths: rotate });
    if (report?.cancelled) { setMsg(null); return; } // #2620 — a section's unsaved lines were kept
    const nc = nadCsrsNote(from, to); // TASKS.csv #4159
    setMsg({ ok: true, text: tr("{v} Undo history was cleared.", { v: reportText(report, tr("Moved the project from {a} to {b}", { a: nameOf(from), b: nameOf(to) })) }) + (nc ? ` ${nc}` : "") });
    setNewCrs(null);
    });
  };

  // ---- reproject a layer pane ----
  const [objKey, setObjKey] = useState("");
  const [objFrom, setObjFrom] = useState(null);
  const obj = inventory.find((i) => i.key === objKey);
  const moveObject = () => run(async () => {
    if (project?.crsSet === false) throw new Error(noCrsText()); // #2290
    const fromMine = isMineSource(objFrom); // TASKS.csv #2826 — the layer's coordinates are the project's mine grid's
    // TASKS.csv #3503 — where the layer's middle was, and where the same transform puts it (the numbers it moves by, as the move does)
    const before = layerCentre(obj.kind, obj.id, store);
    let after = null;
    if (before) {
      try {
        const mg = fromMine ? mineGridOf(project) : null;
        if (fromMine && mg) { const [x, y] = mineToProject(mg, project.epsg)(before.x, before.y); after = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null; }
        else if (!fromMine) { const r = pointTransform(Number(objFrom), project.epsg)?.(before.x, before.y); after = r && Number.isFinite(r[0]) && Number.isFinite(r[1]) ? { x: r[0], y: r[1] } : null; }
      } catch { after = null; }
    }
    const report = await reprojectObjectTo({ kind: obj.kind, id: obj.id }, fromMine ? MINE_SOURCE : Number(objFrom), { rotateAzimuths: rotate });
    const dn = fromMine ? "" : datumNote(objFrom, project.epsg) || datumNote(project.epsg); // with the project: #4159 // TASKS.csv #2467 — the datum shift applied, said (AGD84 -> GDA94: EPSG's national fit, ~1 m)
    const movedNote = before && after ? " " + tr("Its middle moved from {from} to {to}: {d}.", { from: eastNorth(before), to: eastNorth(after), d: distanceText(distanceM(before, after)) }) : ""; // TASKS.csv #3503
    setMsg({ ok: true, text: reportText(report, tr("{layer} moved from {from} into the project CRS, {to}", { layer: obj.label, from: fromMine ? `${tr("the mine grid")}${fileGrid?.name ? ` (${fileGrid.name})` : ""}` : nameOf(objFrom), to: nameOf(project.epsg) })) + movedNote + (dn ? ` ${dn}` : "") });
  });

  // ---- reproject a file pane ----
  const [file, setFile] = useState(null); // CSV: { name, headers, rows, xCol, yCol }; #487 shapefile: { kind: "shp", name, bytes, layers }; GeoTIFF: { kind: "tif", name, bytes, epsg, width, height, bands }
  const [fileFrom, setFileFrom] = useState(null); // an EPSG code, or "mine" (TASKS.csv #2812)
  // TASKS.csv #2812 — 'From' may be the project's mine grid (or its tied local grid): the file's numbers taken to 'To' through the grid's tie
  const fileGrid = gridToCrsChoice(project, tieOf(project));
  const fileMine = isMineSource(fileFrom) && fileGrid ? { mg: fileGrid.mg, name: fileGrid.name } : null;
  const [fileTo, setFileTo] = useState(() => (project?.crsSet !== false && project?.epsg ? project.epsg : null)); // #1630 — the project's CRS, the obvious target (was 'No CRS chosen')
  // TASKS.csv #5305 — or the mine grid itself ("mine"), when there is one and the file's numbers aren't already on it
  const toMine = isMineSource(fileTo) && fileGrid && !fileMine ? { mg: fileGrid.mg, name: fileGrid.name, rlOffset: rlOffsetOf(project) || 0 } : null;
  const toEpsg = isMineSource(fileTo) ? null : fileTo;
  const hasTo = !!(toMine || toEpsg);
  const toSuffix = toMine ? "minegrid" : `EPSG${toEpsg}`;
  const listed = (cols) => cols.join(", ");
  const pickFile = (f) => run(async () => {
    if (/\.zip$/i.test(f.name)) { // #487 — a zipped shapefile (one or more layers)
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { layers } = await readShapefileLayers(bytes);
      setFile({ kind: "shp", name: f.name, bytes, layers });
      setFileFrom(null); // "" = each layer's own .prj
      const noPrj = layers.filter((l) => !l.epsg).map((l) => l.name);
      setMsg({ ok: true, text: tr("\"{name}\": {layers} layer(s), {v} features.{v2} Choose \"To\", then save.", { name: f.name, layers: layers.length, v: layers.reduce((n, l) => n + l.features.length, 0).toLocaleString(), v2: noPrj.length ? tr(" No recognisable .prj for {noPrj} — choose \"From\".", { noPrj: noPrj.join(", ") }) : "" }) });
      return;
    }
    if (/\.tiff?$/i.test(f.name)) { // #487 — a GeoTIFF
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { epsg, width, height, bands } = await readGeoTiffInfo(bytes);
      setFile({ kind: "tif", name: f.name, bytes, epsg, width, height, bands });
      setFileFrom(null);
      setMsg({ ok: true, text: tr("\"{name}\": {width} × {height}, {bands} band(s), {v}. Choose \"To\", then save.", { name: f.name, width: width.toLocaleString(), height: height.toLocaleString(), bands, v: epsg ? nameOf(epsg) : tr("no EPSG code in its tags — choose \"From\"") }) });
      return;
    }
    const t = await parseTableFile(f);
    const g = fileXYColumns(t.headers); // #2588 — a map-grid pair (MGA_E / MGA_N) before a mine grid's (GBMG_East)
    setFile({ name: f.name, headers: t.headers, rows: t.rows, xCol: g.x, yCol: g.y });
    const srid = sridColumnEpsg(t.headers, t.rows); // #2130 — the table's own srid / epsg column, when every row agrees
    // TASKS.csv #3446 (split from #2297) — a GRIDNAME-style column's VALUES (MGA94_51, NAT_Grid_ID = MGA94_Z50) name the file's CRS, as the collar import reads them
    const frame = !srid ? gridFrameFromRows(t.headers, t.rows) : null;
    const named = frame?.epsg && !frame.mixed ? frame.epsg : null;
    let implied = srid ? srid.epsg : named || (g.geographic ? 4326 : fromForGridPrefix(g.prefix, project?.crsSet !== false ? project?.epsg : null)); // #2588 — MGA_ columns on an MGA project
    // TASKS.csv #3476 (from #3460) — plain Easting / Northing columns that land within 50 km of the project's collars when read in the project CRS: From is that CRS
    let landed = false;
    if (!implied && !g.geographic && g.x && g.y && project?.crsSet !== false && project?.epsg && (store.collars || []).length) {
      const pts = t.rows.map((r) => ({ x: Number(r[g.x]), y: Number(r[g.y]) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      const at = collarCentreLonLat(pts, project.epsg), home = collarCentreLonLat(store.collars, project.epsg), off = at && home ? offsetFrom(home, at) : null;
      if (off && off.km <= 50) { implied = project.epsg; landed = true; }
    }
    setFileFrom(implied || null);
    setMsg({ ok: true, text: landed
      ? tr("\"{name}\": {rows} rows. X / Y are {x} / {y}, and From is the project's {crs}: the points land beside the project's collars when read in it. Check both, then save.", { name: f.name, rows: t.rows.length.toLocaleString(), x: g.x, y: g.y, crs: nameOf(implied) })
      : named
      ? tr("\"{name}\": {rows} rows. X / Y are {x} / {y}, and From is {crs}, from the values of its {col} column: check both, then save.", { name: f.name, rows: t.rows.length.toLocaleString(), x: g.x || "?", y: g.y || "?", crs: nameOf(named), col: frame.cols.join(" / ") })
      : frame?.mixed
      ? tr("\"{name}\": {rows} rows from more than one grid ({names}, in {col}), so not one CRS. Choose From, check the X / Y columns, then save.", { name: f.name, rows: t.rows.length.toLocaleString(), col: frame.cols.join(" / "), names: frame.groups.slice(0, 4).map((x) => `${x.name} (${x.rows.toLocaleString()})`).join(", ") })
      : srid
      ? tr("\"{name}\": {rows} rows. X / Y are {x} / {y}, and From is {crs}, from its {col} column: check both, then save.", { name: f.name, rows: t.rows.length.toLocaleString(), x: g.x || "?", y: g.y || "?", crs: nameOf(srid.epsg), col: srid.col })
      : implied && !g.geographic
      ? tr("\"{name}\": {rows} rows. X / Y are {x} / {y}, and From is the project's {crs}, as their names say: check both, then save.", { name: f.name, rows: t.rows.length.toLocaleString(), x: g.x, y: g.y, crs: nameOf(implied) })
      : tr("\"{name}\": {rows} rows. Check the X / Y columns and both CRSs, then save.", { name: f.name, rows: t.rows.length.toLocaleString() }) });
  });
  const saveReprojectedShp = () => run(async () => {
    const { bytes, report } = await reprojectShapefileZip(file.bytes, fileMine ? null : fileFrom || null, toEpsg, { mine: fileMine, toMine }); // mine: #2812; toMine: #5305
    const base = file.name.replace(/\.[^.]+$/, "");
    const res = await saveFile({ quiet: true, suggestedName: `${base}_${toSuffix}.zip`, threeD: false, filters: [{ name: "Shapefile (zipped)", extensions: ["zip"] }], content: bytes /* #1040 bytes */ });
    if (!res?.ok) { if (res?.error) throw new Error(res.error); setMsg(null); return; } // cancelled in the dialog
    const bearings = toMine ? layerBearingColumns(file.layers) : [];
    setMsg({ ok: true, text: reportShapefileText(report, toEpsg, { toMine }) + (bearings.length ? " " + tr("Bearing columns were left as they are, from the source north: {cols}.", { cols: listed(bearings) }) : "") });
  });
  const saveReprojectedTif = () => run(async () => {
    const { bytes, report } = await reprojectGeoTiff(file.bytes, fileMine ? null : fileFrom || null, toEpsg, { mine: fileMine, toMine }); // mine: #2812; toMine: #5305
    const base = file.name.replace(/\.[^.]+$/, "");
    const res = await saveFile({ quiet: true, suggestedName: `${base}_${toSuffix}.tif`, filters: [{ name: "GeoTIFF", extensions: ["tif", "tiff"] }], content: bytes /* #1040 bytes */ });
    if (!res?.ok) { if (res?.error) throw new Error(res.error); setMsg(null); return; } // cancelled in the dialog
    setMsg({ ok: true, text: reportGeoTiffText(report, toEpsg) });
  });
  // TASKS.csv #2461 — the X / Y under a geographic From, checked before Save
  const fromDegrees = useMemo(() => (file && !file.kind && file.xCol && file.yCol && fileFrom && isGeographicCrs(fileFrom) ? degreesOutOfRange(file.rows, file.xCol, file.yCol) : null), [file, fileFrom]);
  // TASKS.csv #2588 — and under a UTM / MGA From: eastings / northings no zone has (a local mine grid's) are not converted or stamped
  // TASKS.csv #3460 (from #3001) — where the file's points land under the chosen From, and how far that is from the project's collars: a MGA 51
  // From on zone 50 eastings said nothing (a geographic From is caught by fromDegrees, a UTM one only by an impossible easting)
  const fromLanding = useMemo(() => {
    if (!file || file.kind || !file.xCol || !file.yCol || !fileFrom || isMineSource(fileFrom) || isGeographicCrs(fileFrom)) return null;
    const pts = file.rows.map((r) => ({ x: Number(r[file.xCol]), y: Number(r[file.yCol]) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    const at = collarCentreLonLat(pts, fileFrom);
    if (!at) return null;
    const home = project?.crsSet !== false && project?.epsg && (store.collars || []).length ? collarCentreLonLat(store.collars, project.epsg) : null;
    return { at, off: home ? offsetFrom(home, at) : null };
  }, [file, fileFrom, project?.epsg, project?.crsSet, store.collars]);
  const fromUtm = useMemo(() => (file && !file.kind && file.xCol && file.yCol && fileFrom && isUtmCrs(fileFrom) ? utmOutOfRange(file.rows, file.xCol, file.yCol) : null), [file, fileFrom]);
  // TASKS.csv #2130 — the table as GeoJSON points (WGS 84 longitude / latitude, as the format requires), for web GIS
  const saveGeoJSON = () => run(async () => {
    const T = pointTransform(fileFrom, 4326);
    if (!T) throw new Error(tr("Pick both CRSs."));
    const { geojson, points, bad } = rowsToGeoJSON(file.rows, { xCol: file.xCol, yCol: file.yCol, T, fromGeographic: isGeographicCrs(fileFrom), fromUtm: isUtmCrs(fileFrom) });
    const base = file.name.replace(/\.[^.]+$/, "");
    const res = await saveFile({ quiet: true, suggestedName: `${base}.geojson`, threeD: false, filters: [{ name: "GeoJSON", extensions: ["geojson", "json"] }], content: geojson });
    if (!res?.ok) { if (res?.error) throw new Error(res.error); setMsg(null); return; }
    setMsg({ ok: true, text: tr("Saved {n} points as GeoJSON in WGS 84 longitude / latitude, with every column as a property.", { n: points.toLocaleString() }) + (bad ? " " + tr("{bad} row(s) had no usable X / Y and were left out.", { bad }) : "") });
  });
  // TASKS.csv #5305 — a table on the mine grid: new columns, bearings turned to the grid's north, the RL datum on the elevation
  const saveOnMineGrid = async () => {
    const zCol = guessGeophysColumns(file.headers).z || gridElevation(file.headers) || null;
    const out = tableToMine(file.rows, { headers: file.headers, xCol: file.xCol, yCol: file.yCol, zCol, from: fileFrom, mg: toMine.mg, rlOffset: toMine.rlOffset, fromGeographic: isGeographicCrs(fileFrom), fromUtm: isUtmCrs(fileFrom) });
    const res = await saveFile({ quiet: true, suggestedName: `${file.name.replace(/\.[^.]+$/, "")}_minegrid.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(out.rows, { columns: [...file.headers, ...out.columns] }) });
    if (!res?.ok) { if (res?.error) throw new Error(res.error); setMsg(null); return; } // cancelled in the dialog
    setMsg({ ok: true, text: [
      tr("Saved {rows} rows with mine-grid columns {cols}; the original columns are kept.", { rows: out.rows.length.toLocaleString(), cols: listed(out.columns) }),
      out.turned.length ? tr("Bearings turned from the file's grid north to the mine grid's: {cols}.", { cols: listed(out.turned) }) : "",
      out.turnedTrue.length ? tr("Bearings turned from true north to the mine grid's: {cols}.", { cols: listed(out.turnedTrue) }) : "",
      out.magnetic.length ? tr("Not turned (magnetic): {cols}.", { cols: listed(out.magnetic) }) : "",
      out.rl ? tr("{col}_mine is the grid RL: elevation + {off} m.", { col: out.rl, off: toMine.rlOffset }) : "",
      out.bad ? tr(" {bad} row(s) had no usable X/Y and were left blank.", { bad: out.bad }).trim() : "",
    ].filter(Boolean).join(" ") });
  };
  const saveReprojected = () => run(async () => {
    if (toMine) return saveOnMineGrid();
    const T = pointTransform(fileFrom, fileTo);
    if (!T) throw new Error(tr("Pick both CRSs."));
    const xName = `${file.xCol}_EPSG${fileTo}`, yName = `${file.yCol}_EPSG${fileTo}`;
    // #1036 — from the definition: 8 decimals of a degree, 3 of a metre; #1017 — rows in lib, tested
    const { rows, bad } = reprojectTableRows(file.rows, { xCol: file.xCol, yCol: file.yCol, xName, yName, T, geographic: isGeographicCrs(fileTo), fromGeographic: isGeographicCrs(fileFrom), fromUtm: isUtmCrs(fileFrom) }); // fromGeographic: #2461; fromUtm: #2588
    const base = file.name.replace(/\.[^.]+$/, "");
    const res = await saveFile({ quiet: true, suggestedName: `${base}_EPSG${fileTo}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(rows, { columns: [...file.headers, xName, yName] }) });
    if (!res?.ok) { if (res?.error) throw new Error(res.error); setMsg(null); return; } // cancelled in the dialog
    setMsg({ ok: true, text: tr("Saved {rows} rows with two new columns, {xName} and {yName} ({v}); the original columns are kept.{v2}", { rows: rows.length.toLocaleString(), xName, yName, v: nameOf(fileTo), v2: bad ? tr(" {bad} row(s) had no usable X/Y and were left blank.", { bad }) : "" }) });
  });

  // TASKS.csv #5305 — 'To': a CRS, or (with a tied mine grid) the mine grid itself
  const toPicker = (
    <>
      {fileGrid && !fileMine && (
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", marginBottom: 6 }} title={tr("Write the copy in the mine grid's coordinates, through its tie.")}>
          <input type="checkbox" checked={!!toMine} data-to-mine="" onChange={(e) => setFileTo(e.target.checked ? MINE_SOURCE : project?.crsSet !== false && project?.epsg ? project.epsg : null)} />
          {fileGrid.name ? tr("To the mine grid \"{name}\"", { name: fileGrid.name }) : tr("To the mine grid")}
        </label>
      )}
      {!toMine && <CrsPicker label={tr("To")} value={toEpsg} onChange={setFileTo} height={120} />}
    </>
  );

  return (
    <div className="ge-body" style={{ width: "100%" }}>
      <div className="ge-panel" style={{ padding: "16px 14px", overflowY: "auto", width: sidebarWidth }}>
        <Ribbon label="Cartography tools" show={!embedded}>
          <RibbonGroup label="Project">
            <RibbonButton icon={Globe2} label="Project CRS" active={pane === "crs"} onClick={() => { setPane("crs"); setMsg(null); }} title="The coordinate reference system every import is reprojected into — change it, and optionally move all loaded data with it" />
          </RibbonGroup>
          <RibbonGroup advanced label="Reproject">
            <RibbonButton icon={Layers} label="A layer" active={pane === "layer"} onClick={() => { setPane("layer"); setMsg(null); }} title="One layer, survey, voxel model, surface or raster was imported in the wrong CRS: move it into the project CRS" />
            <RibbonButton icon={FileSpreadsheet} label="A file" active={pane === "file"} onClick={() => { setPane("file"); setMsg(null); }} title="Reproject a CSV's X/Y columns, a zipped shapefile or a GeoTIFF from one CRS to another and save it as a new file" />
          </RibbonGroup>
        </Ribbon>

        {pane === "crs" && (
          <>
            <TaskPaneHeader icon={Globe2} title="Project CRS" sub={project.crsSet === false && project.localGrid && (tieOf(project) ? <small data-level="ok">{tr("Local grid, tied")}</small>
              : <small title={tr("Not tied to a CRS. A tie (optional) brings in files with their own CRS and allows CRS exports.")}>{tr("Local grid, not tied to a CRS")}</small>)} />{/* TASKS.csv #5779 (group 11), style A */}
            {/* TASKS.csv #4070 part 2 (side 2) — one question, the picker first; the mine grid beside a chosen CRS folds below (it came first, the change
                itself was below the fold); with no CRS yet, keeping a local grid is a way in, so it stays on top */}
            {project.crsSet === false && <React.Suspense fallback={null}><LocalGridPanel /></React.Suspense>}{/* #2180 / #2288 — keep a local mine grid, tie it to a CRS */}
            <StepPane id="crs" label={tr("Project CRS")} tiles steps={[{ key: "crs", label: tr("Project CRS"), question: tr("Which coordinate system?"), body: (<>
            <div style={note}>{tr("Imports are reprojected into it:")}{" "}<b>{project.crsSet === false ? tr("not chosen yet") : nameOf(project.epsg)}</b>.{project.crsSet === false ? tr(" Pick your coordinates' CRS; maps are converted.") : ""}</div>
            <div style={{ marginTop: 12 }}><CrsPicker label={tr("Change to")} value={newCrs || (project.crsSet === false ? null : project.epsg) /* #2289: the placeholder is not a current choice */} onChange={setNewCrs} candidatesFirst /* #4100 */ /></div>
            {changing && isGeographic(newCrs) && (
              /* TASKS.csv #613 — a geographic CRS (WGS 84 lat/long, NAD83 geographic…) can't be the project CRS: the 3D
                 scene, depths, distances and grids are metres, so collars in degrees put every hole on one point with
                 traces hundreds of "degrees" long (Matt's WGS 84 test: all holes fanned out of one spot). */
              <div role="alert" style={{ ...note, color: "var(--color-warn-text-strong)" }}>
                {tr("{v} is geographic (degrees). The 3D view, depths and grids work in metres, so the project needs a projected CRS: {suggest}. To hand data to someone in WGS 84, use", { v: nameOf(newCrs), suggest: (() => { /* #2465 — where the collars are, not British Columbia everywhere */ const at = project?.crsSet !== false && project?.epsg ? collarCentreLonLat(store.collars, project.epsg) : null; const c = at ? crsCandidatesAt(at.lon, at.lat).slice(0, 2).map((x) => x.name) : []; return c.length ? tr("where the collars are, for example {names}", { names: c.join(tr(" or ")) }) : tr("a UTM zone or the national grid of the area"); })() })}{" "}<b>{tr("A file")}</b>{" "}{tr("in the ribbon above: it writes a reprojected copy and leaves the project as it is.")}</div>
            )}
            {offMetric && hasData && project.crsSet !== false && (
              <div role="alert" style={{ ...note, color: "var(--color-warn-text-strong)" }}>
                {tr("Needs a CRS in metres.")}{" "}{tr("For a copy, use")}{" "}<b>{tr("A file")}</b>.</div>
            )}
            {/* TASKS.csv #2291 (review #2174) — the status-bar dialog's landing check, here too: the pane set GDA94 / MGA 51 on a local mine grid
                with no word, and the 245 collars "were" in the Southern Ocean */}
            {(changing || project.crsSet === false) && newCrs && !isGeographic(newCrs) && (store.collars || []).length > 0 && (() => {
              // TASKS.csv #3339 (Galore Creek review) — the note read the UTM numbers as if they already were the new CRS's numbers (true only for
              // 'Only change the label'), and from that position, outside the CRS's own area, the #2181 test said the collars mixed frames. With data
              // to move it now says what each button does: Reproject keeps the collars where they are; the label alone puts them where the numbers
              // read in the new CRS land. The frame test runs only on a landing inside the CRS's area.
              const cols = store.collars, at = collarCentreLonLat(cols, newCrs), small = smallGridCoordinates(cols);
              const area = crsMapArea(crsAreaOf(newCrs), crsName(newCrs), getProj4DefSync(newCrs)), inside = !!at && inCrsArea(area, at);
              const spread = inside ? collarSpread(cols, newCrs) : null;
              const odd = !at || Math.abs(at.lat) > 75;
              const both = hasData && project.crsSet !== false && changing; // both buttons are offered
              const here = both ? collarCentreLonLat(cols, project.epsg) : null;
              const labelWrong = odd || !inside || spread?.far || small;
              const problems = <>
                {at && odd ? " " + tr("That is near a pole: almost certainly not the CRS these coordinates are in.") : ""}
                {at && !odd && !inside ? " " + tr("Read as {v}, these numbers fall outside the area it is used in ({area}): they are not in it.", { v: crsName(newCrs) || tr("EPSG:{newCrs}", { newCrs }), area: areaText(area) }) : ""}
                {spread?.far ? " " + tr("{far} of the {total} collars are more than 50 km from the others (up to {km} km): they are not in one coordinate frame.", { far: spread.far, total: spread.total, km: spread.km.toLocaleString() }) : ""}
                {small ? " " + tr("{n} of {of} collars have eastings {x0}–{x1} and northings {y0}–{y1}, which no UTM / MGA zone has: they look like a local mine grid.", { n: small.n, of: small.of, x0: Math.round(small.x[0]).toLocaleString(), x1: Math.round(small.x[1]).toLocaleString(), y0: Math.round(small.y[0]).toLocaleString(), y1: Math.round(small.y[1]).toLocaleString() }) : ""}
              </>;
              if (both) return (
                <div role="note" style={note}>
                  {here ? tr("Reproject keeps your {n} collars where they are ({where}) and gives them {v} numbers.", { n: cols.length, where: formatLonLat(here), v: crsName(newCrs) || tr("EPSG:{newCrs}", { newCrs }) }) : null}
                  <span style={{ color: labelWrong ? "var(--color-warn-text-strong)" : undefined }}>{" "}
                    {at ? tr("Only changing the label would put them at {where}.", { where: formatLonLat(at) }) + ((off) => (off && off.km >= 1 ? " " + tr("That is about {km} km {dir} of where the project says they are now.", { km: off.km.toLocaleString(), dir: tr(off.dir) }) : ""))(offsetFrom(here, at)) /* #2999 */ : tr("Only changing the label: your collars do not fit this CRS (they land off the globe).")}
                    {problems}
                  </span>
                </div>
              );
              return (
                <div role="note" style={{ ...note, color: labelWrong ? "var(--color-warn-text-strong)" : undefined }}>
                  {at ? tr("Your {n} collars would be at {where}.", { n: cols.length, where: formatLonLat(at) }) : tr("Your collars do not fit this CRS (they land off the globe).")}
                  {problems}
                </div>
              );
            })()}
            {(changing || project.crsSet === false) && newCrs && !isGeographic(newCrs) && (
              hasData && project.crsSet !== false ? ( /* #615 — "reproject FROM" an unchosen placeholder means nothing: only set the label */
                <>
                  <div style={note}>{tr("The project already holds data in {v}. What should happen to it?", { v: nameOf(project.epsg) })}</div>
                  {!offMetric && <><label style={{ ...note, display: "flex", gap: 6, alignItems: "flex-start", cursor: "pointer" }}>
                    <input type="checkbox" checked={rotate} onChange={(e) => setRotate(e.target.checked)} style={{ marginTop: 3 }} />
                    <span>{tr("Turn azimuths and dip directions with grid north, so holes and structures keep pointing the same way on the ground (recommended).")}</span>
                  </label>
                  <button className="gs-btn gs-btn--primary" disabled={busy} onClick={moveAll}>{busy ? <Loader2 size={14} className="spin" /> : <Globe2 size={14} />}{" "}{tr("Reproject all data to {v}", { v: crsName(newCrs) || tr("EPSG:{newCrs}", { newCrs }) })}</button></>}
                  <button className="gs-btn" disabled={busy} onClick={setOnly} title={tr("Use this when the label was wrong: the coordinates already ARE in the new CRS")}>{tr("Only change the label (the data is already in it)")}</button>
                </>
              ) : (
                <button className="gs-btn gs-btn--primary" /* gs-primary-alt: the other branch of Reproject all (no data to move) */ onClick={setOnly}><CheckCircle2 size={14} />{" "}{tr("Use {v}", { v: crsName(newCrs) || tr("EPSG:{newCrs}", { newCrs }) })}</button>
              )
            )}
            </>) }]} />
            <div className="tl-card" style={{ marginTop: 10 }}><DataCreditField style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }} inputStyle={{ ...selectStyle, marginTop: 4, minHeight: 34, borderRadius: 8, borderColor: "var(--color-border-light)", fontWeight: 600 }} /></div>{/* TASKS.csv #4155 — the project's data credit, typed once */}
            {project.crsSet !== false && project.epsg && <React.Suspense fallback={null}><MineGridPanel /></React.Suspense>}{/* #2586 — a mine grid beside the CRS */}
          </>
        )}

        {pane === "layer" && (
          <>
            <TaskPaneHeader icon={Layers} title="Reproject a layer" />
            <StepPane id="layer" label={tr("Reproject a layer")} steps={[{ key: "layer", label: tr("Reproject a layer"), question: tr("Which layer, really in which CRS?"), body: (<>
            <div style={note}>{tr("Imported in the wrong CRS? Pick it and the CRS it is really in: it moves into {v}.", { v: nameOf(project.epsg) })}</div>
            {project.crsSet === false ? ( /* TASKS.csv #2290 — a local-grid boundary was moved 10,700 km into the placeholder */
              <div style={box(true)}>{noCrsText()}</div>
            ) : inventory.length ? (
              <>
                <select value={objKey} onChange={(e) => setObjKey(e.target.value)} style={{ ...selectStyle, marginTop: 10 }} aria-label={tr("Layer to reproject")}>
                  <option value="">{tr("Choose a layer…")}</option>
                  {inventory.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
                </select>
                {mineGridOf(project) /* #2826 — a project with a mine grid reads a layer on it too */
                  ? <div style={{ marginTop: 10 }}><SourceCrsField label={tr("Its coordinates are really in")} value={objFrom ?? ""} onChange={(c) => setObjFrom(c === "" ? null : isMineSource(c) ? MINE_SOURCE : Number(c))} mineGrid={fileGrid} defaultText={tr("Choose…")} title={tr("The CRS the layer's numbers are really in, or the project's local mine grid.")} /></div>
                  : <div style={{ marginTop: 10 }}><CrsPicker label={tr("Its coordinates are really in")} value={objFrom} onChange={setObjFrom} height={150} candidatesFirst /* #4100 */ /></div>}
                <button className="gs-btn gs-btn--primary" /* gs-primary-alt: the A layer pane's, shown instead of Project CRS */ disabled={busy || !obj || !objFrom || (!isMineSource(objFrom) && Number(objFrom) === Number(project.epsg))} title={!obj ? tr("Choose a layer…") : !objFrom ? tr("No CRS chosen") : !isMineSource(objFrom) && Number(objFrom) === Number(project.epsg) ? tr("Already the project CRS") : undefined} onClick={moveObject}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Layers size={14} />}{" "}{tr("Reproject into the project CRS")}</button>
              </>
            ) : <div style={box(true)}>{tr("Nothing with map coordinates is loaded yet.")}</div>}
            </>) }]} />
          </>
        )}

        {pane === "file" && (
          <>
            <TaskPaneHeader icon={FileSpreadsheet} title="Reproject a file" />
            <div style={note}>{tr("A CSV: X/Y converted in a copy with two new columns. A zipped shapefile: converted into a new zip with a .prj. A GeoTIFF: warped (bilinear for decimal grids, nearest for classes and imagery) into a new GeoTIFF. Nothing is imported into the project.")}</div>
            <label style={{ ...btn, marginTop: 10 }}>
              <FileSpreadsheet size={14} /> {file ? file.name : tr("Choose a CSV, zipped shapefile or GeoTIFF…")}
              <input type="file" accept=".csv,.txt,.zip,.tif,.tiff" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); e.target.value = ""; }} />
            </label>
            {file?.kind === "tif" && (
              <>
                <div style={{ marginTop: 10 }}>
                  <SourceCrsField label={tr("From")} value={fileFrom ?? ""} onChange={(c) => setFileFrom(c === "" ? null : isMineSource(c) ? MINE_SOURCE : Number(c))} mineGrid={fileGrid /* #2812 */}
                    defaultText={file.epsg ? tr("The file's own tag — {v}", { v: nameOf(file.epsg) }) : tr("Choose — the file has no EPSG tag")}
                    title={tr("Leave it on the file's tag unless that is missing or wrong.")} />
                </div>
                <div style={{ marginTop: 4 }}>{toPicker}</div>
                <button className="gs-btn" disabled={busy || !hasTo || (!fileFrom && !file.epsg)} onClick={saveReprojectedTif}>
                  {busy ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={14} />}{" "}{tr("Save reprojected GeoTIFF…")}</button>
              </>
            )}
            {file?.kind === "shp" && (
              <>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
                  {file.layers.map((l) => <li key={l.name}>{tr("{name}: {features} {geomType} feature(s) · {v}", { name: l.name, features: l.features.length.toLocaleString(), geomType: l.geomType, v: l.epsg ? nameOf(l.epsg) : l.hasPrj ? tr(".prj not recognized") : tr("no .prj") })}</li>)}
                </ul>
                <div style={{ marginTop: 10 }}>
                  <SourceCrsField label={tr("From")} value={fileFrom ?? ""} onChange={(c) => setFileFrom(c === "" ? null : isMineSource(c) ? MINE_SOURCE : Number(c))} mineGrid={fileGrid /* #2812 */}
                    defaultText={file.layers.every((l) => l.epsg) ? tr("Each layer's own .prj") : tr("Choose — not every layer has a recognisable .prj")}
                    title={tr("Leave it on the .prj unless that is missing or wrong.")} />
                </div>
                <div style={{ marginTop: 4 }}>{toPicker}</div>
                <button className="gs-btn" disabled={busy || !hasTo || (!fileFrom && !file.layers.every((l) => l.epsg))} onClick={saveReprojectedShp}>
                  {busy ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={14} />}{" "}{tr("Save reprojected shapefile…")}</button>
              </>
            )}
            {file && !file.kind && (
              <>
                {[[tr("X / easting / longitude"), "xCol"], [tr("Y / northing / latitude"), "yCol"]].map(([lab, key]) => (
                  <label key={key} style={{ display: "block", marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-caption)" }}>
                    {lab}
                    <select value={file[key]} onChange={(e) => setFile((f) => ({ ...f, [key]: e.target.value }))} style={{ ...selectStyle, marginTop: 3 }}>
                      <option value="">{tr("(choose a column)")}</option>
                      {file.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </label>
                ))}
                <div style={{ marginTop: 10 }}><CrsPicker label={tr("From (the file's CRS)")} value={fileFrom} onChange={setFileFrom} height={120} /></div>
                <div style={{ marginTop: 10 }}>{toPicker}</div>
                {/* TASKS.csv #2461 — metres declared as degrees: said before Save, and Save held while most rows cannot be longitude / latitude */}
                {fromDegrees && fromDegrees.outside > 0 && (
                  <div role="alert" style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("Check the From CRS: {n} of {m} rows checked have X / Y outside ±180 / ±90 (e.g. {x}, {y}), so are not longitude / latitude. Such rows are left blank.", { n: fromDegrees.outside.toLocaleString(), m: fromDegrees.checked.toLocaleString(), x: fromDegrees.example[0].toLocaleString(), y: fromDegrees.example[1].toLocaleString() })}</div>
                )}
                {fromLanding && ( /* TASKS.csv #3460 */
                  <div role="note" style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: fromLanding.off && fromLanding.off.km > 50 ? "var(--color-warn-text)" : "var(--color-text-secondary)", lineHeight: 1.4 }}>
                    {tr("Read as {v}, the file's points would be at {where}.", { v: nameOf(fileFrom), where: formatLonLat(fromLanding.at) })}
                    {fromLanding.off && fromLanding.off.km > 50 ? " " + tr("That is about {km} km {dir} of the project's collars: probably the wrong From.", { km: fromLanding.off.km.toLocaleString(), dir: fromLanding.off.dir }) : ""}
                  </div>
                )}
                {fromUtm && fromUtm.outside > 0 && ( /* TASKS.csv #2588 */
                  <div role="alert" style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("Check the X / Y columns and the From CRS: {n} of {m} rows checked fit no UTM / MGA zone (e.g. {x}, {y}), more like a local mine grid than {crs}. Such rows are left blank.", { n: fromUtm.outside.toLocaleString(), m: fromUtm.checked.toLocaleString(), x: fromUtm.example[0].toLocaleString(), y: fromUtm.example[1].toLocaleString(), crs: nameOf(fileFrom) })}</div>
                )}
                <button className="gs-btn" disabled={busy || !file.xCol || !file.yCol || !fileFrom || !hasTo || (fromDegrees && fromDegrees.outside > fromDegrees.checked / 2) || (fromUtm && fromUtm.outside > fromUtm.checked / 2)} onClick={saveReprojected}>
                  {busy ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={14} />}{" "}{tr("Save reprojected CSV…")}</button>
                {/* TASKS.csv #2130 — GeoJSON is always WGS 84, so only From matters */}
                <button className="gs-btn" style={{ marginTop: 6 }} disabled={busy || !file.xCol || !file.yCol || !fileFrom || (fromDegrees && fromDegrees.outside > fromDegrees.checked / 2) || (fromUtm && fromUtm.outside > fromUtm.checked / 2)} onClick={saveGeoJSON}>
                  {tr("Save as GeoJSON points (WGS 84)…")}</button>
              </>
            )}
          </>
        )}

        {msg && (msg.notice ? <PaneMsg msg={msg.notice} style={box(false)} /> : <div role="status" style={box(msg.ok)}>{msg.text}</div>)}
      </div>
      <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      {/* main area: the project's CRS at a glance, and what is loaded */}
      <div style={{ flex: 1, overflowY: "auto", padding: "22px 26px", color: "var(--color-text)" }}>
        {project.crsSet === false && tieOf(project) ? ( /* TASKS.csv #2587 — a tied local grid is not 'not chosen yet' */
          <>
            <div style={{ fontSize: "var(--font-size-xl)", fontWeight: 600 }}>{project.localGrid?.name ? tr("Local mine grid \"{name}\"", { name: project.localGrid.name }) : tr("Local mine grid")}</div>
            <div style={{ ...note, fontSize: "var(--font-size-base)" }}>{tr("The coordinates are the grid's own numbers, tied to {crs} (EPSG:{epsg}); files in another coordinate system are brought in through the tie.", { crs: crsName(tieOf(project).epsg) || "", epsg: tieOf(project).epsg })}</div>
          </>
        ) : project.crsSet === false ? ( /* TASKS.csv #2289 — the placeholder is not the project's CRS: no name, code or location from it */
          <>
            <div style={{ fontSize: "var(--font-size-xl)", fontWeight: 600 }}>{tr("Coordinate system not chosen yet")}</div>
            <div style={{ ...note, fontSize: "var(--font-size-base)" }}>{tr("The coordinates are the project's own numbers: GeoStrix cannot place them on Earth until you choose the CRS they are in (Project CRS, left).")}</div>
          </>
        ) : (<>
        <div style={{ fontSize: "var(--font-size-xl)", fontWeight: 600 }}>{crsName(project.epsg) || tr("Unrecognized CRS")}</div>
        <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{tr("EPSG:{epsg} · {v}", { epsg: project.epsg, v: metric === true ? tr("projected, metres") : inFeet(project) ? tr("projected, feet") /* #5334 */ : metric === false && !isGeographicCrs(project.epsg) /* yards, links: #5355 */ ? tr("Needs a CRS in metres.") : metric === false ? tr("geographic (degrees) — distances, volumes and grids need a projected CRS") : tr("GeoStrix has no definition for this code: imports cannot be reprojected into it") })}</div>
        {lonLat && (
          <div style={{ ...note, fontSize: "var(--font-size-base)" }}>{tr("Project location: {v}°{v2}, {v3}°{v4}", { v: Math.abs(lonLat[1]).toFixed(4), v2: lonLat[1] >= 0 ? "N" : "S", v3: Math.abs(lonLat[0]).toFixed(4), v4: lonLat[0] >= 0 ? "E" : "W" })}
            {convergence != null && <>{" "}{/* TASKS.csv #3352 — the usual sign: grid convergence is grid north's angle from true north, negative west of the central meridian (the bearing of true north, the opposite, was printed) */}{tr("· grid convergence here {v}{convergence}° (grid north is {v2}° {v3} of true north)", { v: -convergence >= 0 ? "+" : "-", convergence: Math.abs(convergence).toFixed(2), v2: Math.abs(convergence).toFixed(2), v3: -convergence >= 0 ? tr("east") : tr("west") })}</>}
          </div>
        )}
        </>)}
        <div style={{ marginTop: 18, fontSize: "var(--font-size-sm)", color: "var(--color-text-caption)", fontWeight: "var(--font-weight-title)" /* TASKS.csv #3892: a side-panel title */, textTransform: "uppercase", letterSpacing: 0.5 }}>{tr("Loaded data ({inventory})", { inventory: inventory.length })}</div>
        {inventory.length ? (
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.7, color: "var(--color-text-secondary)" }}>
            {inventory.map((i) => <li key={i.key}>{i.label}</li>)}
            {sections?.length ? <li>{tr("Sections ({sections}) — move with the project", { sections: sections.length })}</li> : null}
          </ul>
        ) : <div style={note}>{tr("Nothing loaded yet. Set the project CRS first: every import is then reprojected into it.")}</div>}
      </div>
    </div>
  );
}
