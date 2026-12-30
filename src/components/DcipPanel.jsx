// TASKS.csv #322 — 2D DC resistivity / IP inversion of one survey line (SimPEG, in the Python engine).
// Import a line CSV (electrode positions along the line + apparent resistivity [+ chargeability]), place the
// line by its start / end coordinates, state the data uncertainty (never assumed), invert. Results: a
// section view here, and block models (resistivity, chargeability) along the line in the 3D view.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { readFailure } from "../lib/importErrors.js"; // TASKS.csv #5285 / #5214
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214 — the closed Fine-tune fold says how many choices differ from the usual
import { tableRefusal } from "../lib/tableRefusal.js"; // TASKS.csv #3320
import InResultArea from "./InResultArea.jsx"; // TASKS.csv #1199
import { useKeptState, useKeptPane, useKeptOutcome, scopeOf } from "../lib/keptState.js"; // TASKS.csv #1174, #5476
import { Upload, Play, Download, Trash2, Sheet, MapPin, Save } from "./icons.js";
import CardPane, { Chip } from "./CardPane.jsx"; // TASKS.csv #5779
import { PanelFigures, PickBox, RowPick, Squares, StepBox, UnitBox } from "./tileParts.jsx";
import { Segmented } from "./toolParts.jsx";
import { useAskCrs, useFileCrs /* #6060 */ } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { crsSetText } from "../lib/geophysFileCrs.js"; // TASKS.csv #6060
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import { parseTableFile, decodeTableBytes, toExportCsv } from "../lib/tabular.js";
import { dcipRevision, newDcipLineId, placementChanged } from "../lib/dcipBind.js"; // TASKS.csv #4816
import { lineNameFor } from "../lib/dcipLineName.js"; // TASKS.csv #5323
import { chooseRows, flagRecord, withKeptChoice, flagEach, flagEachKept, savedFlagFile } from "../lib/ipFlag.js"; // TASKS.csv #5960 — the contractor's flag column; the last three: #5975
import IpFlagRows, { flagText } from "./IpFlagRows.jsx";
import { useStopped } from "./StoppedWhy.jsx"; // TASKS.csv #5962
import { requestStep } from "../lib/stepRequest.js";
import { electrodeFile } from "../lib/dcipElectrodes.js"; // TASKS.csv #4065 — electrodes given as map coordinates (MIMDAS, SMARTem TIP), a UBC-2D observation file
import { joinCurrentNeeds, groupCurrentNeeds, computedRhoNote, observedResult, readingsOutline, guessDcipColumns, parseDcipRows, parseDcipWhitespaceText, lineTagOf, lineGeometry, lineFromTwoPoints, terrainProfile, slopeToHorizontalFromProfile, slopeToHorizontalFromStations, readingsToHorizontal, pseudoPositions, dataFitRows, worstReadings, suspectReadings, sectionCells, slimDcipResult, sectionTableRows, suggestModelDepth, deepestPseudoDepth, columnReach, dataReachM, oldSupport, sectionCut, smoothReachLine, ipRequest, ipKindOfColumn, leaveOutNoFactor, spreadResult, placeBlockModels } from "../lib/dcip.js"; // ipKindOfColumn: TASKS.csv #4059 — an IP phase column is not a chargeability // ipRequest: TASKS.csv #2704
import { askChoice } from "../lib/confirmDialog.js";
import { sameReadings } from "../lib/dcipBind.js"; // TASKS.csv #4973
import { renderDcipSectionPng, sig3, rampRange } from "../lib/dcipSectionImage.js"; // sig3: #322; rampRange: #2073
import { parseRes2dinv } from "../lib/res2dinv.js"; // TASKS.csv #826
import { isTqipdbPlot, isZongeGdd, flipPoleRows, flipPoleReadings } from "../lib/tqipdbPlot.js"; // TASKS.csv #4082 — which end the pole stood at, for a plot-point table; the raw Zonge dump
import { confirmDestructive } from "../lib/confirmDestructive.js"; // TASKS.csv #322 — a saved line (and its inversion) is not in Undo
import { stampLines, withStamp, stampEpsg } from "../lib/provenance.js";
import { version as APP_VERSION } from "../../package.json";
import { conductiveHotStops, spectrumStops, divergingStops, fitVerdict, ipFitOf, ipFitRecord, ipNoSignal, ipTarget, outsideDataRange } from "../lib/inversion.js"; // ipFitOf: #970, shared with the 3D panel; outsideDataRange: #2072
import { subscribeInversionJob, startInversionJob, cancelInversionJob } from "../lib/inversionJobs.js";
import { pythonHealth, ensureSidecarUp, saveFile, safeFileName } from "../lib/desktop.js"; // safeFileName: #1114
import { colorForVoxelValue } from "../lib/layers.js";
import { stationFilesOntoGrid, rowsOntoGrid } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { adoptImportCrs } from "../lib/adoptCrs.js"; // TASKS.csv #1328; adoptImportCrs: #4966 — the project's CRS only when it is set
import { arrMin, arrMax } from "../lib/arrayStats.js";
import { HATCH } from "../lib/supportHatch.js"; // TASKS.csv #535
import { supportEnvelope } from "../lib/supportEnvelope.js"; // TASKS.csv #641
import { SEEN, supportRecord } from "../lib/dcip3d.js"; // TASKS.csv #5876
import DcipMoreTools from "./DcipMoreTools.jsx"; // TASKS.csv #640, #643, #1967
import Dcip3dResult from "./Dcip3dResult.jsx"; // TASKS.csv #5984
import { is3dResult } from "../lib/dcip3dReadings.js";
import { percentile } from "../lib/sectionMerge.js";
import { pseudoFrame, pseudoColourScale } from "../lib/pseudosectionPlot.js"; // TASKS.csv #2074
import { parseStationFile, matchStationLine, fitStationLine, stationGroundProfile, linePlacement } from "../lib/dcipStations.js";
import { reprojectXY, getProj4DefSync } from "../lib/reproject.js";
import { projectTargetEpsg } from "../lib/projectTarget.js"; // TASKS.csv #2242
import { t as tr } from "../lib/i18n.js";
import { requestModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #3883 (#3812) — a 3D mesh handed to Block models // TASKS.csv #786
import { zongeKind, zongeRefusal, crAvgToTable } from "../lib/zonge.js"; // TASKS.csv #4076 — Zonge CR averages
import { isUBCMeshText } from "../lib/voxel.js"; // TASKS.csv #3812 — a 3D UBC mesh offered to the 2D import
import { isDcip2dMeshText, looksLikeDcip2dModel, parseDcip2dMesh, parseDcip2dModel, parseDcip2dTopo, dcip2dSection, meshCore } from "../lib/ubc2d.js"; // TASKS.csv #1348
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
 // TASKS.csv #4070 part 2 — the line as steps
import MoreFold from "./MoreFold.jsx";
import OuterCells from "./InversionOuter.jsx"; // TASKS.csv #6084
import { shownDay } from "../lib/localDate.js"; // TASKS.csv #5871

const num = (v) => (v === "" || v == null ? NaN : Number(v));
// TASKS.csv #581 — the IP inversion's own verdict (fitVerdict on its phi_d; older saved sections have no reachedTarget,
// fitVerdict then judges by the ratio)
// TASKS.csv #682 — the IP inversion is linearised about the RECOVERED resistivity model, so when that model did not fit,
// a "reached the target" on chargeability says nothing (115N with scrambled pairing: DC 11.8x unreached, IP 0.99x
// "reached", chargeability peak 238.6 mV/V against 14.3 on the fitted model). Then the IP verdict is not "ok" either.
// TASKS.csv #970 — ipFitOf now lives in lib/inversion.js, shared with the 3D panel.
const FIELDS = [["a", "A (current)"], ["b", "B (current; blank = pole)"], ["m", "M (potential)"], ["n", "N (potential; blank = pole)"], ["rho", "Apparent resistivity (ohm·m)"], ["ip", "Chargeability (mV/V, optional)"], ["err", "Reading error (optional)"]];

// TASKS.csv #5499 — line files whose current has no unit: asked once per import (#5570: once per group of similar currents), with the
// resistivity range each answer gives; dismissed, nothing is read
const three = (v) => v.toLocaleString(undefined, { maximumSignificantDigits: 3 });
const span = (lo, hi) => (three(lo) === three(hi) ? three(lo) : `${three(lo)}–${three(hi)}`);
const askCurrentUnit = (needs) => {
  const x = joinCurrentNeeds(needs), name = needs.slice(0, 3).map((n) => n.name).join(", ") + (needs.length > 3 ? ", …" : "");
  return askChoice(tr("{name}: A or mA? Median current {i}.", { name, i: span(x.iLo, x.iHi) }),
    [{ value: "A", label: `A: ${span(x.lo, x.hi)} ohm·m` }, { value: "mA", label: `mA: ${span(1000 * x.lo, 1000 * x.hi)} ohm·m` }]);
};

export default function DcipPanel({ numInput, resultSlot = null }) {
  const { terrain, project, voxelModels, addVoxelModelToTab, getProjectToken, startProjectJob /* #3953 */, dcipLines, saveDcipLine, removeDcipLine, attachDcipSection, projectIsEmpty, setEpsg } = useStore(), asking = useAskCrs(project), giveCrs = useFileCrs() /* #6060 */; // asking: #6051 — the project's CRS, for a line placed by coordinates whose CRS no file states
  const keptScope = scopeOf(getProjectToken()); // TASKS.csv #1284 — survives a tab switch
  const setTaskProgress = useSetTaskProgress();
  const fileRef = useRef(null);
  const stationRef = useRef(null);
  const [stationFile, setStationFile] = useState(null); // #602 — { name, lines, epsg, crsNote, other } awaiting a line choice
  const [engine, setEngine] = useState(null);
  const [file, setFile] = useKeptState(keptScope, "dcip.file", null); // { name, headers, rows }
  const [mapping, setMapping] = useKeptState(keptScope, "dcip.mapping", {});
  // #602 — scale: chaining scale ("" = 1); stations: { file, line, list: [{s, x, y, z}] } from a station / GPS file
  const [line, setLine] = useKeptState(keptScope, "dcip.line", { x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null });
  const [opts, setOpts] = useKeptState(keptScope, "dcip.opts", { cell: "", depth: "", pct: "", floor: "", ipPct: "", ipFloor: "", maxIter: 20, supportCutoff: 0.02, seenCutoff: SEEN, voxObserved: true, voxExtrapolated: false, doi: false }); // supportCutoff: a section saved before #5876, seenCutoff: the ones since; vox*: #683 follow-up; doi: #772
  const [msg, setMsg, sayDone] = useKeptOutcome(keptScope, "dcip.done"); // #5476
  const [mesh3d, setMesh3d] = useState(null); // TASKS.csv #3883 (#3812) — the files of a 3D UBC mesh chosen here, for 'Import as a block model'
  const [job, setJob] = useState(null);
  const [more, setMore] = useKeptPane(keptScope, "dcip.more", {}), moreOpen = more.open ?? !file; // #5779 — the 3D and merge tools: open or not, and which
  const tool3d = !moreOpen || more.tool === "merge" ? null : more.tool || (dcipLines.length > 1 ? "lines" : "array"); // #5984 — the saved 3D results stand in the main area while a 3D tool is open
  const showLine = () => setMore((m) => ({ ...m, open: undefined })); // TASKS.csv #5912 — a line taken: its cards, not the tools opened by hand before it
  const [last, setLast] = useKeptPane(keptScope, "dcip.last", null); // { result, geom, name, restored? } — #5476: written where the run began
  const [pick, setPick] = useKeptState(keptScope, "dcip.pick", "");
  const [part, setPart] = useState(() => (file ? null : "import")), [leftOpen, setLeftOpen] = useState(false); // #5779 — the open form of the Line card; the left-out readings' list
  // TASKS.csv #1348 — a contractor's UBC-GIF DCIP2D inversion read as a section: { name, result, thick, sEnd, topElevation, pts, summary, placeNote }
  const ubcRef = useRef(null);
  const [ubc, setUbc] = useState(null);
  // a station file's rows in the project's coordinates, and what was done with their CRS; a UBC section's as an ordinary line's (TASKS.csv #6061: they went in unconverted). took: the CRS just given; changed: false when the file's CRS is the project's, or either has none
  const stationsInProject = async (list, { epsg, crsNote }, took) => {
    const dst = took || Number(projectTargetEpsg(project)); // #2242 — no reprojection INTO the placeholder while the CRS is not set (#2287's rule)
    const onto = await rowsOntoGrid(project, list, epsg), as = crsNote ? ` (${crsNote})` : ""; // #5304
    if (onto) return { list: onto.rows, crsText: as, note: onto.note || "", changed: true };
    if (!epsg || !dst || epsg === dst) return { list, crsText: as, note: "", changed: false };
    if (!getProj4DefSync(epsg) || !getProj4DefSync(dst)) return { list, crsText: tr(" (EPSG:{epsg} could not be reprojected — taken as EPSG:{dst})", { epsg, dst }), note: "", changed: true };
    return { list: list.map((p) => { const q = reprojectXY(p.x, p.y, epsg, dst); return q ? { ...p, x: q.x, y: q.y } : p; }), crsText: tr(" (reprojected EPSG:{epsg} → EPSG:{dst})", { epsg, dst }), note: "", changed: true };
  };
  const onUbcFiles = async (fileList) => {
    const ask = asking(); let took = null, placed = null;
    try {
      const files = [...(fileList || [])];
      const texts = await Promise.all(files.map((f) => f.text()));
      let meshText = null, conText = null, chgText = null, topo = null, stations = null, inEpsg = null, stationName = "", crsNote = "", nameHint = "";
      files.forEach((f, i) => {
        const t = texts[i], n = f.name.toLowerCase();
        if (isDcip2dMeshText(t)) { meshText = t; return; }
        if (looksLikeDcip2dModel(t)) { if (/\.chg$/.test(n) || /ip/.test(n) && !/\.con$/.test(n)) chgText = t; else conText = t; return; }
        const tp = parseDcip2dTopo(t);
        if (tp) { topo = tp; nameHint = nameHint || f.name.replace(/[_ -]?topo.*$/i, "").replace(/\.[a-z0-9]+$/i, ""); return; }
        try { const sf = parseStationFile(t, f.name); const key = Object.keys(sf.lines)[0]; if (key != null && sf.lines[key].length >= 2) { stations = sf.lines[key]; inEpsg = sf.epsg || null; stationName = f.name; crsNote = sf.crsNote; nameHint = nameHint || f.name.replace(/[_ -]?survey.*$/i, "").replace(/\.[a-z0-9]+$/i, ""); } } catch { /* not a station file */ }
      });
      if (!meshText) { // TASKS.csv #3812 — a 3D UBC mesh (nx ny nz, then the origin) is a block model, not a line: said where it goes
        const k = texts.findIndex((t) => isUBCMeshText(t));
        if (k >= 0) { const [nx, ny, nz] = texts[k].trim().split(/\s+/, 3).map(Number); setMesh3d(files); throw new Error(tr("\"{name}\" is a 3D UBC mesh ({nx} × {ny} × {nz} cells): import it under 3D Modelling › Block models › Import. This reads one 2D line.", { name: files[k].name, nx, ny, nz })); }
      }
      if (!meshText) throw new Error(tr("Select the DCIP2D mesh (dcinv2d.msh) with its model file(s): the conductivity (.con) and / or chargeability (.chg) model."));
      const mesh = parseDcip2dMesh(meshText);
      const con = conText ? parseDcip2dModel(conText, mesh) : null, chg = chgText ? parseDcip2dModel(chgText, mesh) : null;
      const topElevation = topo ? topo.topElevation : "";
      const result = dcip2dSection({ mesh, con, chg, topElevation: Number(topElevation) || 0 });
      const core = meshCore(mesh), sEnd = stations ? stations[stations.length - 1].s : topo ? topo.points[topo.points.length - 1][0] : core[1];
      const ds = result.cells.ds.slice().sort((a, b) => a - b), thick = ds.length ? ds[ds.length >> 1] : 25;
      let pts = { x0: "", y0: "", x1: "", y1: "" }, placeNote = tr("Type the line's coordinates at distance 0 and at {sEnd} m (project CRS), or add the line's station file to the selection.", { sEnd });
      if (inEpsg && stations) { // #6060
        if ((took = await giveCrs({ src: inEpsg, points: stations, fileName: stationName })) === undefined) return;
        placed = await stationsInProject(stations, { epsg: inEpsg, crsNote }, took); stations = placed.list; // #6061
      }
      if (stations) { const fit = fitStationLine(stations); if (fit) { const r1 = (v) => String(+v.toFixed(1)); const at = (s) => [fit.start[0] + fit.u[0] * s * fit.scale, fit.start[1] + fit.u[1] * s * fit.scale]; const a = at(0), b = at(sEnd); pts = { x0: r1(a[0]), y0: r1(a[1]), x1: r1(b[0]), y1: r1(b[1]) }; placeNote = tr("Placed from {n} stations (azimuth {az}°, chaining scale {scale}){crsText}.", { n: stations.length, az: fit.azimuth.toFixed(1), scale: fit.scale.toFixed(4), crsText: placed?.changed ? placed.crsText : tr("; the coordinates are taken as the project's CRS") }) + (placed?.note || ""); } else if (placed) { placeNote += placed.note; } }
      const name = (nameHint || files.find((f) => !/^dcinv2d|^ipinv2d/i.test(f.name) && /\.msh$/i.test(f.name))?.name.replace(/\.msh$/i, "") || tr("DCIP2D section {n}", { n: dcipLines.length + 1 })).trim();
      const rho = result.cells.resistivity.filter(Number.isFinite);
      const summary = tr("{nx} x {nz} mesh: {cells} cells kept ({air} air and {padding} padding cells left out), {x0}–{x1} m along the line, mesh {depth} m deep{rho}{ip}{topo}.", { nx: mesh.nx, nz: mesh.nz, cells: result.counts.cells.toLocaleString(), air: result.counts.air.toLocaleString(), padding: result.counts.padding.toLocaleString(), x0: core[0], x1: core[1], depth: Math.round(mesh.z[mesh.nz]), rho: rho.length ? tr("; resistivity {lo}–{hi} ohm·m", { lo: sig3(arrMin(rho)), hi: sig3(arrMax(rho)) }) : "", ip: chg ? tr("; with chargeability") : "", topo: topo ? tr("; mesh top at {z} m from the topography file", { z: topo.topElevation }) : tr("; no topography file: enter the mesh top elevation") });
      if (pts.x0 !== "" && !inEpsg && await ask(name, [{ x: Number(pts.x0), y: Number(pts.y0) }, { x: Number(pts.x1), y: Number(pts.y1) }]) === undefined) return; // #6051
      setUbc({ name, result, thick, sEnd, topElevation, pts, summary, placeNote, mesh, con, chg });
      setMsg(took ? { ok: true, text: crsSetText(took) } : null); setMesh3d(null);
    } catch (e) { setMsg({ ok: false, text: e.message }); }
  };
  const addUbcSection = () => {
    if (!ubc) return;
    const stored = lineFromTwoPoints({ s1: 0, x1: ubc.pts.x0, y1: ubc.pts.y0, s2: ubc.sEnd, x2: ubc.pts.x1, y2: ubc.pts.y1 });
    if (!stored) { setMsg({ ok: false, text: tr("Place the line: the two points need x and y at distance 0 and at {sEnd} m.", { sEnd: ubc.sEnd }) }); return; }
    if (!(Number(ubc.topElevation) || ubc.topElevation === "0")) { setMsg({ ok: false, text: tr("Enter the elevation of the mesh top (the topography file's first line gives it).") }); return; }
    const result = dcip2dSection({ mesh: ubc.mesh, con: ubc.con, chg: ubc.chg, topElevation: Number(ubc.topElevation) });
    const placement = { x0: stored.x0, y0: stored.y0, x1: stored.x1, y1: stored.y1, ground: "", scale: stored.scale || "", pts: null, stations: null };
    const geomU = lineGeometry([stored.x0, stored.y0].map(Number), [stored.x1, stored.y1].map(Number), Number(stored.scale) || 1);
    const thick = ubc.thick, asked = ubc.name || tr("DCIP2D section {n}", { n: dcipLines.length + 1 }), ranAt = new Date().toISOString(), name = lineNameFor(dcipLines, asked, { readings: [], rho: [], ip: null, section: { result: slimDcipResult(result) } }); // #5323
    saveDcipLine({ name, readings: [], rho: [], ip: null, line: placement, opts: { cell: String(thick) }, savedAt: ranAt, section: { result: slimDcipResult(result), line: placement, opts: { cell: String(thick), imported: "UBC-GIF DCIP2D" }, ranAt } });
    setLast({ result, geom: geomU, name, thick, obs: { readings: [], rho: [], ip: null }, imported: true });
    setUbc(null);
    setMsg({ ok: true, text: tr("{name}: {cells} section cells added (UBC-GIF DCIP2D import). The buttons under the section send it to the 3D view.", { name, cells: result.counts.cells.toLocaleString() }) + (name === asked ? "" : " " + keptAs(name)) });
  };

  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  // TASKS.csv #5605 — a position given or changed on Place reaches the kept line too: the 3D run reads only that, and called it "not placed"
  useEffect(() => {
    const kept = file?.lineAs && (dcipLines || []).find((l) => l.name === file.lineAs);
    if (kept && placementChanged(kept.line, line)) saveDcipLine({ name: kept.name, line: { ...line } });
  }, [line, file?.lineAs]);
  useEffect(() => {
    let alive = true;
    ensureSidecarUp().then(pythonHealth).then((h) => { if (alive) setEngine({ ok: h.ok, available: !!h.capabilities?.dcip2d?.available, simpeg: h.capabilities?.dcip2d?.simpeg }); });
    return () => { alive = false; };
  }, []);

  const parsed = useMemo(() => (file && mapping.a && mapping.m && mapping.rho ? parseDcipRows(file.rows, mapping) : null), [file, mapping]);
  const geom = useMemo(() => { const g = [line.x0, line.y0, line.x1, line.y1].map(num); return g.every(Number.isFinite) ? lineGeometry([g[0], g[1]], [g[2], g[3]], num(line.scale) || 1) : null; }, [line]);
  // TASKS.csv #634 — Matt: "We shouldn't have to try to figure out which coordinates to enter. The app should point to
  // the user which points are which". The stored start (x0/y0) is POSITION 0 on the line — usually a point nobody
  // surveyed (line 9000E starts at station 800). So the line is typed as two points the user can look up: by default
  // the first and last electrode positions in the data file, each with its x / y (e.g. waypoints "9000E 800N" and
  // "9000E 2100N"). Placed lines (station file, saved line) show the same two points, computed, so they can be checked.
  const span = parsed?.span || null;
  const shownPts = useMemo(() => {
    if (line.pts) return line.pts;
    const r = (v) => String(+v.toFixed(1));
    const s1 = span ? span[0] : "", s2 = span ? span[1] : "";
    if (geom && span) { const a = geom.at(s1), b = geom.at(s2); return { s1, x1: r(a[0]), y1: r(a[1]), s2, x2: r(b[0]), y2: r(b[1]) }; }
    return { s1, x1: "", y1: "", s2, x2: "", y2: "" };
  }, [line.pts, geom, span]);
  const setPt = (k, v) => {
    const pts = { ...shownPts, [k]: v };
    const L = lineFromTwoPoints(pts);
    const r = (x) => String(+x.toFixed(2));
    setLine((l) => ({ ...l, pts, ...(L ? { x0: r(L.x0), y0: r(L.y0), x1: r(L.x1), y1: r(L.y1), scale: Math.abs(L.scale - 1) > 0.002 ? String(+L.scale.toFixed(4)) : "" } : {}) }));
  };
  // TASKS.csv #4065 — the placement a file's own electrode coordinates give: two points (distance along the line, x, y) -> the line's fields
  const placementOf = (pts) => {
    const L = pts ? lineFromTwoPoints(pts) : null;
    if (!L) return null;
    const r = (x) => String(+x.toFixed(2));
    return { x0: r(L.x0), y0: r(L.y0), x1: r(L.x1), y1: r(L.y1), ground: "", scale: Math.abs(L.scale - 1) > 0.002 ? String(+L.scale.toFixed(4)) : "", stations: null, pts };
  };
  const endsOf = (pts) => (pts ? [{ x: Number(pts.x1), y: Number(pts.y1) }, { x: Number(pts.x2), y: Number(pts.y2) }] : []); // the line's two ends
  const ptScaleOff = line.pts && geom && Math.abs(geom.scale - 1) > 0.05 ? geom.scale : null;
  const running = job?.status?.state === "running";

  const onFile = async (f) => {
    if (!f) return;
    const ask = asking();
    try {
      const textAll = decodeTableBytes(await f.arrayBuffer()).text;
      // TASKS.csv #4065 — a Queensland SL3 file with a header block and no data rows lists the survey's files; the readings are in the files it names
      if (/^H\d{3,4}\t/m.test(textAll.slice(0, 20000)) && !/^D\t/m.test(textAll)) { setMsg({ ok: false, text: tr("\"{name}\" is an SL3 header with no readings: open the data files it lists.", { name: f.name }) }); return; }
      // TASKS.csv #4076 — a Zonge averaged file: a CR average is read here (each reading's 0 Hz row: rho and the 3-point phase); another Zonge file is named
      { const no = zongeRefusal(textAll, f.name, "dcip"); if (no) { setMsg({ ok: false, text: no }); return; } }
      let t = zongeKind(textAll) === "cr" ? (() => { const z = crAvgToTable(textAll, f.name); return { headers: z.headers, rows: z.rows, note: [z.note, ...z.warnings].join(" ") }; })()
        : await parseTableFile(f).catch(() => ({ headers: [], rows: [] }));
      // TASKS.csv #600 — contractor TDIP files (.dat / .ipg): metadata lines, then a whitespace-separated table;
      // #826 — a Res2DInv .dat (positional header, electrodes from the array type) is tried first
      let plotSide = null; // TASKS.csv #4082 — a TQIPdb plot-point table: which end the current pole is taken at
      let currentUnit = null; // #5499 — the unit a resistivity was computed with, kept with the line
      if (!guessDcipColumns(t.headers).a || !guessDcipColumns(t.headers).m || isZongeGdd(textAll) || isTqipdbPlot(textAll)) { // a raw Zonge dump / plot table first: its own header can look like a table of electrodes
        const text = decodeTableBytes(await f.arrayBuffer()).text;
        // TASKS.csv #1326 — plot points, not electrodes: the survey's .IPG files are the readings
        if (/^\s*\$\$DATA\$\$/.test(text)) throw new Error(tr("this is a table of plot points with no electrode positions. Import the .IPG file of the same line instead."));
        let r = parseRes2dinv(text) || parseDcipWhitespaceText(text);
        if (r?.needsCurrentUnit) { const u = await askCurrentUnit([{ name: f.name, ...r.needsCurrentUnit }]); if (!u) return; r = parseDcipWhitespaceText(text, { currentUnit: u }); } // #5499
        if (r?.error) throw new Error(r.error); // #1660 — a 3D survey, said
        if (r) { t = { headers: r.headers, rows: r.rows, note: r.note }; plotSide = r.poleSide || null; currentUnit = r.currentUnit || null; }
      }
      // TASKS.csv #4065 — electrodes written as map coordinates (a MIMDAS Geosoft file, a SMARTem TIP export) or a UBC-2D observation file: read into this reader's
      // distances along a line, the line placed by its two ends; a file with several lines keeps each of them
      let placedPts = null, flag = null; // flag: #5960
      { const el = electrodeFile(textAll, f.name, t, { lineTag: lineTagOf(textAll) });
        if (el?.error) throw new Error(el.error);
        if (el?.lines) {
          if (await ask(f.name, el.lines.flatMap((l) => endsOf(l.pts))) === undefined) return; // #6051
          if (el.lines.length > 1) { keepElectrodeLines(f, el.lines, currentUnit); return; }
          const read = currentUnit ? computedRhoNote(currentUnit) : ""; // #5499
          const L = withKeptChoice(el.lines[0], dcipLines); // #5960
          t = { headers: L.headers, rows: L.rows, note: [L.note, read].filter(Boolean).join(" ") }; placedPts = L.pts; flag = L.flag || null;
        } }
      // TASKS.csv #3320 — still one column after every reader tried: not a table this button can read, said (a picker of seven lists each
      // holding the file's first line was opened)
      // and a 3D reading file (Tx1East / Rx1North ...) that no line reader placed, whose columns are map coordinates
      { const g0 = guessDcipColumns(t.headers || []), r = !(g0.a && g0.m) ? tableRefusal(f.name, t.headers, t.rows, "dcipLine") : null; if (r) { setMsg({ ok: false, text: r }); return; } }
      const m = guessDcipColumns(t.headers);
      // TASKS.csv #634 — a different line's file starts unplaced: the previous line's position (and stations) used to
      // carry over, silently putting e.g. 8575E on 9000E's coordinates. Reloading the same file keeps it.
      if (f.name !== file?.name) setLine((l) => ({ x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null, pts: null, positions: l.positions }));
      const opened = { name: f.name, headers: t.headers, rows: t.rows, ...(flag ? { flag } : {}), ...(plotSide ? { plot: { poleSide: plotSide } } : {}), ...(currentUnit ? { currentUnit } : {}) };
      setMapping(m); setPart("columns");
      { const pl = placedPts ? placementOf(placedPts) : null; if (pl) setLine((l) => ({ ...l, ...pl })); } // #4065
      const byRow = flag ? null : flagEachKept({ headers: t.headers, rows: t.rows }, m, dcipLines); // #5975 — each row a reading of its own
      if (byRow?.flag) { Object.assign(opened, byRow); t = { ...t, rows: byRow.rows }; flag = byRow.flag; }
      const p = m.a && m.m && m.rho ? parseDcipRows(t.rows, m) : null;
      if (p?.spacing) setOpts((o) => ({ ...o, cell: o.cell || String(+(p.spacing / 2).toFixed(2)), depth: o.depth || String(suggestModelDepth(p.readings, p.span, p.spacing / 2)) })); // #680
      // TASKS.csv #2026 (review #2013, Woodjam) — one line file was read into the pane but not kept, while several files at once were: the
      // same rule now (kept unplaced, as the multi-file import keeps a line it cannot place); a line already in the project is left as it is
      const stem = f.name.replace(/\.(csv|txt|dat|ipg|ipd|ip|avg|gdd)$/i, ""), keptName = p?.readings.length ? lineNameFor(dcipLines, stem, p) : stem; // #5323
      showLine(); setFile(p?.readings.length ? { ...opened, lineAs: keptName } : opened); // #5323 — Keep and Invert save the line this file was kept as
      const newlyKept = !!(p?.readings.length && !(dcipLines || []).some((l) => l.name === keptName));
      if (p) setLast((l) => (l?.name === keptName && !l.imported && !sameReadings(l.obs, p) ? null : l)); // #4973 — not the old result beside new readings
      const placedNow = placedPts ? placementOf(placedPts) : null; // #4065 — a line placed by its electrodes or its name is kept placed, and its message does not say to place it
      if (newlyKept) { const cell = p.spacing ? String(+(p.spacing / 2).toFixed(2)) : ""; saveDcipLine({ name: keptName, readings: p.readings, rho: p.rho, ip: p.ip, ipKind: p.ipKind, ...(p.err ? { err: p.err } : {}), line: placedNow || { x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null }, opts: { ...opts, cell: opts.cell || cell, depth: opts.depth || (p.spacing ? String(suggestModelDepth(p.readings, p.span, p.spacing / 2)) : "") }, savedAt: new Date().toISOString(), ...(flag ? { flag } : {}), ...(plotSide ? { poleSide: plotSide } : {}), ...(currentUnit ? { currentUnit } : {}) }); }
      setMsg(p ? { ok: true, text: tr("{name}: {n} readings ({array}), electrodes {a}–{b} m, smallest spacing {s} m{ip}{skipped}.", { name: f.name, n: p.readings.length, array: p.array, a: p.span[0], b: p.span[1], s: p.spacing, ip: p.ip ? (p.ipKind === "phase" ? tr(", IP phase") : tr(", with chargeability")) : "", skipped: p.skipped ? tr("; {n} row(s) skipped (missing A/M, non-positive resistivity{v})", { n: p.skipped, v: "" /* #2704 — a missing chargeability no longer skips a row */ }) : "" }) + (p.noIp ? " " + (p.ipKind === "phase" ? tr("{n} reading(s) have no IP phase: left out of that model.", { n: p.noIp }) : tr("{n} reading(s) have a resistivity but no chargeability: the resistivity model uses them, the chargeability model leaves them out.", { n: p.noIp })) /* #2704 */ : "") + (p.ipKind === "phase" ? " " + tr("{col} is read as IP phase (mrad), not chargeability. The inversion treats it as an IP proxy.", { col: m.ip }) /* #4059 */ : "") /* #2076 */ + (t.note ? " " + t.note : "") + (newlyKept && !placedNow ? " " + tr("Kept in the project as \"{name}\" (place it on the map before inverting).", { name: keptName }) : "") } // #1974; kept: #2026
        : { ok: false, text: tr("Choose the columns for A, M and the apparent resistivity in the lists above.") });
      if (p && keptName !== stem) setMsg((now) => ({ ...now, text: now.text + " " + keptAs(keptName) }));
    } catch (e) { setMsg({ ok: false, ...readFailure([{ file: f, error: e }]) }); }
  };

  const keptAs = (names) => tr("Kept apart as {names}.", { names }); // #5323 — other readings under a name in use
  // TASKS.csv #4065 — the lines of one file (a SMARTem TIP export holds several), each kept in the project, placed by its own electrodes
  const keepElectrodeLines = (f, lines, currentUnit) => {
    let kept = 0, readings = 0; const now = [...(dcipLines || [])], renamed = []; // #5323
    for (const L0 of lines) {
      const L = withKeptChoice(L0, dcipLines), p = parseDcipRows(L.rows, guessDcipColumns(L.headers));
      if (!p.readings.length) continue;
      const as = lineNameFor(now, L.name, p);
      if (as !== L.name) renamed.push(as);
      now.push({ name: as, readings: p.readings, rho: p.rho, ip: p.ip });
      const cell = p.spacing ? String(+(p.spacing / 2).toFixed(2)) : "";
      saveDcipLine({ name: as, ...(L.flag ? { flag: L.flag } : {}), ...(currentUnit ? { currentUnit } : {}), readings: p.readings, rho: p.rho, ip: p.ip, ipKind: p.ipKind, line: placementOf(L.pts) || { x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null }, opts: { ...opts, cell: opts.cell || cell, depth: opts.depth || (p.spacing ? String(suggestModelDepth(p.readings, p.span, p.spacing / 2)) : "") }, savedAt: new Date().toISOString() });
      kept++; readings += p.readings.length;
    }
    const read = currentUnit ? " " + computedRhoNote(currentUnit) : ""; // #5499
    setMsg({ ok: kept > 0, text: tr("{name}: {kept} lines kept ({readings} readings). Pick one to invert.", { name: f.name, kept, readings: readings.toLocaleString() }) + (renamed.length ? " " + keptAs(renamed.join(", ")) : "") + read });
  };
  // TASKS.csv #1328 — several lines at once: each read, placed from any GPS file selected with them (a line finds its stations by name), and kept in the project, ready to load or invert
  const readLineFile = async (f, askUnit) => {
    const text = decodeTableBytes(await f.arrayBuffer()).text;
    if (/^\s*\$\$DATA\$\$/.test(text)) throw new Error(tr("this is a table of plot points with no electrode positions. Import the .IPG file of the same line instead."));
    { const no = zongeRefusal(text, f.name, "dcip"); if (no) throw new Error(no); } // TASKS.csv #4076
    if (zongeKind(text) === "cr") { const z = crAvgToTable(text, f.name); return [{ ...parseDcipRows(z.rows, guessDcipColumns(z.headers)), lineTag: z.lineName }]; }
    let t = await parseTableFile(f).catch(() => ({ headers: [], rows: [] }));
    let plotSide = null, currentUnit = null; // #4082, #5499
    if (!guessDcipColumns(t.headers).a || !guessDcipColumns(t.headers).m || isZongeGdd(text) || isTqipdbPlot(text)) { let r = parseRes2dinv(text) || parseDcipWhitespaceText(text); if (r?.error) throw new Error(r.error);
      if (r?.needsCurrentUnit) { const u = await askUnit(f.name, r.needsCurrentUnit); if (!u) return []; r = parseDcipWhitespaceText(text, { currentUnit: u }); } // #5499
      if (r) { t = r; plotSide = r.poleSide || null; currentUnit = r.currentUnit || null; } } // #1660
    const el = electrodeFile(text, f.name, t, { lineTag: lineTagOf(text) }); // TASKS.csv #4065 — returns the file's lines
    if (el?.error) throw new Error(el.error);
    if (el?.lines) return el.lines.map((L0) => { const g = guessDcipColumns(L0.headers), L = L0.flag ? withKeptChoice(L0, dcipLines) : { ...L0, ...flagEachKept({ headers: L0.headers, rows: L0.rows }, g, dcipLines) /* #5975 */ }; return { ...parseDcipRows(L.rows, g), lineTag: null, name: L.name, pts: L.pts, currentUnit, flag: L.flag || null }; }); // flag: #5960
    const m = guessDcipColumns(t.headers);
    if (!m.a || !m.m || !m.rho) throw new Error(tr("no electrode and apparent-resistivity columns found."));
    const by = flagEachKept({ headers: t.headers, rows: t.rows }, m, dcipLines); // #5975
    return [{ ...parseDcipRows(by.rows, m), flag: by.flag || null, lineTag: lineTagOf(text), currentUnit, ...(plotSide ? { poleSide: plotSide } : {}) }]; // lineTag: #2020
  };
  const onFiles = async (fileList) => {
    const all = Array.from(fileList || []);
    if (all.length === 1) { onFile(all[0]); return; }
    // a table of stations or a line? A GPS Utility file has "W " waypoints; only a .txt / .gpx / .wpt can be one
    const stationFiles = [], lineFiles = [];
    for (const f of all) {
      if (/\.(gpx|wpt|stn)$/i.test(f.name)) { stationFiles.push(f); continue; } // .stn: a Zonge station file (#4076)
      if (/\.txt$/i.test(f.name) && !guessDcipColumns((await parseTableFile(f).catch(() => ({ headers: [] }))).headers).a) { stationFiles.push(f); continue; }
      lineFiles.push(f);
    }
    const problems = [], read = [], ask = asking();
    for (const f of stationFiles) {
      try { read.push({ name: f.name, ...parseStationFile(decodeTableBytes(await f.arrayBuffer()).text, f.name) }); } catch (e) { problems.push(`${f.name}: ${e.message}`); }
    }
    // #5499 — what needs a current unit is found and asked first; #5570 — one question for files of similar current, apart where they differ
    const needs = [];
    for (const f of lineFiles) await readLineFile(f, (name, need) => { needs.push({ name, ...need }); return null; }).catch(() => {});
    const unitOf = new Map();
    for (const group of groupCurrentNeeds(needs)) {
      const answer = await askCurrentUnit(group);
      if (!answer) return; // dismissed: nothing is read in
      for (const n of group) unitOf.set(n.name, answer);
    }
    const unit = [...new Set(unitOf.values())].join(" / "); // said at the end
    const stated = read.find((x) => x.epsg)?.epsg;
    const { files, note: gridNote } = await stationFilesOntoGrid(project, read); // #5304
    const named = read.filter((x) => x.epsg && x.epsg === stated), took = await giveCrs({ src: stated, points: named.flatMap((x) => Object.values(x.lines || {}).flat()), fileName: named[0]?.name }); // #6060
    if (took === undefined) return;
    const crs = project?.crsSet === false && !project.localGrid ? { target: took } : await adoptImportCrs({ project, projectIsEmpty, declaredEpsg: stated || null, fileName: read.find((x) => x.epsg)?.name || "" }); // #4966
    if (!crs) return; // #5436 taken down
    const { adopted, target } = crs;
    if (adopted) setEpsg(adopted);
    const noCrs = files.filter((x) => !x.epsg && Object.keys(x.lines || {}).length);
    if (noCrs.length && !stated && await ask(noCrs[0].name, noCrs.flatMap((x) => Object.values(x.lines).flat())) === undefined) return; // #6051
    const dst = Number(target); // #2242 — no reprojection INTO the placeholder while the CRS is not set
    const to = (x, y, from) => { if (!from || !dst || from === dst) return [x, y]; const q = reprojectXY(x, y, from, dst); return q ? [q.x, q.y] : [x, y]; };
    let kept = 0, readings = 0; const unplaced = [], flagged = [], now = [...(dcipLines || [])], renamed = []; // #5323
    for (let i = 0; i < lineFiles.length; i++) {
      const f = lineFiles[i];
      setMsg({ ok: true, text: tr("Importing {name} ({i} of {n})…", { name: f.name, i: i + 1, n: lineFiles.length }) });
      await new Promise((r) => setTimeout(r, 0));
      try {
        for (const p of await readLineFile(f, (name) => unitOf.get(name))) { // #4065 — a file can hold several lines
        if (!p.readings.length) throw new Error(tr("no usable readings."));
        const name = p.name || f.name.replace(/\.(csv|txt|dat|ipg|ipd|ip|avg|gdd)$/i, ""), as = lineNameFor(now, name, p); // #5323
        if (as !== name) renamed.push(as);
        now.push({ name: as, readings: p.readings, rho: p.rho, ip: p.ip });
        if (p.pts && await ask(f.name, endsOf(p.pts)) === undefined) return; // #6051
        const placed = (p.pts ? placementOf(p.pts) : null) || linePlacement(name, files, to) || (p.lineTag ? linePlacement(p.lineTag, files, to) : null); // #2020 — the header's LINE: tag; #4065 — the file's own electrode coordinates
        if (!placed) unplaced.push(as);
        if (p.flag && !p.flag.use) flagged.push(as); // #5960
        const cell = p.spacing ? String(+(p.spacing / 2).toFixed(2)) : "";
        saveDcipLine({ name: as, ...(p.flag ? { flag: p.flag } : {}), ...(p.poleSide ? { poleSide: p.poleSide } : {}), ...(p.currentUnit ? { currentUnit: p.currentUnit } : {}), readings: p.readings, rho: p.rho, ip: p.ip, ipKind: p.ipKind, ...(p.err ? { err: p.err } : {}), line: placed || { x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null }, opts: { ...opts, cell: opts.cell || cell, depth: opts.depth || (p.spacing ? String(suggestModelDepth(p.readings, p.span, p.spacing / 2)) : "") }, savedAt: new Date().toISOString() });
        kept++; readings += p.readings.length;
        }
      } catch (e) { problems.push(`${f.name}: ${e.message}`); }
    }
    setMsg({ ok: !problems.length, text: [
      tr("Kept {kept} lines in the project ({readings} readings).", { kept, readings: readings.toLocaleString() }),
      crsSetText(took),
      gridNote.trim(),
      renamed.length ? keptAs(renamed.join(", ")) : "",
      unplaced.length ? tr("No stations found for: {names}. Place those lines before inverting.", { names: unplaced.join(", ") }) : "",
      unplaced.length && files.length ? tr("The station file(s) name these lines: {lines}.", { lines: [...new Set(files.flatMap((x) => Object.keys(x.lines || {}).filter(Boolean)))].slice(0, 12).join(", ") || "—" }) : "", // #2020 — what could be matched
      needs.length ? computedRhoNote(unit) : "",
      flagged.length ? tr("With a flag column, all rows used: {names}. Choose on each line.", { names: flagged.join(", ") }) : "",
      problems.length ? tr("Problems: {failed}", { failed: problems.join("; ") }) : "",
    ].filter(Boolean).join(" ") });
  };
  // TASKS.csv #322 — keep the line (normalised readings + placement + settings) in the project file
  const lineName = file ? file.lineAs || file.name.replace(/\.(csv|txt|dat|ipg|ipd|ip|avg|gdd)$/i, "") : "";
  // TASKS.csv #4082 — a TQIPdb plot-point table gives plot points, not electrodes: which end the current pole stood at is the reader's choice (the raw dump of the line says). Moving it
  // mirrors every reading about its plot point (flipPoleRows); a line already kept in the project follows, and an inverted section of the old geometry is dropped
  const changePoleSide = async (side) => {
    if (!file?.plot || side === file.plot.poleSide) return;
    const saved = (dcipLines || []).find((l) => l.name === lineName);
    if (saved?.section && !await confirmDestructive(tr("Move the pole? Its inverted section is removed."), { recover: tr("invert the line again.") })) return;
    const other = { ...file, plot: { poleSide: side } }, now = file.all ? flagEach({ ...other, all: flipPoleRows(file.all, mapping) }, mapping) /* #5975 */ : { ...other, rows: flipPoleRows(file.rows, mapping) };
    setFile(now);
    if (saved) saveDcipLine({ name: lineName, poleSide: side, readings: flipPoleReadings(saved.readings), ...(now.all && now.flag ? { flag: now.flag } : {}), section: null });
    setLast((l) => (l?.name === lineName ? null : l));
    setMsg({ ok: true, text: tr("Pole: {end}.", { name: lineName, end: side === "high" ? tr("higher-coordinate end") : tr("lower-coordinate end") }) });
  };
  // TASKS.csv #5960 — other rows of the table into the averages: new readings, so the line in the project follows and an inverted section of the old ones is dropped
  const chooseFlag = async (use) => {
    const saved = (dcipLines || []).find((l) => l.name === lineName);
    if (saved?.section && !await confirmDestructive(tr("Use other rows? The inverted section is removed."), { recover: tr("invert the line again.") })) return;
    const now = file.flag.each ? flagEach(file, mapping, use) /* #5975 */ : { ...file, ...chooseRows(file.flag, use, file.headers) }, p = parseDcipRows(now.rows, mapping);
    setFile(now); setMsg(null);
    if (saved) saveDcipLine({ name: lineName, readings: p.readings, rho: p.rho, ip: p.ip, ipKind: p.ipKind, ...(p.err ? { err: p.err } : {}), ...(file.plot ? { poleSide: file.plot.poleSide } : {}), flag: now.flag, ...(file.currentUnit ? { currentUnit: file.currentUnit } : {}), section: null });
    setLast((l) => (l?.name === lineName ? null : l));
  };
  // #5323 — a file whose columns were chosen by hand is not yet bound to a line: named as at import, so Keep and Invert never take another line's place
  const boundName = () => {
    if (file.lineAs) return file.lineAs;
    const as = lineNameFor(dcipLines, lineName, parsed);
    setFile((f) => ({ ...f, lineAs: as }));
    return as;
  };
  // TASKS.csv #5598 — readings the user left out, by place in the line; for these readings only (another file or column: none)
  const revision = useMemo(() => (parsed ? dcipRevision(parsed) : ""), [parsed]);
  const [leftOutOf, setLeftOutOf] = useKeptState(keptScope, "dcip.leftOut", null); // { revision, at: [] }
  const leftOut = leftOutOf?.revision === revision ? leftOutOf.at : [];
  const setLeftOut = (at) => setLeftOutOf(at.length ? { revision, at } : null);
  const keepLine = (extra = {}) => saveDcipLine({ name: boundName(), readings: parsed.readings, rho: parsed.rho, ip: parsed.ip, ipKind: parsed.ipKind, ...(parsed.err ? { err: parsed.err } : {}), line: { ...line }, opts: { ...opts }, savedAt: new Date().toISOString(), ...(file?.plot ? { poleSide: file.plot.poleSide } : {}), ...(file?.currentUnit ? { currentUnit: file.currentUnit } : {}), ...(file?.flag ? { flag: file.flag } : {}), leftOut: leftOut.length ? leftOut : undefined, ...extra });
  const loadSaved = (id) => {
    const e = dcipLines.find((l) => l.id === id);
    if (!e) return;
    const { file: f, mapping: m } = savedFlagFile(e); // #5960, #5975
    f.lineAs = e.name; // #5323 — the line keeps its saved name
    if (e.currentUnit) f.currentUnit = e.currentUnit; // #5499
    setPart(null);
    showLine(); setFile(e.poleSide ? { ...f, plot: { poleSide: e.poleSide } } : f); setMapping(m); setLine({ x0: "", y0: "", x1: "", y1: "", ground: "", scale: "", stations: null, ...e.line }); setOpts((o) => ({ ...o, ...e.opts }));
    setLeftOutOf(e.leftOut?.length ? { revision: dcipRevision(parseDcipRows(f.rows, m)), at: e.leftOut } : null); // #5598
    const sl = e.section?.line;
    const sg = sl ? lineGeometry([sl.x0, sl.y0].map(Number), [sl.x1, sl.y1].map(Number), Number(sl.scale) || 1) : null;
    setLast(e.section && sg ? { result: e.section.result, geom: sg, name: e.name, restored: e.section.ranAt, thick: Number(e.section.opts?.cell) || Number(e.opts?.cell) || null, obs: { readings: e.readings, rho: e.rho, ip: e.ip, leftOut: e.section.leftOut, flag: e.flag } } : null); // obs: #683
    setMsg(null); // #5779 — the card says it: the line, its readings, and the section beside it
  };

  // TASKS.csv #602 — a station / GPS file: pick this line's stations, reproject them into the project CRS when the file
  // names its own (GPS Utility: UTM zone + WGS 84), fit the line (start / end / chaining scale) and keep the
  // elevations as the ground profile.
  const applyStations = async (sf, lineKey) => {
    setStationFile(null);
    if (!sf.epsg && await asking()(sf.name, sf.lines[lineKey]) === undefined) return; // #6051
    const took = await giveCrs({ src: sf.epsg, points: sf.lines[lineKey], fileName: sf.name }); // #6060
    if (took === undefined) return;
    const { list, crsText, note } = await stationsInProject(sf.lines[lineKey].map((p) => ({ s: p.s, x: p.x, y: p.y, z: p.z })), sf, took);
    const fit = fitStationLine(list);
    if (!fit) { setMsg({ ok: false, text: tr("{name}: line {lineKey} needs at least two stations at different distances to place it.", { name: sf.name, lineKey }) }); return; }
    const r1 = (v) => String(+v.toFixed(1));
    const scale = Math.abs(fit.scale - 1) > 0.002 ? String(+fit.scale.toFixed(4)) : "";
    setLine((l) => ({ ...l, x0: r1(fit.start[0]), y0: r1(fit.start[1]), x1: r1(fit.end[0]), y1: r1(fit.end[1]), scale, pts: null, stations: { file: sf.name, line: lineKey, list } })); // #634 pts null: the two points shown are re-derived from the fit
    const zs = list.filter((p) => Number.isFinite(p.z)).map((p) => p.z);
    const scaleText = scale ? tr(fit.scale < 1 ? " Chaining scale {scale}: the file's distances are {v}% longer than the ground between the stations (slope chaining?) — applied to the 3D placement only." : " Chaining scale {scale}: the file's distances are {v}% shorter than the ground between the stations (slope chaining?) — applied to the 3D placement only.", { scale, v: Math.abs((1 / fit.scale - 1) * 100).toFixed(1) }) : "";
    const sp = parsed?.span;
    const reach = sp && (sp[0] < list[0].s || sp[1] > list[list.length - 1].s) ? ` Electrodes ${sp[0]}–${sp[1]} m reach past the stations (${list[0].s}–${list[list.length - 1].s} m).` : "";
    setMsg({ ok: true, text: tr("{name}: line {lineKey}, {list} stations {s}–{s2} m{crsText}. Placed by a best fit, azimuth {azimuth}°; stations sit within {maxAcross} m of the line.{scaleText}{v}{reach}{v2}", { name: sf.name, lineKey, list: list.length, s: list[0].s, s2: list[list.length - 1].s, crsText, azimuth: fit.azimuth.toFixed(1), maxAcross: fit.maxAcross.toFixed(1), scaleText, v: zs.length >= 2 ? tr(" Ground profile from {zs} station elevations ({v}–{v2} m).", { zs: zs.length, v: arrMin(zs).toFixed(1), v2: arrMax(zs).toFixed(1) }) : tr(" The file has no elevations — terrain or the flat ground is used."), reach, v2: sf.other?.length ? tr(" Not stations: {v}.", { v: sf.other.map((o) => (/infin/i.test(o.name) ? tr("{name} (the remote \"infinite\" current electrode, for pole arrays)", { name: o.name }) : o.name)).join(", ") }) : "" }) + note + (took ? ` ${crsSetText(took)}` : "") });
  };
  const onStationFile = async (f) => {
    if (!f) return;
    try {
      const sf = { name: f.name, ...parseStationFile(decodeTableBytes(await f.arrayBuffer()).text, f.name) };
      const keys = Object.keys(sf.lines);
      const hints = [lineName, ...(file?.rows || []).slice(0, 3).flatMap((r) => Object.values(r))];
      // TASKS.csv #3320 — a file with no stations in it said nothing at all
      if (!keys.length) { setMsg({ ok: false, text: tr("\"{name}\" has no line stations. Use GPS waypoints named '<line> <station>' (e.g. '8575E 750N') or a table of line, station, X and Y.", { name: f.name }) }); return; }
      const k = matchStationLine(keys, ...hints);
      if (k != null) await applyStations(sf, k);
      else { setStationFile(sf); setMsg({ ok: true, text: tr("{name} has {keys} lines and none is named like \"{lineName}\" — choose this line's stations.", { name: f.name, keys: keys.length, lineName }) }); }
    } catch (e) { setMsg({ ok: false, text: e.message }); }
  };

  // what a run needs: { problems: [{ text, to: { part (the Line card's open form), need, n } }], topo, groundNote, readingsH, lineGeom }
  const prepare = () => {
    const problems = [];
    if (!parsed || !parsed.readings.length) problems.push({ text: tr("Import a line with A, M and apparent-resistivity columns."), to: { part: "columns", need: "columns", n: !mapping.a ? 0 : !mapping.m ? 2 : 4 } });
    if (!geom) problems.push({ text: tr("Place the line: load its GPS / station file, or type two points on it (position and x / y)."), to: { part: "place", need: "points", n: Math.max(0, ["s1", "x1", "y1", "s2", "x2", "y2"].findIndex((k) => String(shownPts[k] ?? "") === "")) } });
    if (!(num(opts.cell) > 0) || !(num(opts.depth) > num(opts.cell))) problems.push({ text: tr("Enter the cell size and model depth."), to: { need: "mesh", n: num(opts.cell) > 0 ? 1 : 0 } });
    if (!(num(opts.pct) > 0) && !(num(opts.floor) > 0)) problems.push({ text: tr("Enter the resistivity uncertainty (% and / or a floor): how far you trust each reading."), to: { need: "errors", n: 0 } });
    if (parsed?.ip && !(num(opts.ipPct) > 0) && !(num(opts.ipFloor) > 0)) problems.push({ text: parsed.ipKind === "phase" ? tr("Enter the IP phase uncertainty (%, floor mrad).") : tr("Enter the chargeability uncertainty (% and / or a floor in mV/V)."), to: { need: "errors", n: 2 } });
    // TASKS.csv #564 — a percent of 0 mV/V is 0: that reading would get zero uncertainty (infinite weight)
    else if (parsed?.ip && !(num(opts.ipFloor) > 0) && parsed.ip.some((v) => v != null && !(Math.abs(v) > 0))) { const nz = parsed.ip.filter((v) => v != null && !(Math.abs(v) > 0)).length; problems.push({ text: parsed.ipKind === "phase" ? tr("{n} IP phase reading(s) are 0 mrad: enter a floor too.", { n: nz }) : tr("{n} chargeability reading(s) are 0 mV/V: a percent alone gives them no uncertainty. Enter a floor in mV/V as well.", { n: nz }), to: { need: "errors", n: 3 } }); } // v != null: a missing one is not used (#2704)
    let topo = null, groundNote = "", readingsH = parsed?.readings, posNote = "", lineGeom = geom;
    if (parsed && geom) {
      const st = line.stations?.list || [];
      // TASKS.csv #539 — positions chained along the ground: convert them to horizontal distance first (from the
      // surveyed stations' true positions when there are any, else by integrating along the terrain profile); the
      // 3D placement then uses horizontal metres directly (scale 1 — the conversion replaces the chaining scale).
      let fSt = null;
      if (line.positions === "slope") {
        lineGeom = lineGeometry([num(line.x0), num(line.y0)], [num(line.x1), num(line.y1)], 1);
        let f = st.length >= 2 ? slopeToHorizontalFromStations(st, [num(line.x0), num(line.y0)], lineGeom.u) : null;
        if (f) { fSt = f; posNote = tr("slope distances converted to horizontal from the surveyed stations"); }
        else if (terrain) {
          const a = Math.min(0, parsed.span[0]) - 50, b = parsed.span[1] + 50;
          const prof = terrainProfile(terrain, lineGeom, a, b, 400);
          if (prof) { f = slopeToHorizontalFromProfile(prof); posNote = tr("slope distances converted to horizontal along the terrain"); }
        }
        if (!f) problems.push({ text: tr("Positions chained along the ground need its shape: load the line stations (with coordinates) or a terrain."), to: { part: "place", need: "stations" } });
        else { const c = readingsToHorizontal(parsed.readings, f); readingsH = c.readings; posNote += tr(" (largest shift {maxShift} m)", { maxShift: c.maxShift.toFixed(1) }); }
      }
      const flatH = readingsH.flat().filter((v) => v != null);
      const spanH = [arrMin(flatH), arrMax(flatH)];
      const pad = (spanH[1] - spanH[0]) * 0.5 + 50;
      // #602 — the surveyed station elevations first (the ground the electrodes sat on), then terrain, then flat
      const stH = fSt ? st.map((p) => ({ ...p, s: fSt(p.s) })) : st;
      const stTopo = stationGroundProfile(stH, spanH[0] - pad, spanH[1] + pad);
      if (stTopo) {
        topo = stTopo;
        const zs = stH.filter((p) => Number.isFinite(p.z)), s0 = Math.round(zs[0].s), s1 = Math.round(zs[zs.length - 1].s);
        const beyond = spanH[0] < s0 || spanH[1] > s1 ? `; electrodes ${Math.round(spanH[0])}–${Math.round(spanH[1])} m reach past the stations (${s0}–${s1} m), held at the end elevations there` : "";
        groundNote = tr("ground from {zs} station elevations ({file}, line {line}){beyond}", { zs: zs.length, file: line.stations.file, line: line.stations.line, beyond });
      } else if (terrain && (topo = terrainProfile(terrain, lineGeom, spanH[0] - pad, spanH[1] + pad))) {
        groundNote = tr("ground from the terrain along the line");
      } else if (Number.isFinite(num(line.ground))) {
        topo = [[spanH[0] - pad, num(line.ground)], [spanH[1] + pad, num(line.ground)]];
        groundNote = tr("flat ground at {v} m (entered)", { v: num(line.ground) });
      } else problems.push({ text: terrain ? tr("The line leaves the terrain surface — enter a flat ground elevation instead.") : tr("Load a terrain (Maps > Terrain), the line stations, or enter a flat ground elevation for the line."), to: { part: "place", need: "ground" } });
      if (posNote) groundNote += `; ${posNote}`;
    }
    return { problems, topo, groundNote, readingsH, lineGeom };
  };
  // TASKS.csv #5962 — why Invert did not start, beside it; #5973 — and why a run that started failed
  const why = useStopped("dcip", { of: file?.name, quiet: running, failed: job?.error && job.meta?.dcip2d && { at: job.id, text: job.error }, before: (to) => { requestStep("dcip", to.part ? "line" : "fit"); if (to.part) setPart(to.part); }, reasons: () => prepare().problems });
  // at: the readings to leave out (#5598)
  const run = async (at = leftOut) => {
    const made = prepare(), { problems, topo, groundNote, lineGeom } = made; let { readingsH } = made;
    if (problems.length) { setMsg(null); why.stop(); return; }
    why.clear();
    const cut = leaveOutNoFactor(parsed, at), out = cut.dropped; // #5403; out: #5598
    if (!cut.keep.length) { why.stop(tr("Import a line with A, M and apparent-resistivity columns.")); return; }
    setLeftOut(out);
    if (cut.keep.length < parsed.readings.length) readingsH = cut.keep.map((i) => readingsH[i]);
    const request = {
      readings: readingsH, rho: cut.rho, ...(ipRequest(cut.ip) || {}), topo, // #539 — horizontal positions; ipRequest: #2704 (chargeability + ipUse)
      mesh: { cell: num(opts.cell), depth: num(opts.depth) }, maxIter: Number(opts.maxIter) || 20,
      geometricFactor: opts.geomFactor || "flat", // TASKS.csv #580
      ...(line.positions === "slope" ? { chain: cut.readings } : {}), // #969 — the file's along-ground positions, for the flat-ground K
      ...(opts.doi ? { doi: true } : {}), // TASKS.csv #772
      // #683 — the file's own error column as a per-reading floor, once the user has said what it measures
      uncertainty: { percent: num(opts.pct) || 0, floor: num(opts.floor) || 0, ...(parsed.err && opts.errKind === "rhoPct" ? { floorPerReadingPercent: cut.err } : {}) },
      ...(ipRequest(cut.ip) ? { ipUncertainty: { percent: num(opts.ipPct) || 0, floor: num(opts.ipFloor) || 0, ...(parsed.err && opts.errKind === "ipMvV" ? { floorPerReadingMvV: cut.err } : {}) } } : {}),
    };
    const name = boundName();
    const lineId = dcipLines.find((l) => l.name === name)?.id || newDcipLineId(); // #4816
    keepLine({ id: lineId, leftOut: out.length ? out : undefined }); // the same name: boundName() gives it again
    const flag = file.flag, lineAtRun = { ...line, ...(line.positions === "slope" ? { scale: "" } : {}) }, ranOpts = { ...opts }; // #539 — the section is in horizontal metres
    const meta = { label: `DC/IP inversion (${name})`, dcip2d: true };
    const params = {
      tool: "2D DC resistivity / IP inversion (SimPEG)", line: name, readings: cut.readings.length, ...(file.flag ? { rowsByFlag: flagRecord(file.flag) } : {}) /* #5960 */, ...(cut.left ? { leftOutNoGeometricFactor: cut.left } : {}), ...(out.length ? { leftOutByUser: `${out.length} of ${parsed.readings.length}: ${readingNumbers(out)}` } : {}) /* #5598 */, array: parsed.array,
      lineStart: [num(line.x0), num(line.y0)], lineEnd: [num(line.x1), num(line.y1)], lineAzimuth: +lineGeom.azimuth.toFixed(2), ground: groundNote,
      positions: line.positions === "slope" ? "chained along the ground (slope), converted to horizontal" : "horizontal distances", // #539
      ...(lineGeom.scale !== 1 ? { chainingScale: lineGeom.scale } : {}), ...(line.stations ? { stations: `${line.stations.list.length} from ${line.stations.file} (line ${line.stations.line})` } : {}),
      mesh: { cellM: num(opts.cell), depthM: num(opts.depth), verticalCellM: num(opts.cell) / 2 },
      geometricFactor: (opts.geomFactor || "flat") === "flat" ? "flat ground (the file's apparent resistivities use nominal electrode spacings)" : "electrodes on the topography (the file's apparent resistivities are already topography-corrected)", // #580
      uncertainty: { resistivityPercent: num(opts.pct) || 0, resistivityFloor: num(opts.floor) || 0, ...(parsed.ip ? { chargeabilityPercent: num(opts.ipPct) || 0, chargeabilityFloorMvV: num(opts.ipFloor) || 0, ipKind: parsed.ipKind /* #4059 — the two fields above hold mrad for a phase */ } : {}), source: parsed.err && (opts.errKind === "rhoPct" || (opts.errKind === "ipMvV" && parsed.ip)) ? `entered by user; per-reading floor from the file's column ${mapping.err} (${opts.errKind === "rhoPct" ? "resistivity error, %" : "chargeability error, mV/V"})` : "entered by user" },
      crs: project?.crsSet === false ? "not set" : `EPSG:${project?.epsg}`, // #2242 interpretation: "One smooth model that fits the data to the stated uncertainty (2.5D: the ground is assumed not to change along strike, across the line). Deep and edge cells are poorly constrained — see the support.",
    };
    const token = getProjectToken(), leftOut = cut.left ? ` ${tr("Left out, no geometric factor: {list}.", { list: `${name} (${cut.left})` })}` : "";
    const res = await startInversionJob(request, meta, {
      kind: "dcip2d", setTaskProgress, startJob: startProjectJob, // #3953 — its line, its result and its sections go to its own project only
      onDone: (ran) => {
        const result = spreadResult(ran, cut.keep, parsed.readings.length); // #5403 — in step with the line again
        if (parsed.ip) result.ipKind = parsed.ipKind; // #4059 — what its IP model is of
        setLast({ result, geom: lineGeom, name, thick: num(opts.cell), obs: { readings: parsed.readings, rho: parsed.rho, ip: parsed.ip, ipKind: parsed.ipKind, leftOut: out, flag } }); // obs: #683 — for the data-fit view
        const attached = attachDcipSection(lineId, (l) => dcipRevision(l) === revision, { result: slimDcipResult(result), line: lineAtRun, opts: ranOpts, ranAt: new Date().toISOString(), ...(out.length ? { leftOut: out } : {}) });
        const runParams = { ...params, fit: { phiD: result.phi_d, target: result.target, reachedTarget: result.reachedTarget, iterations: result.history?.length }, versions: result.versions, generatedAt: new Date().toISOString(), runSeconds: Math.round(result.seconds) };
        // #683 follow-up — the observed and / or the extrapolated voxel, as chosen under "3D voxels"
        const kinds = [opts.voxObserved !== false && "observed", opts.voxExtrapolated && "extrapolated"].filter(Boolean);
        lineVoxelModels(result, lineGeom, { name, thick: num(opts.cell), cut: sectionCut(result, opts), params: runParams, kinds, dataRho: cut.rho }).forEach((m, i, all) => addVoxelModelToTab(token, m.property === all[0].property ? m : { ...m, visible: false })); // dataRho: #2072; one property shown: #5601
        // TASKS.csv #2077 (review #2013, Woodjam) — the status line kept 'Inverting 335 readings …' after the result was on screen
        if (!attached) sayDone({ ok: false, text: tr("\"{name}\" was removed or re-imported while inverting: its section was not saved.", { name }) }); // #4816
        else sayDone({ ok: true, text: Number.isFinite(result?.seconds) ? `${tr("Inverted {readings} readings in {s} s ({groundNote}).", { readings: cut.readings.length, s: Math.round(result.seconds).toLocaleString(), groundNote })}${leftOut}` : `${tr("Inverted {readings} readings ({groundNote}).", { readings: cut.readings.length, groundNote })}${leftOut}` });
      },
    });
    if (!res.ok) { setMsg(null); why.stop(res.error); } // #5962
    else setMsg({ ok: true, run: true, text: `${tr("Inverting {readings} readings ({groundNote})…", { readings: cut.readings.length, groundNote })}${leftOut}` });
  };

  const said = msg && !(msg.run && job?.error), other = job?.error && !job.meta?.dcip2d && !(job.meta?.dcip3d && moreOpen); // #5973 — a run that failed is said over its own button
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const row = { display: "flex", alignItems: "center", gap: 6 };
  const lbl = { width: 104, minWidth: "min-content", flexShrink: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  const inp = { ...numInput, width: 78, flex: "0 1 78px", minWidth: 0 }; // #602 — shrinks in a narrow sidebar
  const text = (v) => (v == null ? "" : String(v));

  // TASKS.csv #5779 (group 8, in place of #4070's steps) — two cards, Line and Cells and errors, then Fine-tune and Invert, the one gold button. The line's own tools
  // (Import, Columns, Place, Keep) are square buttons that open their form in the card. A result folds the cards; its section, data and fit are in the main area.
  // Before a line is read the pane is the ways in: a line file, a UBC DCIP2D inversion, a line of the project, the 3D tools below.
  const dcResult = last && !last.imported ? fitVerdict(last.result) : null, ipResult = last?.result?.ip && !last.imported ? ipFitOf(last.result) : null;
  const reachM = last?.result?.cells ? dataReachM(observedResult(last.result).cells, sectionCut(last.result, opts)) : null; // the result's "Data reach (median)"
  const fitLevel = (v) => (v.level === "ok" ? undefined : v.level === "under" || v.level === "dc-unfitted" ? "high" : "some");
  const cur = (file?.lineAs && dcipLines.find((l) => l.name === file.lineAs)) || dcipLines.find((l) => l.id === pick) || null; // the line of the project shown in the list
  const stationsZ = !!line.stations?.list.some((p) => Number.isFinite(p.z)), groundTyped = Number.isFinite(num(line.ground));
  const phase = parsed?.ipKind === "phase", ready = parsed?.readings.length > 0;
  const placedText = geom ? tr("Line placed: azimuth {azimuth}° (grid){v}.{v2}", { azimuth: geom.azimuth.toFixed(1), v: span ? tr("; electrodes {v}–{v2} m run from {v3} to {v4}", { v: span[0], v2: span[1], v3: geom.at(span[0]).map((v) => v.toFixed(0)).join(", "), v4: geom.at(span[1]).map((v) => v.toFixed(0)).join(", ") }) : "", v2: line.stations ? "" : tr(" Check these against your GPS file or map.") }) : "";
  const importForm = (<>
      <button className="gs-btn gs-btn--block" onClick={() => fileRef.current?.click()} title={tr("CSV, or contractor TDIP line file (.dat / .ipg: T1X T2X R1X R2X ... RHO ... MX, '*' = electrode at infinity)")}><Upload size={14} />{" "}{tr("Import line (CSV / .dat)…")}</button>
      <input ref={fileRef} type="file" multiple accept=".csv,.txt,.dat,.ipg,.arw,.gpx,.wpt,.xyz,.dc,.ip,.ipd,.gdd,.avg,.stn" style={{ display: "none" }} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      {/* TASKS.csv #1348 — a contractor's UBC-GIF DCIP2D inversion (dcinv2d.msh + dcinv2d.con / ipinv2d.chg), placed along its line */}
      <button className="gs-btn gs-btn--block" onClick={() => ubcRef.current?.click()} title={tr("The mesh (dcinv2d.msh), its .con and / or .chg model, the topography file, and the station file to place the line")}><Upload size={14} />{" "}{tr("Import a UBC DCIP2D inversion (mesh + model)…")}</button>
      <div className="cp-note">{tr("One 2D line only. A UBC 3D mesh goes to Block models; a cloud of apparent values (X Y Z value) to Point survey.")}</div>{/* TASKS.csv #3812 */}
      <input ref={ubcRef} type="file" multiple accept=".msh,.con,.chg,.txt,.dat,.csv,.mod" style={{ display: "none" }} onChange={(e) => { onUbcFiles(e.target.files); e.target.value = ""; }} />
      {ubc && (
        <div style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={small}>{ubc.summary}</div>
          <label className="tl-field"><span>{tr("Name")}</span><div className="tl-box"><input value={ubc.name} onChange={(e) => setUbc((u) => ({ ...u, name: e.target.value }))} aria-label={tr("Section name")} /></div></label>
          <UnitBox label={tr("Mesh top elevation (m)")} title={tr("The mesh's z = 0: the topography file's first line gives it; without one, type it")} value={ubc.topElevation} onChange={(v) => setUbc((u) => ({ ...u, topElevation: text(v) }))} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {[["x0", tr("X at 0 m")], ["y0", tr("Y at 0 m")], ["x1", tr("X at {s} m", { s: ubc.sEnd })], ["y1", tr("Y at {s} m", { s: ubc.sEnd })]].map(([k, l]) => <label key={k} className="tl-field"><span>{l}</span><div className="tl-box" dir="ltr"><input value={ubc.pts[k]} onChange={(e) => setUbc((u) => ({ ...u, pts: { ...u.pts, [k]: e.target.value } }))} aria-label={l} /></div></label>)}
          </div>
          <div style={small}>{ubc.placeNote}</div>
          <div style={{ display: "flex", gap: 6 }}><button className="gs-btn" style={{ flex: 1 }} onClick={addUbcSection}>{tr("Add the section to the project")}</button><button className="gs-btn" onClick={() => setUbc(null)}>{tr("Cancel")}</button></div>
        </div>
      )}
  </>);
  const columnsForm = file && (<><div data-need="columns" style={{ display: "contents" }}>
          {FIELDS.map(([k, label0]) => { const label = k === "ip" && ipKindOfColumn(mapping.ip) === "phase" ? "IP phase (mrad, optional)" : label0; return ( // #4059
            <div key={k} style={row}>
              <span style={lbl}>{tr(label)}</span>
              <RowPick value={mapping[k] || ""} onChange={(e) => { const m = { ...mapping, [k]: e.target.value || undefined }; setMapping(m); if (!file.flag || file.all) setFile((f) => flagEach(f, m)); /* #5975 */ }} aria-label={tr(label)}>
                <option value="">{k === "b" || k === "n" ? tr("(none — pole)") : k === "ip" ? tr("(none)") : tr("(choose)")}</option>
                {file.headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </RowPick>
            </div>
          ); })}
          </div>
          {file.plot && ( // TASKS.csv #4082 — a plot-point table: where was the current pole?
            <div style={row}>
              <span style={lbl}>{tr("Pole at the")}</span>
              <RowPick value={file.plot.poleSide} onChange={(e) => changePoleSide(e.target.value)} data-pole-side="" aria-label={tr("Pole at the")}>
                <option value="low">{tr("lower-coordinate end")}</option>
                <option value="high">{tr("higher-coordinate end")}</option>
              </RowPick>
            </div>
          )}
          {parsed?.err && (
            // TASKS.csv #683 — what a receiver writes in its error column differs (IRIS-style SD: the deviation of the
            // chargeability or of the voltage between stacks), so GeoStrix does not guess: it is used only once chosen
            <div style={row} title={tr("Adds to your percent the larger of this floor and the file's error. Check the receiver's manual for this column.")}>
              <span style={lbl}>{tr("{err} column is", { err: mapping.err })}</span>
              <RowPick value={opts.errKind || ""} onChange={(e) => setOpts((o) => ({ ...o, errKind: e.target.value || undefined }))} aria-label={tr("What the error column measures")}>
                <option value="">{tr("(choose — not used until you do)")}</option>
                <option value="rhoPct">{tr("the resistivity error, in % of the reading")}</option>
                {parsed.ip && <option value="ipMvV">{phase ? tr("IP phase error (mrad)") : tr("the chargeability error, in mV/V")}</option>}
              </RowPick>
            </div>
          )}
  </>);
  const placeForm = (<>
          <div data-need="stations" style={{ display: "contents" }}><button className="gs-btn gs-btn--block" onClick={() => stationRef.current?.click()} title={tr("GPS waypoints named '<line> <station>' ('8575E 750N'), or a table (station, X, Y, optional elevation): places line and ground profile")}><Upload size={14} />{" "}{tr("Load the line stations (GPS / station file)…")}</button></div>
          <input ref={stationRef} type="file" accept=".txt,.csv,.dat,.gpx,.wpt,.xyz,.stn" style={{ display: "none" }} onChange={(e) => { onStationFile(e.target.files[0]); e.target.value = ""; }} />
          {stationFile && (
            <div style={row}>
              <span style={lbl}>{tr("Which line?")}</span>
              <RowPick value="" onChange={(e) => e.target.value && applyStations(stationFile, e.target.value)} aria-label={tr("Station file line")}>
                <option value="">{tr("{n} lines in {name}…", { n: Object.keys(stationFile.lines).length, name: stationFile.name })}</option>
                {Object.entries(stationFile.lines).map(([k, v]) => <option key={k} value={k}>{tr("{v} — {v2} stations", { v: k || tr("(no line name)"), v2: v.length })}</option>)}
              </RowPick>
            </div>
          )}
          {line.stations && (
            <div style={{ ...small, display: "flex", gap: 6, alignItems: "baseline" }}>
              <span style={{ flex: 1 }}>{line.stations.line ? tr("Stations: {list} from {file} (line {line}){v}.", { list: line.stations.list.length, file: line.stations.file, line: line.stations.line, v: stationsZ ? tr(" — used as the ground profile") : tr(" — no elevations") }) : tr("Stations: {list} from {file}{v}.", { list: line.stations.list.length, file: line.stations.file, v: stationsZ ? tr(" — used as the ground profile") : tr(" — no elevations") }) /* #2247 — no '(line )' */}</span>
              <button className="gs-btn gs-btn--sm" onClick={() => setLine((l) => ({ ...l, stations: null }))} title={tr("Stop using the station elevations (the placement stays)")}>{tr("Clear")}</button>
            </div>
          )}
          <div className="cp-note">{tr("Or two points: distance along the line, then x / y{v}.", { v: project?.epsg && project?.crsSet !== false /* #2242 */ ? ` (EPSG:${project.epsg})` : "" })}</div>
          <div data-need="points" style={{ display: "contents" }}>{[["1", "s1", "x1", "y1", span && Number(shownPts.s1) === span[0] ? tr("first electrode") : ""], ["2", "s2", "x2", "y2", span && Number(shownPts.s2) === span[1] ? tr("last electrode") : ""]].map(([n, sk, xk, yk, tag]) => (
            <div key={n} className="tl-field" title={tr("Point {n}: distance along the line as in the file, and project coordinates.", { n })}>
              <span>{tr("Point {n}", { n })}{tag ? ` (${tag})` : null}</span>
              <div className="cp-three" dir="ltr">
                <Box unit="m"><NumberInput allowEmpty value={shownPts[sk]} onChange={(v) => setPt(sk, text(v))} aria-label={tr("Point {n} position along the line (m)", { n })} /></Box>
                <Box><NumberInput allowEmpty value={shownPts[xk]} onChange={(v) => setPt(xk, text(v))} aria-label={tr("Point {n} x", { n })} placeholder="x" /></Box>
                <Box><NumberInput allowEmpty value={shownPts[yk]} onChange={(v) => setPt(yk, text(v))} aria-label={tr("Point {n} y", { n })} placeholder="y" /></Box>
              </div>
            </div>
          ))}</div>
          {geom && <div className="cp-note">{placedText}</div>}
          <div data-need="ground" style={{ display: "contents" }}><UnitBox label={tr("Flat ground (m)")} /* #4070 part 2: needed when there is no terrain or station elevations, so here, not in Fine-tune */ title={tr("Used without station elevations or terrain under the line.")} value={line.ground} onChange={(v) => setLine((l) => ({ ...l, ground: (v == null ? "" : String(v)) }))} /></div>
          <div className="cp-note">{stationsZ ? tr("not used — station elevations") : terrain ? tr("only if the line leaves the terrain") : tr("no terrain loaded")}</div>
  </>);
  const removeSaved = async () => { if (!await confirmDestructive(tr("Remove the saved line \"{name}\"{inv} from the project?", { name: cur?.name || "", inv: cur?.section ? tr(" and its inversion result") : "" }), { recover: cur?.section ? tr("re-import the line file and run the inversion again.") : tr("re-import the line file.") })) return; removeDcipLine(cur.id); setPick(""); }; /* confirm: #322 */
  const keepForm = (<>
          {ready && <button className="gs-btn gs-btn--block" onClick={() => { const name = boundName(); keepLine(); setMsg({ ok: true, text: tr("{lineName} kept in the project (saved with it; also kept automatically when you invert).", { lineName: name }) }); }}
            title={tr("Stores readings, line position and settings in the project, to invert again without the CSV.")}>{tr("Keep line in project")}</button>}
          {cur && <button className="gs-btn gs-btn--block" onClick={removeSaved} aria-label={tr("Remove saved line")}><Trash2 size={14} />{" "}{tr("Remove this line from the project")}</button>}
  </>);
  const forms = { import: importForm, columns: columnsForm, place: placeForm, keep: keepForm };
  const square = (id, Icon, label, disabled) => ({ id, Icon, label, disabled, on: part === id, onClick: () => setPart(part === id ? null : id) });
  const lineCard = (<>
      {dcipLines.length > 0 && <PickBox label={tr("Line")} name={tr("Lines saved in the project")} value={cur?.id || ""} short={cur?.name || (file ? file.name : tr("Lines in this project ({dcipLines})…", { dcipLines: dcipLines.length }))} onChange={(v) => { setPick(v); if (v) loadSaved(v); }}
        options={[["", tr("Lines in this project ({dcipLines})…", { dcipLines: dcipLines.length })], ...dcipLines.map((l) => [l.id, tr("{name} — {readings} readings{v}", { name: l.name, readings: l.readings.length, v: l.section ? tr(", inverted") : "" })])]} />}
      {ready && <div className="cp-chips">
        <Chip>{tr("{n} readings", { n: (parsed.readings.length - leftOut.length).toLocaleString() })}</Chip>
        {geom ? <Chip title={placedText}><bdi dir="ltr">{geom.azimuth.toFixed(1)}°</bdi></Chip> : <Chip warn onClick={() => setPart("place")}>{tr("not placed")}</Chip>}
        {stationsZ ? <Chip>{tr("ground: stations")}</Chip> : terrain ? <Chip>{tr("ground: terrain")}</Chip> : groundTyped ? <Chip>{tr("ground {z} m", { z: num(line.ground) })}</Chip> : <Chip warn onClick={() => setPart("place")}>{tr("no terrain loaded")}</Chip>}
        {leftOut.length > 0 && <Chip warn open={leftOpen} onClick={() => setLeftOpen((v) => !v)}>{tr("{n} left out", { n: leftOut.length })}</Chip>}
      </div>}
      {ready && file.flag && <IpFlagRows flag={file.flag} disabled={running} onChoose={chooseFlag} />}{/* #5960 */}
      {leftOut.length > 0 && leftOpen && <div className="cp-note" data-left-out="">{leftOutText(leftOut, parsed.readings.length)}{" "}<button className="gs-btn gs-btn--sm" type="button" onClick={() => setLeftOut([])}>{tr("Put them back")}</button></div>}{/* #5598 */}
      {/* TASKS.csv #712 — a chaining scale from the stations was applied silently (Woodjam 109N / 112N, 3 %): said whenever the line is shown */}
      {file && !line.pts && Number(line.scale) > 0 && Math.abs(Number(line.scale) - 1) > 0.01 && (
        <div className="cp-warn">{tr(Number(line.scale) < 1 ? "Chaining scale {v}: the file's electrode distances are {v2}% longer than the ground between stations{v4}. The 3D section is stretched to fit; the inversion uses the file's{v5}." : "Chaining scale {v}: the file's electrode distances are {v2}% shorter than the ground between stations{v4}. The 3D section is stretched to fit; the inversion uses the file's{v5}.", { v: Number(line.scale).toFixed(3), v2: Math.abs((1 / Number(line.scale) - 1) * 100).toFixed(1), v4: line.fitRmsM != null ? tr(" (station scatter rms {fitRmsM} m)", { fitRmsM: line.fitRmsM }) : "", v5: (line.positions || "horizontal") === "horizontal" ? tr(" — if they were chained along the slope, set the electrode positions below to “chained along the ground (slope)”") : "" })}</div>
      )}
      {file && ptScaleOff && <div className="cp-warn">{tr(ptScaleOff > 1 ? "The two points are {v}% further apart than their positions say — check the positions and coordinates (or the distances were chained along a slope)." : "The two points are {v}% closer together than their positions say — check the positions and coordinates (or the distances were chained along a slope).", { v: Math.abs((ptScaleOff - 1) * 100).toFixed(0) })}</div>}
      <Squares items={[square("import", Upload, tr("Import")), square("columns", Sheet, tr("Columns"), !file), square("place", MapPin, tr("Place"), !file), square("keep", Save, tr("Keep"), !ready && !cur)]} />
      {Object.entries(forms).map(([id, form]) => <div key={id} className="cp-body" hidden={part !== id} data-line-part={id}>{form}</div>)}
  </>);
  const deep = ready ? deepestPseudoDepth(parsed.readings) : 0; // #683 follow-up — a deeper model on request: down to the deepest pseudo-depth of the data
  const ipName = phase ? tr("IP phase ±") : tr("Chargeability ±");
  const fitCard = (<>
          <div className="tl-two" data-need="mesh" title={tr("Start with half the smallest electrode spacing; depth 0.3 × the widest array, at most a quarter of the line.")}>
            <StepBox allowEmpty label={tr("Cell (m)")} value={opts.cell} onChange={(v) => setOpts((o) => ({ ...o, cell: (v == null ? "" : String(v)) }))} />
            <StepBox allowEmpty label={tr("Depth (m)")} value={opts.depth} onChange={(v) => setOpts((o) => ({ ...o, depth: (v == null ? "" : String(v)) }))} />
          </div>
          {/* TASKS.csv #775 — what SimPEG's own tutorials use, as hints only (nothing is filled in) */}
          <div className="cp-err" data-need="errors" title={`${tr("No default: too small invents detail, too large smooths real bodies away.")} ${tr("SimPEG's DC tutorials: 2–10% plus a small floor{v}; repeat or reciprocal readings guide better.", { v: parsed?.ip && !phase ? tr("; chargeability floor about 5 mV/V") : "" })}`}>
            <span>{tr("Resistivity ±")}</span>
            <Box unit="%"><NumberInput allowEmpty value={opts.pct} onChange={(v) => setOpts((o) => ({ ...o, pct: (v == null ? "" : String(v)) }))} aria-label={tr("Resistivity uncertainty percent")} /></Box>
            <Box unit="ohm·m"><NumberInput allowEmpty value={opts.floor} onChange={(v) => setOpts((o) => ({ ...o, floor: (v == null ? "" : String(v)) }))} aria-label={tr("Resistivity uncertainty floor")} placeholder={tr("floor")} /></Box>
            {parsed?.ip && <>
              <span>{ipName}</span>
              <Box unit="%"><NumberInput allowEmpty value={opts.ipPct} onChange={(v) => setOpts((o) => ({ ...o, ipPct: (v == null ? "" : String(v)) }))} aria-label={phase ? tr("Phase uncertainty %") : tr("Chargeability uncertainty percent")} /></Box>
              <Box unit={phase ? "mrad" : "mV/V"}><NumberInput allowEmpty value={opts.ipFloor} onChange={(v) => setOpts((o) => ({ ...o, ipFloor: (v == null ? "" : String(v)) }))} aria-label={phase ? tr("Phase floor") : tr("Chargeability uncertainty floor")} placeholder={tr("floor")} /></Box>
            </>}
          </div>
          {deep > (num(opts.depth) || 0) + 1 && <div className="cp-note" title={`${tr("The data plot to {deep} m (pseudo-depth: half the largest current-to-potential separation).", { deep })} ${tr("Below the depth of investigation: extrapolated, not seen by the data. A deeper mesh runs longer.")}`}>{tr("Data to {n} m.", { n: deep })}{" "}<button data-btn-own="" className="sp-link" type="button" onClick={() => setOpts((o) => ({ ...o, depth: String(deep), voxExtrapolated: true }))}>{tr("Model to {deep} m", { deep })}</button></div>}
  </>);
  const pm = (p, f, unit) => [p && `±${p} %`, f && `${p ? "+ " : "±"}${f} ${unit}`].filter(Boolean).join(" ");
  const fitSum = <bdi dir="ltr">{[opts.cell && `${opts.cell} m`, opts.depth && `${opts.depth} m`, pm(opts.pct, opts.floor, "ohm·m"), parsed?.ip && pm(opts.ipPct, opts.ipFloor, phase ? "mrad" : "mV/V")].filter(Boolean).join(" · ")}</bdi>;
  const lineSum = [ready ? lineName : cur?.name, ready && tr("{n} readings", { n: (parsed.readings.length - leftOut.length).toLocaleString() }), leftOut.length > 0 && tr("{n} left out", { n: leftOut.length })].filter(Boolean).join(" · ");
  const oldCut = oldSupport(last?.result), cutKey = oldCut ? "supportCutoff" : "seenCutoff"; // #5876 — the box is the shown section's
  const fineChanged = changedOf([["Positions are", line.positions || "horizontal", "horizontal"], ["Chaining scale", String(line.scale || ""), ""], ["Apparent resistivity computed for", opts.geomFactor || "flat", "flat"], ["Hide cells below support", sectionCut(last?.result, opts), oldCut ? 0.02 : SEEN], ["Depth of investigation", !!opts.doi, false], ["3D voxels", `${opts.voxObserved !== false}|${!!opts.voxExtrapolated}`, "true|false"]]); // #5214
  const fineTune = file ? (<AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="dcip" changes={fineChanged} note={tr("positions, support, DOI check")}>
          <div style={row} title={tr("Distances chained along a slope exceed the horizontal (cos 30° = 0.87); they are converted with the stations or terrain.")}><span style={lbl}>{tr("Positions are")}</span>
            <RowPick value={line.positions || "horizontal"} onChange={(e) => setLine((l) => ({ ...l, positions: e.target.value }))} aria-label={tr("Electrode position convention")}>
              <option value="horizontal">{tr("horizontal distances")}</option>
              <option value="slope">{tr("chained along the ground (slope)")}</option>
            </RowPick>
          </div>
          <div style={row} title={tr("Ground metres per file metre, from a station fit; blank = 1. Moves the 3D section only, not the inversion.")}><span style={lbl}>{tr("Chaining scale")}</span><NumberInput allowEmpty step={0.001} value={line.scale} placeholder="1" disabled={line.positions === "slope"} onChange={(v) => setLine((l) => ({ ...l, scale: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Chaining scale")} />{line.positions === "slope" && <span style={small}>{tr("not used — slope positions are converted")}</span>}</div>
          {/* TASKS.csv #580 — which geometric factor the file's apparent resistivities were computed with */}
          <div style={row} title={tr("Usually for flat ground; GeoStrix converts its draped model the same way. The second is only for a topography-corrected file.")}>
            <span style={lbl}>{tr("Apparent resistivity computed for")}</span>
            <RowPick value={opts.geomFactor || "flat"} onChange={(e) => setOpts((o) => ({ ...o, geomFactor: e.target.value }))} aria-label={tr("Geometric factor the apparent resistivities were computed with")}>
              <option value="flat">{tr("flat ground, nominal spacings (usual)")}</option>
              <option value="draped">{tr("the electrodes on the topography")}</option>
            </RowPick>
          </div>
          <div style={row} title={`${oldCut ? tr("An older support measure (share of the best-seen cell); invert again for the new one.") : tr("0.5 = support at the depth the deepest readings sense.")} ${tr("In each column, cells below the deepest that reaches this: hatched, hidden in 3D.")}`}><span style={lbl}>{tr("Hide cells below support")}</span><NumberInput allowEmpty step={oldCut ? 0.005 : 0.05} min={0} max={1} value={opts[cutKey]} onChange={(v) => setOpts((o) => ({ ...o, [cutKey]: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Support cut-off")} /></div>
          {/* TASKS.csv #772 — the standard depth-of-investigation check */}
          <label style={{ ...row, cursor: "pointer" }} title={tr("Two more runs, reference 10× lower and higher (Oldenburg & Li, 1999). Dashed: where the data stop controlling the model. Triples the time.")}>
            <input type="checkbox" checked={!!opts.doi} onChange={(e) => setOpts((o) => ({ ...o, doi: e.target.checked }))} />{tr("Depth-of-investigation check (DOI index — about 3× the time)")}</label>
          {/* #683 follow-up — which 3D voxels a run adds */}
          <div className="ge-dcip-voxels" style={{ ...row, alignItems: "flex-start" }}>
            <span style={lbl}>{tr("3D voxels")}</span>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
              <label title={tr("Only cells the data see (support cut-off above).")}><input type="checkbox" checked={opts.voxObserved !== false} onChange={(e) => setOpts((o) => ({ ...o, voxObserved: e.target.checked }))} />{" "}{tr("Observed (the cells the data see)")}</label>
              <label title={tr("Every cell to the model depth. Below the depth of investigation: the inversion's smoothing, not data, a prediction to test.")}><input type="checkbox" checked={!!opts.voxExtrapolated} onChange={(e) => setOpts((o) => ({ ...o, voxExtrapolated: e.target.checked }))} />{" "}{tr("Extrapolated (the whole model, to its depth)")}</label>
            </div>
          </div>
  </AdvancedFold>) : null;
  return (
    <div className="ge-dcip" data-tiles="" style={{ fontSize: "var(--font-size-sm)" }}>
      <div hidden={(!!file || !!more.tool) && moreOpen}>{/* more.tool: #5984 */}<CardPane id="dcip" label={tr("DC / IP line")}
        top={engine && !engine.available ? <div style={{ ...small, color: "var(--color-danger-fg)" }}>{tr("Needs GeoStrix's Python engine with SimPEG (status bar: Py).")}</div> : null}
        steps={[
          { key: "line", label: tr("Line"), sum: lineSum, head: false, body: lineCard },
          file && { key: "fit", label: tr("Cells and errors"), sum: fitSum, head: false, body: fitCard },
        ].filter(Boolean)}
        needsMetres action={file ? { label: running ? tr("Inverting…") : tr("Invert"), onClick: () => run(), disabled: running, icon: <Play size={14} /> } : null}
        result={last ? { key: last, body: (<>
          {last.name !== lineName && <b><bdi>{last.name}</bdi></b>}
          <PanelFigures tiles={[
            last.imported ? [tr("Fit"), tr("not in the files")] : [tr("Resistivity fit"), `${dcResult.chi.toFixed(2)}×`, tr("the target"), fitLevel(dcResult), dcResult.shown],
            ipResult ? [last.result.ipKind === "phase" ? tr("IP phase fit") : tr("Chargeability fit"), `${Number(ipResult.chi).toFixed(2)}×`, tr("the target"), fitLevel(ipResult), ipResult.shown] : null,
            [tr("Cells"), last.result.cells.s.length.toLocaleString()],
            reachM != null ? [tr("Data reach (median)"), `${reachM} m`] : null,
          ]} />
        </>) } : null}
        fineTune={<>{fineTune}{why.shown}</>}
        after={<>
          {running && <button className="gs-btn gs-btn--block" onClick={() => cancelInversionJob()}>{tr("Cancel")}</button>}
        </>}
        message={said || other ? <>{/* #4070: what the last action said, over the cards (it sat below the fold) */}
        {said && <div role="status" style={{ ...small, color: msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{msg.text}{msg.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{msg.more}</div></MoreFold>}</div>}
        {mesh3d && msg && !msg.ok && ( /* TASKS.csv #3883 (#3812) — the same files to Block models' Import UBC mesh + model (geophysics-ubc: that pane opens and reads them) */
          <button className="gs-btn gs-btn--block" style={{ marginTop: 4 }} type="button" data-ubc-to-blocks="" onClick={() => { const files = mesh3d; setMesh3d(null); setMsg(null); requestModuleAction("geophysics-ubc", { files }); }}>{tr("Import as a block model")}</button>
        )}
        {other && <div style={{ ...small, marginTop: 6, color: "var(--color-danger-fg)" }}>{job.error}</div>}
        </> : null} /></div>
      {/* the other DC / IP tools: open before a line is read (they are ways in too), folded once one is */}
      <div className="gs-steps cp" style={{ marginTop: (file || more.tool) && moreOpen ? 0 : 6 }}><DcipMoreTools lines={dcipLines.length} open={moreOpen} setOpen={(on) => setMore((m) => ({ ...m, open: on }))} tool={more.tool} setTool={(tool) => setMore((m) => ({ ...m, tool }))} /></div>
      {tool3d && (more.open || more.tool || !(ready || last)) && voxelModels.some(is3dResult) ? <Dcip3dResult slot={resultSlot} tool={tool3d} /> /* #5984 */ : (ready || last) && <InResultArea slot={resultSlot} wide><LineViews parsed={ready ? parsed : null} name={lineName} file={file} last={last} large={!!resultSlot} cutoff={sectionCut(last?.result, opts)} epsg={stampEpsg(project)} onRunWithout={ready && !running && last?.obs && sameReadings(last.obs, parsed) ? run : null} /></InResultArea>}
    </div>
  );
}

const Box = ({ unit, children }) => <div className="tl-box" dir="ltr">{children}{unit && <i>{unit}</i>}</div>;

// TASKS.csv #5779 (group 8) — the main area: the inverted section, the readings as they were taken, and how well the model gives them back, one at a time, all three in
// resistivity or in chargeability by one switch. A new result opens its section; a new line opens its readings.
function LineViews({ parsed, name, file, last, large, cutoff, epsg, onRunWithout }) {
  const [at, setAt] = useState({ last: null, file: null, tab: null }), [kind, setKind] = useState("resistivity");
  const imported = !!last && !!(last.result.imported || last.result.mesh?.imported);
  const tabs = [last && ["section", tr("Section")], parsed && ["data", tr("Data")], last?.obs && !imported && ["fit", tr("Data fit")]].filter(Boolean);
  const asked = last && at.last !== last ? "section" : at.file !== file ? "data" : at.tab;
  useEffect(() => { setAt((a) => (a.last === last && a.file === file ? a : { last, file, tab: asked })); }, [last, file]);
  const tab = tabs.some(([k]) => k === asked) ? asked : tabs[0][0], show = (t) => setAt({ last, file, tab: t });
  const hasIp = tab === "section" ? !!last.result.cells.chargeability : tab === "data" ? Array.isArray(parsed.ip) && parsed.ip.some(Number.isFinite) : !!(last.result.ip?.predicted && last.obs.ip);
  const phase = (tab === "data" ? parsed.ipKind : last.result.ipKind) === "phase", field = hasIp ? kind : "resistivity";
  return (
    <div className="cp-main" data-tiles="" data-line-view={tab}>
      <div className="cp-bar"><b><bdi>{tab === "data" ? name : last.name}</bdi></b>
        {tabs.length > 1 && <Segmented label={null} name={tr("Result")} options={tabs} value={tab} onChange={show} />}
        {hasIp && <Segmented label={null} name={tr("Property")} options={[["resistivity", tr("Resistivity")], ["chargeability", phase ? tr("IP phase") : tr("Chargeability")]]} value={field} onChange={setKind} />}
      </div>
      {tab === "section" ? <SectionResult last={last} field={field} cutoff={cutoff} epsg={epsg} large={large} offerFit={onRunWithout ? () => show("fit") : null} />
        : tab === "data" ? <Pseudosection parsed={parsed} field={field} large={large} />
        : <DataFit obs={last.obs} result={last.result} field={field} onRunWithout={onRunWithout} />}
    </div>
  );
}

// the data as a pseudosection: each reading at its mid-point / pseudo-depth, coloured by log resistivity
// TASKS.csv #2074 — with a station axis, a pseudo-depth axis, a colour bar and the plotting convention
function Pseudosection({ parsed, field, large = false }) {
  const pts = useMemo(() => pseudoPositions(parsed.readings), [parsed.readings]);
  // TASKS.csv #3900 T2 — the 10 px floor: the side panel draws the 320-unit plot at about 0.8 (256 px), so its text is 13 units there (10.4 px); the
  // large one is drawn at its size, 11. The margins grow for it (the depth ticks beside the rotated title, the distance ticks above their title).
  const FS = large ? 11 : 13;
  const f = useMemo(() => pseudoFrame(pts, large ? { W: 820, H: 350, left: 50, bottom: 34 } : { H: 166, left: 48, bottom: 36 }), [pts, large]); // large: drawn bigger, not scaled up
  const vals = field === "resistivity" ? parsed.rho : parsed.ip;
  const sc = useMemo(() => pseudoColourScale(vals, field, 24, parsed.ipKind === "phase" ? "mrad" : "mV/V"), [vals, field, parsed.ipKind]);
  const { W, H } = f;
  const label = field === "resistivity" ? tr("Apparent resistivity pseudosection") : parsed.ipKind === "phase" ? tr("IP phase pseudosection") : tr("Apparent chargeability pseudosection");
  const tick = { fontSize: FS, fill: "var(--color-text-muted)" };
  const BW = Math.round(W / 2);
  return (
    <div className="tl-card">
      <div>{field === "resistivity"
          ? tr("Data (pseudosection): apparent resistivity {v}–{v2} ohm·m", { v: sig3(arrMin(parsed.rho)), v2: sig3(arrMax(parsed.rho)) })
          : parsed.ipKind === "phase" ? tr("Apparent IP phase {v}–{v2} mrad", { v: sig3(arrMin(parsed.ip.filter(Number.isFinite))), v2: sig3(arrMax(parsed.ip.filter(Number.isFinite))) })
          : tr("Data (pseudosection): apparent chargeability {v}–{v2} mV/V", { v: sig3(arrMin(parsed.ip.filter(Number.isFinite))), v2: sig3(arrMax(parsed.ip.filter(Number.isFinite))) })}</div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ display: "block", width: "100%", maxWidth: W, height: "auto" }}>
        {f.sTicks.map((s) => <g key={`s${s}`}><line x1={f.x(s)} x2={f.x(s)} y1={H - f.bottom} y2={H - f.bottom + 3} stroke="var(--color-text-muted)" strokeWidth={0.6} /><text x={f.x(s)} y={H - f.bottom + FS + 3} textAnchor="middle" style={tick}>{sig3(s)}</text></g>)}
        {f.dTicks.map((d) => <g key={`d${d}`}><line x1={f.left - 3} x2={f.left} y1={f.y(d)} y2={f.y(d)} stroke="var(--color-text-muted)" strokeWidth={0.6} /><text x={f.left - 5} y={f.y(d) + FS * 0.35} textAnchor="end" style={tick}>{sig3(d)}</text></g>)}
        <line x1={f.left} x2={W - f.right} y1={H - f.bottom} y2={H - f.bottom} stroke="var(--color-border)" strokeWidth={0.6} />
        <line x1={f.left} x2={f.left} y1={f.top} y2={H - f.bottom} stroke="var(--color-border)" strokeWidth={0.6} />
        <text x={(f.left + W - f.right) / 2} y={H - 2} textAnchor="middle" style={tick}>{tr("Distance along the line (m)")}</text>
        <text transform={`translate(${FS * 0.8 + 1} ${(f.top + H - f.bottom) / 2}) rotate(-90)`} textAnchor="middle" style={tick}>{tr("Pseudo-depth (m)")}</text>
        {pts.map((p, i) => { const v = vals[i]; const ok = sc && Number.isFinite(v) && (!sc.log || v > 0); return <circle key={i} cx={f.x(p.s)} cy={f.y(p.depth)} r={2.6} fill={ok ? colorForVoxelValue(sc.model, v) : "var(--color-text-muted)"} />; })}
      </svg>
      {sc && (
        <svg width={W} height={FS + 16} viewBox={`0 0 ${W} ${FS + 16}`} role="img" aria-label={tr("Colour bar, {v}–{v2} {unit}", { v: sig3(sc.lo), v2: sig3(sc.hi), unit: sc.unit })} style={{ display: "block", width: "100%", maxWidth: W, height: "auto", marginTop: 2 }}>
          {sc.bar.map((v, i) => <rect key={i} x={f.left + (i * BW) / sc.bar.length} y={3} width={BW / sc.bar.length + 0.3} height={8} fill={colorForVoxelValue(sc.model, v)} />)}
          {sc.labels.map((v, i) => <text key={i} x={f.left + (i * BW) / 2} y={FS + 13} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} style={tick}>{sig3(v)}</text>)}
          <text x={f.left + BW + 6} y={7 + FS * 0.35} style={tick}>{sc.log ? tr("{unit}, log scale", { unit: sc.unit }) : sc.unit}</text>
        </svg>
      )}
      <div>{tr("Each reading sits midway between the current electrode(s) and the potential dipole's centre, at half their separation. Compare shapes, not depths.")}{sc && sc.usable < vals.length ? " " + tr("{n} reading(s) with no usable value are grey.", { n: vals.length - sc.usable }) : ""}</div>
    </div>
  );
}

// the inverted section: cells coloured by resistivity (log) or chargeability, poorly supported cells greyed; offerFit: opens the data fit, where readings far from the model can be left out
function SectionResult({ last, field, cutoff, epsg, large = false, offerFit = null }) {
  const { result } = last;
  const { addLayoutImage, goToModule, addVoxelModel, voxelModels, updateVoxelModel } = useStore();
  const [note, setNote] = useState(null);
  const c = useMemo(() => observedResult(result).cells, [result]); // #5696 — between the end electrodes
  const outline = useMemo(() => readingsOutline(result, last.obs), [result, last.obs]); // #5697
  const ipPhase = result.ipKind === "phase"; // TASKS.csv #4059 — the IP model is of a frequency-domain phase (mrad)
  const hatchId = `dcipHatch${useId().replace(/:/g, "")}`; // #535 — one pattern per section on the page
  const vals = c[field];
  const env = useMemo(() => supportEnvelope(c.s, c.z, c.support), [c]); // TASKS.csv #641
  // TASKS.csv #772 — the DOI index line and how deep each test says the data reach
  const doiT = result.doiMethod?.threshold ?? 0.2;
  const doiFits = result.doiMethod?.misfitOfEachRun || null;
  const doiFailed = !!doiFits?.some((v) => !(v <= 1.5)); // a reference run that did not fit makes the index meaningless
  const reach = useMemo(() => (c.doi && !doiFailed ? { doi: columnReach(c, (i) => c.doi[i] <= doiT), sup: columnReach(c, (i) => c.support[i] >= cutoff) } : null), [c, doiT, cutoff, doiFailed]);
  const verdict = fitVerdict(result);
  // TASKS.csv #2072 — a fit to the data does not vouch for every cell: model resistivities the data see, far outside the data's own range
  const used = useMemo(() => (last.obs ? leaveOutNoFactor(last.obs, last.obs.leftOut).rho : null), [last.obs]); // #5403 — the range of the readings the run used
  const rangeCheck = useMemo(() => (c.resistivity ? outsideDataRange(c.resistivity, used, env.map((v) => v >= cutoff)) : null), [c, used, env, cutoff]);
  const outside = rangeCheck ? rangeCheck.below + rangeCheck.above : 0;
  const imported = result.imported || result.mesh?.imported || null; // TASKS.csv #1348 — a contractor's inversion: no fit to judge, no data kept
  const W = 320, H = 150;
  const s0 = arrMin(c.s.map((s, i) => s - c.ds[i] / 2)), s1 = arrMax(c.s.map((s, i) => s + c.ds[i] / 2));
  const z0 = arrMin(c.z.map((z, i) => z - c.dz[i] / 2)), z1 = arrMax(c.z.map((z, i) => z + c.dz[i] / 2));
  const sx = (W - 10) / (s1 - s0), sz = (H - 10) / (z1 - z0);
  // TASKS.csv #2073 (review #2013, Geophysics) — the on-screen section stretched its colours over every cell (0.017-8,800 ohm·m, 5.7 decades,
  // set by cells the data barely see) while the data spanned 1.1: the geology sat in one orange band. Same range as the exported image
  // (#1096): the 2nd-98th percentile of the cells the data see; values beyond take the end colours.
  const ramp = useMemo(() => rampRange(vals, env, cutoff, field === "resistivity"), [vals, env, cutoff, field]);
  const model = field === "resistivity" ? { stops: conductiveHotStops(ramp.lo, ramp.hi), colorMode: "continuous" } : { stops: spectrumStops(0, ramp.hi), colorMode: "continuous" };
  const suspects = offerFit && Array.isArray(result.predicted) && verdict.level === "under" ? suspectReadings(dataFitRows(last.obs.readings, last.obs.rho, result.predicted, result.standardDeviation, last.obs.leftOut)) : []; // #5598 — what the data fit offers to leave out, said here too
  return (<>
    <div className="tl-card"><div className="cp-side">
      <div dir="ltr">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr("Inverted {field} section", { field })} style={{ maxWidth: large ? "none" : W }}>
        {/* TASKS.csv #535 — low-support cells hatched (a flat grey matched mid-range resistivity) */}
        <defs><pattern id={hatchId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill={HATCH.bg} /><line x1="0" y1="0" x2="0" y2="5" stroke={HATCH.line} strokeWidth="1.2" /></pattern></defs>
        {vals.map((v, i) => {
          const weak = env[i] < cutoff; // #641 — below the depth of investigation, not single cells
          return <rect key={i} x={5 + (c.s[i] - c.ds[i] / 2 - s0) * sx} y={5 + (z1 - c.z[i] - c.dz[i] / 2) * sz} width={c.ds[i] * sx + 0.5} height={c.dz[i] * sz + 0.5} fill={weak ? `url(#${hatchId})` : colorForVoxelValue(model, v)} />;
        })}
        {reach && <polyline points={smoothReachLine(reach.doi.cols).map((o) => `${(5 + (o.s - s0) * sx).toFixed(1)},${(5 + (z1 - o.z) * sz).toFixed(1)}`).join(" ")} fill="none" stroke="#1a2028" strokeWidth="1.3" strokeDasharray="4 3" />}
        {outline && (() => { const pts = outline.map(([s, z]) => `${(5 + (s - s0) * sx).toFixed(1)},${(5 + (z1 - z) * sz).toFixed(1)}`).join(" "); return (
          <g data-outline=""><title>{tr("Pseudo-depth is a plotting depth, not a true depth.")}</title>{/* #5697; the wide clear line is to point at */}
            <polyline points={pts} fill="none" stroke="#1a2028" strokeWidth="0.8" /><path d={`M${pts.replace(/ /g, "L")}`} fill="none" stroke="transparent" strokeWidth="7" pointerEvents="stroke" />
          </g>); })()}
        {result.electrodes.map((e, i) => <circle key={i} cx={5 + (e[0] - s0) * sx} cy={5 + (z1 - e[1]) * sz} r={1.6} fill="#1a2028" />)}
      </svg>
      </div>
      <div>
      {imported ? <div role="status">{tr("Imported {v} inversion: its fit and data are not in the files, so GeoStrix does not judge it.", { v: imported })}</div>
      : <div role="status" style={{ color: verdict.level === "ok" ? undefined : "var(--color-danger-fg)" }}>{tr("Resistivity: {text}", { text: verdict.shown })}</div>}
      {!imported && <OuterCells />}
      {suspects.length > 0 && <button data-btn-own="" type="button" className="sp-link" onClick={offerFit}>{tr("Far from the model: {list}. Some may be good.", { list: readingNumbers(suspects.map((x) => x.i)) })}</button>}
      {last.obs?.leftOut?.length > 0 && <div>{leftOutText(last.obs.leftOut, last.obs.rho.length)}</div>}
      {last.obs?.flag && <div data-rows-by-flag="">{flagText(last.obs.flag)}</div>}
      {!imported && outside > 0 && <div role="alert" className="cp-warn">{tr("{k} of {n} resistivity cells the data see lie below 1/{f} or above {f}× the apparent range ({a}–{b} ohm·m; model {lo}–{hi}): artefacts, not resolved bodies.", { k: outside.toLocaleString(), n: rangeCheck.n.toLocaleString(), f: rangeCheck.factor, a: sig3(rangeCheck.dataMin), b: sig3(rangeCheck.dataMax), lo: sig3(rangeCheck.lo), hi: sig3(rangeCheck.hi) })}</div>}{/* #2072 */}
      {/* TASKS.csv #581 — chargeability judged on its own, in its own colour (a good DC fit used to paint a failed IP fit as fine) */}
      {result.ip && !imported && (() => { const iv = ipFitOf(result); return <div role="status" style={{ color: iv.level === "ok" || iv.level === "not-needed" ? undefined : "var(--color-danger-fg)" }}>{ipPhase ? tr("IP phase: {verdict}", { verdict: iv.shown }) : tr("Chargeability: {verdict}", { verdict: iv.shown })}</div>; })()}
      {reach && <div>{tr("Dashed line = DOI index {doiT} (Oldenburg & Li): below it the resistivity follows the reference, not the data. Median reach {median} m by DOI, {median2} m by support ({cutoff}).{v}", { doiT, median: reach.doi.median.toFixed(0), median2: reach.sup.median.toFixed(0), cutoff, v: doiFits ? tr(" The two reference runs fit {v} the target{v2}.", { v: doiFits.map((v) => `${v.toFixed(2)}×`).join(" and "), v2: doiFits.some((v) => v < 0.5) ? tr(" — unequal fits inflate the index, so read the line as approximate") : "" }) : "" })}</div>}
      {doiFailed && <div role="alert" style={{ color: "var(--color-danger-fg)" }}>{tr("No depth-of-investigation check: a reference run missed the target fit ({v}), so the index would measure that failure, not the data's reach.", { v: doiFits.map((v) => `${v.toFixed(2)}×`).join(" and ") })}</div>}
      <div>
        {tr("{v} · {v2} m × {v3} m, vertical exaggeration {v4}× ·", { v: field === "resistivity" ? tr("colours over {v}–{v2} ohm·m (log: red conductive → blue resistive; the 2nd–98th percentile of the cells the data see, the model runs {a}–{b})", { v: sig3(ramp.lo), v2: sig3(ramp.hi), a: sig3(arrMin(vals)), b: sig3(arrMax(vals)) }) : (ipPhase ? tr("colours over 0–{v} mrad (98th percentile; the model runs to {b})", { v: sig3(ramp.hi), b: sig3(arrMax(vals)) }) : tr("colours over 0–{v} mV/V (the 98th percentile of the cells the data see; the model runs to {b})", { v: sig3(ramp.hi), b: sig3(arrMax(vals)) })), v2: (s1 - s0).toFixed(0), v3: (z1 - z0).toFixed(0), v4: (sz / sx).toFixed(1) })}{" "}<svg width="14" height="9" style={{ verticalAlign: "middle" }} aria-hidden="true"><rect width="14" height="9" fill={`url(#${hatchId})`} stroke={HATCH.line} strokeWidth="0.5" /></svg>{" "}{tr("hatched = barely seen by the data. {v}", { v: imported ? tr("Imported from the contractor's files (kept in the project).") : last.restored ? tr("Inverted {v} (kept in the project).", { v: shownDay(last.restored) }) : tr("Added to Block models (3D, along the line).") })}
      </div>
      </div>
    </div></div>
    <div className="cp-bar">
        <button className="gs-btn" onClick={async () => { const img = await sectionImage(last, field, cutoff); addLayoutImage({ label: `DC/IP ${last.name} — ${field}`, src: img.dataUrl, naturalW: img.width, naturalH: img.height }); goToModule("layout"); setNote(tr("Section added to the Layout page.")); }}>{tr("Add to Layout")}</button>
        {[["observed", tr("Add observed voxel")], ["extrapolated", tr("Add extrapolated voxel (to {v} m)", { v: (z1 - z0).toFixed(0) })]].map(([k, label]) => (
          <button className="gs-btn" key={k} onClick={() => {
            const ms = lineVoxelModels(result, last.geom, { name: last.name, thick: last.thick || c.ds[0] || 10, cut: cutoff, params: { tool: "2D DC resistivity / IP inversion (SimPEG)", line: last.name, ...(last.obs?.flag ? { rowsByFlag: flagRecord(last.obs.flag) } : {}), versions: result.versions, inverted: last.restored || "this session" }, kinds: [k], dataRho: used }); // dataRho: #2072
            const { add, there } = placeBlockModels(voxelModels, ms); // #5449 — the run added these itself: show them, no second pair
            add.forEach((m) => addVoxelModel(m));
            there.forEach((m) => updateVoxelModel(m.id, { visible: true }));
            setNote(add.length ? tr("Added {v} to Block models.", { v: add.map((m) => `"${m.name}"`).join(" and ") }) : tr("Already in Block models."));
          }}
            title={k === "observed" ? tr("Only cells within the depth of investigation") : tr("Every cell; below the depth of investigation, the inversion's extrapolation, not data")}>{label}</button>
        ))}
        <i />
        <button className="gs-btn" onClick={() => exportCsv(last, epsg, cutoff)} title={tr("Section cells: distance, x / y (project CRS), elevation, size, values, support")}><Download size={14} />{" "}{tr("CSV")}</button>
        <button className="gs-btn" onClick={async () => { const img = await sectionImage(last, field, cutoff); saveFile({ suggestedName: `dcip_${safeFileName(last.name, "line")}_${field}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: img.dataUrl.split(",")[1], encoding: "base64" }); }}><Download size={14} />{" "}{tr("PNG")}</button>
    </div>
    {note && <div role="status">{note}</div>}
  </>);
}

// TASKS.csv #5598 — the file's own numbering, as the list of the worst readings has it
const readingNumbers = (at) => at.map((i) => `#${i + 1}`).join(", ");
const leftOutText = (at, total) => tr("Left out, {n} of {total}: {list}.", { n: at.length, total, list: readingNumbers(at) });

// TASKS.csv #683 — how well the model reproduces each reading: observed, predicted and the normalised residual
// (obs - pred) / std as pseudosections, for resistivity and (when inverted) chargeability, plus the readings beyond 3 sigma.
// A residual that is structured (a whole stretch or depth level one colour) means the model or the survey geometry is
// wrong, not the noise; on the file-order Woodjam runs (#652) it would have shown the ordering bug at once.
function DataFit({ obs, result, field, onRunWithout }) {
  const hasIp = !!(result.ip?.predicted && obs.ip);
  const k = hasIp && field !== "resistivity" ? "ip" : "dc";
  const rows = useMemo(() => (k === "dc"
    ? dataFitRows(obs.readings, obs.rho, result.predicted, result.standardDeviation, obs.leftOut)
    : dataFitRows(obs.readings, obs.ip, result.ip.predicted, result.ip.standardDeviation, obs.leftOut)), [k, obs, result]);
  if (!Array.isArray(result.predicted) || rows.length !== result.predicted.length) {
    return <div className="tl-card">{tr("No data fit kept. Run the inversion again.")}</div>;
  }
  const worst = worstReadings(rows, 3);
  // TASKS.csv #5598 — a few bad readings keep the fit out of reach: offered when it missed the target, never done by itself
  const gone = obs.leftOut || [], suspects = k === "dc" && onRunWithout && fitVerdict(result).level === "under" ? suspectReadings(rows).map((x) => x.i) : [];
  const vals = rows.flatMap((x) => [x.obs, x.pred]).filter(Number.isFinite);
  const lo = arrMin(vals), hi = arrMax(vals);
  const valModel = { stops: k === "dc" ? conductiveHotStops(lo, hi) : spectrumStops(Math.min(0, lo), hi), colorMode: "continuous" };
  const resModel = { stops: divergingStops(3), colorMode: "continuous" };
  const W = 300, H = 80;
  const smin = arrMin(rows.map((x) => x.s)), smax = arrMax(rows.map((x) => x.s)), dmax = arrMax(rows.map((x) => x.depth)) || 1;
  const X = (s) => 6 + ((s - smin) / (smax - smin || 1)) * (W - 12), Y = (d) => 6 + (d / dmax) * (H - 12);
  const unit = k === "dc" ? "ohm·m" : result.ipKind === "phase" ? "mrad" : "mV/V"; // #4059
  const fmt = (v) => (Number.isFinite(v) ? Number(v.toPrecision(3)).toString() : "—");
  const plot = (label, colorOf, title = label) => (
    <div title={title}>
      <div style={{ fontWeight: 600, color: "var(--color-text)" }}>{label}</div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {rows.map((x) => { const c = colorOf(x); return c ? <circle key={x.i} cx={X(x.s)} cy={Y(x.depth)} r={2.4} fill={c} /> : null; })}
      </svg>
    </div>
  );
  const inside = rows.filter((x) => x.r != null && Math.abs(x.r) <= 1).length, withR = rows.filter((x) => x.r != null).length;
  return (
    <div className="tl-card"><div className="cp-plots">
      {plot(tr("Observed ({v}–{v2} {unit})", { v: fmt(lo), v2: fmt(hi), unit }), (x) => (Number.isFinite(x.obs) ? colorForVoxelValue(valModel, x.obs) : null))}
      {plot(tr("Predicted by the model (same colours)"), (x) => (Number.isFinite(x.pred) ? colorForVoxelValue(valModel, x.pred) : null))}
      {plot(tr("Residual: (observed − predicted) / error"), (x) => (x.r != null ? colorForVoxelValue(resModel, Math.max(-3, Math.min(3, x.r))) : null))}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div>{tr("Blue (−3): the model predicts more than measured; red (+3): less. {inside} of {withR} within one error ({v}%; about 68% expected). One-colour patches: a geometry or model problem.", { inside, withR, v: withR ? Math.round((100 * inside) / withR) : 0 })}</div>
      {worst.length > 0 ? (
        <div>
          {tr("{worst} {v} beyond 3 errors. Worst: {v2}.", { worst: worst.length, v: tr(worst.length > 1 ? "readings" : "reading"), v2: worst.slice(0, 5).map((x) => `#${x.i + 1} (A ${x.reading[0]}, M ${x.reading[2]}: ${fmt(x.obs)} vs ${fmt(x.pred)} ${unit}, ${x.r > 0 ? "+" : ""}${x.r.toFixed(1)})`).join("; ") })}</div>
      ) : <div>{tr("No reading is more than 3 errors from the model.")}</div>}
      {suspects.length > 0 && <div data-suspects="">{tr("Far from the model: {list}. Some may be good.", { list: readingNumbers(suspects) })}
        <button type="button" className="gs-btn gs-btn--block" style={{ marginTop: 4 }} onClick={() => onRunWithout([...gone, ...suspects].sort((a, b) => a - b))}>{suspects.length === 1 ? tr("Leave out {n} reading and invert again", { n: 1 }) : tr("Leave out {n} readings and invert again", { n: suspects.length })}</button></div>}
      {gone.length > 0 && <div data-left-out="">{leftOutText(gone, rows.length)}
        {onRunWithout && <button type="button" className="gs-btn gs-btn--block" style={{ marginTop: 4 }} onClick={() => onRunWithout([])}>{tr("Put them back and invert again")}</button>}</div>}
      </div>
    </div></div>
  );
}

// TASKS.csv #683 follow-up — the 3D voxels of one inverted line. "observed": the cells within the depth of investigation
// (the support envelope, #641), as before; "extrapolated": every cell to the model depth, shown in full, its colour range
// from the 2nd-98th percentile so the deep cells pinned at the inversion's bounds do not wash the line out (#641).
function lineVoxelModels(result, geom, { name, thick, cut, params, kinds, dataRho = null }) {
  const out = [], shown = observedResult(result); // #5696 — the observed voxel's cells; the extrapolated one keeps the whole model
  const seen = cut > 0 ? supportEnvelope(shown.cells.s, shown.cells.z, shown.cells.support).map((v) => v >= cut) : null;
  // TASKS.csv #2072 — the observed voxel's colour range from the cells the data see THEMSELVES (own support >= the cutoff), not the cells
  // the column envelope keeps below them: Woodjam 3050E's range ran 0.017-1,385 ohm·m from cells at support 0.002-0.003
  const own = cut > 0 && shown.cells.support ? shown.cells.support.map((v) => v >= cut) : null;
  const rangeCheck = outsideDataRange(shown.cells.resistivity, dataRho, seen);
  const props = [["resistivity", "dc", "Resistivity (ohm·m)", `DC line ${name}`]];
  if (result.cells.chargeability) props.push(["chargeability", "ip", result.ipKind === "phase" ? "IP phase (mrad)" : "Chargeability (mV/V)", `IP line ${name}`]);
  for (const [field, method, property, lineLabel] of props) {
    for (const kind of kinds) {
      const cells = sectionCells(kind === "observed" ? shown : result, geom, field, thick);
      const all = cells.map((x) => x.value);
      let vals = kind === "observed" && seen ? cells.filter((_, i) => (own || seen)[i]).map((x) => x.value) : all; // own: #2072
      if (!vals.length && kind === "observed" && seen) vals = cells.filter((_, i) => seen[i]).map((x) => x.value);
      if (!vals.length) vals = all;
      let lo = arrMin(vals), hi = arrMax(vals);
      // #2073 — the observed resistivity voxel on the same 2nd-98th percentile as the section and the extrapolated voxel (its min / max set the
      // colours and the legend; the range filter keeps every cell, VoxelRangeRow)
      if (kind === "extrapolated" || method === "dc") { lo = percentile(vals, 0.02); hi = percentile(vals, 0.98); }
      const stops = method === "dc" ? conductiveHotStops(lo, hi) : spectrumStops(0, kind === "observed" ? percentile(vals, 0.98) : hi); // p98: a few spikes do not wash the line out
      const ipFit = method === "ip" && result.ip ? { ip: ipFitRecord(result) /* #5978 */ } : {};
      out.push({
        source: "simpeg", colorMode: "continuous", method, property, cells, min: lo, max: method === "dc" || hi > 0 ? hi : 1 /* #5986: zero everywhere, on the 0 to 1 its stops have */, stops,
        // TASKS.csv #1093 — the cells are axis-aligned boxes around rotated section cells: the line's direction and the
        // width across it let the exports recover each cell's true size (blockModelExport.sectionTrueSize)
        section: { line: name, azimuthDeg: +Number(geom.azimuth).toFixed(3), u: [geom.u[0], geom.u[1]], widthM: thick },
        supportCutoff: kind === "observed" ? cut : 0,
        ...(kind === "extrapolated" ? { opacity: 0.6 } : {}), // see-through: less reliable, and the observed voxel stays readable inside it
        name: kind === "observed" ? `${property} — ${lineLabel}` : `${property} — ${lineLabel}, extrapolated to the model depth`,
        params: { ...params, voxel: kind === "observed" ? `cells within the depth of investigation (support cutoff ${cut}), between the end electrodes` : "every cell of the model: below the depth of investigation the values are the inversion's extrapolation, not data", ...(kind === "observed" ? supportRecord(result, "area") : {}), ...(kind === "observed" && own ? { colourRange: "from the cells whose own support passes the cut-off" } : {}), ...(method === "dc" && rangeCheck && (rangeCheck.below || rangeCheck.above) ? { outsideDataRange: `${rangeCheck.below + rangeCheck.above} of ${rangeCheck.n} cells within the depth of investigation are below 1/${rangeCheck.factor} or above ${rangeCheck.factor}x the apparent-resistivity range ${+rangeCheck.dataMin.toPrecision(3)}-${+rangeCheck.dataMax.toPrecision(3)} ohm·m (model ${+rangeCheck.lo.toPrecision(3)}-${+rangeCheck.hi.toPrecision(3)}): smoothing or noise artefacts, not resolved bodies` } : {}), /* #2072 */ ...(params.fit ? { fit: { ...params.fit, ...ipFit } } : {}) },
      });
    }
  }
  return out;
}

async function sectionImage(last, field, cutoff) {
  try { await document.fonts?.load("15px 'Exo 2'"); } catch { /* the fallback font is fine */ }
  return renderDcipSectionPng({ result: last.result, name: last.name, field, cutoff, azimuth: last.geom?.azimuth, outline: readingsOutline(last.result, last.obs) }); // azimuth: #1096, outline: #5697
}

function exportCsv(last, epsg, cutoff) {
  const r = last.result;
  const stamp = stampLines({ tool: "2D DC resistivity / IP inversion (SimPEG) — section cells", version: APP_VERSION, epsg, params: [
    `Line: ${last.name}; azimuth ${last.geom.azimuth.toFixed(2)} deg (grid); distance 0 at the line start`,
    `Fit: resistivity misfit ${(r.phi_d / r.target).toFixed(2)}x the target${r.ip ? `, ${r.ipKind === "phase" ? "IP phase" : "chargeability"} ${(r.ip.phi_d / ipTarget(r)).toFixed(2)}x` : ""}`,
    ...(ipNoSignal(r.ip) ? [ipNoSignal(r.ip).text] : []), // #5986
    ...(r.electrodes.length ? ["Cells between the first and last electrode used; the mesh beyond them is left off"] : []), // #5696
    ...(last.obs?.leftOut?.length ? [`Left out by the user: ${last.obs.leftOut.length} of ${last.obs.readings.length} readings (${readingNumbers(last.obs.leftOut)})`] : []), // #5598
    ...(last.obs?.flag ? [`${last.obs.flag.each ? "Rows" : "Repeats"}: ${flagRecord(last.obs.flag)}`] : []), // #5960
    `support = ${supportRecord(r, "area").supportMeasure || "sensitivity over that of the best-seen cell"}; low-support cells are poorly constrained`,
    `envelope_support = the largest support at or below the cell in its column; shown = envelope_support >= the cutoff (${cutoff}): cells below the deepest well-seen cell of their column are hidden`,
    ...(r.cells.doi ? [`doi_index = Oldenburg & Li (1999) depth-of-investigation index from resistivity inversions with reference models ${(r.doiMethod?.referenceFactors || [0.1, 10]).join(" and ")}x the median: ≈ 0 = data-controlled, ≈ 1 = reference-controlled (threshold ${r.doiMethod?.threshold ?? 0.2}); single-cell values depend on how closely the two runs fit (${(r.doiMethod?.misfitOfEachRun || []).map((v) => `${v}x`).join(" / ")}) - read the depth per column, not one cell`] : []), // #772
  ] });
  saveFile({ suggestedName: `dcip_${safeFileName(last.name, "line")}_section.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(sectionTableRows(r, last.geom, cutoff, r.ipKind)), stamp) });
}
