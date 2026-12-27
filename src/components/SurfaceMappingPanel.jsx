// TASKS.csv #316/#317 — sidebar panel (Geophysics & GIS module) for surface mapping data:
//   * Map layers: GeoPackage / shapefile polygons, lines or points, styled by an attribute (optionally
//     from a QGIS .qml picked in the same dialog), draped on the terrain in the 3D view.
//   * Surface structures: outcrop strike/dip CSVs rendered as dip symbols on the terrain.
// Its own component rather than more inline JSX in GeophysicsModule (already ~1,500 lines); it talks
// to the store directly, the same way AddWebLayerModal does.
import React, { useEffect, useMemo, useRef, useState } from "react";
import SourceCrsField from "../components/SourceCrsField.jsx"; // TASKS.csv #488
import DegreesLine, { degreesAsked } from "./DegreesLine.jsx"; // TASKS.csv #5593
import { degreesState } from "../lib/degreeCoords.js";
import { lonLatColumns } from "../lib/lonLat.js";
import AzimuthRefPicker from "./AzimuthRefPicker.jsx"; // TASKS.csv #547
import { bearingsToGrid, northRefText, loadIgrf } from "../lib/azimuthRef.js";
import Papa from "papaparse";
import { Eye, EyeOff, Trash2, ChevronDown, ChevronRight, Palette } from "./icons.js";
import { requestPlanZoom } from "../lib/planZoom.js"; // TASKS.csv #2793
import { useStore } from "../lib/store.jsx";
import { openHelp } from "../lib/help.js"; // TASKS.csv #4070 part 5 — the tab home's "?"
import { parseShapefileZip, parseShapefileParts, listZipNames, readZipEntries } from "../lib/shapefile.js";
import { parseGeoPackage } from "../lib/gpkg.js";
import { reprojectXY, getProj4DefSync, crsName, pointTransform, turnGridBearing, bearingTurn, isGeographicCrs } from "../lib/reproject.js";
import { guessEpsgFromPrjWkt } from "../lib/reprojectMore.js"; // TASKS.csv #3590
import { buildLayer, findField, autoColorFor, projectClipBox } from "../lib/mapLayerBuild.js"; // TASKS.csv #609 — shared with the 3D-view drop
import { askAdoptCrs, placeIn, unsetProjectCrs } from "../lib/adoptCrs.js"; // TASKS.csv #607; unsetProjectCrs: #4160
import { parseQmlStyle, autoCategories, applyQmlToCategories, STRUCTURE_CLASS_COLORS, STRUCTURE_CLASS_LABELS, /* #2266 */ roundedDegrees, } from "../lib/mapLayers.js";
import { guessStructureColumns, parseStructureRows, bestStationColumn /* #1826 */, STRUCTURE_CLASSES, structureClass, structureCodeKey, convertEach /* #5004 */ } from "../lib/mapStructures.js"; // TASKS.csv #3590
import { downholeTableColumns, structureCodeColumn } from "../lib/downholeTableGuess.js"; // TASKS.csv #1722
import { binaryKind, readStructureWorkbook, structureRowsFromSamples } from "../lib/structureTable.js"; // TASKS.csv #3842
import { uniqueLayerName } from "../lib/interpretation.js"; // TASKS.csv #2573
import { defaultDiscSize, discSizeMax } from "../lib/outcropDiscSize.js"; // TASKS.csv #2412
import { SYMBOLS, FAMILIES, familyFor, projectSymbolChoices, symbolSvg, typeKey } from "../lib/structureSymbols.js"; // TASKS.csv #3066

import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { featureCountText } from "../lib/featureCount.js"; // TASKS.csv #1116
import MapImportReview from "./MapImportReview.jsx"; // TASKS.csv #1325
import { classifyTables, heldRefBox, needsImportReview, isCoveringPolygon } from "../lib/mapImportReview.js";
import { CATEGORICAL_SAFE_COLORS } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";
import { collarSubcrop, subcropLayer, roleWithCodes, subcropLeftOut, holeStartCodes, subcropSkippedCodes, coverRoleSource, dominantStartUnit } from "../lib/collarSubcrop.js"; // TASKS.csv #1719; roleWithCodes: #2407; subcropLeftOut: #2566; holeStartCodes: #2956; skipped codes: #3366
import { outlineLayer, defaultReach, PAD_M, mergePads } from "../lib/subcropOutlines.js"; // TASKS.csv #2956
import { siteSpacingM } from "../lib/siteYardstick.js"; // TASKS.csv #4293 — the one spacing yardstick
import { loggedCodeSpellings, withLogColours } from "../lib/logColours.js"; // TASKS.csv #2970
import { categoryColor, LAYER_META } from "../lib/layers.js"; // TASKS.csv #1719 — the logs' own colours
import { exportCrs, structureSetToWorld, atLocal } from "../lib/tiedExport.js"; // TASKS.csv #2322 — a tied local grid's exports through its tie
import { toExportCsv } from "../lib/tabular.js";
import { checkGpkgSize } from "../lib/gpkgSize.js"; // TASKS.csv #1716
import { readGeoPackageNear, GPKG_IN_PLACE_BYTES } from "../lib/gpkgInPlace.js"; // TASKS.csv #1716
import { canReadGpkgInPlace, tabSiblingShapefile } from "../lib/desktop.js"; // tabSiblingShapefile: #1349
import CoveringLayers from "./CoveringLayers.jsx"; // TASKS.csv #1823
import MoreFold from "./MoreFold.jsx";
import { MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import { graduatedStyle, graduatedCategories, parseBreaks, isMostlyNumeric } from "../lib/mapGraduated.js"; // TASKS.csv #1600
import { projectTargetEpsg } from "../lib/projectTarget.js"; // TASKS.csv #2287 — no reprojection INTO the placeholder CRS
import { tieOf, fileToLocal, fileBearingToLocal } from "../lib/localGridTie.js"; // TASKS.csv #2320; fileBearingToLocal: #4691
import { structureIconSet, lineScaleOf } from "../lib/structureKmzIcons.js"; // TASKS.csv #3066 / #3068 — the USGS symbols replace #2681's strike icon (shared with the project KMZ)
import { mineGridOf, mineSourceOf, isMineSource, mineChoiceToProject, mineSourceSentence, mineBearingToProject } from "../lib/mineGrid.js"; // mineBearingToProject: #4691; // TASKS.csv #2586; the mine-grid Source CRS: #2684
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2265
import { mapGroundRows } from "../lib/mapGround.js"; // TASKS.csv #4236
import { structureGroundCounts, surfaceFlatElevation, noTerrainGround } from "../lib/viewer/surfacePlacement.js"; import { terrainGroundAt } from "../lib/viewer/geomath.js"; import { mapLayerOnCollars } from "../lib/viewer/sceneBuilders.js"; // TASKS.csv #2485 (2); surfaceFlatElevation: #2753; noTerrainGround, mapLayerOnCollars: #3368
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import LineWidthSelect from "./LineWidthSelect.jsx"; // TASKS.csv #5230
import LayerExportSelect from "./LayerExportSelect.jsx"; // TASKS.csv #5246
import { INCROP_TOOL } from "../lib/incropLines.js";
import { noticeLevel, noticeText } from "../lib/notices.js";
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5214 / #5285
import { readFailure, joinMore } from "../lib/importErrors.js"; // TASKS.csv #5285 — a file that could not be read: what, what to do, the file and message behind More
import { isFootCrs } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436

// TASKS.csv #2093 / #1826 — the structure import's skipped rows, one reason each (parseStructureRows' skipWhy)
export function skipReasons(w = {}, names = {}) { // names: the rows skipped for no direction (#2958)
  return [
    w.noMeasurement && tr("{n} with no measurement at all", { n: w.noMeasurement }),
    w.repeatedHeader && tr("{n} repeated header row(s) inside the file", { n: w.repeatedHeader }), /* TASKS.csv #3851 (3) */
    w.noXY && tr("{n} with no easting or northing", { n: w.noXY }),
    w.noDip && tr("{n} with a bearing but no dip (a chip line or a trend, not a plane)", { n: w.noDip }),
    w.badDip && tr("{n} with a dip that is not a number from 0 to 90", { n: w.badDip }),
    w.badBearing && tr("{n} with a dip direction or strike outside 0 to 360 (a typing slip)", { n: w.badBearing }), /* TASKS.csv #3847 */
    w.bearingUnread && tr("{n} with a dip direction or strike that is not a number (a quadrant bearing such as N45E is not read)", { n: w.bearingUnread }),
    w.noDirection && tr("{n} with a dip over 0 but no dip direction or strike ({rows})", { n: w.noDirection, rows: (names.noDirection || []).slice(0, 8).join(", ") + ((names.noDirection || []).length > 8 ? "…" : "") }), // #2958
  ].filter(Boolean).join("; ");
}

// the "?" the pane header gives a tool pane, here for the tab's home (both lists under one roof, no header)
const HelpLink = ({ id, name }) => <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" onClick={() => openHelp(id)} aria-label={tr("Help: {name}", { name })}>?</button>; // the name is the tooltip a screen reader gets; a sighted user has the pane headers' wording
export default function SurfaceMappingPanel({ pBtn, numInput, part = null, handedFiles = null, onHandedTaken = null }) { // part: "maps" | "structures" | null = both (TASKS.csv #458)
  const {
    project, terrain, projectIsEmpty, setEpsg, // #607
    mapLayers, addMapLayer, updateMapLayer, removeMapLayer, goToModule /* #2793 */, startBatch /* #5487 */,
    surfaceStructures, addSurfaceStructureSet, updateSurfaceStructureSet, removeSurfaceStructureSet,
  collars = [], /* #1325 */ surfaceSamples = [], /* #1715 */ survey = [], layers = {}, desurveyMethod, viewerUiState, /* #1719 */ setStructureCodeClasses /* #2266 */, setStructureSymbolByType /* #3094 */, modellingCodes /* #2407 */, setModellingCodes /* #2956 */ } = useStore();
  const mapInput = useRef(null);
  const qmlInput = useRef(null);
  const qmlTargetRef = useRef(null);
  const structInput = useRef(null);
  const sampleStructs = useMemo(() => structureRowsFromSamples(surfaceSamples), [surfaceSamples]); // TASKS.csv #3842
  const [mapMsg, setMapMsg] = useState(null);
  const [structMsg, setStructMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openLegend, setOpenLegend] = useState({});
  const [openMap, setOpenMap] = useState(undefined), [openElev, setOpenElev] = useState({}), [adding, setAdding] = useState(null), [subcropAsked, setSubcropAsked] = useState(false); // TASKS.csv #5779 — the open map card (undefined: the first), its elevation choices, the gold button's choices ("map" | "structs")
  const [pendingStruct, setPendingStruct] = useState(null); // { name, rows, headers, cols }
  // TASKS.csv #2970 — a map unit named like a logged code takes the logs' colour (at import, and whenever 'Colour by' returns to the field)
  const logSpell = useMemo(() => loggedCodeSpellings(layers.litho), [layers.litho]);
  // TASKS.csv #3066 — the USGS (FGDC) symbol per structure type: the project's choices (kept on the sets, set.symbolByType), else the default
  // from the type's words; a change applies to every set that has the type
  // TASKS.csv #3094 — the choice is the project's (setStructureSymbolByType, project.structureSymbolByType): one entry per type, whatever set holds
  // it, kept for a set imported later; the type's old per-set entries (#3066) are cleared so the two cannot disagree
  const symbolChoices = useMemo(() => projectSymbolChoices(surfaceStructures, project?.structureSymbolByType), [surfaceStructures, project?.structureSymbolByType]);
  const setTypeSymbol = (key, family) => {
    setStructureSymbolByType(key, family || null);
    for (const set of surfaceStructures) if (set.symbolByType && key in set.symbolByType) { const next = { ...set.symbolByType }; delete next[key]; updateSurfaceStructureSet(set.id, { symbolByType: next }); }
  };
  const logColourOf = (u) => categoryColor(viewerUiState?.legendOverride?.litho?.[u], LAYER_META.litho, u);
  const logCats = (layer, cats) => withLogColours(cats, logSpell, logColourOf, { byCount: !!(layer.subcropFromCollars || layer.subcropOutlines) });
  const [subDepth, setSubDepth] = useState(""); // TASKS.csv #2956 — blank: the first unit under the cover; a number: the unit that far down each hole
  const [subcropCard, setSubcropCard] = useState(null); // TASKS.csv #2956 — { name, pts, reach, depth } after a subcrop run
  const [typing, setTyping] = useState(null); // TASKS.csv #1719 — one measurement typed in: { station, x, y, z, type, dip, dipDir, comment }
  const [matched, setMatched] = useState(false); // TASKS.csv #5436 — a table's columns set by hand, not imported yet
  const [mapSourceEpsg, setMapSourceEpsg] = useState(""); // #488 — "" = the file's own CRS

  // TASKS.csv #1025 (review #1016, structural geologist) — an outcrop set back out: GeoPackage (POINT Z), KML (the icon
  // turned to the true strike, the dip as its name) or CSV, with dip, dip direction and right-hand-rule strike in grid
  // and true north (they are stored in grid north since #547)
  const exportStructSet = async (s, fmt) => {
    try {
      // TASKS.csv #2267 (review #2174) — the CSV needs no CRS: on a project with none it is written in the project's own grid, the true-north
      // columns left blank; KML and GeoPackage still ask
      const local = project?.crsSet === false && fmt === "csv";
      // TASKS.csv #2322 — on a tied local grid the KMZ / GeoPackage are written in the tie's CRS: the readings through the tie, their dip
      // directions turned by its rotation, the terrain read back at the grid point (s and zAt below are in the tie's CRS from here)
      const ex = local ? null : await exportCrs(project); if (!local && !ex) return;
      const epsg = ex ? ex.epsg : null, tie = ex?.tie || null;
      const ox = await import("../lib/overlayExport.js");
      const { sampleTerrainElevation } = await import("../lib/viewer/geomath.js");
      const zAt = atLocal(tie, terrain ? (x, y) => sampleTerrainElevation(terrain, x, y) : null); // #1206
      s = structureSetToWorld(s, tie);
      const base = (s.name || "structures").replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "_").toLowerCase() || "structures";
      let res;
      if (fmt === "csv") res = await saveFile({ quiet: "success", suggestedName: `${base}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(ox.surfaceStructureRows(s, epsg, zAt)), encoding: "text" });
      else if (fmt === "kml") {
        const toLonLat = await ox.lonLatTransform(epsg);
        if (!toLonLat) throw new Error(tr("EPSG:{epsg} cannot be converted to latitude / longitude.", { epsg }));
        // TASKS.csv #3066 — each reading's USGS (FGDC) symbol, one PNG per symbol used, turned by its strike like #2681's icon
        const feats = ox.surfaceStructureFeatures(s, epsg, zAt), rowsOut = (s.rows || []).filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y)); // the features' rows, in order
        const icons = await structureIconSet([s], { epsg, symbolByType: project?.structureSymbolByType /* #3094 */ }), iconAt = new Map(feats.features.map((f, i) => [f, icons.iconOf(rowsOut[i], s)]));
        const kml = ox.featuresToKml(feats, { name: s.name, toLonLat, nameOf: (f) => (f.attributes.dip !== "" ? `${Math.round(f.attributes.dip)}°` : ""), colorOf: (f) => STRUCTURE_CLASS_COLORS[f.attributes.cls] || "#555555", headingOf: (f) => iconAt.get(f)?.heading ?? (f.attributes.strike_rhr_true !== "" ? f.attributes.strike_rhr_true : null), iconOf: (f) => iconAt.get(f)?.href ?? null /* #3066 */ });
        // TASKS.csv #2681 — a .kmz: the KML and the strike-symbol icon it points at, so Google Earth turns a dip symbol, not its pushpin
        const { buildZip } = await import("../lib/shapefile.js");
        const kmz = buildZip([{ name: "doc.kml", data: new TextEncoder().encode(kml) }, ...icons.files]);
        res = await saveFile({ quiet: "success", suggestedName: `${base}.kmz`, threeD: false, filters: [{ name: "KMZ", extensions: ["kmz"] }], content: kmz });
      } else {
        const bytes = await (await import("../lib/gpkg.js")).buildGeoPackage([{ name: base, ...ox.surfaceStructureFeatures(s, epsg, zAt), epsg }]);
        res = await saveFile({ quiet: "success", suggestedName: `${base}.gpkg`, threeD: true, filters: [{ name: "GeoPackage", extensions: ["gpkg"] }], content: bytes });
      }
      if (res && !res.ok && res.error) throw new Error(res.error);
    } catch (err) { const n = describeError({ what: tr("Couldn't export {name}.", { name: s.name }), next: tr("Try again."), details: { message: err.message } }); setStructMsg({ ok: false, text: n.text, more: n.more }); } // #5285
  };

  const [importReview, setImportReview] = useState(null); // #1325 — { rows, resolve }
  // TASKS.csv #5436 — a measurement being typed is asked about; a table or a review waiting is closed (its Cancel)
  useEffect(() => { if (!pendingStruct) setMatched(false); }, [pendingStruct]);
  useProjectDraft((typing && Object.values(typing).some((v) => v !== "" && v != null)) || pendingStruct?.typed ? tr("Add a measurement") : matched ? tr("Outcrop structures") : null, () => { setTyping(null); setPendingStruct(null); importReview?.resolve(null); });
  const importMaps = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true); setMapMsg(null);
    const here = startBatch(); // #5487 — the layers go to the project the files were picked in; so does what is said of them
    const lower = (f) => f.name.toLowerCase();
    const base = (f) => f.name.replace(/\.[^.]+$/, "");
    const qmlFiles = files.filter((f) => lower(f).endsWith(".qml"));
    const qmlByBase = {};
    for (const f of qmlFiles) qmlByBase[base(f).toLowerCase()] = parseQmlStyle(await f.text());
    // A single .qml in the selection styles every layer imported with it, whatever its name — that's the
    // common case (a .gpkg and its exported style, named differently like Matt's sample pair).
    const soleQml = qmlFiles.length === 1 ? qmlByBase[base(qmlFiles[0]).toLowerCase()] : null;
    const done = [];
    const failed = [], readErrs = [], hurtMore = []; // readErrs (#5285): [{ file, error }], said together in the standard shape with the messages behind More
    const looseShp = {};
    files.forEach((f) => { const m = lower(f).match(/\.(shp|dbf|prj|cpg)$/); if (m) (looseShp[base(f)] ||= {})[m[1]] = f; }); // #415 .cpg
    let projectEpsg = projectTargetEpsg(project), empty = projectIsEmpty; // projectTargetEpsg: #2287 // #607 — the first layer of an empty project may set its CRS
    // TASKS.csv #1325 — everything is read first, then sorted, and only then added: see reviewTables below
    const queued = [];
    const addParsed = (parsed, sourceName, opts = {}) => { queued.push({ parsed, sourceName, opts }); };
    let colourAt = mapLayers.length, layersAdded = 0;
    const tableOnly = []; // #1325 — attribute tables: nothing wrong with them, but nothing to draw
    let gone = false; // #5436 — another project is shown: nothing more of this drop is added
    const addNow = async (parsed, sourceName, { wgs84 = false } = {}) => {
      if (gone) return;
      // TASKS.csv #1250 — "wj — wj (points)": a family name that repeats the file name reads "wj — points", as the other importers' do
      if (parsed.name && String(parsed.name).startsWith(`${sourceName} (`)) parsed = { ...parsed, name: parsed.name.slice(sourceName.length + 2).replace(/\)$/, "") };
      const qml = qmlByBase[sourceName.toLowerCase()] || soleQml || null;
      // #1106 — a GPX / GeoJSON file is in longitude / latitude: never offered as the project CRS (not metric)
      const mineSrc = isMineSource(mapSourceEpsg), srcOv = wgs84 && mineSrc ? "" : mapSourceEpsg; // #2684 — a GPX / GeoJSON / KML is longitude / latitude, never on the mine grid
      const adopted = wgs84 || mineSrc ? null : await askAdoptCrs( /* #5436 taken down: below */ { isEmpty: empty, currentEpsg: projectEpsg, declaredEpsg: mapSourceEpsg || parsed.epsg, fileName: sourceName, at: isFootCrs(mapSourceEpsg || parsed.epsg) ? placeIn(mapSourceEpsg || parsed.epsg, (parsed.features || []).slice(0, 500).flatMap((f) => (f.parts || [f.geometry || []]).flat().slice(0, 50).map((q) => ({ x: q?.[0], y: q?.[1] })))) : null, // #5334
        crsUnset: project?.crsSet === false && !project?.localGrid && !projectEpsg /* #4160 */ });
      if (adopted === undefined) { gone = true; return; } // #5436 taken down
      if (adopted) { setEpsg(adopted); projectEpsg = adopted; done.push(tr("project CRS set to EPSG:{epsg}", { epsg: adopted })); }
      empty = false;
      // #1715 — clipped to the project area (collars, surface samples) when there is one
      let layer = buildLayer(parsed, { sourceName, projectEpsg, qml, sourceOverride: srcOv, mineSource: mineSourceOf(project) /* #2684 */, tie: tieOf(project) /* #2320 */, mineGrid: srcOv ? null : mineGridOf(project), collars /* #2586 */, clipTo: projectClipBox([...(collars || []), ...(surfaceSamples || [])]) });
      if (layer?.outside) { failed.push(tr("{name}: none of its {n} features comes within reach of the project's holes and samples, so nothing was imported (check its CRS if it should).", { name: sourceName, n: layer.outside.toLocaleString() })); return; }
      if (!layer) { failed.push(tr("{name}: no usable features", { name: `${sourceName}${parsed.name ? ` (${parsed.name})` : ""}` })); return; }
      if (!qml && !layer.styleBreaks && layer.categories.length > 1) layer = { ...layer, categories: logCats(layer, layer.categories) }; // #2970 — the logs' colours
      // #1325 — a layer with no units to tell apart gets a colour of its own: a batch used to be one amber
      if (!qml && layer.categories.length <= 1) { const color = CATEGORICAL_SAFE_COLORS[colourAt % CATEGORICAL_SAFE_COLORS.length]; layer = { ...layer, color, categories: layer.categories.map((c) => ({ ...c, color })) }; }
      colourAt++;
      if (!qml && isCoveringPolygon(layer.name, layer.geomType)) layer = { ...layer, opacity: 0.08, showOutlines: true }; // #1325
      layersAdded++;
      // file: #1601 — points and lines at their own elevations. TASKS.csv #1606 (review #1497, Lawyers) — with no terrain yet the layer is still
      // 'terrain' (drawn flat at its elevation until one exists, sceneBuilders.syncMapLayers), so a terrain built later drapes it: as 'flat'
      // it stayed at 1,834 m over the new terrain until 'Drape on terrain' was ticked on each card
      addMapLayer({ ...layer, drapeMode: !terrain && layer.hasZ && layer.geomType !== "polygon" ? "file" : "terrain" });
      // TASKS.csv #1116 — whole phrases (the geometry name used to take an English "s")
      // #1716 — read in place: one line, counted against the whole table, not against the rows the R-tree returned
      if (parsed.inPlace) done.push(tr("{name}: {kept} of its {total} features lie near the project, read from the file in place; the rest, far from the holes and samples, were left out.", { name: layer.name, kept: layer.features.length.toLocaleString(), total: parsed.inPlace.total.toLocaleString() }));
      else if (layer.clipped) done.push(tr("{name}: {kept} of its {total} features lie near the project; the rest, far from the holes and samples, were left out.", { name: layer.name, kept: layer.clipped.kept.toLocaleString(), total: layer.clipped.total.toLocaleString() })); // #1715
      done.push(`${layer.name}: ${featureCountText(layer.features.length, layer.geomType)}${layer.skipped ? ` (${tr("{n} empty/unsupported skipped", { n: layer.skipped })})` : ""}, ${layer.crsNote}${qml ? `, ${tr("styled from .qml")}` : ""}`);
    };
    for (const f of files) {
      const n = lower(f);
      try {
        if (n.endsWith(".gpx") || n.endsWith(".geojson") || n.endsWith(".json")) {
          // TASKS.csv #1106 — GPX (waypoints, tracks, routes) and GeoJSON, one layer per geometry kind, reprojected from WGS 84
          const { parseGPX, gpxToLayers, geojsonImportLayers, damagedSaid, unknownCrsError } = await import("../lib/gpxGeojson.js");
          const text = await f.text();
          const layers = n.endsWith(".gpx") ? gpxToLayers(parseGPX(text)) : geojsonImportLayers(text); // skipped features said: #4800
          const hurt = damagedSaid(layers.damaged); // #5418
          if (hurt) { failed.push(`${f.name}: ${hurt.text}`); hurtMore.push(`${f.name}\n${hurt.more}`); }
          if (!layers.length) throw new Error(tr("no points, lines or polygons in this file"));
          // TASKS.csv #5459 — a CRS name GeoStrix does not know is not "no CRS": it stops and is named, unless a Source CRS says how to read it
          if (layers.crsUnknown && !mapSourceEpsg) throw unknownCrsError(layers.crsUnknown);
          layers.forEach((l) => addParsed({ ...l, name: layers.length > 1 ? l.name : null }, base(f), { wgs84: l.epsg === 4326 }));
        } else if (n.endsWith(".kml") || n.endsWith(".kmz")) { // #1247
          const { readKmlFile, kmlToMapLayers } = await import("../lib/kml.js");
          const kml = await readKmlFile(f), layers = kmlToMapLayers(kml.features, kml);
          if (layers.damaged) { const hurt = (await import("../lib/damagedParts.js")).damagedSaid(layers.damaged); failed.push(`${f.name}: ${hurt.text}`); hurtMore.push(`${f.name}\n${hurt.more}`); } // #5431
          if (!layers.length) throw new Error(tr("no points, lines or polygons in this file"));
          layers.forEach((l) => addParsed({ ...l, name: layers.length > 1 ? l.name : null }, base(f), { wgs84: true }));
        } else if (n.endsWith(".gpkg")) {
          // #1716 — a big file is opened in place by the desktop app and only the features around the project are read
          const near = f.size > GPKG_IN_PLACE_BYTES && canReadGpkgInPlace() && !isMineSource(mapSourceEpsg) /* #2684 — the clip box is in the project CRS, not the grid's */
            ? await readGeoPackageNear(f, { clipBox: projectClipBox([...(collars || []), ...(surfaceSamples || [])]), projectEpsg, sourceEpsg: mapSourceEpsg || null })
            : null;
          if (near) {
            if (!near.layers.length) throw new Error(tr("none of its {n} feature tables has anything within reach of the project's holes and samples, so nothing was imported (check its CRS if it should).", { n: near.outside.length }));
            near.layers.forEach((l) => {
              addParsed(l, base(f));
              if (l.inPlace.truncated) failed.push(tr("{name}: only the first {kept} features near the project were read; export a smaller area from QGIS for the rest.", { name: l.name, kept: l.inPlace.kept.toLocaleString() }));
            });
            continue;
          }
          checkGpkgSize(f); // #1716 — refused before reading when too big
          const { layers } = await parseGeoPackage(await f.arrayBuffer());
          const usable = layers.filter((l) => l.features.length);
          if (!usable.length) throw new Error(tr("no feature tables with geometry"));
          usable.forEach((l) => addParsed(l, base(f)));
        } else if (n.endsWith(".zip")) {
          // TASKS.csv #627 — a zipped GeoPackage (no .shp inside): unpack only the .gpkg file(s) and read them as above
          const zbuf = await f.arrayBuffer();
          const zipNames = await listZipNames(zbuf);
          const gpkgs = zipNames.filter((x) => /\.gpkg$/i.test(x));
          if (gpkgs.length && !zipNames.some((x) => /\.shp$/i.test(x))) {
            for (const g of gpkgs) {
              let entry;
              // #1716 — over the zip limit: the .gpkg itself can be read around the project in the desktop app
              try { entry = (await readZipEntries(zbuf, { test: (x) => x === g }))[g]; } catch (e) { throw new Error(canReadGpkgInPlace() && /uncompressed/.test(e.message) ? `${e.message} ${tr("Unzip it and import the .gpkg itself: GeoStrix then reads only the features around the project's holes and samples.")}` : e.message); }
              const { layers } = await parseGeoPackage(entry);
              const usable = layers.filter((l) => l.features.length);
              if (!usable.length) throw new Error(tr("no feature tables with geometry in {g}", { g }));
              usable.forEach((l) => addParsed(l, base(f)));
            }
            continue;
          }
          const first = await parseShapefileZip(zbuf);
          const names = first.layerNames || [first.layerName];
          for (const ln of names) {
            const p = ln === first.layerName ? first : await parseShapefileZip(zbuf, ln);
            addParsed({ ...p, name: names.length > 1 ? ln : null, epsg: guessEpsgFromPrjWkt(p.prjWkt) }, base(f));
          }
        }
      } catch (err) {
        readErrs.push({ file: f.name, error: err });
      }
    }
    // TASKS.csv #818 — MapInfo TAB (.TAB + .MAP + .ID [+ .DAT]), grouped by base name ignoring case (ARIS sets mix .TAB / .tab)
    const tabGroups = {};
    files.forEach((f) => { const m = lower(f).match(/\.(tab|map|id|dat)$/); if (m) (tabGroups[base(f).toLowerCase()] ||= { name: base(f) })[m[1]] = f; });
    for (const g of Object.values(tabGroups)) {
      if (!g.tab) continue;
      try {
        // TASKS.csv #1349 — a .TAB that only points at other data: a shapefile beside it (read: the .shp picked too, or from the .TAB's
        // own folder), a saved query or a linked spreadsheet / database (said plainly; they used to be 'not supported' or 'no map objects')
        if (!g.map || !g.id) {
          const { parseTabHeader } = await import("../lib/mapinfoTab.js");
          const type = parseTabHeader(new Uint8Array(await g.tab.arrayBuffer())).tableType;
          if (type === "SHAPEFILE") {
            if (Object.keys(looseShp).some((k) => k.toLowerCase() === g.name.toLowerCase() && looseShp[k].shp)) continue; // read below as a shapefile
            const r = await tabSiblingShapefile(g.tab);
            if (!r.ok) { failed.push(tr("{name}.TAB is a MapInfo wrapper around a shapefile: select {name}.shp with its .dbf and .prj too.", { name: g.name })); continue; }
            const txt = (u) => (u ? new TextDecoder().decode(u) : null);
            const p = parseShapefileParts({ shp: r.parts.shp, dbf: r.parts.dbf || null, cpg: txt(r.parts.cpg) }, 0, txt(r.parts.prj));
            if (!r.parts.dbf) failed.push(tr("{name}.shp: no matching .dbf selected — imported without attributes, so it can't be styled by unit", { name: g.name }));
            addParsed({ ...p, name: null, epsg: guessEpsgFromPrjWkt(p.prjWkt) }, g.name);
            continue;
          }
          if (type === "QUERY") { failed.push(tr("{name}.TAB is a saved MapInfo query: it holds no data of its own.", { name: g.name })); continue; }
          if (type && !["NATIVE", "LINKED", "DBF"].includes(type)) { failed.push(tr("{name}.TAB is linked to a {type} file that holds its data: import that table instead.", { name: g.name, type })); continue; }
          tableOnly.push(g.name); continue;
        }
        const { parseMapInfoTab } = await import("../lib/mapinfoTab.js");
        const bytes = async (f) => (f ? new Uint8Array(await f.arrayBuffer()) : null);
        const { layers } = parseMapInfoTab({ tab: await bytes(g.tab), map: await bytes(g.map), id: await bytes(g.id), dat: await bytes(g.dat), name: g.name });
        if (!g.dat) failed.push(tr("{name}: no .DAT selected — imported without attributes, so it can't be styled by unit", { name: g.name }));
        layers.forEach((l) => addParsed({ features: l.features, geomType: l.geomType, name: layers.length > 1 ? l.name : null, epsg: l.epsg, skippedCount: l.skippedCount }, g.name));
      } catch (err) {
        readErrs.push({ file: `${g.name}.TAB`, error: err });
      }
    }
    // TASKS.csv #945 — MapInfo interchange (.MIF [+ .MID]), grouped by base name ignoring case, as the TAB above
    const mifGroups = {};
    files.forEach((f) => { const m = lower(f).match(/\.(mif|mid)$/); if (m) (mifGroups[base(f).toLowerCase()] ||= { name: base(f) })[m[1]] = f; });
    for (const g of Object.values(mifGroups)) {
      if (!g.mif) { failed.push(tr("{name}.MID has no .MIF beside it: select both files.", { name: g.name })); continue; }
      try {
        const { parseMapInfoMif } = await import("../lib/mapinfoMif.js");
        const bytes = async (f) => (f ? new Uint8Array(await f.arrayBuffer()) : null);
        const { layers } = parseMapInfoMif({ mif: await bytes(g.mif), mid: await bytes(g.mid), name: g.name });
        if (!g.mid) failed.push(tr("{name}: no .MID selected — imported without attributes, so it can't be styled by unit", { name: g.name }));
        layers.forEach((l) => addParsed({ features: l.features, geomType: l.geomType, name: layers.length > 1 ? l.name : null, epsg: l.epsg, skippedCount: l.skippedCount }, g.name));
      } catch (err) {
        readErrs.push({ file: `${g.name}.MIF`, error: err });
      }
    }
    for (const [b, parts] of Object.entries(looseShp)) {
      if (!parts.shp) continue;
      try {
        const p = parseShapefileParts({
          shp: new Uint8Array(await parts.shp.arrayBuffer()),
          dbf: parts.dbf ? new Uint8Array(await parts.dbf.arrayBuffer()) : null,
          cpg: parts.cpg ? await parts.cpg.text() : null,
        }, 0, parts.prj ? await parts.prj.text() : null);
        if (!parts.dbf) failed.push(tr("{name}.shp: no matching .dbf selected — imported without attributes, so it can't be styled by unit", { name: b }));
        addParsed({ ...p, name: null, epsg: guessEpsgFromPrjWkt(p.prjWkt) }, b);
      } catch (err) {
        readErrs.push({ file: `${b}.shp`, error: err });
      }
    }
    // TASKS.csv #1325 — sort what was read; ask only when some of it does not belong on this map
    let leftOut = 0;
    {
      // TASKS.csv #1717 (review #1645, Copley) — one row per table / layer of a file, not one per file: a seven-table GeoPackage was ONE
      // tick box, so the geology polygons and contacts could not be taken without 386,025 lake polygons
      const keyOf = (q) => (q.parsed.name ? `${q.sourceName} — ${q.parsed.name}` : q.sourceName);
      const byTable = new Map();
      for (const q of queued) { const k = keyOf(q); if (!byTable.has(k)) byTable.set(k, { name: k, epsg: isMineSource(mapSourceEpsg) ? (q.opts.wgs84 ? 4326 : null) /* #2684 */ : mapSourceEpsg ? Number(mapSourceEpsg) : q.opts.wgs84 ? 4326 : Number(q.parsed.epsg) || null, layers: [], items: [] }); }
      for (const q of queued) { const t = byTable.get(keyOf(q)); t.layers.push(q.parsed); t.items.push(q); if (!t.epsg && q.parsed.epsg) t.epsg = Number(q.parsed.epsg); }
      const tables = [...byTable.values()];
      const counts = new Map();
      tables.forEach((t) => { if (t.epsg) counts.set(t.epsg, (counts.get(t.epsg) || 0) + 1); });
      const common = Number(projectEpsg) || [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const reviewTie = tieOf(project); // TASKS.csv #2320 — on a tied local grid the boxes are compared in grid metres, through the tie
      const toCommon = (b, epsg) => {
        if (reviewTie && Number(epsg)) {
          const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => fileToLocal(reviewTie, x, y, epsg));
          return c.every(Boolean) ? [Math.min(...c.map((p) => p.x)), Math.min(...c.map((p) => p.y)), Math.max(...c.map((p) => p.x)), Math.max(...c.map((p) => p.y))] : null;
        }
        if (Number(epsg) === common) return b;
        if (!common || !getProj4DefSync(epsg) || !getProj4DefSync(common)) return null;
        const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => reprojectXY(x, y, epsg, common));
        return c.every(Boolean) ? [Math.min(...c.map((p) => p.x)), Math.min(...c.map((p) => p.y)), Math.max(...c.map((p) => p.x)), Math.max(...c.map((p) => p.y))] : null;
      };
      const refBox = heldRefBox({ mapLayers, collars, projectEpsg: reviewTie ? null : projectEpsg, common, toCommon, geographic: !!common && isGeographicCrs(common), tied: !!reviewTie }); // #5461
      const rows = classifyTables(tables, { toCommon, refBox });
      let keep = new Set(tables.map((t) => t.name));
      // TASKS.csv #1720 (review #1645, Copley) — the review's state ({ rows, resolve }) stays referenced by React's previous render of this
      // panel until it renders again, and the rows reach every parsed table: cancelling a 791 MB GeoPackage's review held 2.7 GB until an
      // unrelated pane switch. The tables are emptied in place once the review is answered (the chosen ones are in the store by then).
      const release = () => { for (const t of tables) { t.layers.length = 0; t.items.length = 0; } rows.length = 0; queued.length = 0; };
      if (needsImportReview(rows)) {
        const chosen = await new Promise((resolve) => setImportReview({ rows, resolve }));
        setImportReview(null);
        keep = chosen || new Set();
        if (!chosen) { release(); setBusy(false); setMapMsg(null); return; } // Cancel: nothing changes
        leftOut = tables.length - keep.size;
      }
      for (const t of tables) if (keep.has(t.name)) for (const q of t.items) await addNow(q.parsed, q.sourceName, q.opts);
      release();
      if (gone) { setBusy(false); setMapMsg(null); return; }
    }
    // TASKS.csv #1248 — a file no branch above takes vanished without a word
    for (const f of files) if (/\.(csv|txt|xlsx|xls)$/i.test(f.name)) failed.push(tr("{name}: a table, not a map layer. Sample points go in Geochem > Surface samples, structures in Outcrop structures.", { name: f.name })); // #1600
    else if (!/\.(gpkg|zip|shp|shx|dbf|prj|cpg|sbn|sbx|qix|tab|map|id|dat|ind|mif|mid|gpx|geojson|json|kml|kmz|qml)$/i.test(f.name)) failed.push(tr("{name}: not a format this importer reads (.gpkg, .zip, .shp, .tab, .mif, .gpx, .geojson, .kml, .kmz).", { name: f.name }));
    if (qmlFiles.length && !files.some((f) => /\.(gpkg|zip|shp|tab|mif)$/i.test(f.name))) failed.push(tr("A .qml styles an existing layer: use the .qml button on its card."));
    setBusy(false);
    // #1325 — past a few layers the list is a wall of text: each layer's own note is under Map layers
    const summary = done.length > 6 ? tr("Imported {n} layers.", { n: layersAdded }) + (leftOut ? ` ${tr("Left out {n} tables.", { n: leftOut })}` : "") : done.length ? tr("Imported {done}.", { done: done.join("; ") }) + (leftOut ? ` ${tr("Left out {n} tables.", { n: leftOut })}` : "") : "";
    const tablesNote = tableOnly.length ? tr("{n} attribute table(s) have no map objects, so they were not added: {names}. Import them from the tab their data belongs to.", { n: tableOnly.length, names: tableOnly.join(", ") }) : "";
    const readMsg = readErrs.length ? readFailure(readErrs, { affected: null }) : null;
    if (!here(true)) setMapMsg({ ok: !failed.length && !readMsg, text: [summary, tablesNote, failed.length ? tr("Problems: {failed}", { failed: failed.join("; ") }) : "", readMsg?.text].filter(Boolean).join(" "), more: joinMore([readMsg?.more, ...hurtMore]) });
  };

  const applyQmlToLayer = async (file) => {
    const layer = mapLayers.find((l) => l.id === qmlTargetRef.current);
    if (!file || !layer) return;
    const qml = parseQmlStyle(await file.text());
    if (!qml) { setMapMsg({ ok: false, text: tr("{name}: no categorized style found (only QGIS \"Categorized\" styles are read).", { name: file.name }) }); return; }
    const field = findField(layer.fields, qml.field);
    if (!field) { setMapMsg({ ok: false, text: tr("{name} styles the \"{field}\" attribute, which \"{name2}\" doesn't have (it has: {fields}).", { name: file.name, field: qml.field, name2: layer.name, fields: layer.fields.join(", ") }) }); return; }
    const cats = applyQmlToCategories(autoCategories(layer.features, field, autoColorFor()), qml);
    const matched = cats.filter((c) => qml.categories.some((q) => q.value === c.value)).length;
    updateMapLayer(layer.id, { styleField: field, categories: cats, opacity: Math.max(0.15, qml.opacity) });
    setMapMsg({ ok: true, text: tr("Applied {name} to \"{name2}\": {matched} of {cats} unit(s) matched a style category.", { name: file.name, name2: layer.name, matched, cats: cats.length }) });
  };

  // TASKS.csv #1719 / #2956 — the subcrop from collars (the button's body, a function since #2956 so 'Make it again' can run it); replace: the
  // layer a previous run made, removed first
  // TASKS.csv #3366 (#3195, Galore Creek) — the codes skipped as cover above the mapped unit, named in the result: breccia B, read as no recovery
  // from its notes, was skipped in 7 holes and nothing said so. A role read from the notes says so.
  const skippedText = (list) => !list.length ? "" : tr("Skipped as cover above the mapped unit: {codes}.", { codes: list.slice(0, 8).map((c) => {
    const v = { code: c.code, n: c.holes, m: c.maxM };
    return coverRoleSource(c.code, modellingCodes) !== "notes" ? tr("{code} in {n} hole(s), up to {m} m", v) : c.role === "overburden" ? tr("{code} in {n} hole(s), up to {m} m (overburden, from its notes)", v) : tr("{code} in {n} hole(s), up to {m} m (no recovery, from its notes)", v);
  }).join("; ") + (list.length > 8 ? "; …" : "") });
  const makeSubcrop = async (replace = null) => {
    // TASKS.csv #2265 (review #2174) — on a project drilled from underground the 'top of each hole' is a drill position on a mine level,
    // not the surface: asked first, named for what it is. (Its NPRC / Unknown 'units' are cover since #2227: roleForLithology reads the notes.)
    const ug = collarsLookUnderground(collars, survey);
    if (ug.underground && !await askConfirm(tr("The collars look underground ({upward} hole(s) drilled upward, {stacked} pair(s) of collars stacked). These points would sit on the mine levels, not form a subcrop map. Make them anyway?", { upward: ug.upward, stacked: ug.stacked }))) return;
    const rep = { lateStart: [], gap: [] }; // #3841: gap = an unlogged stretch between the cover and the first rock; TASKS.csv #2411 / #2570 — logs that start below the collar
    const depth = String(subDepth).trim() === "" ? null : Number(subDepth); // #2956
    if (depth != null && !(depth >= 0)) { setMapMsg({ ok: false, text: tr("The depth below the collar must be a number of metres, 0 or more.") }); return; }
    const pts = collarSubcrop({ collars, survey, litho: layers.litho, desurveyMethod, roleOf: roleWithCodes(modellingCodes), report: rep, atDepthM: depth }); // roleOf: #2407; atDepthM: #2956
    const skippedCodes = subcropSkippedCodes({ collars, litho: layers.litho, roleOf: roleWithCodes(modellingCodes) }); // #3366
    const late = rep.lateStart.length ? tr("{n} hole(s) whose log starts below the collar ({a}–{b} m down) were left out: their first logged unit is down the hole, not a subcrop ({ids}).", { n: rep.lateStart.length, a: Math.round(arrMin(rep.lateStart.map((h) => h.logStart)) * 10) / 10, b: Math.round(arrMax(rep.lateStart.map((h) => h.logStart)) * 10) / 10, ids: rep.lateStart.slice(0, 5).map((h) => h.hole_id).join(", ") + (rep.lateStart.length > 5 ? ", …" : "") }) : "";
    // TASKS.csv #3841 - holes whose log stops after the cover and starts again further down: missing log is not cover, so they are left out and named
    const gapText = rep.gap.length ? tr("{n} hole(s) with an unlogged stretch above the first rock ({a}–{b} m) were left out: missing log is not cover ({ids}).", { n: rep.gap.length, a: Math.round(arrMin(rep.gap.map((h) => h.rockStart - h.coverEnd)) * 10) / 10, b: Math.round(arrMax(rep.gap.map((h) => h.rockStart - h.coverEnd)) * 10) / 10, ids: rep.gap.slice(0, 5).map((h) => h.hole_id).join(", ") + (rep.gap.length > 5 ? ", …" : "") }) : "";
    if (!pts.length) { setMapMsg({ ok: false, text: [depth != null ? tr("No hole's log covers {d} m down.", { d: depth }) /* #2956 */ : tr("No hole has a logged unit under its overburden / casing to place."), late, gapText, skippedText(skippedCodes) /* #3366 */].filter(Boolean).join(" ") }); return; }
    const base = depth != null ? tr("Units {d} m down the holes", { d: depth }) /* #3378 — down each hole, not below the collars */ : ug.underground ? tr("Units at the collars") : tr("Subcrop from collars"); // #2265; at a depth: #2956
    if (replace) removeMapLayer(replace.id); // #2956 — 'Make it again' replaces the layer it made
    let name = base; for (let k = 2; mapLayers.some((l) => l.name === name && l.id !== replace?.id); k++) name = `${base} (${k})`;
    const layer = subcropLayer(pts, name, (u) => categoryColor(viewerUiState?.legendOverride?.litho?.[u], LAYER_META.litho, u));
    addMapLayer({ ...layer, drapeMode: terrain ? "terrain" : "file" });
    const skipped = collars.length - pts.length - rep.lateStart.length - rep.gap.length - (rep.notAtDepth || 0); // the late starts are said on their own (#2411)
    setSubcropCard({ name, pts, reach: String(defaultReach(mergePads(pts).points)), depth }); // #2956
    // TASKS.csv #3840 - the first sentence: most holes start in a code that was mapped as rock (OVBN, 'overburden' in the file: 59 of 62 points)
    const dom = depth == null ? dominantStartUnit({ collars, litho: layers.litho, points: pts, roleOf: roleWithCodes(modellingCodes) }) : null;
    const domText = dom ? tr("{n} of {total} hole(s) start in {code}, mapped here as a unit, not as cover. If it is overburden or casing, tick it below and press Make it again.", { n: dom.holes, total: dom.total, code: dom.code }) : "";
    setMapMsg({ ok: true, text: [domText, depth != null ? tr("{name}: {n} point(s), {units} unit(s): the unit logged {d} m down each hole, at the hole's position at that depth.", { name, n: pts.length, units: layer.categories.length, d: depth }) /* #2956 */ : tr("{name}: {n} point(s), {units} unit(s): each hole's first logged unit under its cover. A start for the map, not a mapped outcrop.", { name, n: pts.length, units: layer.categories.length }),
      rep.notAtDepth ? tr("{n} hole(s) whose log does not cover {d} m down were left out.", { n: rep.notAtDepth, d: depth }) : "" /* #2956 */, skipped > 0 ? (() => { const lo = subcropLeftOut({ collars, litho: layers.litho, roleOf: roleWithCodes(modellingCodes) }); if (depth != null) lo.coverOnly = 0; /* #3378 — at a depth a hole in cover gives a point */ return tr("{n} hole(s) were left out: {a} with no lithology log, {b} with only blank codes, {c} with only cover (overburden / casing / no recovery).", { n: skipped, a: lo.noLog, b: lo.blankOnly, c: lo.coverOnly }); })() /* #2566 — the reason, not one guess for all */ : "", late, gapText, skippedText(skippedCodes) /* #3366 */, depth == null ? tr("Each point keeps the vertical depth of cover (cover_m) and its length down the hole (cover_along_hole_m). 'Colour by depth of cover' below maps it.") /* #3378 */ : ""].filter(Boolean).join(" ") }); // cover_m: #2956
  };
  // TASKS.csv #2956 — a code ticked as cover in the subcrop card: its role written as 3D Modelling > Modelling codes would (unticked: stratigraphic)
  const setCoverRole = (code, on) => setModellingCodes((p) => {
    const base = p || { codes: [], assign: {}, ties: [] }, list = [...(base.codes || [])];
    const i = list.findIndex((c) => String(c.name).trim().toUpperCase() === code.toUpperCase()), role = on ? "overburden" : "stratigraphic";
    if (i < 0) list.push({ name: code, role }); else list[i] = { ...list[i], role };
    return { ...base, codes: list };
  });
  const outlineSubcrop = () => {
    const c = subcropCard, reachM = Number(c?.reach);
    if (!c || !(reachM > 0)) { setMapMsg({ ok: false, text: tr("Give the distance from the holes as a number of metres above 0.") }); return; }
    const base = tr("{name} outlines", { name: c.name });
    let name = base; for (let k = 2; mapLayers.some((l) => l.name === name); k++) name = `${base} (${k})`;
    const layer = outlineLayer(c.pts, name, (u) => categoryColor(viewerUiState?.legendOverride?.litho?.[u], LAYER_META.litho, u), { reachM });
    if (!layer.features.length) { setMapMsg({ ok: false, text: tr("No outline could be made from these points.") }); return; }
    addMapLayer(layer);
    setMapMsg({ ok: true, text: tr("{name}: {n} polygon(s), {units} unit(s): each hole's area, cut back to {r} m (median hole spacing {s} m). Borders lie half-way between holes, not on mapped contacts: Model it takes no order from them.", { name, n: layer.features.length, units: layer.categories.length, r: reachM, s: Math.round(siteSpacingM(mergePads(c.pts).points) || 0) }) + (layer.padsMerged?.pads ? " " + tr("{n} pad(s) with holes within {m} m of each other count as one site each (the commoner unit); {d} of them met different units ({ex}).", { n: layer.padsMerged.pads, m: PAD_M, d: layer.padsMerged.disagree, ex: layer.padsMerged.examples.join("; ") || "-" }) : "") }); /* TASKS.csv #3848 */
  };
  const changeStyleField = (layer, field, force = false) => {
    const grad = graduatedStyle(layer.features, field, force); // TASKS.csv #1600 - a numeric field in classes
    updateMapLayer(layer.id, grad ? { styleField: field, ...grad } : { styleField: field, styleBreaks: null, categories: logCats(layer, autoCategories(layer.features, field, autoColorFor())) /* #2970 */ });
  };
  const setBreaks = (layer, text) => { // #1600
    const b = parseBreaks(text);
    if (b.length) updateMapLayer(layer.id, { styleBreaks: b, categories: graduatedCategories(layer.features, layer.styleField, b) });
  };
  const eachValue = (layer) => updateMapLayer(layer.id, { styleBreaks: null, categories: logCats(layer, autoCategories(layer.features, layer.styleField, autoColorFor())) /* #2970 */ });

  const readStructCsv = async (fileList) => {
    const all = Array.from(fileList || []);
    // TASKS.csv #818 — a MapInfo point table (.TAB + .MAP + .ID + .DAT): its points' attributes become the rows, with
    // the point coordinates added as Easting / Northing, then the same column check as a CSV
    const tabFile = all.find((f) => /\.(tab|mif)$/i.test(f.name)), isMif = !!tabFile && /\.mif$/i.test(tabFile.name); // .mif: #945
    if (tabFile) {
      setStructMsg(null);
      const stem = tabFile.name.replace(/\.[^.]+$/, "").toLowerCase();
      const part = (ext) => all.find((f) => f.name.toLowerCase() === `${stem}.${ext}`);
      try {
        const bytes = async (f) => (f ? new Uint8Array(await f.arrayBuffer()) : null);
        let layers;
        if (isMif) {
          if (!part("mid")) throw Object.assign(new Error(tr("Select the .MIF together with its .MID file (the measurements are in the .MID).")), { guide: true });
          const { parseMapInfoMif } = await import("../lib/mapinfoMif.js");
          ({ layers } = parseMapInfoMif({ mif: await bytes(tabFile), mid: await bytes(part("mid")), name: tabFile.name.replace(/\.[^.]+$/, "") }));
        } else {
          if (!part("map") || !part("id")) throw Object.assign(new Error(tr("Select the .TAB together with its .MAP, .ID and .DAT files.")), { guide: true });
          const { parseMapInfoTab } = await import("../lib/mapinfoTab.js");
          ({ layers } = parseMapInfoTab({ tab: await bytes(tabFile), map: await bytes(part("map")), id: await bytes(part("id")), dat: await bytes(part("dat")), name: tabFile.name.replace(/\.[^.]+$/, "") }));
        }
        const pts = layers.find((l) => l.geomType === "point" && !l.isText);
        if (!pts) throw Object.assign(new Error(tr("{name} has no point features to read as measurements.", { name: tabFile.name })), { guide: true });
        const rows = pts.features.map((f) => ({ ...f.attributes, Easting: f.geometry[0][0], Northing: f.geometry[0][1] }));
        const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const cols = guessStructureColumns(headers);
        cols.x = "Easting"; cols.y = "Northing"; // the geometry itself, whatever columns the table also carries
        setPendingStruct({ name: tabFile.name.replace(/\.[^.]+$/, ""), rows, headers, cols, sourceEpsg: String(pts.epsg || projectTargetEpsg(project) || "") /* #4160 — not the placeholder */ });
      } catch (err) { if (err.guide) setStructMsg({ ok: false, text: err.message }); else { const n = readFailure([{ file: tabFile, error: err }]); setStructMsg({ ok: false, text: n.text, more: n.more }); } } // #5285
      return;
    }
    const file = all[0];
    if (!file) return;
    setStructMsg(null);
    // latin1: field notebooks exported from Excel carry Windows-1252 degree signs ("156°/-54°" in the
    // sample file), which a UTF-8 decode turns into replacement characters.
    const buf = await file.arrayBuffer();
    // TASKS.csv #3842 - a workbook is read with the sheet reader the sample import uses (its best sheet); any other file that is not text is named and refused,
    // not read as a table of binary characters
    const kind = binaryKind(new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096)), file.name);
    let wb = null;
    if (kind === "xlsx") {
      try { wb = await readStructureWorkbook(file); } catch (err) { const n = readFailure([{ file, error: err }]); setStructMsg({ ok: false, text: n.text, more: n.more }); return; } // #5285
      if (!wb.rows.length) { setStructMsg({ ok: false, text: tr("{name} has no sheet with a header row and data.", { name: file.name }) }); return; }
      setStructMsg({ ok: true, text: `${file.name}: ${wb.note || ""}`.trim() });
    } else if (kind) {
      setStructMsg({ ok: false, text: kind === "xls" ? tr("{name} is an old Excel workbook (.xls), which GeoStrix does not read. Save it as .xlsx or .csv from Excel and import that.", { name: file.name }) : tr("{name} is not a text table ({kind}). Measurements are read from a .csv or .xlsx table, or a MapInfo point table.", { name: file.name, kind }) });
      return;
    }
    let text = "";
    if (!wb) { text = new TextDecoder("utf-8").decode(buf); if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf); }
    const res = wb ? { data: wb.rows, meta: { fields: wb.headers } } : Papa.parse(text, { header: true, skipEmptyLines: true });
    const headers = res.meta.fields || [];
    const cols = guessStructureColumns(headers);
    // TASKS.csv #1722 — a hole id with down-hole depths and no easting / northing: a drillhole table, said, not opened as outcrops
    cols.station = bestStationColumn(headers, res.data, cols); // TASKS.csv #1826 — the one filled on the measured rows
    if (!cols.type) cols.type = structureCodeColumn(headers); // #1722 — Struc_Code
    const dh = downholeTableColumns(headers, cols);
    if (dh) {
      setStructMsg({ ok: false, text: tr("{name} looks like a downhole table ({cols}: a hole id and depths, no easting or northing). Import it in StrixViewer (drag it onto the view) as a downhole structure log.", { name: file.name, cols: [dh.hole, dh.from, dh.to, dh.depth, ...dh.angles.slice(0, 2)].filter(Boolean).join(", ") }) });
      return;
    }
    // Header hints like "Easting UTM09" say the zone but not the datum, so the source CRS defaults to the
    // project's and is shown for the user to correct (NAD83 vs NAD83(CSRS) is only ~1-2 m, but a zone
    // or NAD27 mix-up is hundreds of metres).
    const ll = !cols.x && !cols.y ? lonLatColumns(headers, res.data) : null; // TASKS.csv #5593 — as for collars and samples
    if (ll) { cols.x = ll.x; cols.y = ll.y; }
    setPendingStruct({ name: file.name.replace(/\.[^.]+$/, ""), rows: res.data, headers, cols, sourceEpsg: projectTargetEpsg(project) ? String(project.epsg) : "" /* #4160 */, ...(ll ? { sourceEpsg: String(ll.epsg) } : {}) });
  };

  useEffect(() => { if (handedFiles?.length) { readStructCsv(handedFiles); onHandedTaken?.(); } }, [handedFiles]); // TASKS.csv #4128 — the 3D View import dialog's "Add to Outcrop structures"

  // TASKS.csv #5593 — the project's CRS is preselected here, so for degree-like x / y it is not an answer
  const structEpsg = String(pendingStruct?.sourceEpsg ?? "") === String(project?.epsg) ? "" : pendingStruct?.sourceEpsg;
  const degrees = pendingStruct && !pendingStruct.typed ? degreesState({ project, rows: pendingStruct.rows, mapping: pendingStruct.cols, sourceEpsg: structEpsg, metres: pendingStruct.degreesAreMetres }) : null;
  const commitStructs = async () => {
    if (degrees === "ask") return setStructMsg({ ok: false, text: degreesAsked() }); // TASKS.csv #5593 — never metres unasked
    const p = pendingStruct;
    if (!p) return;
    const north = p.north || { ref: "grid", date: "" }; // #547
    if (north.ref === "magnetic" && !north.date) { setStructMsg({ ok: false, text: tr("Enter the measurement date (for magnetic declination).") }); return; }
    if (!p.cols.x || !p.cols.y || !p.cols.dip || (!p.cols.dipDir && !p.cols.strike)) {
      setStructMsg({ ok: false, text: tr("Pick at least easting, northing, dip, and either dip direction or strike.") });
      return;
    }
    // TASKS.csv #2266 — the classes picked on the card for codes no rule knows, kept for this project (later imports, typed measurements)
    const picked = Object.fromEntries(Object.entries(p.codeClasses || {}).filter(([, v]) => v && v !== "other"));
    const codeClasses = { ...(project?.structureCodeClasses || {}), ...picked };
    const out = parseStructureRows(p.rows, p.cols, codeClasses);
    const noRows = { ok: false, text: tr("No rows had usable coordinates and dip.") };
    if (!out.rows.length) { setStructMsg(noRows); return; }
    if (Object.keys(picked).length) {
      setStructureCodeClasses(picked);
      // the sets already loaded with those codes take the class too, so one code is not two classes in the project
      surfaceStructures.forEach((set) => {
        if (!(set.rows || []).some((r) => picked[structureCodeKey(r.type)] && r.cls !== picked[structureCodeKey(r.type)])) return;
        updateSurfaceStructureSet(set.id, { rows: set.rows.map((r) => (picked[structureCodeKey(r.type)] ? { ...r, cls: picked[structureCodeKey(r.type)] } : r)) });
      });
    }
    const src = isMineSource(p.sourceEpsg) ? 0 : Number(p.sourceEpsg);
    let dst = Number(projectTargetEpsg(project)) || 0, adoptedNote = ""; // #4160 — not the placeholder
    if (!dst && src && project?.crsSet === false && !project?.localGrid) { const a = unsetProjectCrs(src, isFootCrs(src) ? placeIn(src, p.rows) : null, p.name); if (a) { setEpsg(a); dst = a; adoptedNote = tr(" Project CRS set to EPSG:{epsg}.", { epsg: a }); } } // #615's rule
    let crsNote = "", mineTurned = false; // mineTurned: #2684 — the grid bearings were said as the mine grid's
    const unconverted = []; // TASKS.csv #5004 — rows whose conversion failed: left out and named (they kept their file coordinates in the set)
    const gridTie = tieOf(project); // TASKS.csv #2320 — a local-grid project: a file with a CRS comes into the grid through its tie
    if (isMineSource(p.sourceEpsg)) { // TASKS.csv #2684 — 'Local mine grid (no CRS)': read on the grid, a grid bearing turned by the grid's rotation
      const ms = mineSourceOf(project), T = ms?.kind === "tie" ? mineChoiceToProject(ms, dst) : null;
      // #4691 — the tie's rotation, and the convergence between the tie's CRS and the project's at each point when they differ (rounded to 0.01° as before)
      let firstTurn = null;
      const turnAt = (x0, y0, d) => Math.round(mineBearingToProject(ms.mg, dst, x0, y0, d) * 100) / 100;
      if (T) {
        const cv = convertEach(out.rows, (r) => {
        const x0 = r.x, y0 = r.y, [x, y] = T(x0, y0);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        r.x = x; r.y = y;
        if (north.ref === "grid" && Number.isFinite(r.dipDir)) { const d = r.dipDir; r.dipDir = turnAt(x0, y0, d); if (firstTurn == null) firstTurn = bearingTurn(d, mineBearingToProject(ms.mg, dst, x0, y0, d)); if (Number.isFinite(r.strike)) r.strike = turnAt(x0, y0, r.strike); }
        return true;
        });
        out.rows = cv.rows; unconverted.push(...cv.failed);
      }
      mineTurned = !!(T && north.ref === "grid");
      crsNote = mineSourceSentence(ms, dst) + (T && north.ref === "grid" && firstTurn ? " " + tr("Dip directions were turned from the mine grid's north to the project grid's ({deg}°).", { deg: firstTurn.toFixed(2) }) : "");
    } else if (gridTie && src && src !== dst) {
      let n = 0;
      const cv = convertEach(out.rows, (r) => {
        const x0 = r.x, y0 = r.y, t = fileToLocal(gridTie, x0, y0, src);
        if (!t) return false;
        r.x = t.x; r.y = t.y; n++;
        if (north.ref === "grid" && Number.isFinite(r.dipDir)) { r.dipDir = fileBearingToLocal(gridTie, x0, y0, src, r.dipDir); if (Number.isFinite(r.strike)) r.strike = fileBearingToLocal(gridTie, x0, y0, src, r.strike); } // #4691: and the convergence to the tie's CRS
        return true;
      });
      out.rows = cv.rows; unconverted.push(...cv.failed);
      crsNote = " " + tr("{n} brought into the local grid through its tie to EPSG:{tie}.", { n, tie: gridTie.epsg });
    } else if (project?.crsSet === false && project?.localGrid) {
      // a local grid with no tie: the numbers are kept (never 'reprojected' into the placeholder CRS)
    } else if (src && dst && src !== dst) {
      // #547 — a true / magnetic bearing doesn't depend on the CRS: only grid bearings are turned with the grid
      const gridNorth = north.ref === "grid";
      if (!getProj4DefSync(src) || !getProj4DefSync(dst)) { setStructMsg({ ok: false, text: tr("EPSG:{src} isn't a CRS GeoStrix can reproject from — leave it as the project's EPSG:{dst} if the coordinates are already in it.", { src, dst }) }); return; }
      // TASKS.csv #490 — dip directions are relative to the file's grid north: turn them (and the strike, by the
      // same angle) with the convergence difference, as a project CRS change does.
      const T = pointTransform(src, dst);
      let maxTurn = 0;
      const cv = convertEach(out.rows, (r) => {
        const t = reprojectXY(r.x, r.y, src, dst);
        if (!t) return false;
        if (gridNorth && Number.isFinite(r.dipDir)) {
          const d = turnGridBearing(T, r.x, r.y, r.dipDir), turn = bearingTurn(r.dipDir, d);
          maxTurn = Math.max(maxTurn, Math.abs(turn));
          if (Number.isFinite(r.strike)) r.strike = Math.round(((r.strike + turn) % 360 + 360) % 360 * 100) / 100;
          r.dipDir = d;
        }
        r.x = t.x; r.y = t.y;
        return true;
      });
      out.rows = cv.rows; unconverted.push(...cv.failed);
      crsNote = tr(" Reprojected EPSG:{src} → EPSG:{dst}{v}.", { src, dst, v: gridNorth ? tr("; dip directions turned to the project grid (up to {maxTurn}°)", { maxTurn: maxTurn.toFixed(2) }) : "" });
    }
    if (!out.rows.length) { setStructMsg(noRows); return; } // #5004 — every conversion failed
    // TASKS.csv #547 — dip directions / strikes measured from true or magnetic north -> project grid north, per location
    // TASKS.csv #2091 (review #2013) — grid north is the picker's default: said in the notice, so a compass notebook is not imported rotated unseen
    let northNote = north.ref === "grid" && !mineTurned ? tr(" Dip directions were taken as grid north (the project grid); for compass or true-north readings, set North on the import card and import again.") : "", rows = out.rows;
    if (north.ref !== "grid") {
      // TASKS.csv #2262 — dst is the PLACEHOLDER epsg while the CRS is not set (truthy), so this message never showed and the convergence of
      // BC UTM 9N was applied to a WA mine grid: test crsSet too
      if (!dst || project?.crsSet === false) { setStructMsg({ ok: false, text: tr("The project has no coordinate system yet, so true / magnetic north can't be converted to grid north. Choose the project CRS first.") }); return; }
      if (north.ref === "magnetic") { try { await loadIgrf(); } catch { setStructMsg({ ok: false, text: tr("Couldn't load the magnetic field model (IGRF) — nothing was imported.") }); return; } }
      const c = bearingsToGrid(out.rows, north.ref, dst, north.date);
      rows = c.rows;
      northNote = tr(" {converted} dip direction(s) converted from {v} to grid north{v2}.", { converted: c.converted, v: northRefText(north.ref, north.date, c.example), v2: c.failed ? tr("; {failed} could not be converted and were left as they were", { failed: c.failed }) : "" });
    }
    // TASKS.csv #1719 — typed measurements gather in one set per north reference instead of a set each
    const typedSet = p.typed ? surfaceStructures.find((s) => s.typed && s.azimuthRef === north.ref && (north.ref !== "magnetic" || s.azimuthDate === north.date)) : null;
    if (typedSet) updateSurfaceStructureSet(typedSet.id, { rows: [...typedSet.rows, ...rows] });
    else addSurfaceStructureSet({ name: uniqueLayerName(p.name, surfaceStructures) /* #2573 — a second set from one file (true, then magnetic north) is numbered */, rows, ...(p.typed ? {} : { size: defaultDiscSize(rows) }) /* #2412 — sized from the readings' spacing */, snapToTerrain: true, azimuthRef: north.ref, ...(north.ref === "magnetic" ? { azimuthDate: north.date } : {}), ...(p.typed ? { typed: true } : {}) });
    const noZ = out.rows.filter((r) => r.z == null).length;
    // TASKS.csv #2082 — the type codes no class knows: said, so 'Other' on the stereonet is not taken for nothing
    const otherTypes = [...new Set(out.rows.filter((r) => r.cls === "other" && String(r.type || "").trim()).map((r) => String(r.type).trim()))];
    setStructMsg({
      ok: !out.skipped && !unconverted.length,
      text: tr("Imported {rows} measurement(s) from {name}.", { rows: out.rows.length, name: p.name })
        + (unconverted.length ? tr(" {n} not converted: {rows}.", { n: unconverted.length, rows: unconverted.slice(0, 8).join("; ") + (unconverted.length > 8 ? "…" : "") }) : "") // #5004
        + (out.skipped ? tr(" Skipped {skipped} row(s): {why}.", { skipped: out.skipped, why: skipReasons(out.skipWhy, out.skipNames) }) : "") // #2093 — each reason apart
        + (out.horizontal ? tr(" {n} horizontal reading(s) (dip 0, no dip direction) kept as flat planes: a cross on the map, a pole at the centre of the stereonet.", { n: out.horizontal }) : "") // #2958
        + (out.derivedFromStrike ? (out.strikeRule === "lhr" ? tr(" {derivedFromStrike} dip direction(s) derived from strike by the left-hand rule (strike − 90°).", { derivedFromStrike: out.derivedFromStrike }) : tr(" {derivedFromStrike} dip direction(s) derived from strike by the right-hand rule.", { derivedFromStrike: out.derivedFromStrike })) : "")
        + (out.fromQuadrant ? tr(" {n} dip direction(s) taken from the strike and the dip quadrant.", { n: out.fromQuadrant }) : "") // #2083
        + (out.quadrantTie ? tr(" Strike-parallel quadrant: {rows}.", { rows: out.tieNames.slice(0, 8).join(", ") + (out.quadrantTie > 8 ? "…" : "") }) : "") // #4789
        + (out.quadrantUnread ? tr(" {n} dip quadrant(s) could not be read (not N, NE, E…), so the strike convention was used there.", { n: out.quadrantUnread }) : "")
        + (out.rhrMismatches ? (out.strikeRule === "lhr" ? tr(" {rhrMismatches} row(s) have a strike and dip direction not 90° apart by the left-hand rule: the dip direction was used. Check those strikes for the right-hand rule.", { rhrMismatches: out.rhrMismatches }) : tr(" {rhrMismatches} row(s) have a strike and dip direction not 90° apart: the dip direction was used. Check those strikes for the left-hand rule.", { rhrMismatches: out.rhrMismatches })) : "")
        + (noZ ? (terrain ? structNoZText(noZ, structureGroundCounts(out.rows, terrain, terrainGroundAt)) : (() => { const ug = collars.length > 1 && collarsLookUnderground(collars, survey).underground; /* #3368 — the ground they are drawn on, said */ return noTerrainGround(collars, ug) ? tr(" {noZ} had no elevation: drawn on the surface through the collar elevations until a terrain is loaded (Maps > Terrain), then placed on it.", { noZ }) : tr(" {noZ} had no elevation: drawn flat at {z} m until a terrain is loaded (Maps > Terrain), then placed on it.", { noZ, z: Math.round(surfaceFlatElevation(collars, surfaceSamples, ug)) }); })()) : "") // #1448 — they were said to 'sit on the terrain' with none loaded
        + (otherTypes.length ? tr(" Type code(s) {codes} are classed as Other (GeoStrix does not know them). Pick a class for each on the import card (kept for this project), or rename them in the file.", { codes: otherTypes.slice(0, 8).join(", ") + (otherTypes.length > 8 ? "…" : "") }) : "") // #2082
        + adoptedNote + crsNote + northNote, // adoptedNote: #4160
    });
    setPendingStruct(null);
  };

  // TASKS.csv #2485 (2) — of the measurements with no elevation, how many found the terrain's ground and how many lie outside it or
  // over its gaps (a TIN's voids, a DEM's no-data), where they are drawn at the terrain's edge or filled level, not on ground
  // TASKS.csv #2753 — since side 6's e3aa5f76 the ones off the terrain or over a gap are drawn flat at the samples' plan elevation (the flatZ the 3D View
  // uses: lib/viewer/surfacePlacement.js surfaceFlatElevation), not at its edge or filled level
  const structNoZText = (noZ, g) => (g.off ? tr(" {noZ} had no elevation: {ground} sit on the terrain; {off} lie outside it or over its gaps and are drawn flat at {z} m, the samples' plan elevation.", { noZ, ground: g.ground, off: g.off, z: Math.round(surfaceFlatElevation(collars, surfaceSamples, collars.length > 1 && collarsLookUnderground(collars, survey).underground)).toLocaleString() }) : tr(" {noZ} had no elevation and sit on the terrain{v}.", { noZ, v: "" }));
  // TASKS.csv #2266 — the pending file's type codes that would be Other (no rule, no class kept for this project), most frequent first
  const unknownCodes = useMemo(() => {
    const col = pendingStruct?.cols?.type;
    if (!col || pendingStruct.typed) return [];
    const m = new Map();
    // TASKS.csv #3851 (3) - only the codes of the rows that will be imported: a repeated header row's 'STRUCTURE' asked for a class no reading has
    const usable = parseStructureRows(pendingStruct.rows, pendingStruct.cols, project?.structureCodeClasses).rows;
    usable.forEach((r) => { const k = structureCodeKey(r.type); if (k && structureClass(k, project?.structureCodeClasses) === "other") m.set(k, (m.get(k) || 0) + 1); });
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [pendingStruct?.rows, pendingStruct?.cols, pendingStruct?.typed, project?.structureCodeClasses]);
  const row = { display: "flex", alignItems: "center", gap: 6, marginTop: 7 };
  const lbl = { color: "var(--color-text-faint)", width: 94, flexShrink: 0 };
  const msgBox = (m) => m && (
    <div style={{ marginTop: 8, padding: "8px 10px", background: m.ok ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${m.ok ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 6, fontSize: "var(--font-size-base)", color: m.ok ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.5 }}>{m.text}{m.more && <details data-more-fold="" style={{ marginTop: 2 }}><summary style={{ cursor: "pointer", color: "var(--color-link)" }}>{tr("More")}</summary><div style={{ whiteSpace: "pre-line" }}>{m.more}</div></details>}</div>
  );
  const select = { ...numInput, flex: 1, minWidth: 0 };

  const pendingNow = !!pendingStruct;
  // TASKS.csv #5779 (Matt, 2026-12-26: "Build as drawn") — one screen for each tool: what is loaded as cards, one gold button that adds to it. The steps are gone
  const mapIds = mapLayers.map((l) => l.id).join("|"), seenIds = useRef(mapIds);
  useEffect(() => { // a layer just added opens its card (the first one is open otherwise)
    const before = new Set(seenIds.current.split("|")), fresh = mapLayers.filter((l) => !before.has(l.id));
    seenIds.current = mapIds;
    if (fresh.length) { setOpenMap(fresh[fresh.length - 1].id); setAdding(null); }
  }, [mapIds]);
  const shownMap = openMap === undefined ? mapLayers[0]?.id : openMap;
  const ground = mapGroundRows(collars, surfaceSamples, terrain);
  const gold = { justifyContent: "center", marginBottom: 0 }, choice = { marginBottom: 0 }, stack = { display: "flex", flexDirection: "column", gap: 9 };
  const cardBox = { padding: "9px 11px", marginBottom: 0, fontSize: "var(--font-size-base)" };
  const cardLbl = { minWidth: 58, flexShrink: 0, whiteSpace: "nowrap" };
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
  const eye = (on, set, name) => <button data-btn-own="" type="button" className="gs-card-icon" aria-pressed={on} aria-label={tr("Show {name}", { name })} title={on ? tr("Hide") : tr("Show")} onClick={set} style={{ flexShrink: 0, minWidth: 18, ...(on ? { color: "var(--color-accent)" } : null) }}>{on ? <Eye size={15} /> : <EyeOff size={15} />}</button>;
  const chip = (on, set, name, more = {}) => <button data-btn-own="" type="button" className="gs-chip" aria-pressed={on} onClick={() => set(!on)} {...more}>{name}</button>;
  const swatches = (l, max) => <span style={{ display: "flex", gap: 2, marginInlineStart: "auto", overflow: "hidden" }}>{l.categories.slice(0, max).map((c) => <span key={String(c.value)} style={{ width: 9, height: 9, borderRadius: 2, background: c.color, opacity: c.visible === false ? 0.25 : 1, flexShrink: 0 }} />)}</span>;
  const shutMenu = (e) => { const d = e.currentTarget.closest("details"); if (d) d.open = false; };
  const canSubcrop = collars.length > 0 && (layers.litho || []).length > 0;
  const fileCrs = !mapSourceEpsg ? tr("from the file") : isMineSource(mapSourceEpsg) ? tr("mine grid") : crsName(mapSourceEpsg) || `EPSG:${mapSourceEpsg}`;
  const chooseMap = () => { setAdding(null); mapInput.current.click(); };
  const chooseStruct = () => { setAdding(null); structInput.current.click(); };

  // one map layer: a line when closed, everything about it when open
  const mapCard = (l) => {
    const open = l.id === shownMap, legendOpen = !!openLegend[l.id], elevAsked = !!openElev[l.id];
    const draped = l.drapeMode === "terrain" && !!terrain, onCollars = mapLayerOnCollars(l, terrain, ground);
    const flatOffered = draped || (l.drapeMode !== "file" && (!!terrain || onCollars || (l.drapeMode === "flat" && mapLayerOnCollars({ ...l, drapeMode: "terrain" }, terrain, ground))));
    const elevShown = elevAsked || l.drapeMode === "file" || l.drapeMode === "flat" || (!terrain && !onCollars);
    const count = featureCountText(l.features.length, l.geomType); /* #1448 — was '710 polygon' */
    const warned = /⚠|no CRS|could not|matches no CRS|damaged/.test(l.crsNote || ""); // the note is the count's tooltip; one that asks for a look stays in view
    const styled = l.fields.length > 0 && (<>
      <button title={tr("Apply a QGIS .qml style to this layer")} onClick={() => { qmlTargetRef.current = l.id; qmlInput.current.click(); }} className="gs-btn gs-btn--sm"><Palette size={12} />{" "}{tr(".qml")}</button>
      {!l.styleBreaks?.length && l.styleField && isMostlyNumeric(l.features, l.styleField) && <button onClick={() => changeStyleField(l, l.styleField, true)} className="gs-btn gs-btn--sm">{tr("Graduated classes")}</button> /* #1600; #4261 — also a field with a few text cells or under 13 values */}
    </>);
    return (
      <div key={l.id} className="gs-survey-card" style={cardBox} data-map-card={open ? "open" : ""}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          {!open && eye(l.visible !== false, () => updateMapLayer(l.id, { visible: l.visible === false }), l.name)}
          <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setOpenMap(open ? null : l.id)} aria-expanded={open} title={`${l.name}\n${l.crsNote || ""}`} style={{ flex: 1, minWidth: 0, cursor: "pointer", fontWeight: 600, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><bdi>{l.name}</bdi></div>
          {!open && <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)", flexShrink: 0 }}>{count}</span>}
          {open && eye(l.visible !== false, () => updateMapLayer(l.id, { visible: l.visible === false }), l.name)}
          <MoreMenu down fit title={tr("More for \"{name}\"", { name: l.name })}>
            {Array.isArray(l.bbox) && l.bbox.every(Number.isFinite) && <button type="button" className="gs-btn gs-btn--sm" aria-label={tr("Zoom the plan to \"{name}\"", { name: l.name })} onClick={() => { goToModule("maps"); requestPlanZoom(l.bbox); }}>{tr("Zoom to")}</button> /* TASKS.csv #2793 — as Maps' raster / boundary / claim cards (#2657) */}
            <button type="button" className="gs-btn gs-btn--sm" aria-expanded={elevShown} onClick={(e) => { shutMenu(e); setOpenMap(l.id); setOpenElev((p) => ({ ...p, [l.id]: !elevAsked })); }}>{tr("Elevation…")}</button>
            {l.provenance?.tool === INCROP_TOOL && <LayerExportSelect layer={l} project={project} setNotices={(fn) => { const n = fn([]).pop(); if (n) setMapMsg({ ok: noticeLevel(n) !== "error", text: noticeText(n) }); }} />}{/* #5246 — the right-click export of StrixViewer > Map layers, here */}
            <button type="button" className="gs-btn gs-btn--sm" aria-label={tr("Remove map layer \"{name}\"", { name: l.name })} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: l.name }))) removeMapLayer(l.id); }}><Trash2 size={12} />{" "}{tr("Remove")}</button>
          </MoreMenu>
        </div>
        {open && <div style={small} title={l.crsNote || undefined}>{count}{l.sourceEpsg && crsName(l.sourceEpsg) ? <> · <bdi>{crsName(l.sourceEpsg)}</bdi></> : null}</div>}
        {!open && l.categories?.length > 0 && <div style={{ display: "flex", marginTop: 4 }}>{swatches(l, 14)}</div>}
        {roundedDegrees(l) && <div role="status" style={{ ...row, fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)" }}>{tr("Rounded when saved: import again.")}</div>}
        {open && warned && <div style={{ ...small, marginTop: 6 }}>{l.crsNote}</div>}
        {open && (<>
          {l.fields.length > 0 && (
            <div style={row}>
              <span style={cardLbl}>{tr("Colour by")}</span>
              <select value={l.styleField || ""} onChange={(e) => changeStyleField(l, e.target.value)} aria-label={tr("Colour by")} style={{ ...select, minHeight: 30 }}>
                {l.fields.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          )}
          {l.categories?.length > 0 ? (<>
            <div role="button" tabIndex={0} onKeyDown={activateOnKey} aria-expanded={legendOpen} onClick={() => setOpenLegend((p) => ({ ...p, [l.id]: !legendOpen }))} style={{ ...row, cursor: "pointer", color: "var(--color-link)" }}>
              {legendOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} className="sp-flip" />}
              <span style={{ whiteSpace: "nowrap" }}>{classCountText(l)}</span>
              {!legendOpen && swatches(l, 14)}
            </div>
            {legendOpen && (
              <div style={{ marginTop: 5, display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 4 }}>{styled}
                    {/* TASKS.csv #2005 — units named by age ('Late Jurassic') in the international time scale's colours, from Macrostrat */}
                    <button type="button" className="gs-btn gs-btn--sm" title={tr("Colour units named for an age (Late Jurassic, Eocene ...) in the international time scale's colours (Macrostrat, CC BY 4.0; works offline). Other units keep their colours.")}
                      onClick={async () => {
                        try {
                          const { bundledTimeScaleIntervals, timeScaleColours } = await import("../lib/macrostratColours.js"); // #2690 — bundled, offline
                          const hits = timeScaleColours(l.categories.map((c) => ({ value: c.value, label: c.label })), await bundledTimeScaleIntervals());
                          const byValue = new Map(hits.map((h) => [h.value, h.color]));
                          updateMapLayer(l.id, (cur) => ({ categories: cur.categories.map((x) => (byValue.has(x.value) ? { ...x, color: byValue.get(x.value) } : x)) }));
                          setMapMsg({ ok: true, text: tr("\"{name}\": {n} of {total} units coloured by the time scale (Macrostrat, CC BY 4.0); the others keep their colours.", { name: l.name, n: hits.length, total: l.categories.length }) });
                        } catch (e) { const n = describeError({ what: tr("Couldn't apply the time scale."), details: { message: e.message } }); setMapMsg({ ok: false, text: n.text, more: n.more }); } // #2415; offline since #2690
                      }}>{tr("Time-scale colours")}</button>{/* TASKS.csv #2690: bundled, so no '(online)' (#2415) */}
                </div>
            {l.styleBreaks?.length > 0 && ( /* TASKS.csv #1600 - graduated classes, breaks typed lowest first */
              <div style={row}>
                <span style={lbl}>{tr("Classes")}</span>
                <input key={l.styleBreaks.join(",")} defaultValue={l.styleBreaks.join(", ")} onBlur={(e) => setBreaks(l, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  title={tr("Class breaks, lowest first (e.g. 0.1, 0.5, 1, 5): each class runs from one break up to the next")} aria-label={tr("Class breaks")} style={select} />
                <button onClick={() => eachValue(l)} title={tr("One colour per distinct value instead of classes")} className="gs-btn gs-btn--sm">{tr("Each value")}</button>
              </div>
            )}
                    {l.categories.map((c, ci) => (
                      <div key={String(c.value)} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input type="checkbox" checked={c.visible !== false} title={tr("Show this unit")}
                          onChange={(e) => updateMapLayer(l.id, (cur) => ({ categories: cur.categories.map((x, xi) => xi === ci ? { ...x, visible: e.target.checked } : x) }))} />
                        <input type="color" value={/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "#999999"}
                          onChange={(e) => updateMapLayer(l.id, (cur) => ({ categories: cur.categories.map((x, xi) => xi === ci ? { ...x, color: e.target.value } : x) }))}
                          style={{ width: 22, height: 18, padding: 0, border: "1px solid var(--color-border)", borderRadius: 3, background: "transparent", flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "var(--font-size-sm)" }} title={c.label}>{c.label}</span>
                        {c.count != null && <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>{c.count}</span>}
                      </div>
                    ))}
              </div>
            )}
          </>) : styled ? <div style={{ ...row, flexWrap: "wrap" }}>{styled}</div> : null}
          <div style={row}>
            <span style={cardLbl}>{tr("Opacity")}</span>
            <input type="range" min={0.05} max={1} step={0.05} value={l.opacity ?? 0.6} onChange={(e) => updateMapLayer(l.id, { opacity: Number(e.target.value) })} aria-label={tr("Opacity")} style={{ flex: 1, minWidth: 0 }} />
            <span style={{ width: 38, textAlign: "end" }}>{Math.round((l.opacity ?? 0.6) * 100)}%</span>
          </div>
          {l.geomType === "polyline" && <LineWidthSelect value={l.lineWidth} onChange={(lineWidth) => updateMapLayer(l.id, { lineWidth })} />}{/* #5230 */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 9 }}>
            {chip(draped, (on) => updateMapLayer(l.id, { drapeMode: on ? "terrain" : "flat" }), tr("On terrain"), { disabled: !terrain, title: terrain ? undefined : tr("Drape on terrain{v}", { v: tr(" (make one in Maps > Terrain first)") }) /* #1606 / #1824 */ })}
            {l.geomType === "polygon" && chip(l.showOutlines !== false, (on) => updateMapLayer(l.id, { showOutlines: on }), tr("Outlines"))}
          </div>
          {/* TASKS.csv #3368 — with no terrain the layer lies on the surface through the collars, as the interpretation lines; or flat at Elev. */}
          {onCollars && <div style={{ ...small, marginTop: 7 }}>{tr("No terrain: draped on the surface through the collar elevations, as the interpretation lines are.")}</div>}
          {elevShown && (<div data-map-elevation="">
            {l.hasZ && ( /* TASKS.csv #1601 - a polygon: outlines only (a drape is a flat picture) */
              <label style={{ ...row, cursor: "pointer" }}>
                <input type="checkbox" checked={l.drapeMode === "file"} onChange={(e) => updateMapLayer(l.id, { drapeMode: e.target.checked ? "file" : "flat" })} />
                <span>{l.geomType === "polygon" ? tr("Outlines at the file's own elevations") : tr("At the file's own elevations")}</span>
              </label>
            )}
            {flatOffered && <label style={{ ...row, cursor: "pointer" }}><input type="checkbox" checked={l.drapeMode === "flat"} onChange={(e) => updateMapLayer(l.id, { drapeMode: e.target.checked ? "flat" : "terrain" })} /><span>{tr("Flat at one RL instead")}</span></label>}
            {!draped && l.drapeMode !== "file" && !onCollars && (
              <div style={row}>
                <span style={cardLbl}>{tr("Elev.")}</span>
                <NumberInput value={Math.round(l.elevation || 0)} onChange={(v) => updateMapLayer(l.id, { elevation: v })} style={numInput} aria-label={tr("Elev.")} />
              </div>
            )}
          </div>)}
          {subcropCard && l.name === subcropCard.name && subcropPart(l)}
        </>)}
      </div>
    );
  };
  const subcropPart = (layer) => { /* TASKS.csv #2956 — what the holes start in, cover, outlines */
        const starts = holeStartCodes({ collars, litho: layers.litho, roleOf: roleWithCodes(modellingCodes) }), total = starts.reduce((a, c) => a + c.holes, 0) || 1;
        // TASKS.csv #3366 — every code skipped as cover (ticked, with its holes and longest run; a role from the notes says so), then the other codes
        // the holes start in: a wrong skip can be seen and unticked
        const skipped = subcropSkippedCodes({ collars, litho: layers.litho, roleOf: roleWithCodes(modellingCodes) }), skipKeys = new Set(skipped.map((c) => c.code.toUpperCase()));
        const others = starts.filter((c) => !skipKeys.has(c.code.toUpperCase()));
        return (
          <div style={{ marginTop: 9, paddingTop: 8, borderTop: "1px solid var(--color-divider)", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>
            <div style={{ marginBottom: 4 }}>{tr("Ticked codes are skipped as cover. Untick rock, tick cover, then make it again: this sets the code's role (overburden or stratigraphic), as 3D Modelling > Modelling codes does.")}</div>
            {skipped.map((c) => (
              <label key={"s:" + c.code} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={c.role === "overburden" || c.role === "no recovery"} onChange={(e) => setCoverRole(c.code, e.target.checked)} aria-label={tr("{code} is cover", { code: c.code })} />
                <span style={{ flex: 1 }}>{c.code}{coverRoleSource(c.code, modellingCodes) === "notes" && <em style={{ color: "var(--color-text-muted)" }}> {tr("from its notes")}</em>}</span>
                <span>{c.whole ? tr("skipped in {n} hole(s), up to {m} m; the whole log of {w}", { n: c.holes, m: c.maxM, w: c.whole }) : tr("skipped in {n} hole(s), up to {m} m", { n: c.holes, m: c.maxM })}</span>
              </label>
            ))}
            {others.slice(0, 10).map((c) => (
              <label key={c.code} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={c.role === "overburden" || c.role === "no recovery"} onChange={(e) => setCoverRole(c.code, e.target.checked)} aria-label={tr("{code} is cover", { code: c.code })} />
                <span style={{ flex: 1 }}>{c.code}</span><span>{tr("{n} hole(s), {p}%", { n: c.holes, p: Math.round((100 * c.holes) / total) })}</span>
              </label>
            ))}
            {others.length > 10 && <div>{tr("…and {n} more code(s): all of them are in 3D Modelling > Modelling codes.", { n: others.length - 10 })}</div>}
            <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
              <button onClick={() => makeSubcrop(layer)} className="gs-btn gs-btn--block" style={{ marginBottom: 0, flex: 1, justifyContent: "center" }}>{tr("Make it again")}</button>
              {subcropCard.depth == null && <button onClick={() => changeStyleField(layer, "cover_m")} className="gs-btn gs-btn--block" style={{ marginBottom: 0, flex: 1, justifyContent: "center" }}>{tr("Colour by depth of cover")}</button>}
            </div>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              <span style={{ flex: "1 0 100%" }}>{tr("Outline the units out to")}</span>
              <NumberInput min={1} value={subcropCard.reach === "" ? null : subcropCard.reach} onChange={(v) => setSubcropCard((c) => ({ ...c, reach: String(v) }))} aria-label={tr("Outline distance from the holes, m")} style={{ ...numInput, width: 70 }} />
              <span style={{ flex: 1 }}>{tr("m from a hole")}</span>
              <button onClick={outlineSubcrop} title={tr("A polygon map of each hole's nearest-hole area, cut back to this distance, with its point's unit. Borders are not mapped contacts.")} className="gs-btn gs-btn--block" style={{ marginBottom: 0, width: "auto" }}>{tr("Outline")}</button>
            </div>
          </div>
        );
  };

  const structCard = (s) => {
        // #3066 — one line per structure type (the file's own type words; a row with none goes under its class)
        const types = new Map();
        s.rows.forEach((r) => { const k = typeKey(r.type || r.cls); const e = types.get(k) || { name: String(r.type || "").trim() || tr(STRUCTURE_CLASS_LABELS[r.cls] || r.cls), type: r.type || r.cls, cls: r.cls, n: 0 }; e.n++; types.set(k, e); });
    const north = s.azimuthRef === "magnetic" ? tr("magnetic north") : s.azimuthRef === "true" ? tr("true north") : tr("grid north");
    return (
      <div key={s.id} className="gs-survey-card" style={cardBox}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
          <div style={{ flex: 1, minWidth: 0, fontWeight: 600, color: "var(--color-text)", overflowWrap: "anywhere" }}><bdi>{s.name}</bdi></div>
          {eye(s.visible !== false, () => updateSurfaceStructureSet(s.id, { visible: s.visible === false }), s.name)}
          <MoreMenu down fit title={tr("More for \"{name}\"", { name: s.name })}>
              <select value="" onChange={(e) => { const f = e.target.value; e.target.value = ""; if (f) exportStructSet(s, f); }} aria-label={tr("Export structure set \"{name}\"", { name: s.name })} title={tr("Export: dip, dip direction and strike (right-hand rule) in grid and true north")} style={{ ...select, flex: "none" }}>
                <option value="">{tr("Export…")}</option><option value="gpkg">GeoPackage</option><option value="kml">{tr("KMZ (Google Earth, with strike symbols)") /* #2681 */}</option><option value="csv">CSV</option>
              </select>
            <button type="button" className="gs-btn gs-btn--sm" aria-label={tr("Remove structure set \"{name}\"", { name: s.name })} onClick={async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: s.name }))) { removeSurfaceStructureSet(s.id); setStructMsg(null); /* #2573 — its import notice goes with it */ } }}><Trash2 size={12} />{" "}{tr("Remove")}</button>
          </MoreMenu>
        </div>
        <div style={small} title={s.azimuthRef && s.azimuthRef !== "grid" ? tr(s.azimuthRef === "magnetic" ? "Measured from magnetic north{v}; converted to grid north at import" : "Measured from true north{v}; converted to grid north at import", { v: s.azimuthDate ? tr(" on {date}", { date: s.azimuthDate }) : "" }) : tr("Dip directions in project grid north")}>{tr(s.rows.length === 1 ? "{n} reading" : "{n} readings", { n: s.rows.length.toLocaleString() })} · {north}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 7 }}>{/* #3066 — the symbol of each type is the button that changes it: the list lies over the picture, unseen until it opens */}
          {[...types].map(([k, t]) => { const fam = familyFor(t.type, t.cls, symbolChoices), sym = SYMBOLS[FAMILIES[fam].inclined]; return (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span className="gs-symbol-pick" title={tr("The USGS (FGDC) symbol for {type}: each reading takes its inclined, vertical or horizontal form by its own dip. Kept with the project.", { type: t.name })}>
                <span aria-hidden="true" style={{ display: "flex" }} dangerouslySetInnerHTML={{ __html: symbolSvg(sym, { px: 22, color: STRUCTURE_CLASS_COLORS[t.cls] || "#333", lineScale: lineScaleOf(s) /* #3091 */ }) }} />
                <ChevronDown size={9} aria-hidden="true" />
                <select value={fam} onChange={(e) => setTypeSymbol(k, e.target.value)} aria-label={tr("Symbol for {type}", { type: t.name })}>
                  {Object.entries(FAMILIES).map(([id, f]) => <option key={id} value={id}>{tr(f.label)}</option>)}
                </select>
              </span>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={`${t.name}\n${tr("FGDC {n}: {name}", { n: sym.fgdc, name: sym.name })}`}><bdi>{t.name}</bdi></span>
              <b>{t.n}</b>
            </div>
          ); })}
        </div>
        <div style={row}>
          <span style={cardLbl} title={tr("The length of the symbol's strike line on the ground (the 5.0 mm of the USGS standard); its other parts scale with it")}>{tr("Size")}</span>{/* #3066: discs are for drillhole structures */}
          <input type="range" min={5} max={discSizeMax(s.rows, s.size) /* #2412 — grows with the set's extent */} step={5} value={s.size ?? 25} onChange={(e) => updateSurfaceStructureSet(s.id, { size: Number(e.target.value) })} aria-label={tr("Symbol size")} style={{ flex: 1, minWidth: 0 }} />
          <span style={{ width: 42, textAlign: "end" }}><bdi dir="ltr">{s.size ?? 25} m</bdi></span>
        </div>
        <div style={row}>{/* TASKS.csv #3091 — Matt: "the option to adjust the thickness of lines of symbols"; saved with the set like the size */}
          <span style={cardLbl} title={tr("The width of the symbols' lines, as a multiple of the USGS standard weight (3D view, Google Earth icons, legends and Layout)")}>{tr("Line")}</span>
          <input type="range" min={0.25} max={6} step={0.25} value={lineScaleOf(s)} onChange={(e) => updateSurfaceStructureSet(s.id, { lineScale: Number(e.target.value) })} aria-label={tr("Line thickness")} style={{ flex: 1, minWidth: 0 }} />
          <span style={{ width: 42, textAlign: "end" }}><bdi dir="ltr">{`× ${lineScaleOf(s)}`}</bdi></span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 9 }}>
          {chip(s.snapToTerrain !== false, (on) => updateSurfaceStructureSet(s.id, { snapToTerrain: on }), tr("On terrain"), { disabled: !terrain, title: tr("GPS elevations are often tens of metres off the DEM; snapping sits every symbol on the ground. Off: rows with a recorded elevation use it.") })}
          {/* TASKS.csv #1443 — the dip beside each symbol, the map convention */}
          {chip(s.labels === "dip", (on) => updateSurfaceStructureSet(s.id, { labels: on ? "dip" : "none" }), tr("Dip labels"), { title: tr("The dip, in degrees, beside each symbol in the 3D view; labels that would overprint are hidden until you zoom in.") })}
        </div>
      </div>
    );
  };

  return (
    <>
      {importReview && <MapImportReview rows={importReview.rows} onCancel={() => importReview.resolve(null)} onConfirm={(on) => importReview.resolve(on)} />}
      {part !== "structures" && (<>
      {part == null && <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Map layers")}<HelpLink id="geology-map" name={tr("Geology map")} /></div>}
      <input ref={mapInput} type="file" accept=".gpkg,.zip,.shp,.dbf,.prj,.shx,.cpg,.qml,.tab,.map,.id,.dat,.mif,.mid,.gpx,.geojson,.json,.kml,.kmz" multiple style={{ display: "none" }}
        onChange={(e) => { importMaps(e.target.files); e.target.value = ""; }} />
      <input ref={qmlInput} type="file" accept=".qml" style={{ display: "none" }}
        onChange={(e) => { applyQmlToLayer(e.target.files[0]); e.target.value = ""; }} />
      <div className="gs-steps" data-step-pane="geomap" data-column="" style={stack}>
        {/* TASKS.csv #4261 (#4256 (10)) — what a project with no map file can do instead */}
        {!mapLayers.length && <div style={small}>{tr("No map file? Try Maps > Geology.")}</div>}
        {mapLayers.map(mapCard)}
        <button type="button" className={`gs-btn gs-btn--block${part || !pendingNow ? " gs-btn--primary" : ""}`} /* both parts on one screen (no tool picked): one gold button, not two */ style={gold} disabled={busy} aria-expanded={collars.length ? adding === "map" : undefined} onClick={() => (collars.length ? setAdding((a) => (a === "map" ? null : "map")) : chooseMap())} title={tr("Formats: GeoPackage, shapefile (.zip / .shp), MapInfo .tab / .mif, .gpx, .geojson, .kml")}>{busy ? tr("Importing…") : tr("Add map layer…")}</button>
        {adding === "map" && (
          <div className="gs-survey-card" style={{ ...cardBox, display: "flex", flexDirection: "column", gap: 7 }} data-add-choices="">
            <button type="button" className="gs-btn gs-btn--block" style={choice} onClick={chooseMap}>{tr("From a file…")}</button>
            {/* TASKS.csv #1719 (review #1645, Copley) — the collars' top-of-hole lithology as a starting map */}
            <button type="button" className="gs-btn gs-btn--block" style={choice} disabled={!canSubcrop} aria-expanded={canSubcrop && subcropAsked} onClick={() => setSubcropAsked((v) => !v)} title={tr("A point layer: each hole's first logged unit under its cover, coloured like the logs, with the hole and the depth of cover as attributes.")}>{tr("Subcrop from collars…")}</button>
            {!canSubcrop && <div style={small}>{tr("Subcrop needs a lithology log.")}</div>}
            {canSubcrop && subcropAsked && (<>{/* TASKS.csv #2956 — or the unit at a depth down each hole */}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)" }}>
                <span>{tr("Unit at")}</span>
                <NumberInput allowEmpty min={0} value={subDepth === "" ? null : subDepth} onChange={(v) => setSubDepth(v == null ? "" : String(v))} placeholder={tr("under cover")} aria-label={tr("Depth below the collar for the subcrop, m (blank: the first unit under the cover)")} style={{ ...numInput, width: 90 }} />
                <span>{tr("m down each hole")}</span>
              </div>
              <button type="button" className="gs-btn gs-btn--block" style={gold} onClick={() => { setAdding(null); makeSubcrop(); }}>{tr("Make the subcrop")}</button>
            </>)}
          </div>
        )}
        <MoreFold data-fine-tune="geomap" style={{ marginBottom: 0 }} summary={tr("File CRS: {v}", { v: fileCrs })}>{/* #5285 / #5779 — closed, the line says the CRS in use */}
      <SourceCrsField
        value={mapSourceEpsg} onChange={(c) => setMapSourceEpsg(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project) /* #2684 */}
        defaultText={project?.crsSet === false ? tr("From the file (.prj / GeoPackage), else the project CRS (not chosen yet)") /* #2262 */ : tr("From the file (.prj / GeoPackage), else the project CRS ({v})", { v: crsName(project?.epsg) || tr("EPSG:{v}", { v: project?.epsg ?? "?" }) })}
        title={tr("Leave it on the file's own CRS. Change it when a shapefile has no .prj or a wrong one.")}
      />
        </MoreFold>
        {msgBox(mapMsg)}
        {part === "maps" && <CoveringLayers />}{/* TASKS.csv #1823 — in the Geology map pane; the tab's home has 'On the map' (#1597) */}
      </div>
      </>)}
      {part !== "maps" && (<>
      {part == null && <div className="ge-section-label" style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 5, marginBottom: 10 }}>{tr("Surface structures")}<HelpLink id="outcrop-structures" name={tr("Outcrop structures")} /></div>}
      <input ref={structInput} type="file" accept=".csv,.txt,.xlsx,.tab,.map,.id,.dat,.mif,.mid" multiple style={{ display: "none" }}
        onChange={(e) => { readStructCsv(e.target.files); e.target.value = ""; }} />
      <div className="gs-steps" data-step-pane="structs" data-column="" style={stack}>
        {!terrain && !pendingNow && <div style={small}>{tr("No terrain yet: make one in Maps > Terrain. Map layers and measurements then sit on the ground.")}</div>}{/* TASKS.csv #1719 */}
        {pendingNow ? (<>{/* a file chosen (or a measurement typed): its columns, then Import; the sets come back after it */}
        <div className="gs-survey-card" style={cardBox} onChangeCapture={() => setMatched(true)}>
          <div style={{ color: "var(--color-text)", marginBottom: 4 }}>{tr(pendingStruct.rows.length === 1 ? "{name}: {rows} row — check the columns" : "{name}: {rows} rows — check the columns", { name: pendingStruct.name, rows: pendingStruct.rows.length })}</div>
          {!pendingStruct.cols.dip && <div role="status" style={{ color: "var(--color-warn-text)", marginBottom: 4 }}>{tr("No dip column found.")}</div>}{/* TASKS.csv #4256 (13) — said on the column step, not after Import */}
          {[["x", tr("Easting")], ["y", tr("Northing")], ["z", tr("Elevation")], ["dip", tr("Dip")], ["dipDir", tr("Dip dir.")], ["strike", tr("Strike")], ["dipQuad", tr("Dip quadrant")], ["type", tr("Type")], ["station", tr("Station")], ["comment", tr("Comments")], ["group", tr("Area / zone")]].map(([k, label]) => ( /* station: #1442; dipQuad: #2083; group: #3843 */
            <div key={k} style={row}>
              <span style={lbl}>{label}</span>
              <select value={pendingStruct.cols[k] || ""} onChange={(e) => setPendingStruct((p) => ({ ...p, cols: { ...p.cols, [k]: e.target.value || null } }))} style={select}>
                <option value="">{tr("(none)")}</option>
                {pendingStruct.headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
          ))}
          {pendingStruct.cols.strike && ( /* TASKS.csv #2083 — how a strike becomes a dip direction where the file gives none */
            <div style={row} title={tr("For rows with a strike and no dip direction or quadrant. Right-hand rule: the plane dips to the right of the strike (strike + 90°). Left-hand rule: to the left (strike − 90°).")}>
              <span style={lbl}>{tr("Strikes")}</span>
              <select value={pendingStruct.cols.strikeRule || "rhr"} onChange={(e) => setPendingStruct((p) => ({ ...p, cols: { ...p.cols, strikeRule: e.target.value } }))} style={select} aria-label={tr("Strike convention")}>
                <option value="rhr">{tr("Right-hand rule (dip direction = strike + 90°)")}</option>
                <option value="lhr">{tr("Left-hand rule (dip direction = strike − 90°)")}</option>
              </select>
            </div>
          )}
          <SourceCrsField
            value={pendingStruct.sourceEpsg ?? ""} onChange={(c) => setPendingStruct((p) => ({ ...p, sourceEpsg: c === "" ? "" : String(c) }))} mineGrid={mineSourceOf(project) /* #2684 */}
            defaultText={project?.crsSet === false ? tr("The project CRS — not chosen yet") /* #2262 */ : tr("Same as project — {v}", { v: crsName(project?.epsg) || tr("EPSG:{v}", { v: project?.epsg ?? "?" }) })}
            title={tr("The CRS of this file's easting/northing. It is reprojected into the project CRS on import.")}
          />
          <DegreesLine state={degrees} epsg={pendingStruct.sourceEpsg} onDegrees={() => setPendingStruct((p) => ({ ...p, sourceEpsg: "4326" }))} onMetres={() => setPendingStruct((p) => ({ ...p, degreesAreMetres: true }))} />{/* #5593 */}
          <AzimuthRefPicker value={pendingStruct.north} onChange={(n) => setPendingStruct((p) => ({ ...p, north: n }))} selectStyle={select} labelStyle={lbl} rowStyle={row} />
          {unknownCodes.length > 0 && ( /* TASKS.csv #2266 — a class for each type code no rule knows, in place of 'rename them in the file' */
            <div style={{ marginTop: 7 }}>
              <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>{tr("Type codes GeoStrix doesn't know would be classed Other. Pick a class for each (kept for this project):")}</div>
              {unknownCodes.slice(0, 12).map(([code, n]) => (
                <div key={code} style={row}>
                  <span style={{ ...lbl, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={code}>{code} ({n})</span>
                  <select value={pendingStruct.codeClasses?.[code] || "other"} onChange={(e) => setPendingStruct((p) => ({ ...p, codeClasses: { ...(p.codeClasses || {}), [code]: e.target.value } }))} style={select} aria-label={tr("Class for code {code}", { code })}>
                    {STRUCTURE_CLASSES.map((c) => <option key={c} value={c}>{tr(STRUCTURE_CLASS_LABELS[c])}</option>)}
                  </select>
                </div>
              ))}
              {unknownCodes.length > 12 && <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>{tr("and {n} more code(s)", { n: unknownCodes.length - 12 })}</div>}
            </div>
          )}
        </div>
          <button type="button" className="gs-btn gs-btn--primary gs-btn--block" /* gs-primary-alt: in place of the two others */ style={gold} onClick={commitStructs}>{tr("Import")}</button>
          <button type="button" className="gs-btn gs-btn--block" style={gold} onClick={() => { setPendingStruct(null); setStructMsg(null); /* #1722 — the column check's message goes with it */ }}>{tr("Cancel")}</button>
        </>) : (<>
          {surfaceStructures.map(structCard)}
          <button type="button" className={`gs-btn gs-btn--block${part ? " gs-btn--primary" : ""}`} /* gs-primary-alt: the map part has the gold one while both show */ style={gold} aria-expanded={adding === "structs"} onClick={() => setAdding((a) => (a === "structs" ? null : "structs"))}>{tr("Add measurements…")}</button>
          {adding === "structs" && (
            <div className="gs-survey-card" style={{ ...cardBox, display: "flex", flexDirection: "column", gap: 7 }} data-add-choices="">
              <button type="button" className="gs-btn gs-btn--block" style={choice} onClick={chooseStruct} title={tr("Formats: .csv, .xlsx, MapInfo .tab / .mif")}>{tr("From a file…")}</button>
              {sampleStructs && ( /* TASKS.csv #3842 - samples already in the project that carry a strike and a dip */
                <button type="button" onClick={() => { setAdding(null); setStructMsg(null); setPendingStruct({ name: tr("Surface samples"), rows: sampleStructs.rows, headers: sampleStructs.headers, cols: sampleStructs.cols, sourceEpsg: projectTargetEpsg(project) ? String(project.epsg) : "" /* #4160 */ }); }} className="gs-btn gs-btn--block" style={choice} title={tr("Samples already in the project with a Strike and a Dip: check the columns, then add them as outcrop measurements at their positions.")}>{tr("Add the {n} sample(s) with a strike and dip as structures", { n: sampleStructs.n })}</button>
              )}
              <button type="button" onClick={() => saveFile({ quiet: "success", suggestedName: "outcrop_measurements_template.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: "Station,Easting,Northing,Elevation,Type,Dip,Dip direction,Strike,Comments\r\n" })}
                title={tr("A CSV with the column headers this importer reads, to fill in a spreadsheet")} className="gs-btn gs-btn--block" style={choice}>{tr("Template CSV")}</button>
            </div>
          )}
          <button type="button" onClick={() => setTyping((t) => (t ? null : {}))} className="gs-btn gs-btn--block" style={gold} aria-expanded={!!typing}>{tr("Type one in…")}</button>{/* TASKS.csv #1719 — start mapping without a file */}
      {typing && (
        <div className="gs-survey-card" style={cardBox}>
              <div key="station" style={row}><span style={lbl}>{tr("Station")}</span><input type="text" value={typing.station ?? ""} onChange={(e) => setTyping((p) => ({ ...p, station: e.target.value }))} placeholder={tr("optional")} aria-label={tr("Station")} style={select} /></div>
              <div key="x" style={row}><span style={lbl}>{tr("Easting")}</span><NumberInput allowEmpty value={typing.x === "" ? null : typing.x ?? null} onChange={(v) => setTyping((p) => ({ ...p, x: v == null ? "" : String(v) }))} placeholder={""} aria-label={tr("Easting")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>
              <div key="y" style={row}><span style={lbl}>{tr("Northing")}</span><NumberInput allowEmpty value={typing.y === "" ? null : typing.y ?? null} onChange={(v) => setTyping((p) => ({ ...p, y: v == null ? "" : String(v) }))} placeholder={""} aria-label={tr("Northing")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>
              <div key="z" style={row}><span style={lbl}>{tr("Elevation")}</span><NumberInput allowEmpty value={typing.z === "" ? null : typing.z ?? null} onChange={(v) => setTyping((p) => ({ ...p, z: v == null ? "" : String(v) }))} placeholder={tr("optional")} aria-label={tr("Elevation")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>
              <div key="type" style={row}><span style={lbl}>{tr("Type")}</span><input type="text" value={typing.type ?? ""} onChange={(e) => setTyping((p) => ({ ...p, type: e.target.value }))} placeholder={tr("optional")} aria-label={tr("Type")} style={select} /></div>
              <div key="dip" style={row}><span style={lbl}>{tr("Dip")}</span><NumberInput allowEmpty value={typing.dip === "" ? null : typing.dip ?? null} onChange={(v) => setTyping((p) => ({ ...p, dip: v == null ? "" : String(v) }))} placeholder={""} aria-label={tr("Dip")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>
              <div key="dipDir" style={row}><span style={lbl}>{tr("Dip direction")}</span><NumberInput allowEmpty value={typing.dipDir === "" ? null : typing.dipDir ?? null} onChange={(v) => setTyping((p) => ({ ...p, dipDir: v == null ? "" : String(v) }))} placeholder={""} aria-label={tr("Dip direction")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>
              <div key="strike" style={row}><span style={lbl}>{tr("Strike")}</span><NumberInput allowEmpty value={typing.strike === "" ? null : typing.strike ?? null} onChange={(v) => setTyping((p) => ({ ...p, strike: v == null ? "" : String(v) }))} placeholder={tr("or the strike (right-hand rule)")} aria-label={tr("Strike (right-hand rule: the dip is 90° clockwise of it)")} style={{ ...select, width: "100%", boxSizing: "border-box" }} wrapStyle={{ flex: 1, minWidth: 0 }} /></div>{/* TASKS.csv #3847 - a notebook in strike and dip */}
              <div key="comment" style={row}><span style={lbl}>{tr("Comments")}</span><input type="text" value={typing.comment ?? ""} onChange={(e) => setTyping((p) => ({ ...p, comment: e.target.value }))} placeholder={tr("optional")} aria-label={tr("Comments")} style={select} /></div>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button onClick={() => {
              const n = (v) => (String(v ?? "").trim() === "" ? NaN : Number(String(v).replace(",", ".")));
              // TASKS.csv #2958 — a horizontal reading (dip 0) needs no dip direction
              if (![typing.x, typing.y, typing.dip].every((v) => Number.isFinite(n(v))) || !(Number.isFinite(n(typing.dipDir)) || Number.isFinite(n(typing.strike)) || n(typing.dip) === 0)) { setStructMsg({ ok: false, text: tr("Type at least the easting, northing, dip and the dip direction or the strike (a horizontal reading, dip 0, needs no direction).") }); return; } // strike: #3847
              // TASKS.csv #2974 (6) — the ranges checked here, the value named: dip 95 / dip direction 400 went to the card, whose Import then said
              // only 'No rows had usable coordinates and dip.'
              if (!(n(typing.dip) >= 0 && n(typing.dip) <= 90)) { setStructMsg({ ok: false, text: tr("The dip must be from 0 to 90° (typed: {v}).", { v: typing.dip }) }); return; }
              if (Number.isFinite(n(typing.dipDir)) && !(n(typing.dipDir) >= 0 && n(typing.dipDir) <= 360)) { setStructMsg({ ok: false, text: tr("The dip direction must be from 0 to 360° (typed: {v}).", { v: typing.dipDir }) }); return; }
              if (Number.isFinite(n(typing.strike)) && !(n(typing.strike) >= 0 && n(typing.strike) <= 360)) { setStructMsg({ ok: false, text: tr("The strike must be from 0 to 360° (typed: {v}).", { v: typing.strike }) }); return; } // #3847
              const headers = ["Station", "Easting", "Northing", "Elevation", "Type", "Dip", "Dip direction", "Strike", "Comments"];
              const rowObj = { Station: typing.station || "", Easting: typing.x, Northing: typing.y, Elevation: typing.z || "", Type: typing.type || "", Dip: typing.dip, "Dip direction": typing.dipDir ?? "", Strike: typing.strike ?? "", Comments: typing.comment || "" };
              setPendingStruct({ name: "Typed measurements", typed: true, rows: [rowObj], headers, cols: { x: "Easting", y: "Northing", z: Number.isFinite(n(typing.z)) ? "Elevation" : null, dip: "Dip", dipDir: Number.isFinite(n(typing.dipDir)) ? "Dip direction" : null, strike: Number.isFinite(n(typing.strike)) && !Number.isFinite(n(typing.dipDir)) ? "Strike" : null, type: "Type", station: "Station", comment: "Comments" }, sourceEpsg: projectTargetEpsg(project) ? String(project.epsg) : "" /* #4160 */ });
              setTyping(null); setStructMsg(null);
            }} className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center", width: "auto", flex: "1 1 auto", whiteSpace: "nowrap" }}>{tr("Check and add")}</button>
            <button onClick={() => setTyping(null)} className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center", width: "auto", flex: "1 1 auto" }}>{tr("Cancel")}</button>
          </div>
        </div>
      )}
        </>)}
        {msgBox(structMsg)}
      </div>
      </>)}
    </>
  );
}
// "15 units", "7 classes", "3 types": three line types are not three units (#4256 (6))
function classCountText(l) {
  const n = l.categories.length, one = n === 1;
  if (l.styleBreaks?.length) return tr(one ? "{n} class" : "{n} classes", { n });
  if (l.interpretation) return tr(one ? "{n} type" : "{n} types", { n });
  return tr(one ? "{n} unit" : "{n} units", { n });
}
