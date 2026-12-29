// TASKS.csv #811 — the Explicit surface tool: a named surface built ONLY from the geologist's own picks (clicked on
// hole traces or anything else in the 3D view) and the section lines drawn with its name; it passes exactly through
// every one of them (lib/explicitSurface.js) and rebuilds as soon as a pick or a tagged line changes. The result is an
// ordinary generated surface, so sections, volumes, export and "Solid blocks from surfaces" use it as they are.
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Crosshair, Move, Undo2, Redo2, Ellipsis, X as XIcon, Pencil } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import NameInSentence, { NAME_HERE } from "./NameInSentence.jsx"; // TASKS.csv #5867
import { LOO_MAX_POINTS, explicitPoints, sectionLinesOf, explicitTrustNotes /* #4207 */, weakBetween } from "../lib/explicitSurface.js"; // sectionLinesOf: #1691
import { fitExplicitSurfaceAsync, releaseExplicitSurface } from "../lib/explicitSurfaceClient.js"; // TASKS.csv #865; release: #5173
import { upperNeighbour, lowerNeighbour, pileBelow as pileBelowOf, meshHeightLookup, clampUnder, orderAgainst } from "../lib/pileTops.js"; // TASKS.csv #2921; lowerNeighbour: #3113; pileBelow: #3115
import { isopachBetween } from "../lib/isopach.js"; // TASKS.csv #3113
import { rasterColourFields } from "../lib/rasterColour.js"; // TASKS.csv #3113
import { f32ToB64 } from "../lib/base64.js"; // TASKS.csv #3113
import { tinSurface } from "../lib/tinSurface.js"; // TASKS.csv #1958
import { findOnTraceWorld, traceDirWorld } from "../lib/viewer/modelHelpers.js";
import { terrainGroundAt } from "../lib/viewer/geomath.js";
import { voxelCellAt } from "../lib/viewer/identify.js"; // TASKS.csv #1840
import { dragTarget, holeContacts, nearestContact, SNAP_REACH_M } from "../lib/explicitDrag.js"; // TASKS.csv #813; contacts: #868
import { mapContactPairs, mapSearchRefused, mapContactLines, dipGuideLines } from "../lib/explicitMapLines.js"; // TASKS.csv #817
import { mapTooLargeText } from "../lib/mapTooLarge.js"; // TASKS.csv #5924
import { imagePlane, rayPlane, facingCamera, densify3, medianApparentDip, sectionSnapTargets, constrainOnImage, groundProfileOnImage, nearestOnPolyline, pointOnSegment, insertPoint, splitAt, joinLines, extendTo } from "../lib/sectionDigitize3d.js"; // TASKS.csv #824 / #825 / #828
import { useAskCrs } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { useStore } from "../lib/store.jsx"; // TASKS.csv #828 — Undo / Redo
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — a build lands only in the project it was made for
import { confirmDestructive } from "../lib/confirmDestructive.js"; // TASKS.csv #885
import { faultNormalZ } from "../lib/explicitTrim.js"; // TASKS.csv #957
import { supportShadeFactors, compactHull } from "../lib/explicitSupport.js"; // TASKS.csv #977
import { downholeDipGuides, contactLikeTypes, guideTypeCounts } from "../lib/explicitDownhole.js"; // TASKS.csv #1002, #1037
import { unitOf, contactOf, layerLabel, unitSummary, splitByElevation, nextLayer, seedPicksFromTops, guessUnitFromName } from "../lib/explicitUnits.js"; // TASKS.csv #830 / #831 / #832; seed: #871
import { stackOrder, thicknessBetween, STEEP_DIP_DEG } from "../lib/stackOrder.js"; // TASKS.csv #873; thicknessBetween: #896
import { inputKey, terrainPrint, groundOfKey, sameBuild, statusForCurrentBuild, shapeFrame, onlyOneSection, explicitInputRows, INPUT_COLUMNS } from "../lib/explicitBuild.js"; // TASKS.csv #901; rows: #880
import { saveFile } from "../lib/desktop.js"; // TASKS.csv #880
import { eventPickOptions, defaultEventOption } from "../lib/downholeEvents.js"; // TASKS.csv #2317
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js"; // TASKS.csv #1550
import { toCsv, FORMULA_LEAD, crsCell } from "../lib/tabular.js"; // TASKS.csv #1082; crsCell: #1053
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { Squares, PanelFigures } from "./tileParts.jsx"; // TASKS.csv #5853
import { box, muted, amber, Pair, Head, Tick, Chips, num } from "../modules/viewer/panes/paneParts.jsx"; // TASKS.csv #5779
import { usePaneIntent } from "../lib/guide/usePaneIntent.js"; import { explicitIntent } from "../lib/guide/paneIntent.js"; // TASKS.csv #4033
import { fig, figuresOff } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import { shownMinute } from "../lib/localDate.js"; // TASKS.csv #5871

const MAX_POINTS = 800; // ~0.4 s to solve on a laptop (1,200 took 1.2 s); section lines are thinned to fit
// TASKS.csv #902 — the Unit select's "New unit..." value: a private-use character, not the NUL it used to be (a NUL byte made
// ripgrep / Grep treat this file as binary and skip it in searches)
const NEW_UNIT = "\uE000new";
const capital = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const foldHead = { cursor: "pointer", color: "var(--color-link)" };
const LINE_SPACING = 10; // m between the points taken along a drawn section line
const MAP_STEP = 25; // m between the points taken along a mapped contact (#817)


// TASKS.csv #861 — a scene mesh in world coordinates (E, N, elevation), for trimming at a fault
function worldMesh(mesh, o) {
  const p = mesh.geometry?.attributes?.position?.array || [], n = p.length / 3, w = new Float64Array(p.length);
  for (let i = 0; i < n; i++) { w[i * 3] = p[i * 3] + o.x; w[i * 3 + 1] = o.y - p[i * 3 + 2]; w[i * 3 + 2] = p[i * 3 + 1] + o.z; }
  return { positions: w, indices: mesh.geometry?.index ? Array.from(mesh.geometry.index.array) : Array.from({ length: n }, (_, i) => i) };
}
// +1 / -1: the side the fault's triangle normals point to / away from. For a dipping fault whose normals point up, the
// + side is above it: the hanging wall. -> { plus, minus } labels
// z: the fault's mean normal, vertical component (lib/explicitTrim.js faultNormalZ, computed in the worker since #957)
function faultSideLabels(z) {
  if (Math.abs(z) < 0.1 || Math.abs(z) > 0.995) return { plus: tr("Side A (+)"), minus: tr("Side B (−)") }; // vertical or flat: no hanging wall
  return z > 0 ? { plus: tr("Hanging-wall side"), minus: tr("Footwall side") } : { plus: tr("Footwall side"), minus: tr("Hanging-wall side") };
}

// 3D-view hits -> a pick (world E, N, elevation). On a lithology interval: the point on that hole's trace nearest the
// click, snapped to the nearer logged boundary of the interval unless snapping is off. On any other real feature
// (terrain, a surface, a voxel): the point hit. Never the view's flat fallback plane: that is not a contact.
function pickFromHits(hits, raycaster, sc, snap) {
  if (!hits.length) return null;
  const id = `pk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const lh = hits.find((h) => h.object.userData?.lithoRow);
  const row = lh?.object.userData.lithoRow;
  const t = row && sc.traces.current.find((tc) => tc.hole_id === row.hole_id);
  if (t && t.pts.length > 1) {
    let best = Infinity, md = Number(row.from);
    for (let i = 0; i < t.pts.length - 1; i++) {
      const a = t.pts[i], b = t.pts[i + 1], ab = [b.x - a.x, b.y - a.y, b.z - a.z], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      const q = lh.point, s = L2 > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * ab[0] + (q.y - a.y) * ab[1] + (q.z - a.z) * ab[2]) / L2)) : 0;
      const dd = Math.hypot(a.x + s * ab[0] - q.x, a.y + s * ab[1] - q.y, a.z + s * ab[2] - q.z);
      if (dd < best) { best = dd; md = a.md + s * (b.md - a.md); }
    }
    // TASKS.csv #868 — snap to the nearest logged CONTACT of the hole (where the unit changes; a same-unit logging split is
    // not one) within SNAP_REACH_M down-hole - it used to take the nearer end of whatever interval was hit, splits and all,
    // however far; the pick keeps the units either side
    const c = snap ? nearestContact(holeContacts(sc.litho, row.hole_id), md) : null;
    if (c) md = c.md;
    const w = findOnTraceWorld(t, md);
    if (w) return { id, x: w[0], y: w[1], z: w[2], hole_id: row.hole_id, md, src: c ? "boundary" : "trace", ...(c ? { above: c.above, below: c.below } : {}) };
  }
  const w = sc.worldPointFromHits(raycaster, hits);
  if (!w) return null;
  // TASKS.csv #1840 (review #1646, Kodiak) — a pick on a block model's face carries the value of the block it landed on: four
  // picks on a chargeability model's faces became a surface with nothing saying what values they sat on
  const vh = hits.find((h) => h.object.userData?.srcModel), o = sc.origin?.current;
  if (vh && o) {
    const e = vh.point.x + o.x, n = o.y - vh.point.z, z = vh.point.y + o.z;
    if (Math.hypot(e - w.x, n - w.y, z - w.z) < 0.5) {
      const m = vh.object.userData.srcModel, d = raycaster.ray.direction, step = 0.01 * Math.min(m.dx || 1, m.dy || 1, m.dz || 1, 1);
      const c = voxelCellAt(m, e + d.x * step, n - d.z * step, z + d.y * step);
      if (c) return { id, x: w.x, y: w.y, z: w.z, src: "point", onModel: { model: m.name, property: m.property || "", value: m.valueLabels?.[c.value] ?? (Number.isFinite(c.value) ? +c.value.toPrecision(4) : String(c.value)) } };
    }
  }
  return { id, x: w.x, y: w.y, z: w.z, src: "point" };
}

// a build result -> the explicit surface's generated surface: replaced in place (same id, so its list entry, style and
// relationships stay) or created the first time. Returns the surface id.
function upsertMesh(sc, def, res, info) {
  const o = sc.origin.current, P = res.positions;
  const pos = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { pos[i] = P[i] - o.x; pos[i + 1] = P[i + 2] - o.z; pos[i + 2] = o.y - P[i + 1]; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(res.indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  // TASKS.csv #977 — the part beyond the inputs' hull drawn darker (colour factors, so the surface's colour still shows)
  const shade = supportShadeFactors(P, res.supportHull);
  if (shade) geo.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const nVerts = P.length / 3, nTris = res.indices.length / 3;
  const tip = `${def.name} — explicit surface\n${res.n} points (${info.picks} picks, ${info.lines} section lines${info.mapLines ? `, ${info.mapLines} mapped contact lines` : ""}${info.guideLines ? `, ${info.guideLines} dip guide lines` : ""}${info.drawnLines ? `, ${info.drawnLines} lines on section images` : ""}${info.importedLines ? `, ${info.importedLines} imported DXF lines` : ""}${info.downholeGuide ? `, ${info.downholeGuide.lines} downhole dip guide lines (constructed)` : ""})`; // #1056
  const params = { tool: info.tin ? "triangulated points (Delaunay in plan through the picks and line vertices: no fit, no smoothing, nothing beyond the points)" : "explicit surface (thin-plate spline exactly through hand-picked contacts)", picks: info.picks, sectionLines: info.lines, sections: info.sections, lineSpacingM: info.spacing ? Math.round(info.spacing * 10) / 10 : null, points: res.n,
    mapContacts: (def.mapContacts || []).map((c) => c.units.join(" | ")), mapLines: info.mapLines || 0, dipGuide: info.guideLines ? { depthM: def.dipGuide?.depth, lines: info.guideLines, constructed: true } : null, // #817
    drawnLines: info.drawnLines || 0, importedLines: info.importedLines || 0, downholeGuide: info.downholeGuide || null, // #1056
    frame: res.follow ? `depth below the terrain, held within ${res.follow.lo.toFixed(1)}-${res.follow.hi.toFixed(1)} m` /* #4258 */ : res.frame.steep ? `over its best-fit plane (dip ${res.frame.dip.toFixed(1)}°)` : "elevation over the map", maxMisfitM: Number(res.residualMax.toExponential(2)), marginM: Math.round(res.margin),
    // TASKS.csv #857 / #870 — the quality figures (maxMisfitM is only solver health: the fit at the inputs is exact by construction)
    ...(res.leftOut ? { picksLeftOut: res.leftOut } : {}), ...(res.maxOffM > 0.005 ? { maxOffPicksM: Number(res.maxOffM.toFixed(2)) } : {}), ...(res.follow?.heldPct > 0 ? { heldPct: Math.max(1, Math.round(res.follow.heldPct)) } : {}), // #5503
    looRmsM: res.quality.looRmsM == null ? null : Number(res.quality.looRmsM.toFixed(2)), looObserved: res.quality.looObserved ?? null, looConstructed: res.quality.looConstructed ?? null, looMaxM: res.quality.looMaxM == null ? null : Number(res.quality.looMaxM.toFixed(2)),
    overshootM: Number(res.quality.overshootM.toFixed(1)), extrapolatedPct: Math.round(res.quality.beyondPct), furthestFromInputM: Math.round(res.quality.furthestM), cutAtTerrain: res.groundCut > 0, builtAt: new Date().toISOString(),
    ...(res.trend ? { trend: { name: info.trendName || null, ratio: Number(res.trend.ratio.toFixed(2)), alongAzimuthDeg: Math.round(res.trend.azimuthDeg) } } : {}), // TASKS.csv #881
    builtKey: info.key, // TASKS.csv #886 — saved with the surface, so a reopened project does not rebuild (and dirty) it
    supportHull: compactHull(res.supportHull) }; // TASKS.csv #977 — a reopened project shades the extrapolated part from it
  sc.activity.current = Date.now();
  const old = def.surfaceId && sc.meshes.current[def.surfaceId];
  if (old) {
    old.geometry.dispose();
    old.geometry = geo;
    old.material.color?.set(def.color);
    if (!!old.material.vertexColors !== !!shade) { old.material.vertexColors = !!shade; old.material.needsUpdate = true; } // #977
    old.userData = { ...old.userData, tip, builtKey: info.key, shadeFactors: !!shade }; // builtKey: #828
    old.material.polygonOffset = !!res.follow; old.material.polygonOffsetFactor = -2; old.material.polygonOffsetUnits = -2; // #4701 — ahead of the ground it lies on
    // TASKS.csv #879 — a rebuild replaces the mesh, so any hand-edit record of the old one goes with it
    sc.setSurfaces((p) => p.map((s) => (s.id === def.surfaceId ? { ...s, name: def.name, vertexCount: nVerts, faceCount: nTris, params, edited: false, editCount: 0, edits: [] } : s)));
    return def.surfaceId;
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: def.color, vertexColors: !!shade, side: THREE.DoubleSide, transparent: true, opacity: 0.75, polygonOffset: !!res.follow, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); // #4701
  mesh.userData = { tip, builtKey: info.key, shadeFactors: !!shade }; // builtKey: #828; shadeFactors: #977
  sc.group.current?.add(mesh);
  const id = def.surfaceId || `impl_${Date.now()}_explicit`; // #828: new surfaces carry their mesh id from the start
  sc.meshes.current[id] = mesh;
  sc.setSurfaces((p) => [...p, { id, name: def.name, visible: true, vertexCount: nVerts, faceCount: nTris, type: "explicit_surface", relationships: [], params }]);
  return id;
}

export default function ExplicitSurfacePanel({ surfaces = [] /* #861 */, tracesSeq = 0 /* #888 */, trend = null /* #881 */, topsOfUnit = null /* #871 */, defs: rawDefs, setDefs, sections, terrain, mapLayers, surfaceStructures, sectionImages = [], unitChoices, loggedUnits = [] /* #1547 */ = [] /* #831 */, onDigitizeImage, pickFor, setPickFor, snap, setSnap, scene: sc, onRemove, askPrompt, pBtn, smallSel, numInput }) {
  // TASKS.csv #899 — a definition saved without picks / lines (hand-edited or from an older build) reads as empty, not a crash
  const defs = useMemo(() => (rawDefs || []).map((d) => (Array.isArray(d.picks) && (d.lines == null || Array.isArray(d.lines)) ? d : { ...d, picks: Array.isArray(d.picks) ? d.picks : [], lines: Array.isArray(d.lines) ? d.lines : [] })), [rawDefs]);
  const hasTerrain = !!terrain?.bbox;
  const groundAt = (x, y) => terrainGroundAt(terrain, x, y); // TASKS.csv #927 — NaN outside the terrain or over its fill
  // 3D clicks reach this panel through the view's click ref while it is open; closing it stops picking
  useEffect(() => {
    sc.clickRef.current = (hits, raycaster) => {
      if (digRef.current.drawing) { digRef.current.add(raycaster); return; } // #824 — drawing a line on a section image
      // TASKS.csv #883 — a click that lands on this surface's own mesh is not a contact (it used to add a "3D point" there)
      const own = defRef.current?.id === pickFor && defRef.current.surfaceId ? sc.meshes.current[defRef.current.surfaceId] : null;
      const pick = pickFromHits(own ? hits.filter((h) => h.object !== own && h.object.parent !== own) : hits, raycaster, sc, snap);
      if (pick) setDefs((p) => p.map((d) => (d.id === pickFor ? { ...d, picks: [...(d.picks || []), pick] } : d)));
      if (pick?.onModel) setStatus({ ok: true, text: tr("Picked on \"{model}\": the block there is {prop} {v}. The pick sits on the block's face as drawn, not on an interpolated value.", { model: pick.onModel.model, prop: pick.onModel.property || tr("value"), v: pick.onModel.value }) }); // #1840
    };
  }, [sc, snap, pickFor, setDefs]);
  useEffect(() => () => { sc.clickRef.current = null; setPickFor(null); releaseExplicitSurface(); }, []); // on unmount only; the worker lets go of the terrain and fault it kept (#5173)
  const [selId, setSelId] = useState(defs[0]?.id || "");
  const oldGround = (d) => { const was = groundOfKey((d.surfaceId && sc.meshes.current[d.surfaceId]?.userData?.builtKey) || d.builtKey); return !!was && was !== terrainPrint(terrain); }; // TASKS.csv #4700
  const def = defs.find((d) => d.id === selId) || defs[0] || null;
  const [status, setStatus] = useState(null); // { ok, text }
  const [showPicks, setShowPicks] = useState(null); // null: open while the surface has few picks (TASKS.csv #864)
  const update = (patch) => setDefs((p) => p.map((d) => (d.id === def.id ? { ...d, ...patch } : d)));
  // TASKS.csv #866 — holes picked more than once (on an inclined hole the stacked-point test cannot see it)
  const dupHoles = useMemo(() => { const m = new Map(); for (const p of def?.picks || []) if (p.hole_id) m.set(p.hole_id, (m.get(p.hole_id) || 0) + 1); return new Map([...m].filter(([, n]) => n > 1)); }, [def?.picks]);
  // TASKS.csv #861 — fault choices: every other generated surface (faults first); side names from the fault's normal
  const surfaceNames = useMemo(() => surfaceOptionLabels(surfaces || []), [surfaces]); // TASKS.csv #1550
  const faultChoices = useMemo(() => (surfaces || []).filter((x) => x.id !== def?.surfaceId && x.visible !== false).sort((a, b) => (b.type === "fault") - (a.type === "fault")), [surfaces, def?.surfaceId]);
  const sideLabels = useMemo(() => {
    const m = def?.boundedBy && sc.meshes.current[def.boundedBy.surfaceId];
    return m ? faultSideLabels(faultNormalZ(worldMesh(m, sc.origin.current))) : { plus: tr("Side A (+)"), minus: tr("Side B (−)") };
  }, [def?.boundedBy, surfaces, sc]); // surfaces: the fault may have been rebuilt
  const otherBlock = () => askPrompt(tr("Name of the surface for the other block:"), `${def.name} — ${def.boundedBy.side > 0 ? sideLabels.minus : sideLabels.plus}`, (name) => {
    const n = (name || "").trim();
    if (!n) return;
    const id = `expl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setDefs((p) => [...p, { id, name: n, color: def.color, picks: [], margin: def.margin, resolution: def.resolution || 80, cutAtTerrain: def.cutAtTerrain, shape: def.shape || "auto", unit: unitOf(def), contact: contactOf(def), layer: def.layer || "", boundedBy: { surfaceId: def.boundedBy.surfaceId, side: -def.boundedBy.side }, surfaceId: `impl_${Date.now()}_explicit_${Math.random().toString(36).slice(2, 6)}`, builtKey: null }]);
    setSelId(id); setPickFor(id);
  });
  const picksOpen = showPicks ?? (pickFor === def?.id && (def?.picks?.length || 0) < 6); // while picking, where the last one landed is in sight (#883)
  const [more, setMore] = useState(false), [showLines, setShowLines] = useState(null);
  // TASKS.csv #871 — the unit's logged tops (the surface's unit, else its name) and which holes already carry a pick
  const seedUnit = def ? unitOf(def) || def.name : "";
  const seedInfo = useMemo(() => (def && topsOfUnit && seedUnit ? topsOfUnit(seedUnit) : null), [def, seedUnit, topsOfUnit]);
  const pickedHoles = useMemo(() => new Set((def?.picks || []).filter((p) => p.hole_id).map((p) => p.hole_id)), [def?.picks]);
  // TASKS.csv #2921 — the next explicit top up in the pile, by the order the holes give (each top was fitted alone and crossed its
  // neighbours under 19-85 of 215 holes on the WA iron block); a top's lower contact, a fault block or a TIN is left as it is
  const pileTop = useMemo(() => {
    if (!def || !seedInfo?.pile || seedInfo.base || contactOf(def) !== "upper" || def.boundedBy || def.tin) return null;
    const cands = defs.filter((d) => d.id !== def.id && contactOf(d) === "upper" && d.surfaceId && !d.boundedBy).map((d) => ({ unit: unitOf(d), id: d.id, name: d.name, surfaceId: d.surfaceId }));
    return upperNeighbour(seedInfo.pile, seedUnit, cands);
  }, [def, seedInfo, defs, seedUnit]);
  // TASKS.csv #3113 — the next explicit top DOWN in the pile (the holes' order), for the thickness map from this top to it
  const pileBase = useMemo(() => {
    if (!def?.surfaceId || !seedInfo?.pile || contactOf(def) !== "upper" || def.boundedBy) return null;
    const cands = defs.filter((d) => d.id !== def.id && contactOf(d) === "upper" && d.surfaceId && !d.boundedBy).map((d) => ({ unit: unitOf(d), id: d.id, name: d.name, surfaceId: d.surfaceId }));
    return lowerNeighbour(seedInfo.pile, seedUnit, cands);
  }, [def, seedInfo, defs, seedUnit]);
  const absentNew = (seedInfo?.absent || []).filter((t) => !pickedHoles.has(t.hole_id));
  const seedAbsent = () => {
    if (!def || !absentNew.length) return;
    const stamp = Date.now();
    const r = seedPicksFromTops(def.picks, absentNew, (hole, md) => { const t = sc.traces.current.find((tc) => tc.hole_id === hole); return t ? findOnTraceWorld(t, md) : null; }, (i) => `pk_${stamp}_z${i}`);
    if (r.picks.length) update({ picks: [...(def.picks || []), ...r.picks.map((pk) => ({ ...pk, absent: true }))] });
    setSeedNote(tr("Added {n} zero-thickness pick(s): holes that pass from a unit above {unit} straight into one under it, at that contact.", { n: r.picks.length, unit: seedUnit })
      + (r.noTrace ? ` ${tr("{n} hole(s) are not drawn (no survey or collar).", { n: r.noTrace })}` : ""));
  };
  const [seedNote, setSeedNote] = useState(null);
  useEffect(() => { setSeedNote(null); }, [def?.id]); // TASKS.csv #3771 — another surface's 'Added 25 pick(s)...' sat above this surface's own count
  // TASKS.csv #2317 — a layer of depth picks by code (regolith events: BOCO, TOFR, ...): one pick per hole at that code's depth
  const { customLayers: storeCustomLayers, startProjectJob /* #3953 */ } = useStore();
  const eventOpts = useMemo(() => eventPickOptions(storeCustomLayers), [storeCustomLayers]);
  const [eventKey, setEventKey] = useState("");
  const eventOpt = eventOpts.find((o) => o.key === eventKey) || defaultEventOption(eventOpts, def ? unitOf(def) || def.name : "");
  const seedEvents = () => {
    if (!def || !eventOpt) return;
    const stamp = Date.now();
    const r = seedPicksFromTops(def.picks, eventOpt.tops, (hole, md) => { const t = sc.traces.current.find((tc) => tc.hole_id === hole); return t ? findOnTraceWorld(t, md) : null; }, (i) => `pk_${stamp}_${i}`);
    if (r.picks.length) update({ picks: [...(def.picks || []), ...r.picks.map((pk) => ({ ...pk, src: "event", event: eventOpt.code }))] });
    setSeedNote(tr("Added {n} pick(s) at {code} ({layer}).", { n: r.picks.length, code: eventOpt.code, layer: eventOpt.layerName }) + (r.had ? ` ${tr("{n} hole(s) already had a pick and were left as they were.", { n: r.had })}` : "")
      + (r.noTrace ? ` ${tr("{n} hole(s) are not drawn (no survey or collar).", { n: r.noTrace })}` : ""));
  };
  // TASKS.csv #3771 — a Lower contact gets its seed too, one pick per hole; #5854: at the bases found on their own (lib/modellingCodes.js
  // basesForCode), no longer at the end of the logged tops' runs, and the note counts the holes left out and says why
  const noBase = (() => { // in the note's first sentence: the panel shows that one, the rest is its tooltip
    const k = seedInfo?.leftOut; if (!k) return null;
    const why = [k.holeEnd ? tr("{n} end inside it", { n: k.holeEnd }) : null, k.gap ? tr("{n} above an unlogged gap", { n: k.gap }) : null,
      k.belowRole ? tr("{n} above a cross-cutting unit, overburden or core loss", { n: k.belowRole }) : null, k.younger ? tr("{n} above a younger unit", { n: k.younger }) : null].filter(Boolean);
    return why.length ? { m: k.holeEnd + k.gap + k.belowRole + k.younger, why: why.join("; ") } : null;
  })();
  const seedBases = () => {
    if (!def || !seedInfo) return;
    const stamp = Date.now();
    const r = seedPicksFromTops(def.picks, seedInfo.bases, (hole, md) => { const t = sc.traces.current.find((tc) => tc.hole_id === hole); return t ? findOnTraceWorld(t, md) : null; }, (i) => `pk_${stamp}_${i}`);
    if (r.picks.length) update({ picks: [...(def.picks || []), ...r.picks] });
    setSeedNote((noBase ? tr("Added {n} pick(s) at the logged bases of {unit}; no base in {m} hole(s): {why}.", { n: r.picks.length, unit: seedUnit, ...noBase }) : tr("Added {n} pick(s) at the logged bases of {unit}.", { n: r.picks.length, unit: seedUnit })) + (r.had ? ` ${tr("{n} hole(s) already had a pick and were left as they were.", { n: r.had })}` : "") + (r.noTrace ? ` ${tr("{n} hole(s) are not drawn (no survey or collar).", { n: r.noTrace })}` : ""));
  };
  const seedTops = () => {
    if (!def || !seedInfo) return;
    const stamp = Date.now();
    const r = seedPicksFromTops(def.picks, seedInfo.tops, (hole, md) => { const t = sc.traces.current.find((tc) => tc.hole_id === hole); return t ? findOnTraceWorld(t, md) : null; }, (i) => `pk_${stamp}_${i}`);
    if (r.picks.length) update({ picks: [...(def.picks || []), ...r.picks] });
    const k = seedInfo.skipped, why = [k.belowRole ? tr("{n} under casing or a cross-cutting unit", { n: k.belowRole }) : null, k.underOverburden ? tr("{n} directly under overburden (the base of overburden: seed the overburden unit itself for it)", { n: k.underOverburden }) : null, k.holeStart ? tr("{n} at a hole start", { n: k.holeStart }) : null,
      k.gap ? tr("{n} below an unlogged gap", { n: k.gap }) : null, k.olderAbove ? tr("{n} below an older unit", { n: k.olderAbove }) : null].filter(Boolean); // underOverburden: #1684
    if (seedInfo.base) { // TASKS.csv #1684 — the base of overburden, one pick per hole where it ends on a logged unit
      setSeedNote(tr("Added {n} pick(s) at the logged base of {unit}.", { n: r.picks.length, unit: seedUnit }) + (r.had ? ` ${tr("{n} hole(s) already had a pick and were left as they were.", { n: r.had })}` : "")
        + (r.noTrace ? ` ${tr("{n} hole(s) are not drawn (no survey or collar).", { n: r.noTrace })}` : "") + (k.holeEnd ? ` ${tr("{n} hole(s) end inside {unit} or have an unlogged gap under it: no base there.", { n: k.holeEnd, unit: seedUnit })}` : ""));
      return;
    }
    setSeedNote(tr("Added {n} pick(s) at the logged tops of {unit}.", { n: r.picks.length, unit: seedUnit }) + (r.had ? ` ${tr("{n} hole(s) already had a pick and were left as they were.", { n: r.had })}` : "")
      + (r.noTrace ? ` ${tr("{n} hole(s) are not drawn (no survey or collar).", { n: r.noTrace })}` : "") + (why.length ? ` ${tr("Not tops of {unit}: {why}.", { unit: seedUnit, why: why.join("; ") })}` : ""));
  };
  // TASKS.csv #878 — keep the current build as a frozen version: a copy of the mesh in the surface list, and the live
  // surface marked as superseding it (the #93 version chain, so the list shows v1 / v2 and the versions can be compared)
  const [keptNote, setKeptNote] = useState(null);
  const keepVersion = () => {
    const live = def && surfaces.find((s) => s.id === def.surfaceId), mesh = def?.surfaceId && sc.meshes.current[def.surfaceId];
    if (!live || !mesh) return;
    const at = new Date().toISOString(), id = `impl_${Date.now()}_kept`;
    const copy = new THREE.Mesh(mesh.geometry.clone(), mesh.material.clone());
    copy.userData = { tip: `${def.name} — version kept ${shownMinute(at)}` };
    sc.group.current?.add(copy);
    sc.meshes.current[id] = copy;
    const p = { ...(live.params || {}) }; delete p.builtKey; // a frozen copy never rebuilds
    sc.setSurfaces((list) => [...list.map((s) => (s.id === live.id ? { ...s, supersedes: id } : s)),
      { ...live, id, name: tr("{name} (kept {at})", { name: def.name, at: shownMinute(at) }), type: "explicit_surface_kept", relationships: [], params: { ...p, keptAt: at, keptFrom: def.name, picksWhenKept: (def.picks || []).length }, supersedes: live.supersedes, accepted: false }]);
    setKeptNote(tr("Kept this build as a version in the surface list; this surface now supersedes it."));
  };
  const pickLabel = (p) => `${p.hole_id ? tr("{hole} at {md} m ({how})", { hole: p.hole_id, md: Number(p.md).toFixed(1), how: p.absent ? tr("{above} | {below}, {unit} not logged", { above: p.above, below: p.below, unit: seedUnit }) /* #2921 */ : p.above ? `${p.above} | ${p.below}` : p.src === "event" ? tr("depth pick {code}", { code: p.event }) /* #2317 */ : p.src === "boundary" ? tr("logged contact") : tr("on the trace") }) : p.onModel ? tr("3D point on {model} ({prop} {v})", { model: p.onModel.model, prop: p.onModel.property || tr("value"), v: p.onModel.value }) : tr("3D point")} · ${Math.round(p.z)} m`; // onModel: #1840
  const keepShallowest = () => { const best = new Map(); for (const p of def.picks) if (p.hole_id && (!best.has(p.hole_id) || p.md < best.get(p.hole_id).md)) best.set(p.hole_id, p); update({ picks: def.picks.filter((p) => !p.hole_id || best.get(p.hole_id) === p) }); };
  // TASKS.csv #817 — mapped contacts (draped on the terrain) and their dip guides as further hard lines
  const polys = useMemo(() => (mapLayers || []).filter((l) => l.geomType === "polygon"), [mapLayers]);
  // TASKS.csv #872 — mapped faults: line features whose attributes name a fault / thrust / shear (the Model-from-map rule)
  const faultLines = useMemo(() => (mapLayers || []).filter((l) => l.geomType === "line" || l.geomType === "polyline").flatMap((l) => (l.features || [])
    .filter((f) => Object.values(f.attributes || {}).some((v) => /fault|thrust|shear/i.test(String(v)))).flatMap((f) => (f.parts || [f.geometry]).filter((g) => Array.isArray(g) && g.length > 1))), [mapLayers]);
  const bedding = useMemo(() => (surfaceStructures || []).flatMap((s) => s.rows || []).filter((r) => r.cls === "bedding").map((r) => ({ x: r.x, y: r.y, dip: r.dip, dipDir: r.dipDir })), [surfaceStructures]);
  const mapPart = useMemo(() => { try { // TASKS.csv #898 — a failure is reported, it does not close the 3D View tab
    if (!def?.mapContacts?.length || !hasTerrain) return { lines: [], guides: null, missing: (def?.mapContacts || []).length && !hasTerrain ? def.mapContacts.length : 0, offTerrain: 0 };
    let missing = 0, offTerrain = 0;
    const lines = [];
    for (const c of def.mapContacts) {
      const layer = polys.find((l) => l.id === c.layerId);
      const r = layer ? mapContactLines(layer, c.field, c.units, groundAt, { step: MAP_STEP }) : null;
      if (!r?.lines.length) { missing++; continue; }
      offTerrain += r.offTerrain;
      lines.push(...r.lines);
    }
    // #872 — the units' own readings and readings on this side of the faults only, unless the geologist allows the others
    const unitPolys = def.dipGuide?.otherUnits ? null : def.mapContacts.flatMap((c) => { const layer = polys.find((l) => l.id === c.layerId); return (layer?.features || []).filter((f) => c.units.map(String).includes(String(f.attributes?.[c.field] ?? "").trim())).map((f) => f.parts || [f.geometry]); });
    const g = def.dipGuide?.on && lines.length ? dipGuideLines(lines, { unitPolys, faults: def.dipGuide?.acrossFaults ? [] : faultLines, measurements: bedding, depthM: Number(def.dipGuide.depth) || 100, radiusM: Number.isFinite(Number(def.dipGuide.radius)) && def.dipGuide.radius !== "" ? Number(def.dipGuide.radius) : 500 }) : null;
    return { lines, guides: g, missing, offTerrain };
  } catch (e) { return { lines: [], guides: null, missing: (def?.mapContacts || []).length, offTerrain: 0, error: e.message || String(e) }; } // #898
  }, [def?.mapContacts, def?.dipGuide, polys, bedding, hasTerrain, terrain, faultLines]); // groundAt reads terrain
  // TASKS.csv #824 — lines digitized on section images in the 3D view: hard lines too (a point every 10 m along them)
  const drawn = useMemo(() => { try { return (def?.lines || []).filter((l) => l.pts?.length >= 2).map((l) => ({ ref: `drawn ${l.id}`, src: "drawn", pts: densify3(l.pts, LINE_SPACING) })); } catch { return []; } }, [def?.lines]); // try: #898
  // TASKS.csv #856 — each pick on a hole carries the hole's direction there, so a pick set taken along one drill section is
  // recognized as such (its best-fit plane is the section, not the contact)
  // TASKS.csv #888 — a pick on a hole is a DEPTH on that hole: it is placed on the hole's CURRENT trace at every build, so
  // a survey re-import, collar correction or desurvey-method change moves it with the hole (the stored x / y / z is the
  // record of where it was picked); moved: how many moved more than 0.5 m, and the largest move
  const ep = useMemo(() => { try { // try: #898 — on a failure the build is refused with the reason (tooMany carries any refusal)
    if (!def) return null;
    let moved = 0, maxMove = 0;
    const withDir = { ...def, picks: (def.picks || []).map((p) => {
      const t = p.hole_id && Number.isFinite(p.md) && sc.traces.current.find((tc) => tc.hole_id === p.hole_id);
      if (!t) return p;
      const dir = traceDirWorld(t, p.md), w = findOnTraceWorld(t, p.md);
      const q = w ? { ...p, x: w[0], y: w[1], z: w[2] } : p;
      const d = w ? Math.hypot(w[0] - p.x, w[1] - p.y, w[2] - p.z) : 0;
      if (d > 0.5) { moved++; maxMove = Math.max(maxMove, d); }
      return dir ? { ...q, dir } : q;
    }) };
    // TASKS.csv #1002 — each pick on a hole takes the attitude measured on the core there (constructed lines through it)
    // #1037 — type "contact" (the default) = the log's contact / bedding codes; "" = any type, only when chosen
    const gType = def.downholeGuide?.type ?? "contact";
    const gTypes = gType === "contact" ? contactLikeTypes((sc.structure || []).map((r) => r.value)) : gType ? [gType] : [];
    const dg = !def.downholeGuide?.on ? null : gType === "contact" && !gTypes.length ? { lines: [], used: [], unmatched: 0, noContactTypes: true }
      : downholeDipGuides(withDir.picks, sc.structure || [], { types: gTypes, windowM: Number(def.downholeGuide.windowM) || 3, reachM: Number(def.downholeGuide.reachM) || 25 });
    return { ...explicitPoints(withDir, sections, { spacing: LINE_SPACING, maxPoints: MAX_POINTS, extraLines: [...drawn, ...mapPart.lines, ...(mapPart.guides?.lines || []), ...(dg?.lines || [])] }), moved, maxMove, downhole: dg };
  } catch (e) { return { tooMany: tr("The surface's inputs could not be read: {e}", { e: e.message || String(e) }), points: [], picks: 0, lines: 0, sections: 0, mapLines: 0, guideLines: 0, drawnLines: 0, moved: 0, maxMove: 0 }; }
  }, [def, sections, mapPart, drawn, sc, tracesSeq]); // sc.structure: #1002
  const [mapLayerId, setMapLayerId] = useState("");
  const mapLayer = polys.find((l) => l.id === mapLayerId) || polys[0] || null;
  const fieldsOf = (l) => (l?.fields || []);
  const [mapField, setMapField] = useState("");
  const unitField = fieldsOf(mapLayer).includes(mapField) ? mapField : (mapLayer?.styleField || fieldsOf(mapLayer)[0] || "");
  const pairs = useMemo(() => { try { return mapContactPairs(mapLayer, unitField); } catch { return []; } }, [mapLayer, unitField]);
  const refused = useMemo(() => { try { return mapSearchRefused(mapLayer, unitField); } catch { return null; } }, [mapLayer, unitField]); // #5924
  const [pairKey, setPairKey] = useState("");
  const pair = pairs.find((p) => p.units.join("|") === pairKey) || pairs[0] || null;

  // TASKS.csv #813 — "Edit picks": a press within 10 px of one of this surface's picks drags it (the view does not orbit);
  // its point in the overlay follows the mouse and the surface rebuilds once on release
  const [editing, setEditing] = useState(false);
  const defRef = useRef(def);
  defRef.current = def;
  // TASKS.csv #3115 — the status line is the selected surface's own: each surface's last message is kept, so opening another whose build
  // is current (nothing rebuilds, nothing is said) no longer shows the previous surface's text under it, as after a pile rebuild
  const statusOf = useRef(new Map()), statusSeen = useRef(null), builtStatusOf = useRef(new Map()); // builtStatusOf: #5348
  if (status !== statusSeen.current) { statusSeen.current = status; if (status && def?.id) statusOf.current.set(def.id, status); }
  if (status?.built && def?.id && statusOf.current.get(def.id) === status) builtStatusOf.current.set(def.id, status); // #5348
  const shownStatus = def ? statusOf.current.get(def.id) ?? null : null;
  const sectionImagesRef = useRef(sectionImages); // #824
  sectionImagesRef.current = sectionImages;
  useEffect(() => {
    if (!editing || !def) { sc.dragHookRef.current = null; return undefined; }
    sc.dragHookRef.current = (e, mx, my) => {
      const d = defRef.current, cam = sc.camera.current, dom = sc.renderer.current?.domElement;
      if ((!d?.picks?.length && !d?.lines?.length) || !cam || !dom) return false; // lines: #824 / #825 — a surface drawn only on sections has no picks
      const o = sc.origin.current, rect = dom.getBoundingClientRect(), v = new THREE.Vector3();
      // TASKS.csv #828 — line tools: insert a point, split, join, extend (Move is the drag below)
      const tool = lineToolRef.current;
      if (tool !== "move") {
        const lines = d.lines || [];
        const scrOf = (p) => { v.set(p.x - o.x, p.z - o.z, o.y - p.y).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]; };
        const nearVertex = () => { let best = 10, r = null; lines.forEach((ln, a) => ln.pts.forEach((p, b) => { const q = scrOf(p); if (!q) return; const dd = Math.hypot(q[0] - mx, q[1] - my); if (dd < best) { best = dd; r = { li: a, vi: b }; } })); return r; };
        const nearSegment = (polys) => { let best = 8, r = null; polys.forEach((pts, a) => { const S = pts.map(scrOf); if (S.some((x) => !x)) return; const n = nearestOnPolyline(S, [mx, my]); if (n && n.d < best) { best = n.d; r = { li: a, i: n.i, t: n.t }; } }); return r; };
        const endOf = (h) => (h ? (h.vi === 0 ? "start" : h.vi === lines[h.li].pts.length - 1 ? "end" : null) : null);
        const newId = () => `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const setLines = (fn) => setDefs((p) => p.map((x) => (x.id === d.id ? { ...x, lines: fn(x.lines || []) } : x)));
        if (tool === "insert") {
          const sg = nearSegment(lines.map((l) => l.pts));
          if (!sg) return false;
          const q = pointOnSegment(lines[sg.li].pts, sg.i, sg.t);
          setLines((L) => L.map((ln, a) => (a === sg.li ? { ...ln, pts: insertPoint(ln.pts, sg.i, q) } : ln)));
          setToolHint(tr("Point added."));
          return true;
        }
        if (tool === "split") {
          const h = nearVertex();
          if (!h) return false;
          const parts = splitAt(lines[h.li].pts, h.vi);
          if (!parts) { setToolHint(tr("Split: click a point in the middle of a line, not an end.")); return true; }
          setLines((L) => L.flatMap((ln, a) => (a === h.li ? [{ ...ln, pts: parts[0] }, { ...ln, id: newId(), pts: parts[1] }] : [ln])));
          setToolHint(tr("Split into two lines."));
          return true;
        }
        if (tool === "join") {
          const h = nearVertex(), end = endOf(h);
          if (!h) return false;
          if (!end) { setToolHint(tr("Join: click the END of a line.")); return true; }
          const first = pendRef.current;
          if (!first) { pendRef.current = { id: lines[h.li].id, end }; setToolHint(tr("Join: now click an end of the line to join it to.")); return true; }
          const a = lines.find((l) => l.id === first.id), b = lines[h.li];
          pendRef.current = null;
          if (!a || a.id === b.id || a.imageId !== b.imageId) { setToolHint(tr("Join: pick the ends of two different lines on the same image.")); return true; }
          const joined = joinLines(a.pts, first.end, b.pts, end);
          setLines((L) => L.filter((l) => l.id !== b.id).map((l) => (l.id === a.id ? { ...l, pts: joined } : l)));
          setToolHint(tr("Joined into one line."));
          return true;
        }
        if (tool === "extend") {
          const first = pendRef.current;
          if (!first) {
            const h = nearVertex(), end = endOf(h);
            if (!h) return false;
            if (!end) { setToolHint(tr("Extend: click the END of a line.")); return true; }
            pendRef.current = { id: lines[h.li].id, end };
            setToolHint(tr("Extend: now click the line it should reach (another line on this image, or the ground)."));
            return true;
          }
          const a = lines.find((l) => l.id === first.id), im = a && (sectionImagesRef.current || []).find((x) => x.id === a.imageId);
          if (!a || !im) { pendRef.current = null; return true; }
          const pl = imagePlane(im.corners);
          const ground = groundAtRef.current ? groundProfileOnImage(pl, groundAtRef.current, 200) : [];
          const targets = [...(allDefsRef.current || []).flatMap((x) => (x.lines || []).filter((l) => l.imageId === a.imageId && l.id !== a.id).map((l) => l.pts)), ...(ground.length ? [ground] : [])];
          const sg = nearSegment(targets);
          if (!sg) { setToolHint(tr("Extend: click on another line on this image, or on the ground.")); return true; }
          const out = extendTo(a.pts, first.end, targets[sg.li], pl);
          pendRef.current = null;
          setLines((L) => L.map((l) => (l.id === a.id ? { ...l, pts: out } : l)));
          setToolHint(tr("Extended."));
          return true;
        }
        return false;
      }
      let hit = -1, bestPx = 10;
      d.picks.forEach((p, i) => {
        v.set(p.x - o.x, p.z - o.z, o.y - p.y).project(cam);
        if (v.z > 1) return; // behind the camera
        const px = Math.hypot((v.x + 1) / 2 * rect.width - mx, (1 - v.y) / 2 * rect.height - my);
        if (px < bestPx) { bestPx = px; hit = i; }
      });
      if (hit < 0) {
        // TASKS.csv #824 — a vertex of a line digitized on a section image: it slides on that image's plane
        let li = -1, vi = -1, bestL = 10;
        (d.lines || []).forEach((ln, a) => ln.pts.forEach((p, b) => {
          v.set(p.x - o.x, p.z - o.z, o.y - p.y).project(cam);
          if (v.z > 1) return;
          const px = Math.hypot((v.x + 1) / 2 * rect.width - mx, (1 - v.y) / 2 * rect.height - my);
          if (px < bestL) { bestL = px; li = a; vi = b; }
        }));
        const im = li >= 0 && (sectionImagesRef.current || []).find((x) => x.id === d.lines[li].imageId);
        if (!im) return false;
        if (e.altKey) { // #825 — Alt + click a line's point: delete it (a line left with one point goes)
          setDefs((p) => p.map((x) => (x.id === d.id ? { ...x, lines: x.lines.map((ln, a) => (a === li ? { ...ln, pts: ln.pts.filter((_, b) => b !== vi) } : ln)).filter((ln) => ln.pts.length >= 2) } : x)));
          return true;
        }
        const pl = imagePlane(im.corners), rayL = new THREE.Raycaster();
        let movedL = null;
        const onMoveL = (ev) => {
          const r = dom.getBoundingClientRect();
          rayL.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), cam);
          const w = rayPlane([rayL.ray.origin.x + o.x, o.y - rayL.ray.origin.z, rayL.ray.origin.y + o.z], [rayL.ray.direction.x, -rayL.ray.direction.z, rayL.ray.direction.y], pl);
          if (!w) return;
          movedL = { x: w[0], y: w[1], z: w[2] };
          showHover({ p: movedL, snapped: false }); // #890
        };
        const onUpL = () => {
          dom.removeEventListener("pointermove", onMoveL); dom.removeEventListener("pointerup", onUpL); dom.removeEventListener("pointercancel", onUpL);
          try { dom.releasePointerCapture(e.pointerId); } catch { /* already released */ }
          showHover(null);
          if (movedL) setDefs((p) => p.map((x) => (x.id === d.id ? { ...x, lines: x.lines.map((ln, a) => (a === li ? { ...ln, pts: ln.pts.map((q, b) => (b === vi ? movedL : q)) } : ln)) } : x)));
        };
        dom.setPointerCapture(e.pointerId);
        dom.addEventListener("pointermove", onMoveL); dom.addEventListener("pointerup", onUpL); dom.addEventListener("pointercancel", onUpL);
        return true;
      }
      // TASKS.csv #913 — Alt + click deletes a PICK too, whatever it is snapped to (Matt: "I'm not able to delete points
      // snapped to logged contacts"): only line points had the Alt branch, so an Alt + click on a pick started a drag
      if (e.altKey) {
        const gone = d.picks[hit];
        setDefs((p) => p.map((x) => (x.id === d.id ? { ...x, picks: x.picks.filter((q) => q.id !== gone.id) } : x)));
        setToolHint(gone.hole_id ? tr("Deleted the pick on {hole} at {md} m.", { hole: gone.hole_id, md: Number(gone.md).toFixed(1) }) : tr("Deleted the pick."));
        return true;
      }
      const pts = (sc.overlay.current?.children || []).find((c) => c.userData.explicitId === d.id);
      let moved = d.picks[hit];
      const ray = new THREE.Raycaster();
      const onMove = (ev) => {
        const r = dom.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), cam);
        const next = dragTarget(d.picks[hit], ray.ray, sc, snap, ev.shiftKey);
        if (!next) return;
        moved = next;
        if (pts) { pts.geometry.attributes.position.setXYZ(hit, next.x - o.x, next.z - o.z, o.y - next.y); pts.geometry.attributes.position.needsUpdate = true; }
        sc.activity.current = Date.now();
      };
      const onUp = () => {
        dom.removeEventListener("pointermove", onMove);
        dom.removeEventListener("pointerup", onUp);
        dom.removeEventListener("pointercancel", onUp);
        try { dom.releasePointerCapture(e.pointerId); } catch { /* already released */ }
        if (moved !== d.picks[hit]) setDefs((p) => p.map((x) => (x.id === d.id ? { ...x, picks: x.picks.map((q, i) => (i === hit ? moved : q)) } : x)));
      };
      dom.setPointerCapture(e.pointerId);
      dom.addEventListener("pointermove", onMove);
      dom.addEventListener("pointerup", onUp);
      dom.addEventListener("pointercancel", onUp);
      return true;
    };
    return () => { sc.dragHookRef.current = null; };
  }, [editing, def?.id, snap]); // the scene refs are stable
  useEffect(() => () => { sc.dragHookRef.current = null; }, []); // on unmount only

  // ---- TASKS.csv #824 — digitize contact lines on a georeferenced section image, CAD-like, in the 3D view: a click is
  // where the ray meets the image's PLANE (so the line lies on the section whatever is in front), a vertex snaps to any
  // vertex already drawn on that image within 10 px (lines join exactly), a rubber band follows the mouse; Enter or a
  // double-click finishes the line (and the next click starts another), Backspace takes the last vertex back, Esc stops.
  const images = sectionImages.filter((im) => im.corners?.length === 4);
  const [digImageId, setDigImageId] = useState("");
  const digImage = images.find((im) => im.id === digImageId) || images[0] || null;
  const plane = useMemo(() => (digImage ? imagePlane(digImage.corners) : null), [digImage]);
  const [digDrawing, setDigDrawing] = useState(false);
  const [digPts, setDigPts] = useState([]);
  // TASKS.csv #890 — the hover point lives in a ref and moves the preview's geometry in place: a pointer move used to set
  // state (re-rendering this whole pane) and dispose / recreate up to four geometries, the 758-point snap cloud among them
  const hoverRef = useRef(null); // { p, snapped, label }
  const previewRef = useRef(null); // { line, marks, n }: the line being drawn and its point markers, sized for one more point
  const [hoverLabel, setHoverLabel] = useState(null); // state only for the snap label text
  const showHover = (r) => {
    hoverRef.current = r;
    const pv = previewRef.current;
    if (pv) {
      const put = (obj, count) => {
        if (!obj) return;
        const a = obj.geometry.attributes.position;
        if (r && a.count > pv.n) { const q = toScene(r.p); a.setXYZ(pv.n, q[0], q[1], q[2]); a.needsUpdate = true; obj.geometry.computeBoundingSphere(); }
        obj.geometry.setDrawRange(0, count);
      };
      put(pv.line, r && pv.n ? pv.n + 1 : pv.n);
      put(pv.marks, r ? pv.n + 1 : pv.n);
      if (pv.marks) { pv.marks.material.color.set(r?.snapped ? "#ffffff" : def?.color || "#e07b39"); pv.marks.material.size = r?.snapped ? 12 : 7; }
      sc.activity.current = Date.now();
    }
    const label = r?.label || null;
    setHoverLabel((old) => (old === label ? old : label));
  };
  const toScene = (p) => { const o = sc.origin.current; return [p.x - o.x, p.z - o.z, o.y - p.y]; };
  const rayWorld = (ray) => { const o = sc.origin.current; return { origin: [ray.origin.x + o.x, o.y - ray.origin.z, ray.origin.y + o.z], dir: [ray.direction.x, -ray.direction.z, ray.direction.y] }; };
  // a world point on the image plane for a ray, snapped to a vertex already drawn on this image (any surface)
  // TASKS.csv #825 — what a point can snap to on this image besides drawn vertices: logged contacts of holes on or near
  // the section (moved onto it) and where holes cross it
  // TASKS.csv #828 — line tools (in Edit mode) and the ground line of the section
  const { undo, redo, canUndo, canRedo } = useStore();
  const [lineTool, setLineTool] = useState("move");
  const lineToolRef = useRef("move");
  lineToolRef.current = lineTool;
  const pendRef = useRef(null); // join / extend: the end picked first
  const [toolHint, setToolHint] = useState(null);
  const groundAtRef = useRef(null);
  groundAtRef.current = hasTerrain ? groundAt : null;
  const allDefsRef = useRef(defs);
  allDefsRef.current = defs;
  const groundLine = useMemo(() => (plane && hasTerrain && digDrawing ? groundProfileOnImage(plane, groundAt, 200) : []), [plane, hasTerrain, terrain, digDrawing]); // groundAt reads terrain
  // TASKS.csv #950 — how far off a section image a hole's logged contact may be to snap to (was a fixed 15 m)
  const [imageSnapM, setImageSnapM] = useState(15);
  const snapTargets = useMemo(() => { try { return digDrawing && plane ? sectionSnapTargets(plane, sc.traces.current, sc.litho || [], { maxOffM: Math.max(0, Number(imageSnapM) || 0) }) : []; } catch { return []; } }, [digDrawing, plane, sc.litho, imageSnapM]); // try: #898
  const shiftRef = useRef(false);
  const planePoint = (ray) => {
    if (!plane) return null;
    const { origin, dir } = rayWorld(ray);
    const hit = rayPlane(origin, dir, plane);
    if (!hit) return null;
    const cam = sc.camera.current, dom = sc.renderer.current?.domElement;
    let p = { x: hit[0], y: hit[1], z: hit[2] }, snapped = false, label = null;
    // #825 — Shift: the segment from the last point turns to level / vertical / 45° on the image (no snapping then)
    if (shiftRef.current && digPts.length) return { p: constrainOnImage(digPts[digPts.length - 1], p, plane), snapped: false, label: tr("Shift: level / vertical / 45°") };
    if (cam && dom) {
      const rect = dom.getBoundingClientRect(), v = new THREE.Vector3();
      const scr = (q) => { v.set(...toScene(q)).project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]; };
      const [hx, hy] = scr(p);
      // nearest within 10 px, drawn vertices first (lines join exactly), then logged contacts, then hole crossings
      const tiers = [
        [...defs.flatMap((d) => (d.lines || []).filter((l) => l.imageId === digImage.id).flatMap((l) => l.pts)), ...digPts].map((q) => ({ p: q, label: tr("a drawn point") })),
        snapTargets.filter((t) => t.kind === "contact").map((t) => ({ p: t.p, label: t.offM >= 0.5 ? tr("contact {v}, at the hole {d} m off the section", { v: t.label, d: t.offM.toFixed(1) }) : tr("contact {v}", { v: t.label }) })), // #950
        snapTargets.filter((t) => t.kind === "crossing").map((t) => ({ p: t.p, label: tr("{hole} crossing the section at {md} m", { hole: t.hole, md: t.md.toFixed(1) }) })),
      ];
      for (const tier of tiers) {
        let best = 10, pick = null;
        for (const c of tier) { const [qx, qy] = scr(c.p); const dpx = Math.hypot(qx - hx, qy - hy); if (dpx < best) { best = dpx; pick = c; } }
        if (pick) { p = { x: pick.p.x, y: pick.p.y, z: pick.p.z }; snapped = true; label = pick.label; break; }
      }
      if (!snapped) { // #828 — onto a drawn line or the ground line, anywhere along it
        const lines = [...defs.flatMap((d) => (d.lines || []).filter((l) => l.imageId === digImage.id).map((l) => ({ pts: l.pts, label: tr("on a drawn line") }))), ...(groundLine.length ? [{ pts: groundLine, label: tr("on the ground") }] : [])];
        let best = 10, pick = null;
        for (const l of lines) { const n = nearestOnPolyline(l.pts.map(scr), [hx, hy]); if (n && n.d < best) { best = n.d; pick = { p: pointOnSegment(l.pts, n.i, n.t), label: l.label }; } }
        if (pick) { p = pick.p; snapped = true; label = pick.label; }
      }
    }
    return { p, snapped, label };
  };
  const finishLine = () => {
    if (digPts.length >= 2 && def && digImage) {
      const id = `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, pts = digPts;
      setDefs((p) => p.map((d) => (d.id === def.id ? { ...d, lines: [...(d.lines || []), { id, imageId: digImage.id, pts }] } : d)));
    }
    setDigPts([]);
  };
  const stopDigitizing = () => { setDigDrawing(false); setDigPts([]); showHover(null); setPickFor(null); };
  useProjectDraft(digDrawing && digPts.length ? tr("Section image") : null, stopDigitizing); // TASKS.csv #5436
  const digRef = useRef({ drawing: false, add: () => {} });
  digRef.current = {
    drawing: digDrawing,
    add: (raycaster) => {
      const r = planePoint(raycaster.ray);
      if (!r) return;
      setDigPts((pts) => { const last = pts[pts.length - 1]; return last && Math.hypot(last.x - r.p.x, last.y - r.p.y, last.z - r.p.z) < 1e-6 ? pts : [...pts, r.p]; });
    },
  };
  // the rubber band, Enter / Backspace / Esc / double-click while drawing
  useEffect(() => {
    if (!digDrawing) return undefined;
    const dom = sc.renderer.current?.domElement, cam = sc.camera.current;
    if (!dom || !cam) return undefined;
    const ray = new THREE.Raycaster();
    const onMove = (e) => {
      shiftRef.current = e.shiftKey; // #825
      const r = dom.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), sc.camera.current);
      showHover(planePoint(ray.ray)); // #890 — no state, no re-render
    };
    const onKey = (e) => {
      if (e.target?.tagName === "INPUT" || e.target?.tagName === "SELECT" || e.target?.tagName === "TEXTAREA") return;
      if (e.key === "Enter") { e.preventDefault(); finishLine(); }
      else if (e.key === "Escape") { e.preventDefault(); finishLine(); stopDigitizing(); }
      else if (e.key === "Backspace") { e.preventDefault(); setDigPts((p) => p.slice(0, -1)); }
    };
    const onDbl = (e) => { e.preventDefault(); finishLine(); };
    dom.addEventListener("pointermove", onMove);
    dom.addEventListener("dblclick", onDbl);
    window.addEventListener("keydown", onKey);
    return () => { dom.removeEventListener("pointermove", onMove); dom.removeEventListener("dblclick", onDbl); window.removeEventListener("keydown", onKey); };
  }, [digDrawing, plane, defs, digPts, def?.id]);
  // the line being drawn + the rubber band, drawn over everything. #890: built when the drawn points change, sized for
  // one more point - the hover point, which showHover moves in place
  useEffect(() => {
    const grp = sc.group.current;
    if (!grp) return undefined;
    const g = new THREE.Group();
    g.name = "explicitDigitizePreview";
    const n = digPts.length, mk = (count) => { const a = new Float32Array((count + 1) * 3); digPts.forEach((q, i) => a.set(toScene(q), i * 3)); return a; };
    let line = null;
    if (digDrawing && n >= 1) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(mk(n), 3));
      line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: def?.color || "#e07b39", depthTest: false, transparent: true }));
      line.renderOrder = 12; line.frustumCulled = false;
      g.add(line);
    }
    const mgeo = new THREE.BufferGeometry();
    mgeo.setAttribute("position", new THREE.BufferAttribute(mk(n), 3));
    const marks = new THREE.Points(mgeo, new THREE.PointsMaterial({ color: def?.color || "#e07b39", size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
    marks.renderOrder = 12; marks.frustumCulled = false; // also a line point being dragged (Edit picks)
    g.add(marks);
    grp.add(g);
    previewRef.current = { line, marks, n };
    showHover(hoverRef.current);
    sc.activity.current = Date.now();
    return () => { previewRef.current = null; grp.remove(g); g.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); sc.activity.current = Date.now(); };
  }, [digPts, digDrawing, def?.color]);
  // #890 — the ground line and the snap targets, once per drawing session (not per pointer move)
  useEffect(() => {
    const grp = sc.group.current;
    if (!grp || !digDrawing) return undefined;
    const g = new THREE.Group();
    g.name = "explicitDigitizeGuides";
    if (groundLine.length) { // #828 — where the terrain crosses the section
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(groundLine.flatMap(toScene)), 3));
      const gl = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: "#8a6a1f", dashSize: 8, gapSize: 5, depthTest: false, transparent: true }));
      gl.computeLineDistances();
      gl.renderOrder = 12;
      g.add(gl);
    }
    if (snapTargets.length) { // #825 — the logged contacts (and crossings) a point can snap to
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(snapTargets.flatMap((t) => toScene(t.p))), 3));
      const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#1a2028", size: 5, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.8 }));
      m.renderOrder = 12;
      g.add(m);
    }
    grp.add(g);
    sc.activity.current = Date.now();
    return () => { grp.remove(g); g.children.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); sc.activity.current = Date.now(); };
  }, [digDrawing, snapTargets, groundLine]);
  useEffect(() => () => { digRef.current.drawing = false; }, []);
  // the other section images step aside while one is drawn on
  useEffect(() => { onDigitizeImage?.(digDrawing && digImage ? digImage.id : null); }, [digDrawing, digImage?.id]);
  useEffect(() => () => onDigitizeImage?.(null), []);
  // square on to the image
  const faceImage = () => {
    if (!plane || !sc.camState) return;
    const dom = sc.renderer.current?.domElement, cam = sc.camera.current;
    const f = facingCamera(plane, { fovDeg: cam?.fov || 45, aspect: dom ? dom.clientWidth / Math.max(1, dom.clientHeight) : 1.6 });
    const o = sc.origin.current, cs = sc.camState.current;
    cs.theta = f.theta; cs.phi = f.phi; cs.radius = f.radius;
    cs.target.set(f.target[0] - o.x, f.target[2] - o.z, o.y - f.target[1]);
    cam?.__update?.();
    sc.activity.current = Date.now();
  };
  const startDigitizing = () => { if (!def || !digImage) return; setEditing(false); setDigDrawing(true); setDigPts([]); setPickFor(def.id); faceImage(); };

  // one new surface, selected; arm: also start picking in 3D (the '+ New' button does, the guide's door does not)
  const addSurface = (n, guess, arm) => {
    const id = `expl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const palette = ["#e07b39", "#3b8ed0", "#5aa469", "#c94f7c", "#8e6bd3", "#c9a227"];
    setDefs((p) => [...p, { id, name: n, color: palette[p.length % palette.length], picks: [], margin: null, resolution: 80, cutAtTerrain: true, shape: "auto", surfaceId: `impl_${Date.now()}_explicit_${Math.random().toString(36).slice(2, 6)}`, builtKey: null, ...(guess ? { unit: guess.unit, contact: guess.contact } : {}) }]); // shape: #824; surfaceId set now (#828): a build never writes to the def, so it is never an Undo step
    setSelId(id);
    setPickFor(arm ? id : null);
  };
  const newSurface = () => askPrompt(tr("Name of the new explicit surface (e.g. Top of basalt):"), "", (name) => {
    const n = (name || "").trim();
    if (!n) return;
    addSurface(n, guessUnitFromName(n, [...defs.map(unitOf), ...(unitChoices || []), ...loggedUnits]), true); // #1376 — 'Top of X': X is the unit
  });
  // TASKS.csv #4033 — the guide's door (lib/guide/paneIntent.js): a surface started for the unit (the one it already has, selected, when there is one); its logged tops are offered
  // by the pane's own 'Seed from the logged tops' as for any surface with a unit. Nothing is picked or added until the person presses it.
  const startForUnit = (unit) => {
    const have = defs.find((d) => unitOf(d) === unit && contactOf(d) === "upper");
    if (have) { setSelId(have.id); setPickFor(null); return; }
    addSurface(`Top of ${unit}`, { unit, contact: "upper" }, false); // the surface's name is project data: English
  };
  usePaneIntent("explicit", (it) => { const e = explicitIntent(it); if (e.unit) startForUnit(e.unit); });

  // TASKS.csv #882 — colour is not a build input (inputKey leaves it out), so it never reached the mesh until the next
  // rebuild: the dots changed, the sheet did not, and toggling the surface off and on looked like the way to refresh it
  useEffect(() => {
    const m = def?.surfaceId && sc.meshes.current[def.surfaceId];
    if (!m || !def.color || !m.material?.color) return;
    m.material.color.set(def.color);
    sc.activity.current = Date.now();
  }, [def?.color, def?.surfaceId, sc]);

  // TASKS.csv #883 — Escape stops picking and Edit mode, like every other armed tool (drawing on an image has its own Esc)
  useEffect(() => {
    if (!pickFor && !editing) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector("[role=dialog], [aria-modal=true]") || digRef.current.drawing) return;
      setPickFor(null); setEditing(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickFor, editing, setPickFor]);

  // rebuild when the inputs change (debounced, so a burst of picks builds once)
  const timer = useRef(null);
  const wantKey = useRef(null); // TASKS.csv #865 — the build the inputs ask for now: an older result arriving later is dropped
  const buildJob = useRef(null); // TASKS.csv #3953 — the build in flight, a job of the project it started in
  useEffect(() => {
    if (!def || !ep) return undefined;
    const faultMesh = def.boundedBy ? sc.meshes.current[def.boundedBy.surfaceId] : null;
    // TASKS.csv #2921 — the next top up: kept under it (its mesh then is an input), or only checked against it
    const upperMesh = pileTop ? sc.meshes.current[pileTop.surfaceId] : null;
    const key = inputKey(def, ep, hasTerrain && terrain, def.boundedBy ? faultMesh?.geometry?.uuid || "missing" : null, trend)
      + (upperMesh ? `|${pileTop.surfaceId}${def.keepOrder ? `:${upperMesh.geometry?.uuid}:${upperMesh.geometry?.attributes?.position?.version ?? 0}` : ""}` : "");
    wantKey.current = key;
    // #828 — the key the MESH was built from (an Undo brings back an older def.builtKey together with the older inputs, so
    // comparing with def.builtKey alone would leave the newer mesh on screen); def.builtKey for a mesh opened from a file
    const meshNow = def.surfaceId && sc.meshes.current[def.surfaceId];
    if (meshNow && sameBuild(key, meshNow.userData?.builtKey ?? def.builtKey, surfaces.find((s) => s.id === def.surfaceId)?.editCount)) { meshNow.userData.builtKey = key;
      const shown = statusOf.current.get(def.id), back = statusForCurrentBuild(shown, builtStatusOf.current.get(def.id)); // #5348
      if (shown && back !== shown) { if (!back) statusOf.current.delete(def.id); setStatus(back); }
      return undefined; } // #4700: adopted, so a later terrain replacement is seen
    const stale = meshNow ? ` ${tr("The surface shown is the previous build; it is not updated until the surface can be built again.")}` : ""; // TASKS.csv #889
    if (metresBlock()) { setStatus({ ok: false, stale: !!stale, text: metresBlock() + stale }); return undefined; } // TASKS.csv #5340: a surface made before still shows
    if (ep.tooMany) { setStatus({ ok: false, stale: !!stale, text: ep.tooMany + stale }); return undefined; } // TASKS.csv #869
    if (ep.points.length < 3) { setStatus({ ok: false, stale: !!stale, text: tr("Pick at least 3 contacts (in 3D or as lines on sections) to build the surface.") + stale }); return undefined; }
    // TASKS.csv #824 — lines on ONE section only (and nothing off it): every point lies in that section's plane, so the
    // "surface" would be a sheet standing in the section, which says nothing about the contact in 3D
    const drawnImages = new Set((def.lines || []).filter((l) => l.pts?.length >= 2).map((l) => l.imageId));
    if (onlyOneSection(ep, drawnImages.size)) { // #901: lib/explicitBuild.js
      setStatus({ ok: false, stale: !!stale, text: tr("Draw on a second section, or pick on holes off this one.") + stale });
      return undefined;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const job = buildJob.current = startProjectJob ? startProjectJob({ label: tr("Explicit surface") }) : noJob(tr("Explicit surface")); // TASKS.csv #3953
      // TASKS.csv #865 — the fit runs in a worker: the old surface stays on screen and the view keeps moving meanwhile
      const slow = setTimeout(() => { if (wantKey.current === key) setStatus({ ok: true, stale: true, text: tr("Building the surface…") }); }, 150);
      try {
        const t0 = performance.now();
        // TASKS.csv #824 — the shape: chosen, or automatic; automatic with lines drawn on sections follows the lines' own
        // apparent dips (under 45°: elevation over the map), not a best-fit plane that can stand across the sections
        const sectionLines = [...(def.lines || []).filter((l) => l.pts?.length >= 2), ...(sections || []).flatMap((sct) => (sct.contacts || []).filter((c) => c.unit === def.name && c.isUpperContact !== false && (!c.kind || c.kind === "contact")).map((c) => ({ pts: c.points })))];
        const appDip = sectionLines.length ? medianApparentDip(sectionLines) : null;
        // a surface made before #824 has no shape: it keeps the best-fit-plane rule it was built with
        const frame = shapeFrame(def.shape, appDip); // #901: lib/explicitBuild.js
        // TASKS.csv #957 — the fault trim runs in the worker too, after the fit
        const trimReq = def.boundedBy && faultMesh ? { key: `${faultMesh.geometry?.uuid || def.boundedBy.surfaceId}:${faultMesh.geometry?.attributes?.position?.version ?? 0}` /* a sculpted fault keeps its uuid */, side: def.boundedBy.side, mesh: () => worldMesh(faultMesh, sc.origin.current) } : null;
        // TASKS.csv #1958 (Vulcan review) — the points triangulated AS THEY ARE: a survey or a DXF of points becomes a TIN through
        // them, no fit, no smoothing, nothing beyond them (a long edge across a gap is left out and counted)
        if (def.tin) {
          const tin = tinSurface(ep.points);
          clearTimeout(slow);
          if (wantKey.current !== key) return;
          if (!tin) { setStatus({ ok: false, stale: !!stale, text: tr("The points cannot be triangulated as they are: at least 3 points spread over an area are needed.") + stale }); return; }
          upsertMesh(sc, def, { positions: tin.positions, indices: tin.indices, n: tin.stats.points, supportHull: null }, { tin: true, picks: ep.picks, lines: ep.lines, sections: ep.sections, spacing: ep.spacing, mapLines: ep.mapLines, guideLines: ep.guideLines, key,
            importedLines: (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId === "dxf").length, drawnLines: (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId !== "dxf").length, downholeGuide: null });
          setStatus({ ok: true, built: true, text: tr("Triangulated {n} point(s) as they are into {t} triangle(s), in {ms} ms: no fit, no smoothing, nothing beyond the points.", { n: tin.stats.points, t: tin.stats.triangles, ms: Math.round(performance.now() - t0) }) + (tin.stats.longDropped ? ` ${tr("{k} triangle(s) with an edge over {m} m (ten times the median) were left out: they would have bridged a gap nobody measured.", { k: tin.stats.longDropped, m: Math.round(tin.stats.maxEdgeM) })}` : "") + (tin.stats.given > tin.stats.points ? ` ${tr("{d} point(s) shared a plan position with another and were dropped.", { d: tin.stats.given - tin.stats.points })}` : "") });
          return;
        }
        const res = await fitExplicitSurfaceAsync(ep.points, { margin: def.margin, marginBasis: def.boundedBy ? "long" : "short" /* #1013 */, resolution: def.resolution || 80, frame, trend, extent: def.extent === "hull" ? "hull" : "box" /* #2921 */, follow: def.shape === "ground" /* #4258 */ }, (def.cutAtTerrain || def.shape === "ground") && hasTerrain ? terrain : null, trimReq); // trend: #881
        clearTimeout(slow);
        if (!res || wantKey.current !== key) return; // the inputs changed while it was building: a newer build is on its way
        if (!(await landed(job)) || wantKey.current !== key) return; // TASKS.csv #3953 — only into the project it was built for (shown again: still the build it asks for?)
        // the first few inputs by name: hole and depth, else what kind of input it is (#941, #4701)
        const inputName = (p) => (p.hole ? tr("{hole} at {md} m", { hole: p.hole, md: Number(p.md).toFixed(1) }) : p.src === "pick" ? tr("a 3D point") : p.src === "section" ? tr("a line on section {s}", { s: p.ref }) : tr("a line point"));
        const inputList = (items) => { const names = [...new Set(items.map(inputName))]; return names.slice(0, 5).join(", ") + (names.length > 5 ? ", …" : ""); };
        // TASKS.csv #5506 — which of two stacked inputs the surface takes
        const atZ = (p) => `${inputName(p)} (${(p.elev ?? p.z).toFixed(1)} m)`;
        const stackNote = (res.stacked || []).slice(0, 3).map((s) => ` ${tr("Used {a}, not {b}.", { a: atZ(s.kept), b: atZ(s.out) })}`).join("") + (res.stacked?.length > 3 ? " …" : "");
        // TASKS.csv #861 — Matt: each fault block gets its own surface, trimmed at the fault (nothing invented: the picks of
        // the block carry the throw). The spline is fitted through this surface's inputs, then cut at the fault and only
        // the chosen side kept; where the fault ends inside the surface no cut point exists and those edges stay whole.
        let trimNote = "", trimWarn = false; // trimWarn: it did not trim, or left something out
        if (def.boundedBy) {
          const fname = surfaces.find((x) => x.id === def.boundedBy.surfaceId)?.name || "?";
          if (!faultMesh) trimNote = tr("The fault \"{f}\" is no longer in the project, so the surface is not trimmed.", { f: fname });
          else if (!res.trim?.changed) trimNote = tr("The fault \"{f}\" does not cross this surface, so nothing was trimmed.", { f: fname });
          else {
            const lab = faultSideLabels(res.trim.normalZ);
            trimNote = tr("Trimmed at the fault \"{f}\"; kept: {side}.", { f: fname, side: def.boundedBy.side > 0 ? lab.plus : lab.minus })
              + (res.trim.unresolvedEdges ? ` ${tr("The fault ends inside the surface: {n} edge(s) near its tip were left whole.", { n: res.trim.unresolvedEdges })}` : "");
          }
          // TASKS.csv #941 — inputs on the side cut away were left out of the fit; name them (the first few)
          const off = res.trim?.offSide || [];
          trimWarn = !faultMesh || !res.trim?.changed || !!res.trim.unresolvedEdges || off.length > 0;
          if (off.length) {
            trimNote += ` ${tr("{n} input(s) beyond the fault were left out ({list}): move them to the other block's surface.", { n: off.length, list: inputList(off) })}`;
          }
        }
        // TASKS.csv #2921 — the order against the next top up, from the holes: held at or under it (zero thickness where it is lower), or checked
        let orderNote = "", orderWarn = false;
        if (upperMesh) {
          const wm = worldMesh(upperMesh, sc.origin.current), upperAt = meshHeightLookup(wm.positions, wm.indices);
          const words = { upper: pileTop.name, u: pileTop.unit, x: seedUnit, k: pileTop.rel.agree, n: pileTop.rel.of };
          const onHoles = (ep.points || []).filter((p) => p.hole);
          const own = orderAgainst(Float64Array.from(onHoles.flatMap((p) => [p.x, p.y, p.z])), upperAt);
          // the holes named (the worst first), and the advice by whether the upper top already has its zero-thickness picks
          const ownHoles = onHoles.map((p) => ({ h: p.hole, d: p.z - upperAt(p.x, p.y) })).filter((q) => q.d > 0.05).sort((p, q) => q.d - p.d).map((q) => q.h);
          const holes = [...new Set(ownHoles)].slice(0, 4).join(", ") + (new Set(ownHoles).size > 4 ? ", …" : "");
          const upperHasZero = defs.find((d) => d.id === pileTop.id)?.picks?.some((p) => p.absent);
          const ownNote = !own.above ? "" : ` ${upperHasZero
            ? tr("Check {holes}: {a} of this surface's hole picks lie above \"{upper}\" (worst {d} m); there {x} is logged above {u}, or under a unit not in the pile.", { ...words, a: own.above, d: own.worstM.toFixed(1), holes })
            : tr("Add the zero-thickness picks to \"{upper}\", or check {holes}: {a} of this surface's hole picks lie above it (worst {d} m), where it passes under a logged top of {x}.", { ...words, a: own.above, d: own.worstM.toFixed(1), holes })}`;
          if (def.keepOrder) {
            const c = clampUnder(res.positions, upperAt);
            orderWarn = own.above > 0;
            orderNote = (c.moved ? tr("Kept at or under \"{upper}\" (the holes put {u} above {x} in {k} of {n} holes that log both): {m} of {c} vertices lowered onto it, by up to {d} m.", { ...words, m: c.moved, c: c.compared, d: c.maxM.toFixed(1) })
              : tr("At or under \"{upper}\" everywhere both exist (the holes put {u} above {x} in {k} of {n} holes that log both).", words)) + ownNote;
          } else {
            const o = orderAgainst(res.positions, upperAt);
            orderWarn = o.above > 0;
            orderNote = o.above ? tr("Out of order: tick \"Keep under {upper}\". This surface rises above it at {a} of {c} places (worst {d} m, near E {e}, N {nn}); {k} of {n} holes logging both put {u} above {x}.", { ...words, a: o.above, c: o.compared, d: o.worstM.toFixed(1), e: Math.round(o.worstAt.x), nn: Math.round(o.worstAt.y) }) + ownNote
              : o.compared ? tr("In order: nowhere above \"{upper}\", which the holes put above {x} in {k} of {n} holes that log both.", words) : "";
          }
        }
        const ms = Math.round(performance.now() - t0);
        const sculpted = (def.surfaceId && surfaces.find((s) => s.id === def.surfaceId)?.editCount) || 0; // TASKS.csv #879
        const surfaceId = upsertMesh(sc, def, res, { trendName: trend?.name, picks: ep.picks, lines: ep.lines, sections: ep.sections, spacing: ep.spacing, mapLines: ep.mapLines, guideLines: ep.guideLines, key,
          // TASKS.csv #1056 — every input the fit used goes into the surface's record (and so its export header): image and DXF
          // lines were counted only in the build notice, and the #1002 downhole guide lines nowhere
          importedLines: (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId === "dxf").length, drawnLines: (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId !== "dxf").length,
          downholeGuide: ep.downhole?.lines?.length ? { lines: ep.downhole.lines.length, picksMatched: ep.downhole.used.length, windowM: Number(def.downholeGuide.windowM) || 3, reachM: Number(def.downholeGuide.reachM) || 25, type: def.downholeGuide.type ?? "contact", constructed: true } : null });
        // #828 — the mesh remembers its key (userData.builtKey); the def is only written when it had no mesh id yet (a
        // surface from before #828), so building is never an Undo step of its own that would hide the real edit
        if (surfaceId !== def.surfaceId) setDefs((p) => p.map((d) => (d.id === def.id ? { ...d, surfaceId } : d)));
        // TASKS.csv #2921 — 'Check relationships' said 'Nothing to check': the order from the holes goes on the surface as a relationship
        // of its own (derived, replaced on every build; mayTouch: a missing unit's top lies on the next one, so only the side is checked)
        sc.setSurfaces((p) => p.map((s) => {
          if (s.id !== surfaceId) return s;
          const mine = (s.relationships || []).filter((r) => !r.derived);
          const want = pileTop ? [{ relation: "below", targetId: pileTop.surfaceId, derived: "holes", mayTouch: true }] : [];
          const had = (s.relationships || []).filter((r) => r.derived);
          return had.length === want.length && had.every((r, i) => r.targetId === want[i].targetId) ? s : { ...s, relationships: [...mine, ...want] };
        }));
        // TASKS.csv #857 / #870 — what tells a geologist something: leave-one-out and how much is extrapolated (the old
        // "largest misfit 0.000 mm" was the solver's round-off at the inputs, always ~0 by construction)
        const q = res.quality, w = q.looWorst;
        const at = !w ? "" : w.hole ? tr("{hole} at {md} m", { hole: w.hole, md: Number(w.md).toFixed(1) }) : w.src === "pick" ? tr("a 3D point") : w.src === "section" ? tr("a line on section {s}", { s: w.ref }) : tr("a line point");
        const loo = q.looRmsM != null ? ` ${q.looConstructed ? tr("Leave-one-out over the {n} observed inputs: each predicted from everything else, the {m} constructed guide points included, misses by {rms} m RMS, worst {max} m ({at}).", { n: q.looObserved, m: q.looConstructed, rms: q.looRmsM.toFixed(1), max: q.looMaxM.toFixed(1), at }) : tr("Leave-one-out: each input predicted from the others misses by {rms} m RMS, worst {max} m ({at}).", { rms: q.looRmsM.toFixed(1), max: q.looMaxM.toFixed(1), at })}` : q.looSkipped ? ` ${tr("Leave-one-out not computed above {n} points.", { n: LOO_MAX_POINTS })}` : "";
        const beyond = ` ${tr("{p} % of the surface lies beyond the inputs and is extrapolated (up to {d} m from the nearest).", { p: Math.round(q.beyondPct), d: Math.round(q.furthestM) })}${res.supportHull && q.beyondPct >= 0.5 ? ` ${tr("The extrapolated part is drawn darker.")}` : ""}`; // #977
        // TASKS.csv #4070 — the status is long (every thing that went into the build): the pane shows the first sentence and how much is extrapolated; the whole text (the leave-one-out miss, what went in) is its tooltip
        const first = tr("Built through {n} points ({picks} picks, {lines} section lines) in {ms} ms.", { n: res.n, picks: ep.picks, lines: ep.lines, ms });
        // TASKS.csv #4259 — a fault-bounded surface: how many of its inputs the kept block holds, beside the fit's count
        const blockNote = res.trim?.inBlock < res.trim?.inputs ? ` ${tr("{k} of the {m} inputs lie in the kept block.", { k: res.trim.inBlock, m: res.trim.inputs })}` : "";
        const trust = explicitTrustNotes(q).map((s) => ` ${s}`).join(""); // TASKS.csv #4207 — in the short status, not only the tooltip
        const aboveNote = res.above?.length ? tr("Above ground, left out: {list}.", { list: inputList(res.above) }) : ""; // TASKS.csv #4701
        const sculptNote = sculpted ? ` ${tr("{n} manual sculpt(s) of the previous surface were discarded by this rebuild.", { n: sculpted })}` : "";
        const short = first + blockNote + ` ${tr("{p} % beyond the inputs: extrapolated.", { p: Math.round(q.beyondPct) })}` + trust;
        const fig = { n: res.n, beyondPct: q.beyondPct, looM: q.looRmsM ?? null, weak: weakBetween(q), // TASKS.csv #5779 — what the pane shows of it, in place of the short sentence
          notes: [aboveNote, blockNote, weakBetween(q) ? explicitTrustNotes(q).slice(1).join(" ") : trust, orderWarn && orderNote, trimWarn && trimNote, stackNote, sculptNote, res.warnings.join(" ")].map((n) => (n || "").trim()).filter(Boolean) };
        setStatus({ ok: true, built: true, fig, short: aboveNote ? `${aboveNote} ${short}` : short, text: first + blockNote + loo + trust + beyond + " " + tr("{frame}{cut}", {
          frame: res.follow ? tr("Fits the depth below the ground.") : res.frame.steep ? tr("Modelled over its best-fit plane (dips {d}°).", { d: res.frame.dip.toFixed(0) }) : tr("Modelled as elevation over the map."), // follow: #4258
          cut: res.groundCut ? tr(" Cut at the terrain.") : "",
        }) + (() => { const dxf = (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId === "dxf").length, drawn = (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId !== "dxf").length; return (drawn ? ` ${tr("Includes {n} line(s) digitized on section images.", { n: drawn })}` : "") + (dxf ? ` ${tr("Includes {k} string(s) imported from DXF.", { k: dxf })}` : ""); })() /* #1959 — a DXF string is not a digitized line */ + (ep.mapLines ? ` ${tr("Includes {m} mapped contact line(s){g}.", { m: ep.mapLines, g: ep.guideLines ? tr(" and {g} dip guide line(s) (constructed, {d} m down-dip)", { g: ep.guideLines, d: Number(def.dipGuide?.depth) || 100 }) : "" })}` : "")
          + (ep.lineTolM > 0 ? ` ${tr("To keep the build fast, the section lines were simplified to within {t} m ({k} of {n} vertices kept, corners and ends included).", { t: ep.lineTolM, k: ep.lineVerticesKept, n: ep.lineVerticesIn })}` : "")
          + (ep.downhole?.noContactTypes ? ` ${tr("Downhole dip guide: the structure log has no contact or bedding code, so no guide is applied.")}` : "")
          + (ep.downhole?.used.length ? ` ${tr("{n} pick(s) take the core attitude within {w} m: constructed lines {r} m along dip and strike ({u} pick(s) on holes had no reading).", { n: ep.downhole.used.length, w: Number(def.downholeGuide?.windowM) || 3, r: Number(def.downholeGuide?.reachM) || 25, u: ep.downhole.unmatched })} ${tr("Readings used: {types}.", { types: guideTypeCounts(ep.downhole.used) })}` : ep.downhole && !ep.downhole.noContactTypes ? ` ${tr("Downhole dip guide: no structure reading of that type within {w} m of any pick on a hole.", { w: Number(def.downholeGuide?.windowM) || 3 })}` : "") // #1002
          + (ep.extraTolM > 0 ? ` ${tr("To keep the build fast, the map lines were simplified to within {t} m (ends and corners kept).", { t: ep.extraTolM })}` : "") // TASKS.csv #869
          + (res.trend ? ` ${tr("Follows the trend {name}: {r} times smoother along {az}° than across.", { name: trend?.name || "", r: res.trend.ratio.toFixed(1), az: Math.round(res.trend.azimuthDeg) })}` : "") // #881
          + sculptNote // #879
          + (res.extent === "hull" ? ` ${tr("Stops {m} m past the inputs' outline.", { m: Math.round(res.margin) })}` : "") // #2921
          + (orderNote ? ` ${orderNote}` : "") // #2921
          + (trimNote ? ` ${trimNote}` : "") + (res.warnings.length ? ` ${res.warnings.join(" ")}` : "") + stackNote + (aboveNote ? ` ${aboveNote}` : "") });
      } catch (e) { clearTimeout(slow); if (wantKey.current === key) setStatus({ ok: false, stale: !!stale, text: (e.message || String(e)) + stale }); }
      finally { job.end(); } // TASKS.csv #3953
    }, 250);
    return () => { clearTimeout(timer.current); buildJob.current?.end(); }; // TASKS.csv #3953 — a superseded build has nothing to cancel
  }, [def, ep, hasTerrain, terrain, surfaces, trend, pileTop, seedUnit]); // the scene refs are read at build time; terrain: #4700; surfaces: a fault it is trimmed at may rebuild (#861); trend: #881; pileTop: #2921

  // TASKS.csv #830 / #831 / #832 — the unit this surface bounds, upper or lower contact, and the unit's layers
  const [unitNote, setUnitNote] = useState(null);
  const summary = useMemo(() => unitSummary(defs), [defs]);
  const allUnits = useMemo(() => [...new Set([...summary.map((u) => u.unit), ...unitChoices.filter(Boolean)])], [summary, unitChoices]);
  const curUnit = def ? unitOf(def) : "";
  const unitInfo = summary.find((u) => u.unit === curUnit);
  const unitCount = unitInfo ? unitInfo.layers.reduce((k, l) => k + l.upper.length + l.lower.length, 0) : 0;
  const layerOpts = def ? [...new Set([...(unitInfo?.layers || []).map((l) => l.layer).filter(Boolean), nextLayer(defs, curUnit), ...(def.layer ? [def.layer] : [])])].sort((a, b) => (a.length - b.length) || (a < b ? -1 : 1)) : [];
  const assignUnit = (u) => { update({ unit: u, layer: "" }); setUnitNote(null); };
  const newUnit = () => askPrompt(tr("Name of the unit this surface bounds (e.g. Basalt):"), "", (name) => { const n = (name || "").trim(); if (n) assignUnit(n); });
  // a typical elevation of a surface: the median of its mesh (or of its picks before it is built)
  const elevationOf = (d) => {
    const m = d.surfaceId && sc.meshes.current[d.surfaceId], a = m?.geometry?.attributes?.position?.array;
    const zs = [];
    if (a?.length) { const step = Math.max(1, Math.floor(a.length / 3 / 2000)); for (let i = 1; i < a.length; i += 3 * step) zs.push(a[i] + sc.origin.current.z); }
    else for (const p of d.picks || []) zs.push(p.z);
    zs.sort((x, y) => x - y);
    return zs.length ? zs[zs.length >> 1] : NaN;
  };
  // TASKS.csv #896 — thickness of a layer between its upper and lower contact (built surfaces), on one grid
  const [thickNote, setThickNote] = useState(null);
  const thicknessPairs = (unitInfo?.layers || []).filter((l) => l.upper.length === 1 && l.lower.length === 1);
  const measureThickness = async () => {
    const vs = await import("../lib/veinSolid.js"); // TASKS.csv #3876 (#3771): the vein solid's own measures, loaded on use
    const meshOf = (d) => { const a = d.surfaceId && sc.meshes.current[d.surfaceId]?.geometry; if (!a?.attributes?.position || !a.index) return null; const s = a.attributes.position.array, q = new Float64Array(s.length); for (let i = 0; i < s.length; i += 3) { q[i] = s[i]; q[i + 1] = s[i + 2]; q[i + 2] = s[i + 1]; } return { positions: q, indices: a.index.array }; };
    let crossing = false;
    const parts = thicknessPairs.map((l) => {
      const name = l.layer ? `${curUnit} ${l.layer}` : curUnit, top = meshOf(l.upper[0]), base = meshOf(l.lower[0]);
      if (!top || !base) return tr("{layer}: build both surfaces first.", { layer: name });
      const r = thicknessBetween(top, base);
      // TASKS.csv #3876 (#3771) — at the holes where both walls are picked: the true thickness of each intercept, said beside the surfaces' thickness
      const at = vs.interceptThickness(l.upper[0].picks, l.lower[0].picks);
      const atHoles = at ? ` ${tr("At the {n} holes where both are picked, the intercepts are {min} to {max} m thick across the walls, median {med} m: {list}.", { n: at.holes.length, min: at.min.toFixed(1), max: at.max.toFixed(1), med: at.median.toFixed(1), list: at.holes.slice(0, 8).map((x) => tr("{hole} {t} m ({d} m down the hole)", { hole: x.hole_id, t: x.trueM.toFixed(1), d: x.downholeM == null ? "?" : x.downholeM.toFixed(1) })).join(", ") + (at.holes.length > 8 ? ", …" : "") })}` : "";
      // TASKS.csv #3876 (#3771) — a steep pair is measured as the vein solid measures it: across the walls in their own frame (lib/veinSolid.js), which a pair
      // too steep for vertical columns (no column under both) still gets; the grid's own normal estimate is the fallback
      let solid = null;
      if (!r || (r.dipDeg != null && r.dipDeg >= STEEP_DIP_DEG)) { try { solid = vs.veinSolidFromSurfaces(top, base); } catch { solid = null; } if (!(solid?.nodes > 0)) solid = null; }
      if (solid) return tr("{layer}: true thickness {min} to {max} m, mean {mean} m, measured across the walls as the vein solid measures it (they dip about {d}°{v}), over {n} points {c} m apart.", { layer: name, min: solid.thickness.min.toFixed(1), max: solid.thickness.max.toFixed(1), mean: solid.thickness.mean.toFixed(1), d: Math.round(solid.dip), v: r ? tr("; the vertical thickness is {v} m on average", { v: r.mean.toFixed(1) }) : "", n: solid.nodes, c: solid.cellM.toFixed(0) }) + atHoles
        + (r?.negativePct > 0 && (crossing = true) ? ` ${tr("In {p} % of them the base is above the top (the surfaces cross).", { p: r.negativePct < 1 ? r.negativePct.toFixed(1) : Math.round(r.negativePct) })}` : "");
      if (!r) return tr("{layer}: the top and the base do not overlap anywhere.", { layer: name });
      // TASKS.csv #3771 — a steep pair (the explicit surface's own steep rule): the thickness NORMAL to the surfaces, said, with the vertical one beside it; else the vertical thickness as before
      const steep = r.true && r.dipDeg != null && r.dipDeg >= STEEP_DIP_DEG;
      return (steep ? tr("{layer}: true thickness {min} to {max} m, mean {mean} m, measured normal to the surfaces (they dip about {d}°; the vertical thickness is {v} m on average), over {n} columns of {c} m.", { layer: name, min: r.true.min.toFixed(1), max: r.true.max.toFixed(1), mean: r.true.mean.toFixed(1), d: Math.round(r.dipDeg), v: r.mean.toFixed(1), n: r.true.columns, c: r.cellM.toFixed(0) })
        : tr("{layer}: vertical thickness {min} to {max} m, mean {mean} m, over {n} columns of {c} m.", { layer: name, min: r.min.toFixed(1), max: r.max.toFixed(1), mean: r.mean.toFixed(1), n: r.columns, c: r.cellM.toFixed(0) }))
        + atHoles + (r.negativePct > 0 && (crossing = true) ? ` ${tr("In {p} % of them the base is above the top (the surfaces cross).", { p: r.negativePct < 1 ? r.negativePct.toFixed(1) : Math.round(r.negativePct) })}` : "");
    });
    setThickNote({ text: parts.join(" "), crossing });
  };
  // TASKS.csv #3113 — the thickness (isopach) map from this top down to the next top under it: a raster (Maps > GeoTIFF / GXF, the 3D View)
  // and the volume, over the overlap and inside both tops' inputs' hulls (#977: where neither is extrapolated)
  const [isoNote, setIsoNote] = useState(null);
  const { addRaster } = useStore();
  const isopachMap = () => {
    if (!def || !pileBase) return;
    const worldOf = (sid) => { // the scene mesh back to world E, N, Z (upsertMesh's mapping), with the fit's hull
      const g = sid && sc.meshes.current[sid]?.geometry;
      if (!g?.attributes?.position || !g.index) return null;
      const a = g.attributes.position.array, o = sc.origin.current, q = new Float64Array(a.length);
      for (let i = 0; i < a.length; i += 3) { q[i] = a[i] + o.x; q[i + 1] = o.y - a[i + 2]; q[i + 2] = a[i + 1] + o.z; }
      return { positions: q, indices: g.index.array, hull: (surfaces || []).find((x) => x.id === sid)?.params?.supportHull || null };
    };
    const up = worldOf(def.surfaceId), lo = worldOf(pileBase.surfaceId);
    if (!up || !lo) { setIsoNote({ warn: true, text: tr("Build \"{upper}\" and \"{lower}\" first.", { upper: def.name, lower: pileBase.name }) }); return; }
    const r = isopachBetween(up, lo);
    if (!r) { setIsoNote({ warn: true, text: tr("\"{upper}\" and \"{lower}\" do not overlap anywhere in plan.", { upper: def.name, lower: pileBase.name }) }); return; }
    const cellM = Math.round(r.cellM * 10) / 10, m3 = (v) => fig(Math.round(v).toLocaleString());
    const colour = rasterColourFields(r.grid.values, r.grid.nx, r.grid.ny, { palette: "viridis", stretch: "p2-98", invert: false });
    const z = elevationOf(def);
    addRaster({
      name: `Thickness ${def.name} to ${pileBase.name} ${cellM} m`, bbox: r.bbox, ...colour, ...(Number.isFinite(z) ? { elevation: z } : {}),
      grid: { nx: r.grid.nx, ny: r.grid.ny, x0: r.grid.x0, yTop: r.grid.yTop, dx: r.grid.dx, dy: r.grid.dy, values: f32ToB64(r.grid.values), valid: r.cells },
      provenance: { tool: "Isopach between two explicit tops (the vertical distance from the upper top down to the next top under it, per map cell; negative where they cross)", upper: def.name, lower: pileBase.name, cellM, cells: r.cells, negativeCells: r.negativeCells, ...(figuresOff() ? {} : { volumeM3: Math.round(r.volumeM3), ...(r.supported ? { supportedVolumeM3: Math.round(r.supported.volumeM3) } : {}) }) },
    });
    setIsoNote({ warn: r.negativeCells > 0, text: tr("Thickness from \"{upper}\" down to \"{lower}\": {min} to {max} m, mean {mean} m, over {n} cells of {c} m; {v} m³ where both cover. In Maps > GeoTIFF / GXF and StrixViewer.", { upper: def.name, lower: pileBase.name, min: r.min.toFixed(1), max: r.max.toFixed(1), mean: r.mean.toFixed(1), n: r.cells.toLocaleString(), c: cellM, v: m3(r.volumeM3) })
      + (r.supported ? ` ${tr("Inside both tops' inputs (where neither is extrapolated): {v} m³ over {n} cells.", { v: m3(r.supported.volumeM3), n: r.supported.cells.toLocaleString() })}` : "")
      + (r.negativeCells ? ` ${tr("In {n} cells the lower top is above the upper one (they cross): the map keeps the negative thickness, the volume counts them as 0.", { n: r.negativeCells.toLocaleString() })}` : "")
      + (r.coarsened ? ` ${tr("The cell was enlarged to {c} m to keep the map under {max} cells.", { c: cellM, max: (1000000).toLocaleString() })}` : "") });
  };
  // TASKS.csv #3115 — rebuild the pile under this top in one go: a top kept under the one above (#2921) has that top's mesh in its build key,
  // so it rebuilds when it is next opened; this opens each top under this one in turn, top-down, and waits for its build (or its refusal)
  // before the next, through the same build as a pick does. The tops down the pile: the next top under each, by the holes' order.
  const pileBelow = useMemo(() => {
    if (!def || !pileBase || !topsOfUnit) return [];
    const cands = defs.filter((d) => d.id !== def.id && contactOf(d) === "upper" && d.surfaceId && !d.boundedBy).map((d) => ({ unit: unitOf(d), id: d.id, name: d.name, surfaceId: d.surfaceId }));
    return pileBelowOf(pileBase, cands, (u) => topsOfUnit(u)?.pile);
  }, [def, pileBase, topsOfUnit, defs]);
  const keptBelow = pileBelow.filter((t) => defs.find((d) => d.id === t.id)?.keepOrder);
  const [pileRun, setPileRun] = useState(null); // { from, ids, names, i, stepAt, t0, failed: [] }
  const [pileNote, setPileNote] = useState(null);
  const statusAt = useRef(0);
  useEffect(() => { statusAt.current = performance.now(); }, [status]);
  useEffect(() => {
    if (!pileRun) return undefined;
    const id = pileRun.ids[pileRun.i];
    if (selId !== id) { setSelId(id); return undefined; }
    const iv = setInterval(() => {
      const d = defs.find((x) => x.id === id), m = d?.surfaceId && sc.meshes.current[d.surfaceId];
      const built = !!m && wantKey.current != null && m.userData?.builtKey === wantKey.current;
      const refused = (status?.ok === false && statusAt.current > pileRun.stepAt) // too few picks, one section only...: said in its status
        || performance.now() - pileRun.stepAt > 120000; // a build that never settles does not hold the rest
      if (!built && !refused) return;
      clearInterval(iv);
      const failed = refused && !built ? [...pileRun.failed, d?.name || id] : pileRun.failed;
      if (pileRun.i + 1 < pileRun.ids.length) { setPileRun({ ...pileRun, i: pileRun.i + 1, stepAt: performance.now(), failed }); return; }
      setPileRun(null);
      setSelId(pileRun.from);
      setPileNote({ warn: failed.length > 0, text: tr("Rebuilt the pile under \"{top}\", top-down: {list} ({s} s).", { top: pileRun.fromName, list: pileRun.names.join(", "), s: ((performance.now() - pileRun.t0) / 1000).toFixed(1) })
        + (failed.length ? ` ${tr("Not rebuilt (see each one's own message): {list}.", { list: failed.join(", ") })}` : "") });
    }, 250);
    return () => clearInterval(iv);
  }, [pileRun, selId, defs, status, sc]);
  const rebuildPile = () => {
    if (!def || !pileBelow.length || pileRun) return;
    setPileNote(null);
    setPileRun({ from: def.id, fromName: def.name, ids: pileBelow.map((t) => t.id), names: pileBelow.map((t) => t.name), i: 0, stepAt: performance.now(), t0: performance.now(), failed: [] });
  };
  // TASKS.csv #880 — the inputs as CSV (this surface or all of them), with a header line saying what the file is
  const [exportNote, setExportNote] = useState(null);
  // TASKS.csv #875 — interpretation strings from a DXF (Micromine / Vulcan / a contractor): open 3D strings become hard
  // lines of this surface, points its picks, closed strings on a saved section outlines there (named by DXF layer)
  const dxfInputRef = useRef(null);
  const { setSectionContacts, project } = useStore(), asking = useAskCrs(project); // project: #1053 (the CRS column)
  const importDxfStrings = async (file) => {
    if (!file || !def) return;
    const ask = asking();
    try {
      const [{ parseDXF }, { placeDxfStrings }, { readDXF }, { dxfUnitNote }] = await Promise.all([import("../lib/dxf.js"), import("../lib/explicitDxf.js"), import("../lib/dxfEncode.js") /* #5369 */, import("../lib/dxfUnits.js") /* #5685 */]);
      const text = await readDXF(file), unitNote = dxfUnitNote(text), r = placeDxfStrings(parseDXF(text), sections);
      if (await ask(file.name, [...r.hardLines.flatMap((l) => l.pts), ...r.picks]) === undefined) return; // #6051 — an outline is placed by its section, already in the project
      const stamp = Date.now();
      if (r.hardLines.length || r.picks.length) update({
        lines: [...(def.lines || []), ...r.hardLines.map((l, i) => ({ id: `dxf_${stamp}_${i}`, imageId: "dxf", source: `${file.name} / ${l.layer}`, pts: l.pts }))],
        picks: [...(def.picks || []), ...r.picks.map((p, i) => ({ id: `pk_dxf_${stamp}_${i}`, x: p.x, y: p.y, z: p.z, src: "point", fromDxf: `${file.name} / ${p.layer}` }))],
      });
      const bySection = new Map();
      r.outlines.forEach((o) => bySection.set(o.sectionId, [...(bySection.get(o.sectionId) || []), o]));
      for (const [sid, list] of bySection) {
        const s = sections.find((x) => x.id === sid);
        setSectionContacts(sid, [...(s.contacts || []), ...list.map((o, i) => ({ id: `c_dxf_${stamp}_${sid}_${i}`, unit: o.layer, kind: "outline", isUpperContact: false, color: "#9b6bd3", points: o.points }))]);
      }
      const names = [...new Set(r.outlines.map((o) => `${o.layer} (${o.sectionName})`))];
      setExportNote(tr("From {file}: {l} string(s) added as hard lines of {name}, {p} point(s) as picks, {o} closed string(s) placed as outlines on sections{list}.", { file: file.name, l: r.hardLines.length, name: def.name, p: r.picks.length, o: r.outlines.length, list: names.length ? `: ${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""}` : "" })
        + (r.flat ? ` ${tr("{n} string(s) without elevations were left out.", { n: r.flat })}` : "") + (r.offSection ? ` ${tr("{n} closed string(s) lie on no saved section (within 10 m) and were left out: draw or define that section first.", { n: r.offSection })}` : "") + (unitNote ? ` ${unitNote}` : ""));
    } catch (e) { setExportNote(e.message || String(e)); }
  };
  const exportInputs = async (all) => {
    const list = all ? defs : def ? [def] : [];
    const rows = explicitInputRows(list, sections);
    if (!rows.length) { setExportNote(tr("Nothing to export: no picks or drawn lines yet.")); return; }
    const crs = crsCell(project); /* #1053 — the CRS of x / y, as a column (#1064) */
    const csv = toCsv({ fields: [...INPUT_COLUMNS, "crs"], data: rows.map((r) => [...INPUT_COLUMNS.map((c) => r[c] ?? ""), crs]) }, { escapeFormulae: FORMULA_LEAD }); // #1082 — Papa, not a private quoter
    const name = all ? "explicit_surfaces_inputs" : `${(def.name || "surface").replace(/[^\w-]+/g, "_")}_inputs`;
    const res = await saveFile({ quiet: "success", suggestedName: `${name}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: `${csv}\r\n`, encoding: "text" });
    if (res?.ok) setExportNote(tr("Exported {n} row(s): picks, section-line and image-line vertices. Mapped contacts and dip guides are rebuilt at each build and not listed.", { n: rows.length }));
  };
  const splitUnit = () => {
    const mine = defs.filter((d) => unitOf(d) === curUnit);
    // TASKS.csv #873 — the built ones are ordered pairwise where both exist (scene y is the elevation; x, z the map)
    const built = mine.map((d) => ({ d, a: d.surfaceId && sc.meshes.current[d.surfaceId]?.geometry })).filter((x) => x.a?.attributes?.position && x.a.index);
    const { rank } = stackOrder(built.map(({ d, a }) => {
      const s = a.attributes.position.array, q = new Float64Array(s.length);
      for (let i = 0; i < s.length; i += 3) { q[i] = s[i]; q[i + 1] = s[i + 2]; q[i + 2] = s[i + 1]; }
      return { id: d.id, positions: q, indices: a.index.array };
    }));
    const asg = splitByElevation(mine.map((d) => ({ id: d.id, contact: contactOf(d), z: elevationOf(d), rank: rank[d.id] })));
    const left = mine.filter((d) => !asg[d.id]).length, n = new Set(Object.values(asg)).size;
    setDefs((p) => p.map((d) => (asg[d.id] ? { ...d, layer: asg[d.id] } : d)));
    setUnitNote(tr("{unit}: {n} layer(s), lettered from the top down.", { unit: curUnit, n }) + (left ? ` ${tr("{k} surface(s) not built yet were left as they were.", { k: left })}` : ""));
  };

  // TASKS.csv #864 — the fold-outs open by themselves once they hold something
  const digOpen = !!def && (!!(def.lines || []).length || digDrawing);
  const mapOpen = !!def?.mapContacts?.length;
  const linesOpen = showLines ?? (digOpen || mapOpen);
  const dxfStrings = def ? (def.lines || []).filter((l) => l.pts?.length >= 2 && l.imageId === "dxf").length : 0; // #2057, as the build line counts them (#1959)
  const lineHint = def ? tr("To draw this surface on a section: StrixViewer > Draw section, pick \"{name}\" under Explicit surfaces, draw the line, then Save contacts. The surface passes exactly through each line.", { name: def.name }) : ""; // TASKS.csv #884
  const row = { display: "flex", alignItems: "center", gap: 6, marginBottom: 6 };
  // TASKS.csv #5779 (group 12, Matt's yes 2026-12-26) — one column in style A: the surface, its unit and contact; the picks; its reach; Fine-tune; the figures of the build, whose
  // whole text opens under them. It rebuilds as you pick, so there is no run button.
  const picking = pickFor === def?.id && !digDrawing, hasInputs = !!def && (!!def.picks.length || !!(def.lines || []).length);
  const base = !!seedInfo?.base, lower = !!def && contactOf(def) === "lower";
  const seed = !seedInfo ? null // the logged contacts still to pick: [what the button does, its words, its tooltip]
    : base ? seedInfo.tops.some((t) => !pickedHoles.has(t.hole_id)) && [seedTops, tr("Add the logged base"), tr("One pick per hole where {unit} ends on a logged unit. Check them; move or delete outliers.", { unit: seedUnit })] // #1684
      : lower ? seedInfo.bases.some((t) => !pickedHoles.has(t.hole_id)) && [seedBases, tr("Add the logged bases"), tr("One pick per hole where {unit} ends. Check them.", { unit: seedUnit })] // #3771, #5854
        : seedInfo.tops.some((t) => !pickedHoles.has(t.hole_id)) && [seedTops, tr("Add the logged tops"), tr("One pick per hole where {unit} starts below a younger unit. Check them.", { unit: seedUnit })];
  const small = { width: "auto", display: "inline-flex", marginBottom: 0, padding: "3px 7px" };
  const lineCount = def ? (def.lines || []).length + sectionLinesOf(def, sections).length : 0;
  const built = def && shownStatus?.ok !== false ? builtStatusOf.current.get(def.id) ?? null : null; // while it rebuilds, the last build's figures stay
  const changed = def ? changedOf([["Snap to logged contacts", !!snap, true], ["Follow core readings", !!def.downholeGuide?.on, false], ["Built over", def.shape || "auto", "auto"], ["Stop at the outline", def.extent === "hull", false],
    ["Triangles through the points only", !!def.tin, false], ["Cut at the terrain", !hasTerrain || !!def.cutAtTerrain, true], ["Trim at the fault", !!def.boundedBy, false], ["Order", !!def.keepOrder, false]]) : [];
  return (
    <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      <StepPane id="explicit" column label={tr("Explicit surface")}
        steps={[
          { key: "unit", label: tr("Unit"), body: (<>
        <div style={{ ...row, marginBottom: 0 }}>
          <select value={def?.id || ""} onChange={(e) => { if (digDrawing) { finishLine(); setDigDrawing(false); showHover(null); } setSelId(e.target.value); setPickFor(null); setMore(false); }} disabled={!defs.length} style={{ ...box, flex: 1 }} aria-label={tr("Explicit surface")}>
            {!defs.length && <option value="">{tr("No surfaces yet")}</option>}
            {defs.map((d) => /* #4700 */ <option key={d.id} value={d.id}>{d.name}{d.picks.length ? ` · ${d.picks.length}` : ""}{d.name.includes(layerLabel(d)) ? "" : ` · ${layerLabel(d)}`}{oldGround(d) ? ` · ${tr("outdated")}` : ""}</option>)}
          </select>
          <button onClick={newSurface} className="gs-btn" style={{ flexShrink: 0, minHeight: 34 }}>{tr("+ New")}</button>
        </div>
        {def && <>
        <Pair wrap>
          <Field label={tr("Unit")}>
          <select value={curUnit} onChange={(e) => (e.target.value === NEW_UNIT ? newUnit() : assignUnit(e.target.value))} style={box} aria-label={tr("Unit this surface bounds")}
            title={tr("The unit this surface bounds.")}>
            {!allUnits.includes(curUnit) && <option value={curUnit}>{curUnit}</option>}
            {allUnits.map((u) => <option key={u} value={u}>{u}</option>)}
            {/* TASKS.csv #1547 (review #1497, Lawyers) — the logged lithology codes too, so 'Add the logged tops' is one choice away (with no
                Modelling codes yet the picker offered only the surface's own name, the groups and 'New unit...') */}
            {loggedUnits.some((u) => !allUnits.includes(u)) && <optgroup label={tr("Logged codes")}>{loggedUnits.filter((u) => !allUnits.includes(u)).map((u) => <option key={`log_${u}`} value={u}>{u}</option>)}</optgroup>}
            <option value={NEW_UNIT}>{tr("New unit…")}</option>
          </select>
          </Field>
          <Segmented label={tr("Contact")} fill value={contactOf(def)} onChange={(k) => update({ contact: k })} options={[
            ["upper", capital(tr("top")) /* "Top" is a view's name in the dictionaries */, tr("This surface is the top of {unit}: the unit lies below it.", { unit: layerLabel(def) })], ["lower", tr("Base"), tr("This surface is the base of {unit}: the unit lies above it.", { unit: layerLabel(def) })]]} />
        </Pair>
        {(unitCount > 1 || !!def.layer) && <Field label={tr("Layer")}>
          <select value={def.layer || ""} onChange={(e) => { update({ layer: e.target.value }); setUnitNote(null); }} style={box} aria-label={tr("Layer")}
            title={tr("A letter for each separate layer of the unit.")}>
            <option value="">{tr("One layer")}</option>
            {layerOpts.map((l) => <option key={l} value={l}>{tr("Layer {l}", { l })}</option>)}
          </select>
        </Field>}
        </>}
          </>) },
          def && { key: "picks", label: tr("Picks"), body: (<>
        {seed && !def.picks.length && <button data-btn-own="" onClick={seed[0]} title={seed[2]} className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }}><Crosshair size={14} />{" "}{seed[1]}</button>}
        <Squares items={[
          { id: "pick", Icon: Crosshair, label: tr("Pick"), title: picking ? tr("Picking: click contacts in 3D") : tr("Pick contacts in 3D"), pressed: picking, onClick: () => { setEditing(false); setDigDrawing(false); setDigPts([]); setPickFor(picking ? null : def.id); } },
          { id: "edit", Icon: Move, label: tr("Edit"), title: tr("Drag a pick: along a hole, or up and down elsewhere (Shift: sideways). Alt + click deletes."), pressed: editing, disabled: !hasInputs, onClick: () => { setPickFor(null); setEditing((v) => !v); setLineTool("move"); pendRef.current = null; setToolHint(null); } },
          { id: "undo", Icon: Undo2, label: tr("Undo"), title: tr("Undo (Ctrl+Z) — picks, lines and settings"), disabled: !canUndo, onClick: undo },
          { id: "redo", Icon: Redo2, label: tr("Redo"), title: tr("Redo (Ctrl+Y)"), disabled: !canRedo, onClick: redo },
          { id: "more", Icon: Ellipsis, label: tr("More"), on: more, onClick: () => setMore((v) => !v) }]} />
        <input ref={dxfInputRef} type="file" accept=".dxf" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importDxfStrings(f); e.target.value = ""; }} />{/* TASKS.csv #875 */}
        {more && <div role="group" aria-label={tr("More")} style={{ display: "flex", flexDirection: "column" }}>
          <button data-btn-own="" className="sp-line" onClick={() => update({ picks: def.picks.slice(0, -1) })} disabled={!def.picks.length}>{tr("Undo last pick")}</button>
          <label className="sp-line">{tr("Colour")}<input type="color" value={def.color} onChange={(e) => update({ color: e.target.value })} aria-label={tr("Colour")} style={{ width: 28, height: 22, padding: 0, border: "none", background: "none" }} /></label>
          <button data-btn-own="" className="sp-line" onClick={(e) => exportInputs(e.shiftKey)} title={tr("Save this surface's picks and drawn line vertices as CSV (coordinates, hole and depth, the units either side). Shift-click: all explicit surfaces.")}>{tr("Save as CSV")}</button>{/* TASKS.csv #880 */}
          <button data-btn-own="" className="sp-line" onClick={() => dxfInputRef.current?.click()} title={tr("Import interpretation strings from a DXF: open 3D strings become hard lines, points become picks, and closed strings on a saved section become outlines for Link into a solid.")}>{tr("Import DXF strings…")}</button>
          <button data-btn-own="" className="sp-line sp-line--remove" onClick={async () => { if (!await confirmDestructive(tr("Delete the explicit surface \"{name}\" with its picks and lines?", { name: def.name }), { undoable: true })) return; setPickFor(null); onRemove(def); setSelId(""); }} title={tr("Delete this explicit surface and its mesh")}>{tr("Delete")}</button>
        </div>}
        {picking && <div role="status" style={muted}>{tr("Picking: click contacts in 3D")}</div>}
        {/* TASKS.csv #913 — say how to delete; the deletion's confirmation; the line tools (#828) */}
        {editing && !!(def.lines || []).length && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "4px 0" }} role="group" aria-label={tr("Line tools")}>
                {[["move", "Move points", "Drag a point to move it; Alt + click deletes it (a pick on a hole too)."], ["insert", "Insert point", "Click on a line to add a point there."], ["split", "Split", "Click a point in the middle of a line to cut it in two."], ["join", "Join", "Click the end of one line, then the end of another: they become one line."], ["extend", "Extend", "Click the end of a line, then the line it should reach (another line on the same image, or the ground): it is lengthened, or trimmed, to meet it."]].map(([k, label, hint]) => {
                  const on = editing && lineTool === k;
                  return <button data-btn-own="" key={k} title={tr(hint)} aria-pressed={on} onClick={() => { setLineTool(k); pendRef.current = null; setToolHint(tr(hint)); if (digDrawing) { finishLine(); setDigDrawing(false); showHover(null); } setPickFor(null); setEditing(true); }}
                    style={{ ...pBtn, width: "auto", marginBottom: 0, padding: "3px 7px", ...(on ? { background: "var(--color-accent)", color: "var(--color-text)" } : {}) }}>{tr(label)}</button>;
                })}
              </div>
        )}
        {editing && <div role="status" style={muted}>{toolHint || tr("Alt + click a pick to delete it.")}</div>}
        {exportNote && <div role="status" style={muted}>{exportNote}</div>}{/* #880 */}
        <Chips items={[seedInfo?.holes.length > 0 && [tr("Holes with a pick"), `${seedInfo.holes.filter((h) => pickedHoles.has(h)).length} / ${seedInfo.holes.length}`, tr("{a} of {b} holes logging {unit} have a pick.", { a: seedInfo.holes.filter((h) => pickedHoles.has(h)).length, b: seedInfo.holes.length, unit: seedUnit })],
          [tr("Lines"), lineCount, lineHint]]} />
        {seedNote && <div role="status" title={seedNote} style={muted}>{seedNote.split(/(?<=[.!?]) /)[0]}</div>}{/* #4070 — the first sentence; the whole note is its tooltip */}
        {seed && !!def.picks.length && <div><button onClick={seed[0]} title={seed[2]} className="gs-btn gs-btn--block" style={small}>{seed[1]}</button></div>}
        {seedInfo && !base && lower && !seedInfo.bases.length && noBase && <div style={muted}>{tr("No base in {m} hole(s): {why}.", noBase)}</div>}{/* #5854 — why there is no button */}
        {seedInfo && !base && !lower && absentNew.length > 0 && <div><button onClick={seedAbsent} title={tr("Holes going straight from the unit above {unit} to one below: {unit} is absent there.", { unit: seedUnit })} className="gs-btn gs-btn--block" style={small}>{tr("Add {n} zero-thickness pick(s) where {unit} is missing", { n: absentNew.length, unit: seedUnit })}</button></div>}{/* #2921 */}
        {eventOpts.length > 0 && eventOpt && ( // TASKS.csv #2317 — depth picks (regolith events) as this surface's picks
          <div style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.4, color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span>{tr("Depth picks:")}</span>
            <select aria-label={tr("Depth picks to add")} value={eventOpt.key} onChange={(e) => setEventKey(e.target.value)} style={smallSel}>
              {eventOpts.map((o) => <option key={o.key} value={o.key}>{tr("{code} in {layer} ({n} holes)", { code: o.code, layer: o.layerName, n: o.holes })}</option>)}
            </select>
            <button onClick={seedEvents} disabled={eventOpt.tops.every((t) => pickedHoles.has(t.hole_id))} title={tr("One pick per hole at this code's logged depth (the shallowest if logged twice). Holes already picked on this surface are left as they are.")} className="gs-btn gs-btn--block" style={{ width: "auto", display: "inline-flex", marginBottom: 0, padding: "2px 6px" }}>{tr("Add picks")}</button>
          </div>
        )}
        {dupHoles.size > 0 && ( // TASKS.csv #866 — a contact crosses a hole once unless folded or faulted
          <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginBottom: 6, color: "var(--color-warn-text)" }}>
            {tr("Several picks on one hole: {list}. A contact crosses a hole once unless folded or faulted.", { list: [...dupHoles].map(([h, n]) => `${h} (${n})`).join(", ") })}{" "}
            <button onClick={keepShallowest} className="gs-btn gs-btn--block" style={{ width: "auto", display: "inline-flex", marginBottom: 0, padding: "2px 6px" }}>{tr("Keep the shallowest pick on each hole")}</button>
          </div>
        )}
        {ep?.moved > 0 && <div style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.4, marginBottom: 6, color: "var(--color-text-secondary)" }}>{tr("{n} pick(s) moved up to {d} m with the holes' current traces.", { n: ep.moved, d: ep.maxMove.toFixed(1) })}</div>}{/* TASKS.csv #888 */}
        {shownStatus && !shownStatus.built && <div role="status" title={shownStatus.short ? shownStatus.text : undefined} style={shownStatus.ok ? muted : amber}>{shownStatus.short || shownStatus.text}</div>}{/* shownStatus: #3115 */}
        {def.picks.length > 0 && <details open={picksOpen} onToggle={(e) => { if (e.currentTarget.open !== picksOpen) setShowPicks(e.currentTarget.open); }}>
          <summary style={foldHead}>{tr("Picks ({n})", { n: def.picks.length })}</summary>
          <div style={{ maxHeight: 190, overflowY: "auto", marginTop: 5 }}>
          {/* TASKS.csv #883 — every pick says where it landed (a click on the terrain or another surface is not a contact); the last one first */}
        {[def.picks[def.picks.length - 1], ...def.picks.slice(0, -1)].map((p, i) => (
          <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginBottom: 2 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {dupHoles.has(p.hole_id) ? "⚠ " : ""}{i ? pickLabel(p) : <b>{tr("Last pick: {what}", { what: pickLabel(p) })}</b>}
            </span>
            <button data-btn-own="" onClick={() => update({ picks: def.picks.filter((q) => q.id !== p.id) })} aria-label={tr("Remove this pick")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-muted)", padding: 0 }}><XIcon size={12} /></button>
          </div>
        ))}
          </div>
        </details>}
        <details open={linesOpen} onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open !== linesOpen) setShowLines(e.currentTarget.open); }}>
          <summary style={foldHead}>{tr("Lines (section image, geological map)")}</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
        <div title={lineHint} style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>
          {/* TASKS.csv #2057 (review #2013) — 'No section lines yet' beside 'Includes 2 string(s) imported from DXF': the DXF strings are hard lines too, counted apart */}
          {ep.lines ? tr("{lines} section line(s) on {sections} section(s): hard lines, a point every {sp} m.", { lines: ep.lines, sections: ep.sections, sp: Math.round(ep.spacing || LINE_SPACING) })
            : dxfStrings ? tr(dxfStrings === 1 ? "No lines drawn on sections yet; {n} string imported from DXF is a hard line of this surface." : "No lines drawn on sections yet; {n} strings imported from DXF are hard lines of this surface.", { n: dxfStrings })
            : tr("No section lines yet.")}
        </div>
        {/* TASKS.csv #824 — digitize contacts on a section image in the 3D view */}
        <details open={digOpen}>
          <summary style={{ ...foldHead, marginBottom: 6 }}>{tr("Digitize a section image")}</summary>
          {!images.length ? (
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Import and georeference a section image (StrixViewer sidebar > Section images) to draw on it.")}</div>
          ) : (<>
            <div style={row}>
              <select value={digImage?.id || ""} onChange={(e) => { setDigImageId(e.target.value); setDigPts([]); }} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Section image")}>
                {images.map((im) => <option key={im.id} value={im.id}>{im.name}</option>)}
              </select>
              <button onClick={faceImage} title={tr("Turn the view square on to this section image")} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "5px 8px" }}>{tr("Look square on")}</button>
            </div>
            <button data-btn-own="" onClick={() => (digDrawing ? (finishLine(), stopDigitizing()) : startDigitizing())} aria-pressed={digDrawing}
              style={{ ...pBtn, marginBottom: 4, justifyContent: "center", ...(digDrawing ? { background: "var(--color-accent)", color: "var(--color-text)" } : {}) }}>
              <Pencil size={14} />{" "}{digDrawing ? tr("Drawing — click to stop") : tr("Draw contact lines on it")}
            </button>
            <label style={{ ...row, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("Lines drawn on a section image snap to logged contacts of holes within this distance. The point stays where the contact was logged, on the hole.")}>
              {tr("Section images: snap to contacts of holes within")}
              <NumberInput min="0" step="1" value={imageSnapM} onChange={(n) => setImageSnapM(n)} style={{ ...numInput, width: 52 }} />{" m"}
            </label>
            {/* TASKS.csv #892 — the keys in one line; what a point snaps to is the tooltip */}
            {digDrawing && <div role="status" title={`${tr("A point within 10 px of one already drawn on this image joins it.")} ${tr("Black dots: logged contacts within 15 m of the section, and hole crossings; a point snaps to them, to drawn lines and to the dashed ground line. Hold Shift for level, vertical or 45°.")}`} style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginBottom: 4, color: "var(--color-text-secondary)" }}>
              {tr("Click along {name}'s contact on the image.", { name: def.name })} {tr("Enter or double-click: finish the line · Backspace: remove the last point · Esc: stop · Shift: level / vertical / 45°.")}
              {digPts.length ? ` ${tr("{n} point(s) in this line.", { n: digPts.length })}` : ""}
              {hoverLabel ? <b>{` ${tr("Snap: {v}", { v: hoverLabel })}`}</b> : null}
            </div>}
            {(def.lines || []).map((ln, i) => (
              <div key={ln.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginBottom: 2 }}>
                <NameInSentence style={{ flex: 1 }} text={tr("Line {i} on {image} · {n} points", { i: i + 1, image: NAME_HERE, n: ln.pts.length })} name={sectionImages.find((im) => im.id === ln.imageId)?.name || tr("(image removed)")} />
                <button data-btn-own="" onClick={() => update({ lines: def.lines.filter((x) => x.id !== ln.id) })} aria-label={tr("Remove this line")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-muted)", padding: 0 }}><XIcon size={12} /></button>
              </div>
            ))}
          </>)}
        </details>
        {/* TASKS.csv #817 — mapped contacts as hard lines, with an optional dip guide */}
        <details open={mapOpen}>
          <summary style={{ ...foldHead, marginBottom: 6 }}>{tr("From the geological map")}</summary>
          {!polys.length ? (
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Import a geological map (Geological Mapping > Geology map) first.")}</div>
          ) : (<>
            <div style={row}>
              <select value={mapLayer?.id || ""} onChange={(e) => { setMapLayerId(e.target.value); setMapField(""); setPairKey(""); }} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Map layer")}>
                {polys.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <select value={unitField} onChange={(e) => { setMapField(e.target.value); setPairKey(""); }} style={{ ...smallSel, width: 96 }} aria-label={tr("Unit field")} title={tr("The attribute that names the map units")}>
                {fieldsOf(mapLayer).map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div style={row}>
              <select value={pair ? pair.units.join("|") : ""} onChange={(e) => setPairKey(e.target.value)} disabled={!pairs.length} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Mapped contact")}>
                {!pairs.length && <option value="">{refused ? "–" : tr("No contacts between units on this map")}</option>}
                {pairs.map((p) => <option key={p.units.join("|")} value={p.units.join("|")}>{tr("{a} | {b} ({km} km)", { a: p.units[0], b: p.units[1], km: (p.lengthM / 1000).toFixed(2) })}</option>)}
              </select>
              <button disabled={!pair || !hasTerrain} title={hasTerrain ? tr("This mapped contact, draped on the terrain, becomes a hard line of the surface") : tr("Needs a terrain: the contact is placed on the ground")}
                onClick={() => { const c = { layerId: mapLayer.id, field: unitField, units: pair.units }; if (!(def.mapContacts || []).some((x) => x.layerId === c.layerId && x.field === c.field && x.units.join("|") === c.units.join("|"))) update({ mapContacts: [...(def.mapContacts || []), c] }); }}
                className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "5px 8px", opacity: pair && hasTerrain ? 1 : 0.5 }}>{tr("+ Add")}</button>
            </div>
            {refused && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 6 }}>{mapTooLargeText()}</div>}
            {(def.mapContacts || []).map((c, i) => (
              <div key={`${c.layerId}|${c.units.join("|")}`} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-xs)", marginBottom: 2 }}>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.units.join(" | ")} · {polys.find((l) => l.id === c.layerId)?.name || tr("(layer removed)")}</span>
                <button data-btn-own="" onClick={() => update({ mapContacts: def.mapContacts.filter((_, j) => j !== i) })} aria-label={tr("Remove this mapped contact")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-muted)", padding: 0 }}><XIcon size={12} /></button>
              </div>
            ))}
            {!!def.mapContacts?.length && (<>
              <label style={{ ...row, cursor: "pointer", marginTop: 4 }} title={tr("Adds a constructed line, not an observation, below each mapped contact down its dip: from bedding readings within the radius, or else the dip fitted to its trace on the terrain. The surface passes exactly through it.")}>
                <input type="checkbox" checked={!!def.dipGuide?.on} onChange={(e) => update({ dipGuide: { depth: 100, radius: 500, ...(def.dipGuide || {}), on: e.target.checked } })} />{tr("Dip guide: project the contact down its dip")}
              </label>
              {def.dipGuide?.on && (
                <>
                  <div style={row}>
                    <span style={{ width: 120, flexShrink: 0 }}>{tr("Guide depth")}</span>
                    <NumberInput min={10} step={10} value={def.dipGuide.depth ?? 100} onChange={(n) => update({ dipGuide: { ...def.dipGuide, depth: n } })} style={{ ...numInput, width: 64 }} aria-label={tr("Guide depth")} /><span>m</span>
                  </div>
                  <div style={row} title={tr("A bedding measurement within this distance of the contact gives its dip; beyond it, the dip fitted to the contact's own trace is used")}>
                    <span style={{ width: 120, flexShrink: 0 }}>{tr("Measurements within")}</span>
                    <NumberInput min={0} step={50} value={def.dipGuide.radius ?? 500} onChange={(n) => update({ dipGuide: { ...def.dipGuide, radius: n } })} style={{ ...numInput, width: 64 }} aria-label={tr("Measurements within")} /><span>m</span>
                  </div>
                  {/* TASKS.csv #872 — which readings may speak for this contact: the geologist decides (both off by default) */}
                  <label style={{ ...row, cursor: "pointer" }} title={tr("Off: only bedding inside the contact's two units is used. On: bedding of any unit within the radius.")}>
                    <input type="checkbox" checked={!!def.dipGuide.otherUnits} onChange={(e) => update({ dipGuide: { ...def.dipGuide, otherUnits: e.target.checked } })} />{tr("Use bedding from other units")}
                  </label>
                  <label style={{ ...row, cursor: "pointer", opacity: faultLines.length ? 1 : 0.6 }} title={faultLines.length ? tr("Off: a reading on the other side of a mapped fault from the contact is not used. On: it is.") : tr("No mapped faults found (line features named fault, thrust or shear).")}>
                    <input type="checkbox" checked={!!def.dipGuide.acrossFaults} disabled={!faultLines.length} onChange={(e) => update({ dipGuide: { ...def.dipGuide, acrossFaults: e.target.checked } })} />{tr("Use bedding across mapped faults")}
                  </label>
                </>
              )}
              <div style={{ fontSize: "var(--font-size-xs)", lineHeight: 1.4, color: "var(--color-text-muted)" }}>
                {tr("{n} line(s) on the terrain.", { n: mapPart.lines.length })}
                {mapPart.guides ? ` ${tr("Dip guide: {m} from measurements, {f} from the trace, {s} without a dip.", { m: mapPart.guides.measured, f: mapPart.guides.fitted, s: mapPart.guides.skipped })}` : ""}
                {mapPart.guides?.otherUnitReadings ? ` ${tr("{n} bedding reading(s) in other units not used.", { n: mapPart.guides.otherUnitReadings })}` : ""}
                {mapPart.guides?.acrossFaultPoints ? ` ${tr("At {n} point(s) a reading across a mapped fault was not used.", { n: mapPart.guides.acrossFaultPoints })}` : ""}
                {mapPart.guides?.disagree ? <span style={{ color: "var(--color-warn-text)" }}>{` ${tr("At {n} point(s) bedding and the contact's trace dip differ by over 30° (up to {d}°).", { n: mapPart.guides.disagree, d: mapPart.guides.maxDisagreeDeg })}`}</span> : null}{/* #872 */}
                {mapPart.missing ? ` ${hasTerrain ? tr("{k} mapped contact(s) not found on the map or the terrain.", { k: mapPart.missing }) : tr("Load a terrain to place the mapped contacts.")}` : ""}
              </div>
            </>)}
          </>)}
        </details>
          </div>
        </details>
          </>) },
          def && { key: "shape", label: tr("Shape"), body: (
        <Pair wrap>
          <Field label={tr("Extend (m)")} title={tr("Auto: 15 % of the shorter span. Beyond the inputs it is extrapolated.") /* TASKS.csv #870 */}>
            <NumberInput min={0} step={10} allowEmpty value={def.margin ?? null} placeholder={tr("auto")} onChange={(n) => update({ margin: n })} style={box} aria-label={tr("Extend beyond picks")} />
          </Field>
          <Field label={tr("Mesh")}>
            <select value={def.resolution || 80} onChange={(e) => update({ resolution: Number(e.target.value) })} style={box} aria-label={tr("Mesh detail")}>
              <option value={40}>{tr("Coarse")}</option><option value={80}>{tr("Standard")}</option><option value={140}>{tr("Fine")}</option>
            </select>
          </Field>
        </Pair>) },
        ].filter(Boolean)}
        fineTune={def ? <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="explicit" changes={changed} note={changed.length ? "" : tr("picks, shape, fault, history")}><div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Head>{tr("Picks")}</Head>
        <Tick checked={snap} onChange={setSnap} title={tr("A click on a hole snaps to the nearest logged contact within {m} m down-hole; untick to take the exact point clicked.", { m: SNAP_REACH_M })}>{tr("Snap to logged contacts")}</Tick>
        {(sc.structure || []).length > 0 && (<> {/* TASKS.csv #1002 */}
          <Tick checked={!!def.downholeGuide?.on} onChange={(on) => update({ downholeGuide: { windowM: 3, reachM: 25, type: "contact", ...(def.downholeGuide || {}), on } })} title={tr("The nearest core reading adds lines along its dip and strike at each hole pick.")}>{tr("Follow core readings")}</Tick>
          {def.downholeGuide?.on && (<>
            <Pair wrap>
              <Field label={tr("Within (m)")} title={tr("Readings within (m down-hole)")}><NumberInput min={0.5} step={0.5} value={def.downholeGuide.windowM ?? 3} onChange={(n) => update({ downholeGuide: { ...def.downholeGuide, windowM: n } })} style={box} aria-label={tr("Readings within (m down-hole)")} /></Field>
              <Field label={tr("Length (m)")} title={tr("Guide line length (m each way)")}><NumberInput min={5} step={5} value={def.downholeGuide.reachM ?? 25} onChange={(n) => update({ downholeGuide: { ...def.downholeGuide, reachM: n } })} style={box} aria-label={tr("Guide line length (m each way)")} /></Field>
            </Pair>
            <Field label={tr("Structure type")}>
              <select value={def.downholeGuide.type ?? "contact"} onChange={(e) => update({ downholeGuide: { ...def.downholeGuide, type: e.target.value } })} style={box} aria-label={tr("Structure type")}>
                <option value="contact">{(() => { const c = contactLikeTypes((sc.structure || []).map((r) => r.value)); return c.length ? tr("contacts and bedding ({codes})", { codes: c.join(", ") }) : tr("contacts and bedding (none logged: choose a type)"); })()}</option>
                <option value="">{tr("any type (fractures and veins too)")}</option>
                {[...new Set((sc.structure || []).map((r) => String(r.value ?? "")).filter(Boolean))].sort().map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </>)}
        </>)}
        <Head>{tr("Shape")}</Head>
        <Field label={tr("Built over")} title={tr("Automatic: from the section lines, else the best-fit plane.")}>
          <select value={def.shape || "legacy"} onChange={(e) => update({ shape: e.target.value })} style={box} aria-label={tr("Shape")}>
            {!def.shape && <option value="legacy">{tr("As built (best-fit plane)")}</option>}
            <option value="auto">{tr("Automatic")}</option><option value="map">{tr("Elevation over the map")}</option><option value="plane">{tr("Over its own plane (steep)")}</option><option value="ground">{tr("Follow the terrain")}</option>{/* TASKS.csv #4258 */}
          </select>
        </Field>
        {def.shape && def.shape !== "legacy" && <div style={muted}>{def.shape === "ground" ? tr("Fits the depth below the ground.") : def.shape === "map" ? tr("Elevation over the map: one height per map point; flat-lying to moderately dipping.") : def.shape === "plane" ? tr("Over its own plane: steep contacts, dykes and faults.") : tr("Automatic: chosen from the lines on sections and the picks.")}</div>}{/* #892 */}
        <Tick checked={def.extent === "hull"} onChange={(on) => update({ extent: on ? "hull" : "box" })} title={tr("On: the mesh stops at the inputs' outline plus the margin.")}>{tr("Stop at the outline")}</Tick>{/* #2921 */}
        {/* TASKS.csv #1958 — a point file or a pit survey as it is: a TIN, not a fitted surface */}
        <Tick checked={!!def.tin} onChange={(on) => update({ tin: on })} title={tr("An unsmoothed TIN through every pick and line vertex; nothing beyond them.")}>{tr("Triangles through the points only")}</Tick>
        <Tick checked={!!def.cutAtTerrain} disabled={!hasTerrain} onChange={(on) => update({ cutAtTerrain: on })}>{hasTerrain ? tr("Cut at the terrain") : tr("Cut at the terrain (no terrain loaded)")}</Tick>
        {unitCount > 1 && <Head>{tr("Unit")}</Head>}
        {unitCount > 1 && (
          <div style={{ fontSize: "var(--font-size-xs)", marginBottom: 6, lineHeight: 1.4 }}>
            <div style={{ color: "var(--color-text-muted)" }}>{unitInfo.layers.map((l) => tr("{layer}: {u} upper, {d} lower", { layer: l.layer ? `${curUnit} ${l.layer}` : curUnit, u: l.upper.length, d: l.lower.length })).join(" · ")}</div>
            <button onClick={splitUnit} title={tr("Letters its surfaces A, B, C from the top down.")}
              className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0, justifyContent: "center", padding: "3px 7px" }}>{tr("Split {unit} into layers by elevation", { unit: curUnit })}</button>
            {unitNote && <div role="status" style={{ marginTop: 3, color: "var(--color-text-secondary)" }}>{unitNote}</div>}
            {thicknessPairs.length > 0 && <button onClick={measureThickness} title={tr("Minimum, mean and maximum thickness, top to base.")}
              className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0, justifyContent: "center", padding: "3px 7px" }}>{tr("Thickness between top and base")}</button>}{/* TASKS.csv #896 */}
            {thickNote && <div role="status" style={{ marginTop: 3, color: thickNote.crossing ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{thickNote.text}</div>}
          </div>
        )}
        <Head><span title={tr("One surface per fault block, trimmed at the fault; nothing is moved.")}>{tr("Fault")}</span></Head>
        {/* TASKS.csv #861 — a fault block: this surface is trimmed at a fault, keeping one side */}
        <div>
          <div style={row}>
            <select value={def.boundedBy?.surfaceId || ""} onChange={(e) => update({ boundedBy: e.target.value ? { surfaceId: e.target.value, side: def.boundedBy?.side || 1 } : null })} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Trim at the fault")}>
              <option value="">{tr("Not trimmed at a fault")}</option>
              {/* TASKS.csv #2237 (review #2013) — 'Top of IMZ' (a contact) sat in one list with the faults: the faults apart, the other surfaces
                  after them under their own heading (an imported or untyped surface can still bound a block) */}
              {[[true, tr("Faults")], [false, tr("Other surfaces (not typed as faults)")]].map(([isFault, label]) => {
                const list = faultChoices.filter((x) => (x.type === "fault") === isFault);
                return list.length ? <optgroup key={label} label={label}>{list.map((x) => <option key={x.id} value={x.id}>{surfaceNames.get(x.id) ?? x.name}</option>)}</optgroup> : null;
              })}{/* #1550: the fault type was a ' · fault' suffix */}
            </select>
          </div>
          {def.boundedBy && (<>
            <div style={row}>
              <select value={String(def.boundedBy.side)} onChange={(e) => update({ boundedBy: { ...def.boundedBy, side: Number(e.target.value) } })} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Side to keep")}>
                <option value="1">{sideLabels.plus}</option>
                <option value="-1">{sideLabels.minus}</option>
              </select>
            </div>
            <button onClick={otherBlock} className="gs-btn gs-btn--block" style={{ marginBottom: 0, justifyContent: "center", padding: "3px 7px" }}>{tr("New surface for the other block")}</button>
          </>)}
        </div>
        {(pileTop || pileBase) && <Head>{tr("Order")}</Head>}
        {pileTop && ( // TASKS.csv #2921 — the order from the holes, against the next explicit top up
          <label style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginBottom: 6, cursor: "pointer" }} title={tr("{k} of {n} holes logging both put {u} above {x}. On: this surface is lowered onto \"{upper}\" wherever it would rise above it. Off: only checked after each build.", { u: pileTop.unit, x: seedUnit, k: pileTop.rel.agree, n: pileTop.rel.of, upper: pileTop.name })}>
            <input type="checkbox" checked={!!def.keepOrder} onChange={(e) => update({ keepOrder: e.target.checked })} style={{ marginTop: 2 }} />
            <span>{tr("Keep under {upper}", { upper: pileTop.name })}</span>
          </label>
        )}
        {pileBase && ( // TASKS.csv #3113 — the thickness map down to the next explicit top under this one
          <div style={{ marginBottom: 6 }}>
            <button onClick={isopachMap} title={tr("A map of the vertical distance from this top down to \"{lower}\" (the next top in the holes' order), with the volume, in Maps > GeoTIFF / GXF and StrixViewer.", { lower: pileBase.name })}
              className="gs-btn gs-btn--block" style={{ width: "auto", display: "inline-flex", marginBottom: 0, padding: "2px 6px" }}>{tr("Thickness map down to {lower}", { lower: pileBase.name })}</button>
            {isoNote && <div role="status" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginTop: 3, color: isoNote.warn ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{isoNote.text}</div>}
            {(keptBelow.length > 0 || pileRun) && ( // TASKS.csv #3115
              <button onClick={rebuildPile} disabled={!!pileRun} title={tr("Opens each top under this one in turn, top-down ({list}), so those kept under the top above rebuild against its current surface.", { list: pileBelow.map((t) => t.name).join(", ") })}
                className="gs-btn gs-btn--block" style={{ width: "auto", display: "inline-flex", marginTop: 4, marginBottom: 0, padding: "2px 6px" }}>{pileRun ? tr("Rebuilding {name} ({i} of {n})…", { name: pileRun.names[pileRun.i], i: pileRun.i + 1, n: pileRun.ids.length }) : tr("Rebuild the pile under it ({n} tops)", { n: pileBelow.length })}</button>
            )}
            {pileNote && <div role="status" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4, marginTop: 3, color: pileNote.warn ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{pileNote.text}</div>}
          </div>
        )}        {(def.log || []).length > 0 && ( // TASKS.csv #878
          <details style={{ fontSize: "var(--font-size-xs)", marginBottom: 6, color: "var(--color-text-secondary)" }}>
            <summary style={{ cursor: "pointer" }}>{tr("History ({n} changes)", { n: def.log.length })}</summary>
            <div style={{ maxHeight: 140, overflowY: "auto", marginTop: 4, lineHeight: 1.4 }}>
              {[...def.log].reverse().slice(0, 50).map((e, i) => <div key={i}><span style={{ color: "var(--color-text-muted)" }}>{shownMinute(e.at)}</span> {e.what}</div>)}
            </div>
            <button onClick={keepVersion} disabled={!def.surfaceId || !sc.meshes.current[def.surfaceId]} title={tr("Copy this build to the surface list as a frozen version (it does not rebuild); this surface is marked as superseding it.")} className="gs-btn gs-btn--block" style={{ width: "auto", display: "inline-flex", marginTop: 4, marginBottom: 0, padding: "2px 6px" }}>{tr("Keep this build as a version")}</button>
            {keptNote && <div role="status" style={{ marginTop: 3 }}>{keptNote}</div>}
          </details>
        )}
        </div></AdvancedFold> : null}
        result={{ key: built ? def.id : null, title: built?.fig ? tr("Built from {n} points", { n: built.fig.n }) : tr("Result"), body: built && (
          <details data-build-text="">
            <summary title={tr("The full text of the build")} style={{ cursor: "pointer", listStyle: "none" }}>
              {built.fig ? <PanelFigures tiles={[
                [tr("Extrapolated"), num(`${Math.round(built.fig.beyondPct)} %`), tr("beyond the picks"), built.fig.beyondPct >= 50 ? "high" : built.fig.beyondPct >= 25 ? "some" : null],
                built.fig.looM != null && [tr("Leave-one-out"), num(`${built.fig.looM.toFixed(1)} m`), built.fig.weak ? tr("weak between the picks") : tr("typical miss"), built.fig.weak ? "high" : null, tr("Each input predicted from the others")]]} />
                : <span style={muted}>{built.short || built.text}</span>}
              {built.fig?.notes.map((n, i) => <div key={i} style={{ ...amber, marginTop: 6 }}>{n}</div>)}
            </summary>
            <div style={{ ...muted, marginTop: 8 }}>{built.text}</div>
          </details>) }} />
    </div>
  );
}
