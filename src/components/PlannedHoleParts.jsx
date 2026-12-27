// TASKS.csv #1136 — the Targeting tab's planned-hole form, rows and checks, moved out of ViewerModule (loaded when the
// Targeting tab first shows them, not at startup)
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #5860
import React, { useState, useEffect, useMemo, useRef } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, Target, Trash2 } from "./icons.js";
import { activateOnKey, iconAction } from "../lib/a11y.js";
import { t as tr, t as trRaw } from "../lib/i18n.js";
import { groundCounted } from "../lib/unmeasuredText.js"; // TASKS.csv #5863
// what the hole crosses in each model; one that marks its unmeasured ground says, after its own metres, which blocks were counted (#5863)
const inOrder = (hits, text) => hits.map((h, i) => { const g = groundCounted(h); return text(h) + (g ? `. ${g}` : i + 1 < hits.length ? ";" : ""); }).join(" ");
import { currencyOf, withCurrency } from "../lib/currency.js"; // TASKS.csv #3877 - the project currency
import CollarLevelsNote from "./CollarLevelsNote.jsx"; // TASKS.csv #2584 — the lowest collar used where collars stand on benches
import { colors } from "../lib/theme.js";
import { lazyModal } from "../lib/lazyModal.jsx";
import { solveOrientationToTarget, plannedTrace, solveCollarForTarget, isShallowDip, SHALLOW_DIP_DEG, nearestCollarsToTarget } from "../lib/holePlanning.js"; // nearestCollarsToTarget: #2250; // solveCollarForTarget / shallow: TASKS.csv #1835
import { azimuthToGridOffset, loadIgrf, wrap360 } from "../lib/azimuthRef.js"; // TASKS.csv #1729
import { planGeometryKey, drilledTraceIndex, isTargetModel, targetBandIndex, planChecks, withCurrentHoles, COLLAR_ZONE_M, padClearance, minSpacingFrom /* #2976 */, padRadius /* #3824 */ } from "../lib/plannedHoleChecks.js"; // TASKS.csv #1039; COLLAR_ZONE_M: #1454
import { piercePoints as surfacePierces, pierceGroups } from "../lib/piercePoints.js"; // TASKS.csv #1009
import { drilledDefaults } from "../lib/plannedDefaults.js"; // TASKS.csv #2450
import { costByType, fixedCosts, FIXED_KEYS, collarHoleTypes } from "../lib/drillProgram.js"; // TASKS.csv #2581
import { useStore } from "../lib/store.jsx"; // TASKS.csv #2581 — the rates are kept with the project
import { collarGround, collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #2100 — the ground between the collars when there is no terrain; underground: #2251 / #2253
import { coverageNote } from "../lib/drillPlanner/coverageNote.js"; // TASKS.csv #4270
import { collarFillAt, collarFillGround, collarFillSource, distanceText, judgedCollarZ, elevKind, typedElevOf } from "../lib/collarFill.js"; // TASKS.csv #3335; judgedCollarZ: #3818; elevKind: #4311
import { nextHoleId } from "../lib/holeSeries.js"; // TASKS.csv #3347

const PlannedHoleTargeting = lazyModal(() => import("./PlannedHoleTargeting.jsx")); // TASKS.csv #119
// TASKS.csv #3962 (P1) — probable grade along the planned holes: the panel (and its worker) and the band plot load with the pane
const ProbableGradePanel = lazyModal(() => import("./ProbableGradePanel.jsx"));
const DecidingHolePane = lazyModal(() => import("./PlannedHoleDeciding.jsx")); // TASKS.csv #5303 — two interpretations to tell apart, or an ensemble's entropy; rendered only then
const ProbableGradePlot = lazyModal(() => import("./ProbableGradePlot.jsx"));
import CollarPicker from "./CollarPicker.jsx"; // TASKS.csv #2104
import PlannedHolePattern from "./PlannedHolePattern.jsx"; // TASKS.csv #2449 — a line / grid of holes
import MoreFold from "./MoreFold.jsx";
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070 part 3
import { requestStep } from "../lib/stepRequest.js"; // TASKS.csv #4271 — the pane opens on the step that shows what was handed over
import { plannedHolesFromRows, holesToGrid, typed, typedAngles } from "../lib/plannedImport.js"; // TASKS.csv #2651
import { localDate, shownDay } from "../lib/localDate.js"; // TASKS.csv #2702
import { parseTableText } from "../lib/tabular.js"; // TASKS.csv #2651
import { drilledSiteSpacing, holeTraces } from "../lib/evidenceSources.js";
import { drilledCollars } from "../lib/collarStatus.js"; // TASKS.csv #2976 — the minimum spacing starts from the drilling; #3820: the holes' own spacing
import { traceSpacing } from "../lib/traceSpacing.js"; // TASKS.csv #3820
import { dipPrinted } from "../lib/dipText.js"; // TASKS.csv #3878
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { plannedWidthOf, PLANNED_WIDTH_MIN, PLANNED_WIDTH_MAX } from "../lib/plannedHoleWidth.js"; // TASKS.csv #4165
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { predictionState, activeActual, fmt as fmtPred } from "../lib/drillPlanner/predictionInputs.js"; // TASKS.csv #3962 (P1)
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5362
import { MetresNote } from "./MetresOnly.jsx";
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5592
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
// the same one-line wrapper ViewerModule keeps (see its plannedHoleTrace comment): holePlanning.plannedTrace builds every plan's trace
const plannedHoleTrace = (hole) => plannedTrace(hole);


// TASKS.csv #188/follow-up — Targeting module: add-planned-hole form. Originally "Use cursor" just
// read the live status-bar cursor value (store.cursor) at the moment of the click — which is wherever
// the mouse last was over the 3D view BEFORE moving onto this sidebar button, not the point the user
// actually meant to pick. Real user report: "there is a bug on the select from cursor button. it
// should let me click on the view to retrieve the coordinates, instead it just grab the coordinates of
// the exact moment I click on the button." Now a real two-step pick: clicking the button ARMS
// pickHoleMode (in the parent — same shape as sectionMode/measureMode's own click-to-place tools) and
// changes its own label/style to "Click on the view…"; the next click anywhere in the 3D view raycasts
// a real world point (onPickHoleClick, terrain/voxel/drillhole-aware, not just a flat plane) and this
// form picks it up via the `pickedPoint` prop.
// TASKS.csv #239 — mineral-exploration/QGIS-specialist audit finding: "no utility to pick a target
// point and solve azimuth/dip from a chosen collar." Straight-line solve only (matches how a planned
// hole is already designed here — a single azimuth/dip/length, not a multi-segment survey plan): given
// a start point (an existing real collar, or the x/y/z fields above) and a typed target point, computes
// the azimuth/dip a straight hole from the start would need to pass through the target, and the
// straight-line distance (pre-filled into Length so "+ Add hole" produces a hole that actually reaches
// it, not the previous default length falling short or overshooting).
// TASKS.csv #119 — this used to be a local 10-line implementation here. It is now a thin adapter over
// holePlanning.js's solveOrientationToTarget, which is the same math (verified bit-identical over
// 200,000 random collar/target pairs: max azimuth/dip difference 0.000e+0 deg, max length difference
// 9.095e-13 m) but lives in a pure, Node-unit-tested module that the per-hole targeting panel
// (components/PlannedHoleTargeting.jsx) also uses. Two copies of the same trigonometry in one app is
// exactly how the two halves of a feature drift apart.
//
// The one behavioural difference is deliberate: solveOrientationToTarget returns null when the target
// IS the collar (no direction is defined) where the old local version silently returned az 0 / dip 0 /
// distance 0. Callers here already gate on targetReady/fromReady, and the `|| { ... }` fallback below
// preserves the old shape for that degenerate case so no call site has to change.
function solveAzDipToTarget(from, to) {
  const s = solveOrientationToTarget(from, to) || { azimuth: 0, dip: 0, length: 0 };
  return { azimuth: s.azimuth, dip: s.dip, distance: s.length };
}
// TASKS.csv #1456 (review #1352) — presetTarget ({ x, y, z, at }): a target handed over from Targeting (an undrilled zone's centre);
// the target typed or handed over is saved on the new hole (its Target panel opened empty and had to be typed again), and the
// solve runs PAST_TARGET_M beyond it like that panel's default (the first solve ended the hole on the target, 14 m into the zone)
const PAST_TARGET_M = 30;
// TASKS.csv #1838 (review #1646, Kodiak) — a pick fills the form ONCE: the "already applied" marker lived in a ref, reset when the pane
// remounted, so the last picked collar came back into the form each time Planned holes reopened (after it had been used for a hole)
const appliedPicks = new WeakSet();
// TASKS.csv #2257 — a handed-over target is used once, too: reopening the pane refilled Target E / N / Elev with a zone already planned
const appliedPresets = new WeakSet();
export function PlannedHoleAddForm({ onAdd, pickMode, onStartPick, pickedPoint, collars, noTerrain, presetTarget = null, epsg = null, groundAt = null, survey = null, surfaces = [], resultBody = null /* #4070: the holes, the last step */, onClose }) {
  // TASKS.csv #2450 — the starting azimuth, dip and length from the drilled holes (median), else az 0 / dip -60 / 100 m as before
  const seed = useMemo(() => drilledDefaults(collars, survey || []), [collars, survey]);
  const blocked = metresBlock(); // TASKS.csv #5362: a typed hole still goes in; nothing is solved for it
  const [draft, setDraft] = useState(() => ({ name: "", x: "", y: "", z: "", azimuth: seed?.azimuth ?? 0, dip: seed?.dip ?? -60, length: seed?.length ?? 100 }));
  // TASKS.csv #3347 — the next id of the project's own series, offered for a blank name (the drilled ids and the planned names so far)
  const { plannedHoles: plannedSoFar, voxelModels: storeModels, desurveyMethod: storeDesurvey, interpretations: interps, assayElements } = useStore();
  const decidable = (interps?.list?.length || 0) >= 2 || (storeModels || []).some((m) => m.source === "gempy-ensemble" && /^Entropy/.test(m.name || "")); // #5303
  // TASKS.csv #4285 - the first Add hole opened the checks, which measure the holes' spacing (up to a second on a sparse project): measured here, while the form is idle, and kept
  useEffect(() => { if (!collars?.length) return undefined; const id = setTimeout(() => { try { traceSpacing(holeTraces(drilledCollars(collars).collars, survey, storeDesurvey)); } catch { /* the checks say it */ } }, 400); return () => clearTimeout(id); }, [collars, survey, storeDesurvey]);
  const nameOffer = useMemo(() => nextHoleId([...(collars || []).map((c) => c.hole_id), ...(plannedSoFar || []).map((h) => h.name)]), [collars, plannedSoFar]);
  // TASKS.csv #1835 (review #1646, Kodiak) — where the collar's Elev came from, kept on the hole and written to the rig sheet
  // (z_source): a picked Elev is whatever the click hit (the top of an IP cell, there), and it reached the CSV / GPX unmarked
  const [zSource, setZSource] = useState("typed");
  // TASKS.csv #2100 (review #2013, Woodjam) — no terrain: the ground interpolated between the nearest collars (as Undrilled zones, the pit
  // and the dump already use, #1557 / #1616), before a flat plane: Woodjam's pick read 967 m where the collars around stand at 1,001-1,019 m
  const collarZ = useMemo(() => (!groundAt && collars?.length ? collarGround(collars, survey || undefined) : null), [groundAt, collars, survey]); // survey: #3582
  const ground = groundAt || collarZ;
  // TASKS.csv #3335 — the collar ground judged by the site spacing: rounded to the metre past one spacing, nothing past three (a terrain as before)
  const siteSpacing = useMemo(() => (collarZ ? drilledSiteSpacing(collars) : null), [collarZ, collars]);
  const groundFill = useMemo(() => (collarZ && !groundAt ? collarFillGround(collarZ, siteSpacing) : ground), [collarZ, groundAt, siteSpacing, ground]);
  const fillAt = (x, y) => (collarZ && !groundAt ? collarFillAt(collarZ, siteSpacing, x, y) : null);
  const farText = (f) => tr("No Elev offered: the nearest collar is {d} away, over {lim}. Type the Elev, or load a terrain.", { d: distanceText(f.nearestM), lim: distanceText(f.farLimM) }); // #4265: a fixed limit (collarFill.js), not 3 site spacings
  // TASKS.csv #2251 / #2253 (review #2174, WA gold) — on a project drilled from underground the surface through the collars is a level between
  // drill positions, not the ground, and an uphole is a normal design: said so, in place of the surface-drilling wording
  const underground = useMemo(() => !groundAt && (collars?.length || 0) > 1 && collarsLookUnderground(collars, survey || []).underground, [groundAt, collars, survey]);
  const [collarNote, setCollarNote] = useState(null);
  // TASKS.csv #1729 (review #1645, Copley) — which north the typed azimuth is from. Stored holes stay grid (every check and the rig
  // sheet read grid); a true or magnetic entry is converted at the collar and kept beside it. Copley designs in true north: typed as
  // grid, its hole turned 1.45 deg and the as-drilled comparison counted the convergence as drift.
  const [azRef, setAzRef] = useState("grid");
  const [igrfReady, setIgrfReady] = useState(false);
  useEffect(() => { if (azRef === "magnetic") loadIgrf().then(() => setIgrfReady(true)).catch(() => {}); }, [azRef]);
  const today = localDate(); // TASKS.csv #2702 — the local calendar day (the UTC date is tomorrow from 16:00 in BC), for the magnetic declination and the entered-azimuth record
  const azOffset = useMemo(() => { if (azRef === "grid") return { offset: 0 }; if (azRef === "magnetic" && !igrfReady) return null; try { return azimuthToGridOffset(azRef, Number(draft.x), Number(draft.y), epsg, today); } catch { return null; } }, [azRef, igrfReady, draft.x, draft.y, epsg, today]);
  const [fromCollarId, setFromCollarId] = useState("");
  const [target, setTarget] = useState({ x: "", y: "", z: "" });
  // TASKS.csv #5436 — a hole typed and not yet added
  useProjectDraft(draft.name || draft.x !== "" || draft.y !== "" || draft.z !== "" ? tr("Planned hole") : null, () => { setDraft((p) => ({ ...p, name: "", x: "", y: "", z: "" })); setTarget({ x: "", y: "", z: "" }); setFromCollarId(""); });
  const lastPreset = useRef(null);
  const [aimOpen, setAimOpen] = useState(false); // TASKS.csv #4070 part 3 — the aim-at-a-target fold, open when a target arrives
  const lastSolved = useRef(null); // TASKS.csv #4287 (6) — the E / N the last Solve collar wrote
  const [handNote, setHandNote] = useState(null); // TASKS.csv #4271 — what arrived from the Evidence overlay / Undrilled zones, said where it lands
  const [upward, setUpward] = useState(false);
  // TASKS.csv #2651 — planned holes from a CSV: the rig sheet's columns (name, E, N, Elev, azimuth, dip, length), GeoStrix's own export included
  const importRef = useRef(null);
  const [importMsg, setImportMsg] = useState(null);
  const ang = typedAngles(draft.azimuth, draft.dip); // #4909
  const importCsv = async (file) => {
    if (!file) return;
    try {
      const { rows, headers } = parseTableText(await file.text());
      // #2963 — a blank elevation takes the ground the form offers (the terrain, else the trusted collars' ground: #2962); not from underground collars
      const groundForZ = ground && !underground ? groundFill : null; // #3335 — the collar ground as judged (NaN too far: the row is skipped)
      let r = plannedHolesFromRows(rows, headers, { groundAt: groundForZ });
      // TASKS.csv #2963 — no azimuth or dip column (a vertical program is a list of E, N and depth): the form's Az / Dip for every row, asked
      // first, never assumed. The form's azimuth is taken as typed: converted below, at each hole's collar, like the file's would be (#4903)
      if (r.noOrientation && r.missing.join(",") === "azimuth,dip") {
        const d = ang.dip, az = Number.isFinite(ang.azimuth) ? wrap360(ang.azimuth) : NaN; // blank boxes are not 0: #4909
        if (Number.isFinite(az) && Number.isFinite(d) && await askConfirm(tr("{f} has no azimuth or dip column. Add every hole at the form's Az {a}° / Dip {d}°?", { f: file.name, a: Math.round(az * 10) / 10, d }))) r = plannedHolesFromRows(rows, headers, { fallback: { azimuth: az, dip: d }, groundAt: groundForZ });
      }
      if (r.missing.length) { setImportMsg({ warn: true, text: r.onlyNonGridAzimuth && r.missing.join(",") === "azimuth" ? tr("{f} has {col} but no grid azimuth column (azimuth, azimuth_grid, az): a true or magnetic bearing is not converted on import. Nothing was added.", { f: file.name, col: r.onlyNonGridAzimuth }) : tr("{f} lacks the column(s) {cols} (E / N / Elev, azimuth, dip, length are needed). Nothing was added.", { f: file.name, cols: r.missing.join(", ") }) }); return; }
      let holes = r.holes;
      // GeoStrix keeps a downward hole's dip negative; a sheet whose every dip is positive may count down as positive: asked, never assumed
      const flip = r.allDipsPositive && await askConfirm(tr("Every dip in {f} is positive, which GeoStrix reads as upward. Are these downward holes (flip the dips to negative)?", { f: file.name }));
      if (flip === null) return; // #5435 taken down: another project is shown
      if (flip) holes = holes.map((h) => ({ ...h, dip: -h.dip }));
      // TASKS.csv #3824 (10) — Import CSV read every azimuth as grid north, said only in the button's tooltip, on a project whose own surveys were true north. With the form's 'Azimuth from' set to
      // true or magnetic north the sheet is asked about, and each hole converted at its own collar (kept beside it, as a typed one is); with grid north the notice says how they were read
      let northNote = "", left = [];
      if (holes.length && azRef !== "grid") {
        const fromRef = r.usedFallback || await askConfirm(tr("Are the azimuths in {f} measured from {ref} (the form's 'Azimuth from')? OK converts each to grid at its own collar; Cancel reads them as grid north.", { f: file.name, ref: azRef === "true" ? tr("true north") : tr("magnetic north (today)") }));
        if (fromRef === null) return; // #5435 taken down
        if (fromRef) {
          if (azRef === "magnetic") await loadIgrf();
          ({ holes, failed: left } = holesToGrid(holes, azRef, today, (x, y) => azimuthToGridOffset(azRef, x, y, epsg, today)));
          northNote = holes.length ? " " + tr("Azimuths read as {ref} and converted to grid at each collar.", { ref: azRef === "true" ? tr("true north") : tr("magnetic north (today)") }) : "";
        } else northNote = " " + tr("Azimuths read as grid north.");
      } else if (holes.length && !r.usedFallback) northNote = " " + tr("Azimuths read as grid north (set 'Azimuth from' to true or magnetic north before importing to convert them).");
      const groundWords = groundAt ? "the terrain under the hole" : "the ground interpolated between the nearest collars (no terrain)"; // the pattern's words
      holes.forEach((h) => { const { zFromGround, zSourceFile, ...rest } = h; onAdd({ ...rest, zSource: zFromGround ? `${groundAt ? groundWords : collarFillSource(fillAt(h.x, h.y))} (Elev blank in ${file.name})` : zSourceFile ? `${zSourceFile} (as written in ${file.name})` /* #3612 (6) — the note of the sheet this came from is kept */ : `imported from ${file.name}` }); }); // #3335 — the collar ground's distance and range
      // TASKS.csv #4265 — a row left out because no collar is near enough to offer its Elev is not "a missing or bad value": said as what it is
      const skFar = r.skipped.filter((s) => s.tooFar), skBad = r.skipped.filter((s) => !s.tooFar), lineList = (a) => a.slice(0, 6).map((s) => `${s.row} (${s.why})`).join(", ") + (a.length > 6 ? ", …" : "");
      const sk = (left.length ? " " + tr("Not added, unconverted: {list}.", { list: left.slice(0, 6).map((h) => h.name || `${Math.round(h.x)} E ${Math.round(h.y)} N`).join(", ") + (left.length > 6 ? ", …" : "") }) : "") + (skBad.length ? " " + tr("{n} row(s) skipped (lines {list}): a missing or bad value.", { n: skBad.length, list: lineList(skBad) }) : "") + (skFar.length ? " " + tr("{n} row(s) skipped (lines {list}): too far from a collar for an Elev.", { n: skFar.length, list: lineList(skFar) }) : "");
      const how = (r.usedFallback ? " " + tr("Every hole takes the form's Az {a}° / Dip {d}° (the file has no azimuth or dip column).", { a: Math.round(holes[0]?.azimuth * 10) / 10, d: holes[0]?.dip }) : "") + (r.verticalBlankAz ? " " + tr("{n} vertical row(s) with a blank azimuth read as azimuth 0.", { n: r.verticalBlankAz }) : "") + (r.zFromGround ? " " + (groundAt ? tr("{n} row(s) with a blank Elev took the terrain under the hole.", { n: r.zFromGround }) : tr("{n} row(s) with a blank Elev took the ground interpolated between the nearest collars (no terrain).", { n: r.zFromGround })) : ""); // #2963
      const up = r.lonePositive?.length && !r.allDipsPositive ? " " + tr("{n} hole(s) with a positive dip among negative ones were added as upward holes: {list}. Check them.", { n: r.lonePositive.length, list: r.lonePositive.slice(0, 6).join(", ") + (r.lonePositive.length > 6 ? ", …" : "") }) : ""; // #3348 (3)
      setImportMsg({ warn: !holes.length || left.length > 0 || r.skipped.length > 0 || !!up, text: tr("Added {n} planned hole(s) from {f}.", { n: holes.length, f: file.name }) + northNote + how + up + sk });
    } catch (e) { setImportMsg({ warn: true, notice: failedNotice(tr("Couldn't read {f}.", { f: file.name }), e, { file: file.name }) }); }
  };
  useEffect(() => {
    if (!presetTarget || presetTarget === lastPreset.current || appliedPresets.has(presetTarget)) return;
    lastPreset.current = presetTarget; appliedPresets.add(presetTarget);
    const r = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : ""); // #1456 — an overlay's place has no elevation: left blank to type
    setTarget({ x: r(presetTarget.x), y: r(presetTarget.y), z: r(presetTarget.z) }); setAimOpen(true); // #4070: a target handed over opens the aim fold
    // TASKS.csv #4271 (Kendal review) — the pane opened on step 1 (blank E / N / Elev) or on the holes list with the target in a fold on step 2, and nothing said what had arrived: it opens on Direction, says so
    requestStep("plan", "direction");
    setHandNote(Number.isFinite(presetTarget.z) ? tr("Target: E {x}, N {y}, Elev {z}.", { x: Math.round(presetTarget.x).toLocaleString(), y: Math.round(presetTarget.y).toLocaleString(), z: r(presetTarget.z) }) : tr("Target: E {x}, N {y}. Type its Elev.", { x: Math.round(presetTarget.x).toLocaleString(), y: Math.round(presetTarget.y).toLocaleString() }));
  }, [presetTarget]);
  const set = (k, v) => setDraft((p) => ({ ...p, [k]: v }));
  // TASKS.csv #2257 — a typed collar is a new one: the notes about the solved / picked one (above the collar, the picked Elev) go
  const editCollar = (k, v) => { set(k, v); setCollarNote(null); setUpward(false); setPickInForm(false); };
  // TASKS.csv #4311 — an Elev read off the ground belongs to its E / N: it goes when they change, and the ground at the new place is offered and judged afresh
  const dropGroundElev = (k, v) => { if (elevKind(zSource) === "ground" && String(v) !== String(draft[k])) { set("z", ""); setZSource("typed"); } };
  const lastAppliedPick = useRef(null);
  const [pickInForm, setPickInForm] = useState(false); // #1838 — the pick's no-terrain note belongs to a pick that is in the form
  useEffect(() => {
    if (!pickedPoint || pickedPoint === lastAppliedPick.current || appliedPicks.has(pickedPoint)) return; // #1838
    lastAppliedPick.current = pickedPoint; appliedPicks.add(pickedPoint); setPickInForm(true); requestStep("plan", "collar"); // #4271 — a picked collar lands on step 1, where it shows
    const fc = !pickedPoint.on && collarZ ? collarFillAt(collarZ, siteSpacing, pickedPoint.x, pickedPoint.y) : null; // #2100 — the click hit nothing; #3335 — judged by the site spacing
    if (fc?.far) { // #3335 — too far from any collar: the E / N are kept, no Elev is made up
      setDraft((p) => ({ ...p, x: Math.round(pickedPoint.x * 10) / 10, y: Math.round(pickedPoint.y * 10) / 10, z: "" }));
      setZSource("typed"); setCollarNote({ warn: true, text: farText(fc) }); setPickInForm(false); // #4287 (5): the far note stands alone, not beside "Elev is the ground interpolated…"
    } else {
      const zc = fc?.z ?? NaN;
      setDraft((p) => ({ ...p, x: Math.round(pickedPoint.x * 10) / 10, y: Math.round(pickedPoint.y * 10) / 10, z: Number.isFinite(zc) ? zc : Math.round(pickedPoint.z * 10) / 10 }));
      setZSource(Number.isFinite(zc) ? collarFillSource(fc) : `picked on the view (${pickedPoint.on || "a flat plane through the data"})`); setCollarNote(null); // #1835
    }
  }, [pickedPoint]);
  const applyFromCollar = (holeId) => {
    setFromCollarId(holeId);
    const c = collars.find((h) => h.hole_id === holeId);
    if (c) {
      setDraft((p) => ({ ...p, name: p.name, x: c.x, y: c.y, z: c.z })); setZSource(`collar ${holeId}`); setCollarNote(null); // zSource: #1835
      // TASKS.csv #4287 (12) — a collar picked from the list takes its stored Elev; with a terrain loaded the terrain-based routes beside it read the terrain: said when they differ
      const g = groundAt ? groundAt(Number(c.x), Number(c.y)) : NaN;
      if (Number.isFinite(g) && Number.isFinite(Number(c.z)) && Math.abs(g - Number(c.z)) >= 1) setCollarNote({ warn: false, text: tr("Terrain here: {g} m.", { g: Math.round(g * 10) / 10 }) });
    }
  };
  const targetReady = ["x", "y", "z"].every((k) => target[k] !== "" && !isNaN(Number(target[k])));
  const fromReady = draft.x !== "" && draft.y !== "" && draft.z !== "" && !isNaN(Number(draft.x)) && !isNaN(Number(draft.y)) && !isNaN(Number(draft.z));
  const solveTarget = () => {
    if (!targetReady || !fromReady) return;
    const { azimuth, dip, distance } = solveAzDipToTarget(
      { x: Number(draft.x), y: Number(draft.y), z: Number(draft.z) },
      { x: Number(target.x), y: Number(target.y), z: Number(target.z) },
    );
    const shown = azOffset ? wrap360(azimuth - azOffset.offset) : azimuth; // #1729 — the solved grid bearing in the chosen north
    setDraft((p) => ({ ...p, azimuth: Math.round(shown * 10) / 10, dip: Math.round(dip * 10) / 10, length: Math.round((distance + PAST_TARGET_M) * 10) / 10 })); // #1456 — past the target
    setUpward(dip > 0); // #1557 — a target above the collar: an upward hole, said
  };
  // TASKS.csv #2250 — from the existing collars nearest the target (an underground rig stands at a cuddy): each with the hole it needs
  const nearest = useMemo(() => (targetReady ? nearestCollarsToTarget(collars, { x: Number(target.x), y: Number(target.y), z: Number(target.z) }) : []), [targetReady, collars, target]);
  const planFromNearest = (n) => {
    setFromCollarId(n.hole_id);
    const shown = azOffset ? wrap360(n.azimuth - azOffset.offset) : n.azimuth;
    setDraft((p) => ({ ...p, name: p.name, x: n.x, y: n.y, z: n.z, azimuth: Math.round(shown * 10) / 10, dip: Math.round(n.dip * 10) / 10, length: Math.round((n.length + PAST_TARGET_M) * 10) / 10 }));
    setZSource(`collar ${n.hole_id}`); setCollarNote(null); setUpward(n.dip > 0);
  };
  // TASKS.csv #1835 — the other way round: keep the dip and azimuth, move the collar to where that line through the target meets
  // the terrain (or the typed Elev when no terrain is loaded)
  const typedElev = typedElevOf(draft.z, zSource); // #4311 / #4312 — an Elev the app filled does not stand for a typed one
  const collarReady = targetReady && ang.dip < 0 && Number.isFinite(ang.azimuth) && !!azOffset && (!!ground || Number.isFinite(typedElev)); // ground: #2100
  const solveCollar = () => {
    if (!collarReady) return;
    const az = wrap360(Number(draft.azimuth) + azOffset.offset); // grid
    let r = solveCollarForTarget({ x: Number(target.x), y: Number(target.y), z: Number(target.z) }, az, Number(draft.dip), { groundAt: ground || null, surfaceZ: typedElev }); // ground: #2100 — the collars' ground without a terrain
    if (r && !r.converged) r = null; // #4902: a collar that is not on the ground is not written; the form keeps what was typed
    // TASKS.csv #3818 — the collars' ground is judged where the line meets it, as the collar boxes judge it (#3335): past three site spacings it says nothing, so the
    // typed Elev is used if there is one, else no collar is placed; past one spacing the Elev is to the metre; the distance goes into z_source
    let judged = r && r.source === "terrain" && !groundAt && !underground ? judgedCollarZ(null, collarZ, siteSpacing, r.x, r.y) : null;
    if (judged?.far) {
      if (Number.isFinite(typedElev)) { r = solveCollarForTarget({ x: Number(target.x), y: Number(target.y), z: Number(target.z) }, az, Number(draft.dip), { groundAt: null, surfaceZ: typedElev }); judged = null; }
      else { // #4287 (6): the E / N of the previous solve are not left in the boxes, offered an Elev under a new target
        if (lastSolved.current && Number(draft.x) === lastSolved.current[0] && Number(draft.y) === lastSolved.current[1]) { setDraft((p) => ({ ...p, x: "", y: "", z: "" })); setZSource("typed"); }
        setCollarNote({ warn: true, text: tr("No collar placed: the ground here is interpolated {d} from the nearest collar, over {lim}. Type the Elev, or load a terrain.", { d: distanceText(judged.f.nearestM), lim: distanceText(judged.f.farLimM) }) }); return; }
    }
    if (!r) { setCollarNote({ warn: true, text: ground ? tr("No collar: a line through the target at this dip does not reach the terrain; the target may be above the ground.") : tr("No collar: with no terrain the typed Elev stands for the ground, and it must be above the target for a downward hole.") }); return; }
    const zOut = judged?.f?.coarse ? Math.round(r.z) : Math.round(r.z * 10) / 10; // #3335 / #3818 — past one site spacing, to the metre
    lastSolved.current = [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10];
    setDraft((p) => ({ ...p, x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, z: zOut, length: Math.round((r.length + PAST_TARGET_M) * 10) / 10 }));
    const onCollars = r.source === "terrain" && !groundAt; // #2100 — 'terrain' from the solver means the ground function it was given
    setZSource(onCollars ? `solved on ${judged ? judged.source : "the ground interpolated between the collars (no terrain)"}` /* #3818 — with the nearest collar's distance */ : r.source === "terrain" ? "solved on the terrain" : "solved at the typed elevation");
    setCollarNote({ warn: r.source !== "terrain" || onCollars, text: onCollars
      ? (underground ? tr("Underground collars, no terrain: the collar sits on a drill level, not the ground, {h} m from the target in plan. Type its RL, or load a terrain.", { h: Math.round(r.horizontal) }) /* #2253 */ : tr("No terrain: the collar sits on the ground interpolated between the nearest collars, {h} m from the target in plan. Check that elevation, or load a terrain.", { h: Math.round(r.horizontal) }))
      : r.source === "terrain"
      ? tr("Collar placed where this line meets the terrain, {h} m from the target in plan; the length runs {m} m past the target.", { h: Math.round(r.horizontal), m: PAST_TARGET_M })
      : tr("No terrain: the collar is placed at the typed Elev {z} m, {h} m from the target in plan. Check it against the ground.", { z: Math.round(r.z * 10) / 10, h: Math.round(r.horizontal) }) });
    setUpward(false);
  };
  const shallow = isShallowDip(Number(draft.dip)); // #1835
  const canAdd = [draft.x, draft.y, draft.z, ang.azimuth, ang.dip].every((v) => Number.isFinite(typed(v))) && Number(draft.length) > 0 && !!azOffset;
  // TASKS.csv #2451 — the ground under a typed E / N when Elev is blank (not on a project drilled from underground: no ground there)
  const zOffer = useMemo(() => {
    if (draft.z !== "" || draft.x === "" || draft.y === "" || !ground || underground) return null;
    const x = Number(draft.x), y = Number(draft.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (collarZ && !groundAt) return collarFillAt(collarZ, siteSpacing, x, y); // #3335 — { z (null when too far), nearestM, zMin, zMax, … }
    const z = ground(x, y);
    return Number.isFinite(z) ? { z: Math.round(z * 10) / 10 } : null;
  }, [draft.x, draft.y, draft.z, ground, underground, collarZ, groundAt, siteSpacing]);
  const gridAz = azOffset ? Math.round(wrap360(Number(draft.azimuth) + azOffset.offset) * 100) / 100 : null;
  const submit = () => {
    if (!canAdd) return;
    onAdd({ ...(draft.name.trim() ? { name: draft.name.trim() } : nameOffer ? { name: nameOffer } : {}) /* a blank name: the project's next id (#3347), else the store's PLAN-n (an undefined key overrode it, #1838) */, x: Number(draft.x), y: Number(draft.y), z: Number(draft.z), azimuth: ang.azBlank ? 0 : wrapAz(azRef === "grid" ? Number(draft.azimuth) : gridAz), dip: limitDip(Number(draft.dip)) /* #3824 (1): held to the ranges even when Add is pressed before the field is left */, length: Number(draft.length),
      ...(azRef !== "grid" && !ang.azBlank ? { azimuthEntered: { value: Number(draft.azimuth), ref: azRef, date: today } } : {}), // #1729
      zSource, // #1835
      ...(targetReady ? { target: { x: Number(target.x), y: Number(target.y), z: Number(target.z) }, pastTargetM: PAST_TARGET_M } : {}) }); // #1456 — the target goes with the hole
    setDraft((p) => ({ name: "", x: "", y: "", z: "", azimuth: p.azimuth, dip: p.dip, length: p.length })); // #2450 — the next hole starts like the last one
    setFromCollarId(""); setTarget({ x: "", y: "", z: "" }); setZSource("typed"); setCollarNote(null); setPickInForm(false); setUpward(false); // #1838; upward: #2257
  };
  // TASKS.csv #5779, group 10 (Matt, 2026-12-26: "as drawn") — Probable grade is a page of its own, opened here and with a way back; it used to stand between the steps and the list of holes
  const [gradeOpen, setGradeOpen] = useState(false), grade = gradeOpen && !blocked, doorRef = useRef(null);
  useEffect(() => { if (pickMode || presetTarget) setGradeOpen(false); }, [pickMode, presetTarget]); // a pick or a target handed over is for the form
  const gradeDoor = !blocked && assayElements?.length > 0 && <button type="button" ref={doorRef} data-open-grade="" data-find-door={`${tr("Probable grade")}|${tr("Drill program")}`} className="gs-btn gs-btn--block" onClick={() => setGradeOpen(true)}><Target size={14} /> <span style={{ flex: 1, textAlign: "start" }}>{tr("Probable grade")}</span><ChevronRight size={14} className="sp-flip" /></button>;
  return (<>
    {/* TASKS.csv #4070 part 3 (Matt's layout C): where the hole starts, which way it goes, + Add hole as the one gold primary, the holes (list, exports, checks) as the last step, the north reference / CSV / pattern in Fine-tune */}
    <div hidden={grade} style={grade ? undefined : { display: "contents" }}>{/* what is typed stays while the other page is open */}
    <StepPane id="plan" label={tr("Planned drillholes")} start={plannedSoFar.length ? "result" : 0}
      steps={[
        { key: "collar", label: tr("Collar"), question: tr("Where does the hole start?"), body: (<>
      <input placeholder={nameOffer ? tr("Hole name (blank: {id})", { id: nameOffer }) : tr("Hole name (optional)")} value={draft.name} onChange={(e) => set("name", e.target.value)} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", fontSize: "var(--font-size-base)", color: "var(--color-text)", marginBottom: 5 }} />
      {collars.length > 0 && (
        <CollarPicker ids={collars.map((c) => c.hole_id)} value={fromCollarId} onChange={applyFromCollar} first={tr("Collar (E/N/Elev): typed below")} ariaLabel={tr("Planned hole collar")}
          style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 5 }}
          title={tr("Fill E/N/Elev below from an existing real collar, to design a new hole starting there")} />
      )}
      <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>
        <NumField label="E" value={draft.x} onChange={(v) => { dropGroundElev("x", v); editCollar("x", v); }} />
        <NumField label="N" value={draft.y} onChange={(v) => { dropGroundElev("y", v); editCollar("y", v); }} />
        <NumField label={tr("Elev")} value={draft.z} onChange={(v) => { if (String(v) !== String(draft.z)) setZSource("typed"); editCollar("z", v); }} />{/* zSource: #1835; editCollar: #2257; leaving the box unchanged types nothing: #4311 */}
      </div>
      {/* TASKS.csv #2451 — a typed E / N with no Elev: the ground there, offered (the terrain, else the collar surface the pick and the solver use) */}
      {zOffer && (
        <div role="note" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", margin: "-2px 0 5px", lineHeight: 1.4 }}>
          <span style={{ flex: 1, ...(zOffer.far ? { color: "var(--color-warn-text)" } : {}) }}>{groundAt ? tr("Elev is blank: {z} from the terrain at this E / N.", { z: zOffer.z }) : zOffer.far ? farText(zOffer) : zOffer.nearestM != null ? tr("Elev is blank: {z} from the ground interpolated between the nearest collars (no terrain): the nearest collar is {d} away, the collars used stand at {a} to {b} m.", { z: zOffer.z, d: distanceText(zOffer.nearestM), a: Math.round(zOffer.zMin), b: Math.round(zOffer.zMax) }) : tr("Elev is blank: {z} from the ground interpolated between the nearest collars (no terrain).", { z: zOffer.z })}</span>{/* #3335 */}
          {zOffer.z != null && <button type="button" onClick={() => { set("z", zOffer.z); setZSource(groundAt ? "the terrain at the typed E / N" : collarFillSource(zOffer)); }} className="gs-btn gs-btn--sm" style={{ flex: "none" }}>{tr("Use it")}</button>}
        </div>
      )}
      {!groundAt && !underground && (zOffer || /collars/.test(zSource)) && <CollarLevelsNote collars={collars} survey={survey} />}{/* #2584; survey: #3634 */}
      <div style={{ display: "flex", gap: 5 }}>
        <button
          onClick={onStartPick}
          data-btn-own="" style={{ flex: 1, background: pickMode ? "var(--color-primary)" : miniBtn.background, border: pickMode ? "1px solid var(--color-primary)" : miniBtn.border, color: pickMode ? "var(--color-bg)" : miniBtn.color }}
          title={tr("Click, then click anywhere in the 3D view to place a hole there")}
        >
          {pickMode ? tr("Click on the view…") : tr("Pick on view")}
        </button>
      </div>
      {/* TASKS.csv #1182 — with no terrain a click on empty space gets its Elev from a flat plane at the data's origin, and that value reached the rig sheet's CSV and GPX unmarked */}
      {noTerrain && pickedPoint && pickInForm && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginTop: 4, lineHeight: 1.4 }}>{pickedPoint.fromModel && pickedPoint.onCollarSurface && !underground ? tr("Clicked a {model} over the ground: E / N and Elev are interpolated from the nearest collars. Check them, or load a terrain.", { model: tr(pickedPoint.fromModel) }) /* TASKS.csv #3697 */ : pickedPoint.fromHole && pickedPoint.onCollarSurface && !underground ? tr("Clicked hole {id}, under the ground: E / N and Elev are interpolated from the nearest collars. Check them, or load a terrain.", { id: pickedPoint.fromHole }) /* TASKS.csv #3652 */ : pickedPoint.onRaster && pickedPoint.onCollarSurface && !underground ? tr("No terrain: E / N are the map cell you clicked; Elev is the ground interpolated between the nearest collars. Check it, or load a terrain.") /* #2447 */ : pickedPoint.onCollarSurface && !underground ? tr("No terrain: E / N and Elev are interpolated from the nearest collars. Check them, or load a terrain.") /* #2574 */ : zSource.startsWith("the ground interpolated") ? tr(underground ? "No terrain, underground collars: Elev is on a drill level, not the ground (a flat plane gives {p} m). Type its RL, or load a terrain." /* #2253 */ : "No terrain: Elev is the ground interpolated between the nearest collars (a flat plane gives {p} m). Check it, or load a terrain.", { p: Math.round(pickedPoint.z) }) : tr("No terrain: the picked Elev is whatever the click hit. Check it, or load a terrain.")}</div>}{/* #2100 */}
        </>) },
        { key: "direction", label: tr("Direction"), question: tr("Which way does it go?"), body: (<>
      <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>
        <NumField label={tr("Az°")} value={draft.azimuth} onChange={(v) => set("azimuth", v)} limit={wrapAz} />
        <NumField label={tr("Dip°")} value={draft.dip} onChange={(v) => set("dip", v)} limit={limitDip} />
        <NumField label={tr("Length m")} value={draft.length} onChange={(v) => set("length", v)} />
      </div>
      {seed && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", margin: "-2px 0 5px", lineHeight: 1.4 }}>{seed.azN > 0 ? tr("Dip / Length start from the {n} drilled holes (median), Az from the mean direction of the {m} inclined ones{spread}; each hole added is kept for the next.", { n: seed.n, m: seed.azN, spread: seed.azR != null && seed.azR < 0.7 ? tr(" (they point many ways: check it)") : "" }) : tr("Az / Dip / Length start from the {n} drilled holes (median); each hole added is kept for the next.", { n: seed.n })}{/* #3348 (4) */}</div>}{/* #2450 */}
      {Number(draft.dip) > 0 && Number(draft.dip) <= 90 && ( /* TASKS.csv #3600 — a positive dip is an up-hole here: 'Dip 60' from a ground collar gave a toe 130 m in the air, with no word (the rig CSV import asks) */
        <div role="note" style={{ fontSize: "var(--font-size-xs)", color: underground ? "var(--color-text-secondary)" : "var(--color-warn-text)", marginBottom: 5, lineHeight: 1.4 }}>{underground ? tr("A positive dip points UP (negative = down): normal from an underground collar.") : tr("A positive dip points UP (negative = down): this hole would rise from the collar. For a hole going down at {d}°, type -{d}.", { d: Number(draft.dip) })}</div>
      )}
      {shallow && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 5, lineHeight: 1.4 }}>{tr("Dip {d}° is shallow (under about {s}°): hard to set up, and the hole wanders.", { d: draft.dip, s: -SHALLOW_DIP_DEG })}</div>}{/* #1835 */}
      <MoreFold summary={tr("Aim at a target…")} data-fine-tune="plan-aim" open={aimOpen}>
      <div style={{ borderTop: "1px solid var(--color-border)", marginTop: 7, paddingTop: 7 }}>
        {handNote && <div role="note" data-hand-note="" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text)", marginBottom: 4, lineHeight: 1.4 }}>{handNote}</div>}
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Solve azimuth/dip/length to hit a target from the E/N/Elev above ({m} m past it; kept on the hole)", { m: PAST_TARGET_M })}</div>
        <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>
          <NumField label={tr("Target E")} value={target.x} onChange={(v) => setTarget((p) => ({ ...p, x: v }))} />
          <NumField label={tr("Target N")} value={target.y} onChange={(v) => setTarget((p) => ({ ...p, y: v }))} />
          <NumField label={tr("Target Elev")} value={target.z} onChange={(v) => setTarget((p) => ({ ...p, z: v }))} />
        </div>
        {upward && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: underground ? "var(--color-text-secondary)" : "var(--color-warn-text)", marginBottom: 4, lineHeight: 1.4 }}>{underground ? tr("The target is above the collar, so the hole is an uphole: normal from underground development, not drillable from a surface collar.") /* #2251 */ : tr("The target is above the collar, so the hole points upward: not drillable from a surface collar. Check the target's elevation.")}</div>}
        {blocked && <MetresNote />}
        <button onClick={solveTarget} disabled={!!blocked || !targetReady || !fromReady} title={!targetReady ? tr("Needs the target's E, N and Elev.") : !fromReady ? tr("Needs the collar's E, N and Elev (step 1).") : undefined} /* #4271 — a greyed button says why */ className="gs-btn gs-btn--sm" style={{ width: "100%", background: targetReady && fromReady ? "var(--color-selected-bg)" : "var(--color-bg-subtle)", borderColor: targetReady && fromReady ? "var(--color-selected-border)" : "var(--color-border-light)", opacity: targetReady && fromReady ? 1 : 0.5 }}>{tr("Solve az/dip/length to target")}</button>
        <button onClick={solveCollar} disabled={!!blocked || !collarReady} className="gs-btn gs-btn--sm" style={{ width: "100%", marginTop: 4, opacity: collarReady ? 1 : 0.5 }} title={collarReady ? tr("Keeps the azimuth and dip and moves the collar to where a line through the target meets the terrain (the typed Elev with no terrain)") : tr("Needs the target, azimuth and dip.")}>{tr("Solve collar for this dip/azimuth")}</button>{/* #1835 */}
        {/* TASKS.csv #2455 (review #2325, WA uranium) — on a surface project the answer to a target is a new hole above it, not five shallow holes from
            the neighbouring pads: the nearest-collars list is for collars drilled from underground; elsewhere one click places a vertical hole */}
        {targetReady && !underground && ground && (() => {
          if (blocked) return null; // TASKS.csv #5362
          // TASKS.csv #3818 — the collar's Elev by the same rule as the collar boxes (#3335): judged by the site spacing, with the distance said and kept
          const j = judgedCollarZ(groundAt, collarZ, siteSpacing, Number(target.x), Number(target.y));
          if (!j) return null;
          const withTargetXY = (p) => ({ ...p, x: Math.round(Number(target.x) * 10) / 10, y: Math.round(Number(target.y) * 10) / 10, azimuth: 0, dip: -90 });
          if (j.far) return (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginTop: 6 }}>
              <span style={{ flex: 1, color: "var(--color-warn-text)" }}>{tr("Vertical hole above the target, no collar Elev: the nearest collar is {d} away (over {lim}). Type the Elev and length, or load a terrain.", { d: distanceText(j.f.nearestM), lim: distanceText(j.f.farLimM) })}</span>
              <button onClick={() => { setDraft((p) => ({ ...withTargetXY(p), z: "", length: "" })); setZSource("typed"); setCollarNote(null); setUpward(false); setFromCollarId(""); }} className="gs-btn gs-btn--sm" style={{ padding: "1px 7px" }} title={tr("Fills the E, N, azimuth and dip; the Elev and the length are left blank for you")}>{tr("Use")}</button>
            </div>
          );
          const zr = groundAt ? Math.round(j.z * 10) / 10 : j.z /* already judged: to the metre past one spacing */, depth = zr - Number(target.z);
          return depth > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginTop: 6 }}>
              <span style={{ flex: 1 }}>{groundAt || j.f?.nearestM == null ? tr("A vertical hole above the target: collar at {z} m ({src}), {d} m to the target.", { z: zr, src: groundAt ? tr("the terrain") : tr("the ground interpolated between the nearest collars"), d: Math.round(depth) }) : tr("Vertical hole above the target: collar at {z} m, interpolated ground (nearest collar {n} away; collars at {a} to {b} m), {d} m to the target.", { z: zr, n: distanceText(j.f.nearestM), a: Math.round(j.f.zMin), b: Math.round(j.f.zMax), d: Math.round(depth) })}</span>
              <button onClick={() => { setDraft((p) => ({ ...withTargetXY(p), z: zr, length: Math.round((depth + PAST_TARGET_M) * 10) / 10 })); setZSource(groundAt ? "the terrain at the target's E / N" : j.source /* #3818 — with the nearest collar's distance */); setCollarNote(null); setUpward(false); setFromCollarId(""); }} className="gs-btn gs-btn--sm" style={{ padding: "1px 7px" }}>{tr("Use")}</button>
            </div>
          ) : null;
        })()}
        {nearest.length > 0 && collars.length > 1 && underground && (
          <div style={{ marginTop: 6 }}>{/* TASKS.csv #2250 */}
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 3 }}>{tr("From the nearest existing collars (the hole each needs to reach the target):")}</div>
            {nearest.map((n) => (
              <div key={n.hole_id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginBottom: 2 }}>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: n.dip < 0 && isShallowDip(n.dip) ? "var(--color-warn-text)" : undefined }} title={n.dip < 0 && isShallowDip(n.dip) ? tr("Shallow: flatter than about {s}°.", { s: -SHALLOW_DIP_DEG }) : undefined}>{tr("{id}: az {az}°, dip {dip}°, {len} m", { id: n.hole_id, az: Math.round(n.azimuth), dip: dipPrinted(n.dip) /* TASKS.csv #3878 */, len: Math.round(n.length) })}</span>
                <button onClick={() => planFromNearest(n)} className="gs-btn gs-btn--sm" style={{ padding: "1px 7px" }} aria-label={tr("Plan from {id}", { id: n.hole_id })}>{tr("Use")}</button>
              </div>
            ))}
          </div>
        )}
        {collarNote && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: collarNote.warn ? "var(--color-warn-text)" : "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>{collarNote.text}</div>}
      </div>
      </MoreFold>
        </>) },
      ]}
      action={{ label: tr("Add hole"), onClick: submit, disabled: !canAdd, title: canAdd ? undefined : tr("+ Add hole needs E, N, Elev, Az, Dip and length above 0.") }}
      result={{ key: plannedSoFar.length || null, label: tr("Holes"), offTitle: tr("After the first hole"), body: <>{gradeDoor}{resultBody}</> }}
      fineTune={<MoreFold summary={tr("Fine-tune…")} data-fine-tune="plan">
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{/* #1729 */}
        <label>{tr("Azimuth from")} <select value={azRef} onChange={(e) => setAzRef(e.target.value)} aria-label={tr("North reference of the azimuth")} style={{ fontSize: "var(--font-size-xs)" }}>
          <option value="grid">{tr("grid north")}</option><option value="true">{tr("true north")}</option><option value="magnetic">{tr("magnetic north (today)")}</option>
        </select></label>
        {azRef !== "grid" && (azOffset && gridAz != null ? <span>{tr("= {g}° grid at this collar", { g: gridAz })}{Number.isFinite(azOffset.declination) ? tr(" (declination {d}° {ew}, IGRF, {date})", { d: Math.abs(Math.round(azOffset.declination * 100) / 100), ew: azOffset.declination >= 0 ? "E" : "W", date: today }) : ""}{/* #3348 (5) */}</span> : <span style={{ color: "var(--color-warn-text)" }}>{tr("Enter the collar and a project CRS to convert it.")}</span>)}
      </div>
      <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>{/* #2651 */}
        <input ref={importRef} type="file" accept=".csv,.txt,.tsv" style={{ display: "none" }} onChange={(e) => { importCsv(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => importRef.current?.click()} className="gs-btn gs-btn--sm" style={{ flex: 1 }} title={tr("Planned holes from a CSV: E, N, Elev, azimuth (grid), dip and length; name, type, notes, target and lift / drift are read if present.")}>{tr("Import CSV…")}</button>
      </div>
      {importMsg && (importMsg.notice ? <PaneMsg msg={importMsg.notice} style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.4, marginBottom: 5 }} /> : <div role="status" style={{ fontSize: "var(--font-size-xs)", color: importMsg.warn ? "var(--color-warn-text)" : "var(--color-text-secondary)", lineHeight: 1.4, marginBottom: 5 }}>{importMsg.text}</div>)}
      {/* TASKS.csv #2449 — a line or grid of holes from the E / N above, with the Az / Dip / Length above */}
      <PlannedHolePattern start={{ x: draft.x, y: draft.y, z: elevKind(zSource) === "ground" ? "" : draft.z }} startSource={elevKind(zSource) === "collar" ? `${zSource} (the pattern's start Elev)` : undefined} orient={!isNaN(Number(draft.azimuth)) && draft.azimuth !== "" && !isNaN(Number(draft.dip)) && draft.dip !== "" && Number(draft.length) > 0 && azOffset && gridAz != null ? { azimuth: azRef === "grid" ? Number(draft.azimuth) : gridAz, dip: Number(draft.dip), length: Number(draft.length) } : null}
        ground={underground ? null : groundFill} groundLabel={groundAt ? "the terrain under the hole" : (x, y) => collarFillSource(fillAt(x, y))} onAdd={onAdd} btn={miniBtn} />{/* #3335 — the collar ground as judged; each hole's own words */}
      </MoreFold>} />
    {/* TASKS.csv #3962 — with no planned hole yet the pane shows no checks, where the panel otherwise sits: the drill program must be reachable
        on a project with none (live, P3), so it is here until the first hole is added, with the visible surfaces as targets */}
    {!blocked && decidable && <DecidingHolePane collars={collars} />}{/* #5303: here, not in the checks, so its results stay when the first hole is added from them */}
    {(plannedSoFar || []).length === 0 && gradeDoor}
    </div>
    {grade && <ProbableGradePanel plannedHoles={plannedSoFar || []} collars={collars} survey={survey || []} voxelModels={storeModels || []} desurveyMethod={storeDesurvey} surfaces={surfaces} onBack={() => { setGradeOpen(false); setTimeout(() => doorRef.current?.focus()); }} onClose={onClose} />}
  </>
  );
}
// TASKS.csv #3824 (1) (Scottie Gold review) — Az 400 and Dip -91 were accepted and stored as typed (the row read 'Az 40° / Dip -91°', the rig CSV carried 400 and -91): an azimuth is
// wrapped to 0-360 and a dip held to -90..90 when the field is left (not while typing: '4' on the way to '40' stays '4')
const wrapAz = (v) => Math.round((((v % 360) + 360) % 360) * 1e6) / 1e6 /* TASKS.csv #4287 (1): 289.7 came back as 289.70000000000005 */, limitDip = (v) => Math.max(-90, Math.min(90, v));
function NumField({ label, value, onChange, placeholder, limit, disabled = false }) {
  return (
    <label style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-faint)" }}>
      {label}
      {/* #3926 — '0,05' read as 0.05; the value arrives when the box commits (blur / Enter), with the azimuth wrapped / the dip held then (#3824) */}
      <NumberInput allowEmpty value={value === "" ? null : value} placeholder={placeholder} onChange={(v) => onChange(v == null ? "" : limit && limit(v) !== v ? Math.round(limit(v) * 1000) / 1000 : v)} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 5px", fontSize: "var(--font-size-sm)", color: "var(--color-text)" }} disabled={disabled} />
    </label>
  );
}

// TASKS.csv #170 — user request: "when you get to the #170/#188 overlap, just fill in the gaps like
// you suggested." #170 was originally scoped as a full drillhole-planning module; #188 (Targeting,
// above) already covers planning against the 3D model, visualizing planned traces, and CSV export.
// The gaps identified against #170's original wishlist were: automated intersection/target-proximity
// checking, collision/spacing checks against existing holes, and cost/meterage estimation. All three
// land here as one "Planned hole checks" panel, computed fresh from React state (collars/survey/
// voxelModels) rather than read from the three.js scene refs, so it can't be stale relative to the
// last render and always agrees with what's actually drawn.
// (the sums live in lib/plannedHoleChecks.js since TASKS.csv #1039)
const cellsVersions = new WeakMap();
let cellsVersionSeq = 0;
function cellsVersion(cells) { if (!cells) return 0; let v = cellsVersions.get(cells); if (!v) { v = ++cellsVersionSeq; cellsVersions.set(cells, v); } return v; }
export function PlannedHoleChecks({ plannedHoles, collars, survey, voxelModels, desurveyMethod, surfaces = [], onExportPierces }) { // #135; surfaces: #1009
  // TASKS.csv #2976 (review #2876, WA iron) — the minimum started at a fixed 25 m: on a 23 m pattern most infill holes read 'within the
  // minimum'. It starts at a quarter of the drilled holes' site spacing (a twin or a collar on the same pad, not an infill hole), said
  // under the field; blank where the drilling gives none. A typed value is kept while the pane is open.
  const siteSpacing = useMemo(() => drilledSiteSpacing(collars), [collars]);
  const holeSp = useMemo(() => traceSpacing(holeTraces(drilledCollars(collars).collars, survey, desurveyMethod))?.medianM ?? null, [collars, survey, desurveyMethod]); // #3820 — said beside the minimum; the minimum is a collar-to-hole test, so it stays on the sites
  const autoMin = minSpacingFrom(siteSpacing);
  const [typedMin, setTypedMin] = useState(null); // null: from the drilling
  const minField = typedMin != null ? typedMin : autoMin ?? "";
  const blocked = metresBlock(); // TASKS.csv #5362: every check reads along the path, so none is shown
  const minSpacing = !blocked && Number(minField) > 0 ? Number(minField) : 0;
  // TASKS.csv #1009 — where each planned hole crosses the visible modelled surfaces (downhole depth, vertical depth, angle)
  // TASKS.csv #1039 — keyed on the holes' geometry, not the array: typing a name or a note re-ran every check (1-8 s per
  // character on a large project). The drilled traces and each narrowed model's in-band blocks are indexed once.
  const geomKey = planGeometryKey(plannedHoles);
  const holesRef = useRef(plannedHoles);
  holesRef.current = plannedHoles;
  const pierceInfo = useMemo(() => new Map(holesRef.current.map((h) => { const trace = plannedHoleTrace(h), ps = surfacePierces(trace, surfaces); return [h.id, { ps, groups: pierceGroups(trace, surfaces, ps) /* #3823 */ }]; })), [geomKey, surfaces]);
  // TASKS.csv #2581 — a rate per hole type, kept with the project (the single field was forgotten on reopen)
  const { project, setDrillRates } = useStore();
  const cur = currencyOf(project), tr = (k, v) => withCurrency(trRaw(k, v), cur); // TASKS.csv #3877 - the drilling rates and the program cost print the project currency (blank: $), as the mine-design panes do (#3797)
  const rates = project?.drillRates || {};
  const drilled = useMemo(() => drilledTraceIndex(collars, survey, desurveyMethod), [collars, survey, desurveyMethod]);
  const targetKey = voxelModels.filter(isTargetModel).map((m) => `${m.id}|${m.threshold}|${m.rangeMax}|${m.min}|${m.max}|${m.supportCutoff ?? ""}|${m.unmeasured ?? ""}|${cellsVersion(m.cells)}`).join(";"); // not opacity / colour
  const modelsRef = useRef(voxelModels);
  modelsRef.current = voxelModels;
  const targets = useMemo(() => modelsRef.current.filter(isTargetModel).map(targetBandIndex), [targetKey]);
  const checked = useMemo(() => planChecks(holesRef.current, drilled, targets, plannedHoleTrace, { padM: padRadius(minSpacing) /* #3824 (3) */ }), [geomKey, drilled, targets, minSpacing]);
  const results = withCurrentHoles(checked, plannedHoles); // the current names: #4912
  const totalM = plannedHoles.reduce((s, h) => s + (Number(h.length) || 0), 0);
  const byType = useMemo(() => costByType(plannedHoles, rates), [plannedHoles, rates]);
  const typed = byType.rows.some((r) => r.type !== "");
  const rate = byType.rows.length === 1 ? byType.rows[0].rate : null;
  const totalCost = !typed ? byType.totalCost : null;
  // TASKS.csv #3347 — optional fixed amounts beside the $/m: per hole and per new pad (a collar off every drilled pad and the planned ones before it)
  const fixed = useMemo(() => fixedCosts(plannedHoles, collars, rates), [plannedHoles, collars, rates]);
  const setRate = (type, v) => setDrillRates((prev) => ({ ...prev, [type]: v === "" ? undefined : v })); // from the latest rates: two quick edits kept only one
  const anyTargetModel = voxelModels.some(isTargetModel);

  return (<>
    <div style={{ marginTop: 10, padding: "9px 10px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)", fontWeight: 600, marginBottom: 6 }}>{tr("Planned hole checks")}</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 7 }}>
        <NumField label={acrossLabel(tr("Min. spacing (m)"))} disabled={!!blocked} value={minField} placeholder={tr("none")} onChange={(v) => setTypedMin(v === "" ? "" : Math.max(0, v))} />
        {!typed && <NumField label={tr("Cost ($/m)")} value={rates[""] ?? ""} placeholder={tr("enter your rate")} onChange={(v) => setRate("", v)} />}
      </div>
      <div style={{ display: "flex", gap: 4, marginBottom: 7 }}>{/* #3347 */}
        <NumField label={tr("Per hole ($)")} value={rates[FIXED_KEYS.perHole] ?? ""} placeholder={tr("optional")} onChange={(v) => setRate(FIXED_KEYS.perHole, v)} />
        <NumField label={tr("Per new pad ($)")} value={rates[FIXED_KEYS.perPad] ?? ""} placeholder={tr("optional")} onChange={(v) => setRate(FIXED_KEYS.perPad, v)} />
      </div>
      {!blocked /* #5592: the field is off, its default has nothing to explain */ && typedMin == null && autoMin != null && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: -3, marginBottom: 7, lineHeight: 1.4 }}>{(holeSp > 0 && holeSp < 0.9 * siteSpacing ? tr("Min. spacing: a quarter of the drilled holes' site spacing ({s} m); the holes themselves are {h} m apart (nearest other hole, 3D). Type your own.", { s: Math.round(siteSpacing).toLocaleString(), h: Math.round(holeSp) }) /* #3820 */ : tr("Min. spacing: a quarter of the drilled holes' site spacing ({s} m). Type your own.", { s: Math.round(siteSpacing).toLocaleString() }))}</div>}{/* #2976 */}
      {!blocked && typedMin != null && autoMin != null && Number(typedMin) !== autoMin && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: -3, marginBottom: 7 }}>{/* TASKS.csv #3824 (9) — a cleared or typed minimum had no way back to the suggested value short of reopening the pane */}<button data-btn-own="" type="button" onClick={() => setTypedMin(null)} style={{ background: "none", border: "none", padding: 0, color: "var(--color-link)", cursor: "pointer", textDecoration: "underline", fontSize: "inherit" }}>{tr("Use the suggested {m} m", { m: autoMin })}</button></div>}
      {typed && <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 7 }}>{byType.rows.map((r) => <div key={r.type} style={{ flex: "1 1 30%" }}><NumField label={tr("{type} ($/m)", { type: r.type || tr("(no type)") })} value={rates[r.type] ?? ""} placeholder={r.fallback ? String(r.rate) : tr("enter your rate")} onChange={(v) => setRate(r.type, v)} /></div>)}</div>}{/* #2581 */}
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 7 }}>
        {tr("{plannedHoles} {v}, {totalM} m total{v2}", { plannedHoles: plannedHoles.length, v: tr(plannedHoles.length === 1 ? "hole" : "holes"), totalM: totalM.toLocaleString(), v2: totalCost != null ? tr(" — est. ${totalCost} at ${rate}/m", { totalCost: totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 }), rate }) : "" })}
        {typed && <div style={{ marginTop: 3 }}>{/* #2581 — metres and cost by hole type */}{byType.rows.map((r) => tr("{type}: {n} hole(s), {m} m{v}", { type: r.type || tr("(no type)"), n: r.n, m: Math.round(r.m).toLocaleString(), v: r.cost != null ? tr(", est. ${c}", { c: r.cost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }) + (r.fallback ? tr(" (untyped rate)") : "") : "" })).join("; ")}{". "}{byType.totalCost != null ? tr("Total est. ${c}.", { c: byType.totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }) : tr("Enter a rate for {list} to total the cost.", { list: byType.missing.map((t) => t || tr("(no type)")).join(", ") })}</div>}
        {fixed.fixed != null && <div style={{ marginTop: 3 }}>{/* #3347 */}{tr("Fixed: {n} hole(s) × ${h} + {p} new pad(s) × ${c} = ${f}{t}", { n: fixed.holes, h: (fixed.perHole || 0).toLocaleString(), p: fixed.newPads, c: (fixed.perPad || 0).toLocaleString(), f: fixed.fixed.toLocaleString(undefined, { maximumFractionDigits: 0 }), t: totalCost != null ? tr("; program est. ${t}", { t: (totalCost + fixed.fixed).toLocaleString(undefined, { maximumFractionDigits: 0 }) }) : typed && byType.totalCost != null ? tr("; program est. ${t}", { t: (byType.totalCost + fixed.fixed).toLocaleString(undefined, { maximumFractionDigits: 0 }) }) : "" })}</div>}
      </div>
      {voxelModels.length > 0 && !anyTargetModel && (
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 7, lineHeight: 1.4 }}>{tr("Narrow a voxel model's Min/Max range in Targeting > Voxel ranges to check planned holes against a target band.")}</div>
      )}
      {drilled.proposed?.length > 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 7, lineHeight: 1.4 }}>{tr("{n} collar(s) whose status is proposed are not counted as drilled holes: {list}.", { n: drilled.proposed.length, list: drilled.proposed.slice(0, 6).join(", ") + (drilled.proposed.length > 6 ? ` (+${drilled.proposed.length - 6})` : "") })}</div>}{/* #2097 */}
      {blocked && <MetresNote />}
      {!blocked && results.map(({ hole, nearestReal: nearest0, samePad = [], targetHits, padProfile, nearestOff, nearestPlanned }) => {
        // TASKS.csv #3336 — on a shared pad the spacing check is against the holes off the pad; the pad's own holes are said by depth and at the
        // toe, and flag only when still inside the minimum at the toe
        const onPad = samePad.length > 0 && !!padProfile;
        const nearestReal = onPad ? nearestOff : nearest0;
        const pads = onPad ? padProfile.map((pp) => ({ id: pp.hole_id, c: padClearance(pp, minSpacing) })).filter((x) => x.c) : [];
        const padTooClose = minSpacing > 0 && pads.some((x) => x.c.inside || x.c.target?.inside); // the toe, and the target depth (#3426)
        const offClose = minSpacing > 0 && !!nearestReal && nearestReal.distance < minSpacing; // none: no flag (#2976)
        const plannedClose = minSpacing > 0 && !!nearestPlanned && nearestPlanned.distance < minSpacing; // #3343
        const tooClose = offClose || padTooClose || plannedClose;
        return (
          <div key={hole.id} style={{ padding: "6px 8px", marginBottom: 5, borderRadius: 5, background: tooClose ? "var(--color-danger-bg-soft)" : "var(--color-bg-subtle)", border: `1px solid ${tooClose ? "var(--color-danger-fg)" : "var(--color-border)"}`, fontSize: "var(--font-size-sm)" }}>
            <div style={{ color: "var(--color-text)", marginBottom: 2 }}>{hole.name || tr("Planned hole")}</div>
            {samePad.length > 0 && !onPad && <div style={{ color: "var(--color-text-caption)" }}>{tr("Same pad as {holes}: the first {m} m are not compared.", { holes: samePad.join(", "), m: COLLAR_ZONE_M })}</div>}{/* #1454 */}
            {onPad && <div style={{ color: "var(--color-text-caption)" }}>{tr("Same pad as {holes}.", { holes: samePad.join(", ") })}</div>}{/* #3336 */}
            {pads.map(({ id, c }) => <div key={id} style={{ color: c.inside ? "var(--color-danger-fg)" : "var(--color-text-caption)" }}>{!(minSpacing > 0) || c.below === 0 ? tr("{hole}: {toe} m apart at the toe.", { hole: id, toe: c.toe.toFixed(1) }) : c.inside ? tr("{hole}: within the {min} m minimum all the way to the toe ({toe} m apart there).", { hole: id, min: minSpacing, toe: c.toe.toFixed(1) }) : tr("{hole}: within the {min} m minimum down to {md} m down this hole; {toe} m apart at the toe.", { hole: id, min: minSpacing, md: Math.round(c.below), toe: c.toe.toFixed(1) })}{c.target ? " " + (c.target.inside ? tr("At the target ({md} m down) it is {d} m apart: within the minimum.", { md: Math.round(c.target.md), d: c.target.d.toFixed(1) }) : tr("At the target ({md} m down) it is {d} m apart.", { md: Math.round(c.target.md), d: c.target.d.toFixed(1) })) : ""}{/* #3426 */}</div>)}{/* #3336 */}
            {nearestReal ? (
              <>
              <div style={{ color: offClose ? "var(--color-danger-fg)" : "var(--color-text-caption)" }}>{tr("Nearest existing hole: {hole_id} — {distance} m{v}", { hole_id: nearestReal.hole_id, distance: nearestReal.distance.toFixed(1), v: offClose ? tr(" (within the {minSpacing} m minimum)", { minSpacing }) : "" })}{nearestReal.steady ? tr(", the same all the way down") /* #2457 */ : nearestReal.md > 0 ? tr(", at {md} m down this hole", { md: Math.round(nearestReal.md) }) : ""}{nearestReal.assumed ? tr(" ({hole_id} has no survey and no azimuth / dip: taken as a vertical hole)", { hole_id: nearestReal.hole_id }) : ""}{/* #2097 */}
              </div>
              {nearestReal.also?.length > 0 && <div style={{ color: "var(--color-text-caption)" }}>{tr("Then: {list}", { list: nearestReal.also.map((h) => `${h.hole_id} — ${h.distance.toFixed(1)} m`).join("; ") })}</div>}{/* TASKS.csv #3612 (8) */}
              </>
            ) : onPad ? null /* #3336 — only the pad's own holes: said above */ : nearestPlanned ? null /* #3343 — said below */ : (
              <div style={{ color: "var(--color-text-muted)" }}>{tr("No existing drilled holes to compare against.")}</div>
            )}
            {nearestPlanned && <div style={{ color: plannedClose ? "var(--color-danger-fg)" : "var(--color-text-caption)" }}>{tr("Nearest planned hole: {name} — {distance} m{v}, at {md} m down this hole{pad}", { name: nearestPlanned.name || tr("Planned hole"), distance: nearestPlanned.distance.toFixed(1), v: plannedClose ? tr(" (within the {minSpacing} m minimum)", { minSpacing }) : "", md: Math.round(nearestPlanned.md), pad: nearestPlanned.samePad ? tr(" (same pad: the first {m} m of both are not compared)", { m: COLLAR_ZONE_M }) : "" })}</div>}{/* #3343 */}
            {targetHits.length > 0 && (
              <div style={{ color: "var(--color-link)", marginTop: 2 }}>
                {inOrder(targetHits, (h) => tr("{m} m in the {band} band of \"{model}\"", { m: h.metres.toFixed(h.metres > 0 && h.metres < 10 ? 1 : 0) /* #4901 */, band: h.band || tr("target"), model: h.modelName }) + (h.estimate ? " " + (h.metres > 0 && (h.oneHoleM > 0 || h.extrapM > 0) ? tr("(blocks of an estimate, not an intercept: {a} m in blocks informed by one hole, {b} m extrapolated)", { a: Math.round(h.oneHoleM), b: Math.round(h.extrapM) }) : tr("(blocks of an estimate, not an intercept)")) : ""))}{/* #1832 — the band's range and property; #3821 — every band, 0 m too, with its unit and what the blocks rest on */}
              </div>
            )}
            {/* TASKS.csv #1009 — pierce points */}
            {surfaces.length > 0 && (() => {
              if (!(pierceInfo.get(hole.id)?.groups.length)) return <div style={{ color: "var(--color-text-muted)", marginTop: 3 }}>{tr("Crosses none of the visible modelled surfaces.")}</div>;
              return (
                <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 4, fontSize: "var(--font-size-sm)" }}>
                  <thead><tr style={{ color: "var(--color-text-muted)", textAlign: "right" }}>
                    <th style={{ textAlign: "start", fontWeight: 500 }}>{tr("Surface")}</th>
                    <th style={{ fontWeight: 500 }} title={tr("Downhole depth along the planned trace (lift and drift included)")}>{tr("Depth (m)")}</th>
                    <th style={{ fontWeight: 500 }} title={tr("Vertical depth below the collar")}>{tr("Vert. (m)")}</th>
                    <th style={{ fontWeight: 500 }} title={tr("Angle between the hole and the surface where they meet: 90° is square on; a low angle gives a long, oblique intercept")}>{tr("Angle (°)")}</th>
                  </tr></thead>
                  <tbody>{(pierceInfo.get(hole.id)?.groups || []).flatMap((g) => {
                    // TASKS.csv #3823 — one block per surface; a closed solid's crossings are paired into runs (in, out, metres) with the total, the angle on the entry row
                    const tdName = { textAlign: "start", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 140 };
                    const tdWrap = { textAlign: "start", overflowWrap: "anywhere", verticalAlign: "top" }; // TASKS.csv #4273 — a closed solid's heading and its runs wrap: the metres inside and the out depth were behind an ellipsis
                    const tip = (p) => `E ${p.x.toFixed(1)}  N ${p.y.toFixed(1)}  ${tr("elevation")} ${p.z.toFixed(1)}`;
                    if (!g.closed) return g.rows.map((p, i) => (
                      <tr key={`${g.surfaceId}:${i}`} style={{ textAlign: "right", color: "var(--color-text)" }} title={tip(p)}>
                        <td style={tdName}>{p.surfaceName}</td>
                        <td>{p.md.toFixed(1)}</td><td>{p.verticalDepth.toFixed(1)}</td><td>{p.angle == null ? "—" : p.angle.toFixed(0)}</td>
                      </tr>));
                    const head = <tr key={`${g.surfaceId}:h`} style={{ textAlign: "start", color: "var(--color-text)", fontWeight: 600 }}>
                      <td colSpan={4} style={tdWrap} title={g.surfaceName}>{g.runs.length ? (g.runs.length === 1 ? tr("{name}: {m} m inside, in one run", { name: g.surfaceName, m: g.insideM.toFixed(1) }) : tr("{name}: {m} m inside, in {n} runs", { name: g.surfaceName, m: g.insideM.toFixed(1), n: g.runs.length })) : tr("{name}: touches the hole, 0 m inside", { name: g.surfaceName })}</td>
                    </tr>;
                    return [head, ...g.runs.map((r, i) => (
                      <tr key={`${g.surfaceId}:r${i}`} style={{ textAlign: "right", color: "var(--color-text)" }} title={r.entry ? tip(r.entry) : undefined}>
                        <td style={{ ...tdWrap, paddingInlineStart: 8 }}>{tr("{a}, {b} ({m} m)", { a: r.atCollar ? tr("inside from the collar") : tr("in at {a} m", { a: r.fromMd.toFixed(1) }), b: r.atEnd ? tr("still inside at the end") : tr("out at {b} m", { b: r.toMd.toFixed(1) }), m: r.metres.toFixed(1) })}</td>
                        <td>{r.fromMd.toFixed(1)}</td><td>{r.entry ? r.entry.verticalDepth.toFixed(1) : "—"}</td><td>{r.entry?.angle == null ? "—" : r.entry.angle.toFixed(0)}</td>
                      </tr>))];
                  })}</tbody>
                </table>
              );
            })()}
          </div>
        );
      })}
      {!blocked && surfaces.length > 0 && onExportPierces && (
        <button onClick={onExportPierces} className="gs-btn gs-btn--sm" style={{ width: "100%", marginTop: 4 }}
          title={tr("Every planned hole's crossings of the visible modelled surfaces: hole, surface, downhole and vertical depth, easting, northing, elevation and angle")}>{tr("Export pierce points (CSV)")}</button>
      )}
      {!blocked && surfaces.length === 0 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Show a modelled surface (3D Modelling) to list where planned holes cross it.")}</div>}
    </div>
  </>);
}

// TASKS.csv #3962 (P1) — the hole's frozen prediction in one or two lines under its design: the chance of an intercept at the cut-off, a
// typical hit, and the low / middle / high of grade x metres; said when the hole has moved since, or is drilled (the prediction kept)
function PredictionLine({ hole }) {
  const p = hole.prediction, state = predictionState(hole);
  if (!p) return null;
  const unit = p.unit ? gradeUnitLabel(p.element, p.unit) : ""; // #5860
  const st = { marginTop: 3, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.4 };
  const after = state === "moved" ? <div style={{ ...st, color: "var(--color-warn-text)" }}>{tr("Moved since: predict again.")}</div>
    : state === "kept" ? <div style={st}>{tr("Drilled: kept as made ({date}).", { date: shownDay(p.date) })}</div> : null;
  if (p.beyond) return <div data-prediction="" style={st}>{tr("Beyond the drilling: no prediction.")}{after}</div>;
  // TASKS.csv #3962 (P3) — the drilled hole's real result against this prediction (Compare drilled holes)
  const a = activeActual(hole), real = a && a.where !== "none" ? <div data-actual="" style={{ ...st, color: a.where === "inside" ? "var(--color-text-secondary)" : "var(--color-warn-text)" }}>
    {tr(a.where === "inside" ? "Drilled: {gt} grade × metres, inside the range." : a.where === "below" ? "Drilled: {gt} grade × metres, below the range: the model was optimistic here." : "Drilled: {gt} grade × metres, above the range.", { gt: fmtPred(a.gt) })}</div> : null; // #5126: a result with no like-for-like depths says nothing
  const pc = Math.round((p.pHit || 0) * 100);
  return (
    <div data-prediction="" style={st}>
      {metresBlock() && <MetresNote />}{/* TASKS.csv #5362: kept as made, but its depths are along a path that is wrong in feet */}
      {pc > 0 && p.hitLength ? tr("At {c} {unit}: a {p} % chance of an intercept; a typical hit {len} m at {g} {unit}.", { c: fmtPred(p.rules.cutoff), unit, p: pc, len: fmtPred(p.hitLength[1]), g: fmtPred(p.hitGrade[1]) })
        : tr("At {c} {unit}: a {p} % chance of an intercept.", { c: fmtPred(p.rules.cutoff), unit, p: pc })}
      {coverageNote(p) && <div data-prediction-coverage="" style={{ color: "var(--color-warn-text)" }}>{coverageNote(p)}</div>}
      {pc > 0 && <div>{tr("Grade × metres, low / middle / high: {a} / {b} / {c}", { a: fmtPred(p.gt[0]), b: fmtPred(p.gt[1]), c: fmtPred(p.gt[2]) })}</div>}
      {after}
      {real}
    </div>
  );
}

// TASKS.csv #188 — Targeting module: one row per planned hole, all fields inline-editable (same
// "click into place, no separate edit modal" pattern as AttributeTableModal's cells) since a planned
// hole is a handful of numbers a geologist will realistically keep nudging while designing a
// program, not a big enough object to warrant a whole edit modal like VoxelLegendEditor's.
// TASKS.csv #4165 — Matt: "adjust the thickness of the drawn planned drill holes": their width in px in the 3D view, sections and level plans, kept with the project.
// The section window's own "Hole width" words and range (#1131); no tooltip (less text).
export function PlannedWidthField() {
  const { project, setProjectPlannedHoleWidth } = useStore();
  return (
    <label data-planned-width="" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      {tr("Hole width")}
      <NumberInput min={PLANNED_WIDTH_MIN} max={PLANNED_WIDTH_MAX} step={1} value={plannedWidthOf(project)} onChange={(v) => setProjectPlannedHoleWidth(v)} style={{ width: 44, fontSize: "var(--font-size-sm)" }} /* labelled by its <label> */ />
    </label>
  );
}

export function PlannedHoleRow({ hole, parent, onUpdate, onRemove, collars, survey }) { // #119 - collars/survey for the as-drilled comparison
  const [expanded, setExpanded] = useState(false);
  const raw = plannedHoleTrace(hole);
  const toe = raw.length ? raw[raw.length - 1] : null;
  const blocked = metresBlock(); // TASKS.csv #5362
  return (
    <div style={{ marginBottom: 6, marginLeft: hole.parentId ? 14 : 0 /* #5232: a daughter sits under its parent */, padding: "7px 9px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onUpdate(hole.id, { visible: hole.visible === false })} style={{ cursor: "pointer", color: hole.visible !== false ? colors.planned : "var(--color-text-disabled)", flexShrink: 0 }} title={hole.visible !== false ? tr("Hide") : tr("Show")}>
          {hole.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
        </div>
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setExpanded((v) => !v)} style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer" }}>{hole.name || tr("Planned hole")}</div>
        {expanded ? <ChevronUp size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} {...iconAction(() => setExpanded(false), tr("Collapse this planned hole"))} /> : <ChevronDown size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} {...iconAction(() => setExpanded(true), tr("Expand this planned hole"))} />}
        <Trash2 size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(async () => { if (await askConfirm(tr("Remove planned hole \"{v}\"?", { v: hole.name || hole.id }))) onRemove(hole.id); }, tr("Remove planned hole \"{v}\"", { v: hole.name || hole.id }))} />
      </div>
      <div style={{ marginTop: 3, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Az {v}° / Dip {v2}° / {v3} m{v4}", { v: Math.round(wrap360(Number(hole.azimuth))) % 360 /* #2257 — 359.6 is 0°, not 360° */, v2: dipPrinted(hole.dip) /* TASKS.csv #3878 - one sign, one decimal */, v3: Math.round(hole.length), v4: toe ? tr(" — toe E {x} N {y} Elev {z}", blocked ? { x: "—", y: "—", z: "—" } : { x: toe.x.toFixed(0), y: toe.y.toFixed(0), z: toe.z.toFixed(0) }) : "" })}
      </div>
      {hole.parentId && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Kick-off {md} m on {parent}", { md: Math.round(hole.kickoffMd * 10) / 10, parent: parent?.name || "?" })}</div>}
      <PredictionLine hole={hole} />
      {expanded && (
        <div style={{ marginTop: 6, borderTop: "1px solid var(--color-divider)", paddingTop: 6 }}>
          {hole.prediction && !hole.prediction.beyond && <ProbableGradePlot prediction={hole.prediction} actual={activeActual(hole)?.values || null} />}
          <input placeholder={tr("Name")} value={hole.name || ""} onChange={(e) => onUpdate(hole.id, { name: e.target.value })} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", fontSize: "var(--font-size-base)", color: "var(--color-text)", marginBottom: 5 }} />
          <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>
            <NumField label="E" value={hole.x} onChange={(v) => onUpdate(hole.id, { x: v })} />
            <NumField label="N" value={hole.y} onChange={(v) => onUpdate(hole.id, { y: v })} />
            <NumField label={tr("Elev")} value={hole.z} onChange={(v) => onUpdate(hole.id, { z: v })} />
          </div>
          <div style={{ display: "flex", gap: 4, marginBottom: 5 }}>
            <NumField label={tr("Az° grid")} value={hole.azimuth} onChange={(v) => onUpdate(hole.id, { azimuth: v, azimuthEntered: undefined })} limit={wrapAz} />{/* #1729 — stored grid; an edit here is grid */}
            <NumField label={tr("Dip°")} value={hole.dip} onChange={(v) => onUpdate(hole.id, { dip: v })} limit={limitDip} />
            <NumField label={tr("Length m")} value={hole.length} onChange={(v) => onUpdate(hole.id, { length: v })} />
          </div>
          {hole.azimuthEntered && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Entered as {v}° {ref} ({date}).", { v: hole.azimuthEntered.value, ref: tr(hole.azimuthEntered.ref === "true" ? "true north" : "magnetic north"), date: hole.azimuthEntered.date })}</div>}
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5, fontSize: "var(--font-size-xs)", color: "var(--color-text-faint)" }}>{tr("Hole type")}{/* #2581 */}
            <input list={`htypes-${hole.id}`} value={hole.type || ""} placeholder={tr("e.g. as the collars: AC, RC, DD")} onChange={(e) => onUpdate(hole.id, { type: e.target.value })} aria-label={tr("Hole type")} style={{ flex: 1, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "3px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)" }} />
            <datalist id={`htypes-${hole.id}`}>{collarHoleTypes(collars).map((t) => <option key={t} value={t} />)}</datalist></label>
          <textarea placeholder={tr("Notes")} value={hole.notes || ""} onChange={(e) => onUpdate(hole.id, { notes: e.target.value })} rows={2} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", fontSize: "var(--font-size-sm)", color: "var(--color-text)", resize: "vertical" }} />
          {/* TASKS.csv #119 - drill-to-target solver and planned-vs-as-drilled comparison. `raw` is
              this row's already-built trace, so the panel never desurveys the planned hole again. */}
          <PlannedHoleTargeting hole={hole} onUpdate={onUpdate} plannedPts={raw} collars={collars} survey={survey} />
        </div>
      )}
    </div>
  );
}

const miniBtn = { width: 60, padding: "5px 0", borderRadius: 6, fontSize: "var(--font-size-sm)", cursor: "pointer", border: "1px solid var(--color-border-light)", background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)" };
