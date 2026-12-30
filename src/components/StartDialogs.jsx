// TASKS.csv #3888 (platform redesign P5, design.md section 4, screens 1 and 2) — "New project": two steps, loaded only when they show. TASKS.csv #5706:
// every choice is a square button; samples and a saved project are on the start screen behind it.
//  1. The ground: drop a terrain (a GeoTIFF DEM, read by the terrain importer's own parser, lib/raster.js parseDEMFiles, as Maps > Terrain reads
//     it), or "Fetch terrain" (the Copernicus GLO-30 download, offered in step 2 once the collars say where the project is,
//     on a click), or "Skip terrain". A table dropped here is handed on to step 2.
//  2. Data: ONE drop area for every file; each drop goes to the same entry a drop on the 3D view uses ("import-dropped-files", the
//     view's import pipeline), so the column matching and the coordinate-system questions open over this dialog (they sit above it). A checklist
//     of buttons (lib/startChecklist.js) fills itself in from what the project holds; each opens the same file picker.
// "No drilling" keeps only 'Other' and opens the project on Maps. "Don't show at start" is a personal
// setting (lib/startFlow.js). Offline, or the download declined, the project keeps the collar heights and says so. Nothing is fetched without a click.
import React, { useEffect, useRef, useState } from "react";
import { requestProjectCrs } from "../lib/projectCrsRequest.js"; // TASKS.csv #4156
import { useStore, useSetTaskProgress } from "../lib/store.jsx"; // useSetTaskProgress: #3976
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the download lands only in the project it started in
import { requestModuleAction } from "../lib/menuRequests.js";
import { startOptedOut, setStartOptOut, shouldCloseStart } from "../lib/startFlow.js"; // shouldCloseStart: #3930
import { groundSplit, terrainSummary, crsWords, crsPick, groundWhere, groundStrip, startChecklist, startDestination, qcLine, parseEpsgInput, startDropSplit, textTables } from "../lib/startChecklist.js"; // qcLine, parseEpsgInput, whatIsThis: #3918
import { crsName } from "../lib/reproject.js";
import { projectEpsgChooser } from "../lib/adoptCrs.js";
import { projectTargetEpsg, onLocalGrid } from "../lib/projectTarget.js"; // TASKS.csv #4160 — the placeholder CRS is not the project's
import { fetchAreaBox } from "../lib/dataExtent.js";
import { tieOf } from "../lib/localGridTie.js";
import { untiedTerrainNote } from "../lib/gridImport.js"; // TASKS.csv #5901
import { panel } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js";
import { isCancelledError } from "../lib/desktop.js"; // TASKS.csv #5866
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell
import DialogHelpCard from "./DialogHelpCard.jsx"; // TASKS.csv #4070 — the dialog's ? card
import { openHelp } from "../lib/help.js"; // TASKS.csv #3887 — the First steps guide
import { Rotate3d, ListChecks, Scissors, Upload, SkipForward, Tally3, Ban, Spline, Layers, FlaskConical, DraftingCompass, Ellipsis, Check, TriangleAlert } from "lucide-react"; // TASKS.csv #3939 — the card's three lines; #5706: the buttons
import { TerrainIcon } from "./ribbonIcons.jsx"; // TASKS.csv #5887 (Matt: "use the same symbol as the terrain tool")
import { RIBBON_TONES } from "./Ribbon.jsx";
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { askElevationUnit, askMergeHeights, terrainHeightNote } from "../lib/headerUnits.js"; // TASKS.csv #5400

const Z = 55; // under every other dialog (60; the import's column matching 62): they open over this one
const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const cardLine = { display: "flex", gap: 8, alignItems: "flex-start" }, cardIcon = { flex: "0 0 auto", marginTop: 1, color: "var(--color-tier-basic)" }; // TASKS.csv #3939
const link = { background: "none", border: "none", padding: 0, color: "var(--color-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline" };

// TASKS.csv #5706 — a square choice button; `pressed` only for the two that are a setting
function Tile({ icon: Icon, label, detail, tone, pressed, ...props }) {
  return (
    <button type="button" className="gs-btn gs-tile" aria-pressed={pressed} {...props}>
      <Icon size={20} strokeWidth={1.7} aria-hidden="true" color={tone || undefined} />
      <span>{label}</span>
      {detail && <span style={small}>{detail}</span>}
    </button>
  );
}
const ROW_ICON = { collars: Tally3, survey: Spline, litho: Layers, assays: FlaskConical, structure: DraftingCompass, other: Ellipsis };

function DropArea({ onFiles, multiple, accept, label, busy, inputRef }) {
  const own = useRef(null), input = inputRef || own; // inputRef: step 2's buttons open this picker (#5706)
  const [over, setOver] = useState(false);
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  return (
    <div data-start-drop="" onDragOver={(e) => { stop(e); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { stop(e); setOver(false); const f = Array.from(e.dataTransfer?.files || []); if (f.length) onFiles(f); }}
      style={{ border: `1.5px dashed ${over ? "var(--color-primary)" : "var(--color-tier-basic)"}`, borderRadius: 14, padding: "18px 16px", textAlign: "center", background: over ? "var(--color-selected-bg)" : "linear-gradient(160deg, var(--color-bg) 0%, var(--color-tier-basic-bg) 75%)", boxShadow: "var(--shadow-lift)" }}>{/* #3956: style A */}
      <Upload size={24} strokeWidth={1.7} aria-hidden="true" style={{ color: "var(--color-tier-basic)" }} />
      <div style={{ margin: "4px 0 8px", fontWeight: 600, color: "var(--color-tier-basic)" }}>{label}</div>
      <button type="button" data-autofocus="" className="gs-btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? tr("Reading…") : tr("Browse…")}</button>{/* #5706: the window opens here, not on the ? (Enter opened Help) */}
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; if (f.length) onFiles(f); }} />
    </div>
  );
}

// TASKS.csv #6080 — the checklist tile's layer: one file picked there opens as that ("Other" is any file)
const TILE_AS = { collars: "collars", survey: "survey", litho: "litho", assays: "assays", structure: "structure" };

export default function StartDialogs({ reason = "launch", onClose, goTo }) {
  const store = useStore();
  const { project, terrain, addTerrain, setEpsg, projectIsEmpty, collars, startProjectJob } = store; // startProjectJob: TASKS.csv #3953
  const [step, setStep] = useState(1);
  const [noDrill, setNoDrill] = useState(false);
  const [ground, setGround] = useState(null); // "file" | "make" | "skip"
  const [note, setNote] = useState(null); // { text, warn }
  const [busy, setBusy] = useState(false);
  const [carried, setCarried] = useState([]); // tables dropped on the ground step: imported when step 2 opens
  const [optOut, setOptOut] = useState(() => startOptedOut());
  const [stripDone, setStripDone] = useState(null); // the "fetch terrain" strip's answer, said in one line
  // TASKS.csv #4160 — null while the project's CRS is not chosen (project.epsg is then the placeholder, EPSG:3156): the place picker took the
  // typed code as a source and reprojected the terrain into the placeholder (the project stayed 'CRS not set'), offered 'The project's: NAD83(CSRS)
  // / UTM zone 9N', and 'make one for me' fetched the ground for the collars as if they were in BC UTM 9N
  const epsg = projectTargetEpsg(project);
  // TASKS.csv #3918 — the follow-ups: the place picker for a terrain with no coordinate system, the files GeoStrix can't place ("What is
  // this?"), the UTM-zone question after "make one for me" (Maps > Terrain's own check, lib/srtmFetch.js), and screen 3's next-steps card
  const [picker, setPicker] = useState(null); // { files, typed, error } while a terrain with no CRS waits for one
  const [unplaced, setUnplaced] = useState([]); // [{ files, text, where, needs }]
  const [zoneAsk, setZoneAsk] = useState(null); // { better, misfit, parsed }
  const [card, setCard] = useState(null); // { qc } once Done: the small next-steps card, not a dialog

  // TASKS.csv #3930 — a sample, a project or a recovery copy loading under this dialog closes it (its backdrop covered the page); the dialog's own
  // imports (a terrain, the files dropped in step 2, the made ground) do not, so they mark it engaged first
  const engaged = useRef(false);
  useEffect(() => { if (shouldCloseStart({ empty: projectIsEmpty, engaged: engaged.current, sampleRequested: !!store.sampleRequest })) onClose?.(); }, [projectIsEmpty, store.sampleRequest]);
  const tilePicker = useRef(null), tileAs = useRef(null); // #6080
  const sendFiles = (files, as) => { engaged.current = true; goTo?.("viewer"); requestModuleAction("import-dropped-files", { files, as }); }; // the 3D view's own entry (#2019)
  const importFiles = async (files, as) => { // #3918 — a file the import can't place is asked about here, the rest go in; #5651 — by file set
    const tables = await textTables(files); // #5999
    const { send, ask } = startDropSplit([...unplaced.filter((u) => u.needs).flatMap((u) => u.files), ...files], tables); // a waiting file joins its companion
    setUnplaced((u) => [...u.filter((x) => !x.needs), ...ask]);
    if (send.length) sendFiles(send, as);
  };
  const next = () => { setStep(2); setNote(null); if (carried.length) { importFiles(carried); setCarried([]); } };
  const finish = async () => { // screen 3: the dialog gives way to a small card with the next steps and the data check's one line
    goTo?.(startDestination({ noDrill, collars: collars?.length || 0 }));
    const checking = !noDrill && !!collars?.length;
    setCard({ qc: null, checking });
    if (checking) await check();
  };
  const checkedCrs = useRef(null); // TASKS.csv #5537 — the CRS the card's count was made in
  const check = async () => {
    checkedCrs.current = project?.epsg;
    setCard({ qc: null, checking: true });
    try {
      const { runDataQCSliced } = await import("../lib/dataQC.js");
      const r = await runDataQCSliced({ project, collars, survey: store.survey || [], layers: store.layers || {}, boundaries: store.boundaries || [], assays: store.assays || [], assayElements: store.assayElements || [], terrain, customLayers: store.customLayers || [] });
      if (r) (await import("../lib/qcLast.js")).rememberQc(store, r.summary); // #5216 — this run is the last QC result, so the Next row does not say "not checked yet" (a lazy file: nothing at startup)
      setCard({ qc: r ? qcLine(r.summary) : null, qcOpen: !!r && (Number(r.summary?.error) || 0) + (Number(r.summary?.warning) || 0) > 0 /* #4178 */, checking: false });
    } catch { setCard({ qc: null, checking: false }); }
  };

  useEffect(() => { if (card && !card.checking && checkedCrs.current != null && checkedCrs.current !== project?.epsg) check(); }, [project?.epsg, card?.checking]); // #5537

  // TASKS.csv #3953 / #3963 — the ground the dialog brings in (a file, its CRS, the download) is a job of the project it started in
  const terrainJob = () => { const label = tr("Terrain"); return startProjectJob ? startProjectJob({ label }) : noJob(label); };
  const setTaskProgress = useSetTaskProgress(); // TASKS.csv #3976 — the ground's download in the status bar
  // step 1: a terrain file (GeoTIFF) through the terrain importer's parser; anything else waits for step 2
  const onGroundFiles = async (files) => {
    engaged.current = true;
    const { terrain: tifs, rest } = groundSplit(files); // #4151 — a .grd / .gxf / .ers too, with its side files
    if (rest.length) setCarried((c) => [...c, ...rest]);
    if (!tifs.length) { setNote({ text: tr(rest.length === 1 ? "That looks like a table or a map, not a terrain: it goes in the next step." : "Those look like tables or maps, not a terrain: they go in the next step.") }); return; }
    setBusy(true); setNote(null);
    const job = terrainJob(); // TASKS.csv #3963 — a plain file import belongs to the project it started in too
    try {
      const { parseDEMFiles } = await import("../lib/raster.js");
      const tie = tieOf(project);
      const parsed = await parseDEMFiles(tifs, tie ? null : epsg, null, { tie, untiedGrid: onLocalGrid(project) && !tie /* #5921 */, askUnit: askElevationUnit /* #5400 */, askMerge: askMergeHeights /* #5515 */, chooseProjectEpsg: onLocalGrid(project) ? null /* #5304 */ : projectEpsgChooser({ isEmpty: projectIsEmpty, setEpsg, fileName: tifs[0].name, live: job.isLive, crsUnset: project?.crsSet === false }) }); // live: #3963; crsUnset: #4160
      if (!parsed) return; // #5400 — the feet / metres question was dismissed
      if (terrain && !await askConfirm(tr("Replace the current terrain (\"{name}\") with \"{name2}\"? Only one terrain surface is supported at a time.", { name: terrain.name, name2: parsed.name }))) { setBusy(false); return; }
      if (!(await landed(job))) return; // TASKS.csv #3963 — into the project it started in; after the awaited question (#3957) (the finally clears the busy state)
      addTerrain({ name: parsed.name, bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null, verticalEpsg: parsed.verticalEpsg });
      setGround("file");
      const sum = terrainSummary(parsed), where = groundWhere(parsed, crsName(parsed.reprojectedTo || parsed.epsgTag || epsg)); // #5921
      setPicker(parsed.epsgTag ? null : { files: tifs, typed: "", error: null });
      setNote({ text: [sum?.text, where, terrainHeightNote(parsed), rest.length ? tr("The other files go in the next step.") : ""].filter(Boolean).join(" "), warn: !tie && !!parsed.tiedNote });
    } catch (e) {
      if (job.gone) return; // #3963 — its project is gone and the banner said so
      setNote({ text: tr("{name}: GeoStrix could not read it as a terrain ({error}). Try another file, or fetch terrain.", { name: tifs[0].name, error: String(e?.message || e) }), warn: true });
    } finally { setBusy(false); job.end(); } // job: #3963
  };

  // #3918 — a terrain with no coordinate system: its numbers are the project's, or in the CRS the user types (re-read through it)
  const pickCrs = async (code) => {
    engaged.current = true;
    if (code == null) { setPicker((p) => ({ ...p, error: tr("Type the EPSG code as a number, for example 32609.") })); return; }
    if (!crsName(code)) { setPicker((p) => ({ ...p, error: tr("GeoStrix doesn't know EPSG:{code}. Check the number on the file's .prj or its notes.", { code }) })); return; }
    const how = crsPick(project, code), tie = onLocalGrid(project) ? tieOf(project) : null; // TASKS.csv #5901
    if (how === "set") setEpsg(code);
    if (how !== "read") { setPicker(null); setNote(how === "keep" ? { text: untiedTerrainNote(code), warn: true } : { text: crsWords(code, crsName(code)) }); return; }
    setBusy(true);
    const job = terrainJob(); // TASKS.csv #3963
    try {
      const { parseDEMFiles } = await import("../lib/raster.js");
      const parsed = await parseDEMFiles(picker.files, tie ? null : epsg, String(code), { tie, askUnit: askElevationUnit, askMerge: askMergeHeights });
      if (!parsed) return; // #5400
      if (!(await landed(job))) return; // TASKS.csv #3963 — into the project it started in (the finally clears the busy state)
      addTerrain({ name: parsed.name, bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null, verticalEpsg: parsed.verticalEpsg });
      setPicker(null);
      setNote({ text: [terrainSummary(parsed)?.text, parsed.tiedNote || tr("Read as {name} (EPSG:{code}) and brought into the project's coordinate system.", { name: crsName(code), code }), terrainHeightNote(parsed)].filter(Boolean).join(" ") });
    } catch (e) { if (!job.gone) setPicker((p) => ({ ...p, error: String(e?.message || e) })); } finally { setBusy(false); job.end(); } // job: #3963
  };

  // step 2's strip: the Copernicus GLO-30 download for the collars' area, on a click; offline or failed: the collar heights, said
  const strip = step === 2 ? groundStrip({ choice: ground, collars: collars?.length || 0, terrain: !!terrain, epsg: tieOf(project) ? null : epsg }) : null;
  const makeGround = async (zoneEpsg = null) => {
    engaged.current = true;
    const useEpsg = zoneEpsg || epsg;
    const offline = () => setStripDone({ text: tr("Offline: using the collar heights. Add a terrain later with Add data."), warn: true });
    if (typeof navigator !== "undefined" && navigator.onLine === false) { offline(); return; }
    setBusy(true);
    const job = terrainJob(); // TASKS.csv #3953
    // TASKS.csv #3976 — the bar in the status bar, with Cancel stopping the reads (#3963's signal)
    const bar = (await import("../lib/fetchProgress.js")).startFetchProgress(setTaskProgress, { label: tr("Terrain"), stages: [["read", 0.85], ["build", 0.15]], onCancel: () => job.abort() });
    bar.step("read", 0, 1, tr("Connecting to {source}…", { source: "Copernicus GLO-30" })); // #3976 — the bar at once (a moving bar until something is counted)
    try {
      const box = fetchAreaBox(collars, store.surfaceSamples || []);
      const { toLonLat } = await import("../lib/reproject.js");
      const ll = await Promise.all([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => toLonLat(x, y, useEpsg)));
      if (ll.some((p) => !p)) throw new Error(tr("the project's coordinate system could not be turned into latitude and longitude"));
      const ext = ll.reduce((b, p) => [Math.min(b[0], p.lon), Math.min(b[1], p.lat), Math.max(b[2], p.lon), Math.max(b[3], p.lat)], [Infinity, Infinity, -Infinity, -Infinity]);
      const { fetchCopernicusTerrain } = await import("../lib/copernicusDem.js");
      const parsed = await fetchCopernicusTerrain({ lonMin: ext[0], latMin: ext[1], lonMax: ext[2], latMax: ext[3], targetEpsg: useEpsg, gridMax: 200, signal: job.signal /* #3963 */, onProgress: (done, total) => bar.step("read", done, total, tr("Reading {source} tiles {done} of {total}", { source: "Copernicus GLO-30", done, total })) /* #3976 */ });
      bar.step("build", 0, 1, tr("Building the terrain")); // #3976
      // #3918 — Maps > Terrain's own check (lib/srtmFetch.js): collars hundreds of metres off the ground are in the wrong UTM zone, or not
      const { collarGroundMisfit, findBetterUtmZone, MISFIT_ZONE_M } = await import("../lib/srtmFetch.js");
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      const misfit = zoneEpsg ? null : collarGroundMisfit(collars, parsed, store.survey); // #5457: a mine is no wrong zone
      if (misfit && misfit.medianDz > MISFIT_ZONE_M) {
        const better = await findBetterUtmZone(collars, useEpsg, misfit);
        if (!(await landed(job))) return; // TASKS.csv #3953 — again, after the last await
        if (better) { setZoneAsk({ better, misfit, parsed }); return; }
      }
      keepGround(parsed, misfit && misfit.medianDz > MISFIT_ZONE_M ? tr(" Check the project CRS and the collar elevations (feet? a local datum?): the collars sit a median {v} m off this terrain.", { v: Math.round(misfit.medianDz) }) : "");
    } catch (e) {
      if (job.gone) return; // #3963 — its project closed mid-download: the banner says it
      if (typeof navigator !== "undefined" && navigator.onLine === false) offline();
      else if (isCancelledError(e)) setStripDone({ text: tr("Terrain fetch cancelled.") }); // TASKS.csv #5866
      else setStripDone({ text: tr("The ground did not download ({error}). Using the collar heights; add a terrain later.", { error: String(e?.message || e) }), warn: true });
    } finally { setBusy(false); bar.end(); job.end(); } // job: TASKS.csv #3953; bar: #3976
  };

  const keepGround = (parsed, extra = "") => {
    addTerrain({ name: parsed.name, bbox: parsed.bbox, gridW: parsed.gridW, gridH: parsed.gridH, elevations: parsed.elevations, noDataMask: parsed.noDataMask || null, source: parsed.source || null });
    setZoneAsk(null);
    setStripDone({ text: [terrainSummary(parsed)?.text, tr("Copernicus GLO-30 shows the ground of 2011–2015: ground mined since reads lower, and older collars can sit above it."), extra.trim()].filter(Boolean).join(" "), warn: !!extra });
  };

  const rows = step === 2 ? startChecklist(store, { noDrill }) : [];
  const picker2 = useRef(null); // step 2's file input, shared by its buttons
  const noteLine = (n) => n && <div role="status" style={{ ...small, marginTop: 8, color: n.warn ? "var(--color-warn-text)" : "var(--color-text)" }}>{n.text}</div>;

  if (card) return ( // #3918 — screen 3: a small card, not a dialog; the project is usable behind it
    <div data-start-card="" role="status" className="ge-card" style={{ ...panel({ width: "min(380px, calc(100vw - 32px))" }), borderRadius: 12, boxShadow: "var(--shadow-pop)", position: "fixed", right: 16, bottom: 40, zIndex: Z, padding: "12px 14px", gap: 6 }}>{/* #3956: the shared card */}
      <div className="ge-card-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, margin: "-12px -14px 2px", padding: "10px 14px 8px" }}>
        <b>{tr("Your project is in.")}</b>
        <button data-btn-own="" type="button" style={link} onClick={onClose}>{tr("Close")}</button>
      </div>
      {card.checking && <div style={small}>{tr("Checking your data…")}</div>}
      {card.qc && <div data-start-qc="">{card.qc}{card.qcOpen && <>{" "}<button data-btn-own="" type="button" style={link} onClick={() => { goTo?.("viewer"); requestModuleAction("open-data-qc"); }}>{tr("Open")}</button></>}</div>}{/* #4178 — Data QC is not on the Basic ribbon */}
      {!noDrill && (collars?.length || 0) > 0 && !(store.assays?.length) && <div data-start-assays-missing="" style={{ ...small, color: "var(--color-warn-text)" }}>{tr("Assays: not in yet.")} <button data-btn-own="" type="button" style={link} onClick={() => { goTo?.("geochem"); onClose?.(); }}>{tr("Geochem")}</button></div>}{/* TASKS.csv #4164 */}
      {project?.crsSet === false && !project?.localGrid && <div data-start-crs-unset="" style={{ ...small, color: "var(--color-warn-text)" }}>{tr("Project CRS: not set.")} <button data-btn-own="" type="button" style={link} onClick={() => requestProjectCrs()}>{tr("Set it")}</button></div>}{/* TASKS.csv #4156 — the card says what is still missing */}
      {/* TASKS.csv #3939 — three icon lines */}
      <div style={cardLine}><Rotate3d size={16} aria-hidden="true" style={cardIcon} /><span>{tr("Look around: drag to turn, wheel to zoom.")}</span></div>
      {!noDrill && <div style={cardLine}><Scissors size={16} aria-hidden="true" style={cardIcon} /><span><button data-btn-own="" type="button" style={link} data-start-section="" onClick={() => { goTo?.("viewer"); onClose?.(); requestModuleAction("section-guide"); }}>{tr("Draw my first section")}</button></span></div>}{/* TASKS.csv #5209 */}
      <div style={cardLine}><ListChecks size={16} aria-hidden="true" style={cardIcon} /><span><button data-btn-own="" type="button" style={link} data-start-tasks="" onClick={() => window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: "tasks" }))}>{tr("Tasks")}</button></span></div>{/* TASKS.csv #5213 — replaces the Model and Sheet lines */}
      <div>{tr("New here? First steps shows the everyday path in six screens.")} <button data-btn-own="" type="button" style={link} data-start-guide="" onClick={() => openHelp("first-steps")}>{tr("First steps")}</button></div>{/* TASKS.csv #3887 */}
    </div>
  );

  // TASKS.csv #4073 — the wizard on the shared step shell (StepDialog, #4071): the step bar, Back, the one gold primary; Escape and the focus trap are
  // the shell's. Its Z (above the app), its drop guard (a file dropped beside the drop area is not imported underneath) and data-start-* stay
  const heading = tr("New project");
  const optOutBox = reason !== "button" && (
    <label style={{ ...small, display: "block", marginTop: 14 }}>
      <input type="checkbox" checked={optOut} onChange={(e) => { setOptOut(e.target.checked); setStartOptOut(e.target.checked); }} /> {tr("Don't show at start")}
    </label>
  );
  const pair = { display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginTop: 12 };
  const flow = [
    { key: "ground", label: tr("Ground"), skipped: ground === "skip" /* #4158 (10): Skip terrain is not a tick */, primary: { label: tr("Next"), onClick: next, attrs: { "data-start-next": "" } }, render: () => (
      <div style={{ flex: 1, minWidth: 0 }}>
          <DropArea busy={busy} accept=".tif,.tiff,.grd,.gxf,.ers,.tfw,.tifw,.tiffw,.wld,.prj,.csv,.txt,.xlsx,.xls,.zip,.gpkg,.shp" onFiles={onGroundFiles}
            label={tr("Drop a terrain file")} />
          {noteLine(note)}
          {picker && (
            <div data-start-crs="" style={{ marginTop: 8, padding: 10, border: "1px solid var(--color-border)", borderRadius: 6 }}>
              <div>{tr("Which coordinate system is this file in?")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
                {epsg && <button type="button" className="gs-btn" disabled={busy} onClick={() => pickCrs(Number(epsg))}>{tr("The project's: {crs}", { crs: crsName(epsg) || `EPSG:${epsg}` })}</button>}
                <label style={small}>{epsg ? tr("Another, by its EPSG code:") : tr("Its EPSG code:")} <input value={picker.typed} onChange={(e) => setPicker((p) => ({ ...p, typed: e.target.value, error: null }))} placeholder="32609" style={{ width: 90 }} /></label>
                <button type="button" className="gs-btn" disabled={busy} onClick={() => pickCrs(parseEpsgInput(picker.typed))}>{tr("Use it")}</button>
              </div>
              {picker.error && <div style={{ ...small, color: "var(--color-warn-text)", marginTop: 4 }}>{picker.error}</div>}
            </div>
          )}
          <div style={pair}>
            <Tile icon={TerrainIcon} tone={RIBBON_TONES.data} label={tr("Fetch terrain")} pressed={ground === "make"} data-start-make="" onClick={() => { setGround("make"); setNote({ text: tr("OK. Fetched in the next step, once the place is known.") }); }} />
            <Tile icon={SkipForward} label={tr("Skip terrain")} data-start-skip="" onClick={() => { setGround("skip"); next(); }} />
          </div>
          <div style={{ ...pair, borderTop: "1px solid var(--color-border-subtle)", paddingTop: 12 }}>
            <Tile icon={Tally3} label={tr("Drilling")} pressed={!noDrill} onClick={() => setNoDrill(false)} />
            <Tile icon={Ban} label={tr("No drilling")} pressed={noDrill} data-start-nodrill="" onClick={() => setNoDrill(true)} />
          </div>
          {optOutBox}
      </div>
    ) },
    { key: "data", label: tr("Data"), primary: { label: tr("Show project"), onClick: finish, attrs: { "data-start-done": "" } }, render: () => (
      <div style={{ flex: 1, minWidth: 0 }}>
          <DropArea busy={false} multiple onFiles={importFiles} inputRef={picker2}
            label={noDrill ? tr("Drop maps, samples, pictures or geophysics") : tr("Drop all your files")} />
          {unplaced.map((u) => (
            <div key={u.files[0].name + u.files[0].size} data-start-unplaced="" style={{ marginTop: 8, padding: 8, border: "1px solid var(--color-warn-border)", borderRadius: 6 }}>
              {u.needs ? <b>{u.text}</b> : <><b>{tr("What is this?")}</b> <span style={small}>{u.text}</span></>}
              {u.where && <div style={small}>{u.where}</div>}
              <div style={{ display: "flex", gap: 12, marginTop: 4 }}>
                <button data-btn-own="" type="button" style={link} onClick={() => { sendFiles(u.files); setUnplaced((x) => x.filter((y) => y !== u)); }}>{tr("Try it anyway")}</button>
                <button data-btn-own="" type="button" style={link} onClick={() => setUnplaced((x) => x.filter((y) => y !== u))}>{tr("Leave it out")}</button>
              </div>
            </div>
          ))}
          <input ref={tilePicker} type="file" hidden multiple data-start-tile-files="" onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ""; if (f.length) importFiles(f, tileAs.current); }} />{/* #6080 */}
          <div data-start-checklist="" className="gs-tile-grid">
            {rows.map((r) => (
              <Tile key={r.key} icon={r.done ? Check : r.bad ? TriangleAlert : ROW_ICON[r.key]} tone={r.done ? "var(--color-success-fg)" : r.bad ? "var(--color-warn-text)" : null}
                label={r.label} detail={r.detail} title={r.what} data-row={r.key} data-done={r.done ? "1" : "0"} onClick={() => { tileAs.current = TILE_AS[r.key]; tilePicker.current?.click(); }} />
            ))}
          </div>
          {rows.some((r) => r.bad) && <button data-btn-own="" type="button" style={{ ...link, marginTop: 6 }} onClick={() => { onClose?.(); goTo?.("viewer"); requestModuleAction("open-data-qc"); }}>{tr("Data QC")}</button>}{/* #5655 */}
          {strip && strip.state !== "ready" && !stripDone && <div style={{ ...small, marginTop: 10 }}>{strip.text}</div>}
          {zoneAsk && (
            <div data-start-zone="" style={{ marginTop: 12, padding: 10, border: "1px solid var(--color-warn-border)", borderRadius: 6 }}>
              <div>{tr("Check the UTM zone: your collars sit a median {v} m off this ground, but within {v2} m of it read as {name}.", { v: Math.round(zoneAsk.misfit.medianDz), name: zoneAsk.better.name, v2: Math.round(zoneAsk.better.medianDz) })}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <button type="button" className="gs-btn gs-btn--primary" /* gs-primary-alt: one question of the wizard, not the step's own button */ disabled={busy} onClick={() => { const code = zoneAsk.better.code; setEpsg(code); setZoneAsk(null); makeGround(code); }}>{tr("Use {name} and download again", { name: zoneAsk.better.name })}</button>
                <button type="button" className="gs-btn" disabled={busy} onClick={() => keepGround(zoneAsk.parsed, tr(" The collars sit a median {v} m off this terrain (in {name} they would sit within {v2} m) — kept as you chose.", { v: Math.round(zoneAsk.misfit.medianDz), name: zoneAsk.better.name, v2: Math.round(zoneAsk.better.medianDz) }))}>{tr("Keep this ground")}</button>
              </div>
            </div>
          )}
          {strip?.state === "ready" && !stripDone && !zoneAsk && (
            <div data-start-ground="" style={{ marginTop: 12, padding: 10, border: "1px solid var(--color-border)", borderRadius: 6 }}>
              <div>{tr("Fetch terrain for this area? GeoStrix downloads it from the Copernicus 30 m elevation model (copernicus-dem-30m.s3.amazonaws.com). Only the corner coordinates of the area are sent.")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <button type="button" className="gs-btn gs-btn--primary" /* gs-primary-alt: another step of the wizard */ disabled={busy} onClick={() => makeGround()}>{busy ? tr("Downloading…") : tr("Download")}</button>
                <button type="button" className="gs-btn" disabled={busy} onClick={() => setStripDone({ text: tr("Using the collar heights. Add a terrain later with Add data.") })}>{tr("Use the collar heights instead (rough)")}</button>
                <button type="button" className="gs-btn" disabled={busy} onClick={() => setStripDone({ text: tr("No ground for now. Add a terrain later with Add data.") })}>{tr("No ground")}</button>
              </div>
            </div>
          )}
          {noteLine(stripDone)}
          {optOutBox}
      </div>
    ) },
  ];
  return <StepDialog title={heading} onClose={onClose} steps={flow} at={step - 1} onAt={(i) => (i === 1 ? next() : setStep(1))} width="min(560px, calc(100vw - 32px))" zIndex={Z} cancelLabel={tr("Close")}
    help={<DialogHelpCard page="your-own-files" lines={[tr("No terrain? GeoStrix can fetch it.")]} />}
    overlayProps={{ "data-start-dialog": step, onDragOver: (e) => { e.preventDefault(); e.stopPropagation(); }, onDrop: (e) => { e.preventDefault(); e.stopPropagation(); } }} />;
}
