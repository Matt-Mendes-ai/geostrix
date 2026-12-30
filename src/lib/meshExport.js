// Export a generated implicit surface's triangle mesh to standard formats other software can open
// (TASKS.csv #143). Once a surface exists it currently only lives inside GeoStrix's own 3D view — no
// handoff to Vulcan/Surpac/Datamine, geotechnical software, or even a generic mesh viewer. This closes
// that gap with three formats covering the common cases: OBJ (universal, human-readable, opens in
// nearly anything), glTF/GLB (modern standard, preserves normals, good for web/Blender/etc.), and DXF
// (3DFACE entities — the one most mining-software users will actually reach for first).
//
// All three write REAL-WORLD coordinates (project easting/northing/elevation), not GeoStrix's internal
// scene-space (which is just the world shifted to keep numbers small/precise near the origin — see
// ViewerModule.jsx's originRef). Nobody downstream wants a mesh sitting at scene-local coordinates
// with no way to place it back on the property; sceneVertsToWorld below undoes exactly the shift
// ViewerModule's own sceneToApi/apiToScene helpers already use elsewhere in this codebase (world =
// scene + origin on x, world = origin - scene.z on y/northing, world = scene.y + origin.z on
// elevation), so an exported mesh drops in at the same coordinates as the source drillhole/assay data.
//
// TASKS.csv #140's volumetrics work is a good reason to trust this coordinate mapping. computeMeshVolume
// there treats the raw scene-space vertices as already being real-world *meters* (i.e. Euclidean
// distances in scene-space equal real-world distances) — true only if the scene<->world map is a rigid
// motion (pure rotation/reflection + translation, no scaling/shear). That is the same assumption this
// module leans on going the other direction: converting scene coordinates to world coordinates is a
// coordinate-frame change, not a distortion, so mesh shape/scale/angles come out unchanged. Both this
// module and volumetrics.js verified their own math independently (see this repo's test scripts /
// TASKS.csv entries) rather than one silently trusting the other's assumption.
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { densityFileText } from "./blockDensity.js"; // TASKS.csv #5762
import * as THREE from "three";
import { sceneVertsToWorldFlat } from "./meshFlat.js"; // #1072
import { axesText } from "./axesUnits.js"; // TASKS.csv #5751
import { NOT_A_RESOURCE } from "./provenance.js"; // TASKS.csv #1053 — one wording for every stamp
import { pacedSteps, runSteps } from "./compactTable.js"; // TASKS.csv #5450
import { DXF_R12_HEADER, sanitizeLayerName } from "./dxf.js"; // TASKS.csv #1114 — one header and one layer-name rule for both DXF writers
import { figuresOff, metresPerUnit } from "./metreUnits.js"; import { unitLine } from "./gocadUnits.js"; import { withoutFigures, WITHHELD } from "./withoutFigures.js"; import { rangeNamed } from "./paramRows.js"; import { veinMissM } from "./paneSteps.js" /* #5586 */; // TASKS.csv #5334
import { localStamp } from "./localDate.js"; // TASKS.csv #5871

// Reads a mesh's position/index buffers and returns plain arrays of world-space vertices + 0-based
// triangle indices. `origin` is ViewerModule's originRef.current ({x,y,z} world coords of the scene
// origin). Kept independent of THREE so the OBJ/DXF writers below don't need a THREE.Mesh at all —
// only exportGLTF (which needs a real THREE geometry to hand to GLTFExporter) builds one.
export function sceneVertsToWorld(geometry, origin) {
  const pos = geometry?.attributes?.position;
  if (!pos) return { vertices: [], indices: [] };
  const ox = origin?.x || 0, oy = origin?.y || 0, oz = origin?.z || 0;
  const vertices = [];
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i), sy = pos.getY(i), sz = pos.getZ(i);
    // inverse of ViewerModule's sceneToApi + origin-add (see module header comment)
    vertices.push([sx + ox, oy - sz, sy + oz]);
  }
  const index = geometry.index;
  const indices = [];
  if (index) {
    for (let i = 0; i < index.count; i++) indices.push(index.getX(i));
  } else {
    for (let i = 0; i < pos.count; i++) indices.push(i);
  }
  return { vertices, indices };
}

// sceneVertsToWorldFlat lives in meshFlat.js (TASKS.csv #600: the surface save path needs it at startup; the
// rest of this module, with three's GLTFExporter, now loads on first export).
export { sceneVertsToWorldFlat } from "./meshFlat.js";

// TASKS.csv #269 — provenance stamp. A mesh that leaves this app with no record of the cutoff,
// method, search radius, cell size, closure mode, density and sample count behind it is a mesh that
// gets re-imported six months later as gospel. `provenance` is the surface's own params block (see
// runNumericModel); this renders it as plain comment lines the format allows, always leading with the
// "not a Mineral Resource estimate" line so it survives being read by a human or grepped by a script.
// TASKS.csv #1053 — [xmin, ymin, zmin, xmax, ymax, zmax] of world vertices (flat x, y, z), for extra.worldBox
export function worldBoxOf(V) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < V.length; i += 3) for (let k = 0; k < 3; k++) { const v = V[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
  return b[0] <= b[3] ? b : null;
}
// TASKS.csv #5448 — a header states what the surface stored, nothing else: a value it has not (left out, null, or a NaN) leaves its piece of the line out
const has = (v) => v != null && v !== "" && !(typeof v === "number" && !Number.isFinite(v));
const pc = (v, f) => (has(v) ? f(v) : null); // a piece of a line, or none
const bar = (...pieces) => pieces.filter(Boolean).join(" | ");
const fx = (v, d) => (typeof v === "number" ? v.toFixed(d) : v);
// the numeric Grade shell of GeoStrix, by its own name: an element alone is also on geoML shells, domain updates, stopes and pits, which got its header
const OWN_SHELL = "numeric grade shell";
export function provenanceLines(name, provenance, extra = {}) {
  const off = figuresOff(); // TASKS.csv #5334 — a project not in metres: the stamp without its volumes, and why
  if (off) { provenance = withoutFigures(provenance); extra = withoutFigures(extra); }
  provenance = rangeNamed(provenance); // #5346
  if (provenance) provenance = Object.fromEntries(Object.entries(provenance).map(([k, v]) => [k, typeof v === "number" && !Number.isFinite(v) ? null : v])); // #5448
  if (provenance?.sourceParams) provenance = { ...provenance, sourceParams: rangeNamed(provenance.sourceParams) }; // a fault block's
  const out = [
    NOT_A_RESOURCE, // TASKS.csv #1053 — was its own sentence, without the NI 43-101 / JORC clause
    `Surface: ${name}${extra.appVersion ? ` | GeoStrix ${extra.appVersion}` : ""}`, // #1053 — the caller passes the version
    `Exported: ${localStamp()}`,
  ];
  // TASKS.csv #145 — HAND-EDIT DISCLOSURE, and it goes SECOND, immediately under the "not a Mineral
  // Resource" line, before any parameter is stated. A sculpted surface is no longer the output of the
  // parameters listed further down; a file that recites its cutoff and search radius while silently
  // omitting that a geologist pulled a patch of it 6 m sideways is an integrity problem, not a missing
  // nicety. Every applied edit is itemised (when, how far, which way, how wide, where, and what it did
  // to the enclosed volume) so the edited surface can be audited against the generated one.
  const me = extra.manualEdits;
  if (me && me.count > 0) {
    const pieceEdits = (me.edits || []).filter((e) => e.kind === "piece").length; // TASKS.csv #3991 — pieces removed / split by the user
    out.push(`*** HAND-EDITED AFTER GENERATION — ${me.count} manual ${pieceEdits ? "edit" : "sculpt"}${me.count === 1 ? "" : "s"} applied. This mesh is NOT purely the output of the parameters stated below. ***`);
    if (me.volumeAsGeneratedM3 != null && me.volumeNowM3 != null) {
      const d = me.volumeNowM3 - me.volumeAsGeneratedM3;
      out.push(`Enclosed volume as generated: ${me.volumeAsGeneratedM3.toFixed(1)} m3 -> after manual editing: ${me.volumeNowM3.toFixed(1)} m3 (${d >= 0 ? "+" : ""}${d.toFixed(1)} m3). Any tonnage above is from the EDITED volume.`);
    }
    (me.edits || []).forEach((e, i) => {
      if (e.kind === "piece") { out.push(`  edit ${i + 1}: ${localStamp(e.at)} — ${e.action}: piece ${e.piece} of ${e.piecesBefore}, ${e.facesBefore} -> ${e.facesAfter} triangles${e.volumeBeforeM3 != null && e.volumeAfterM3 != null ? `, enclosed volume ${e.volumeBeforeM3.toFixed(1)} -> ${e.volumeAfterM3.toFixed(1)} m3` : ""}`); return; }
      out.push(`  edit ${i + 1}: ${localStamp(e.at)} — ${e.offsetM >= 0 ? "+" : ""}${e.offsetM} m ${e.axis === "vertical" ? "vertical" : "along the surface normal"}, ${e.radiusM} m brush radius, ${e.verticesMoved} vertices moved, centred on ${e.anchorEasting} E / ${e.anchorNorthing} N / ${e.anchorElevation} m${e.flippedTriangles ? ` — WARNING: left ${e.flippedTriangles} inverted triangle(s)` : ""}`);
    });
    if (pieceEdits < (me.edits || []).length) out.push(`Manual edits move vertices only; triangle connectivity is unchanged, so the mesh is exactly as watertight (or not) as it was when generated.`);
    if (pieceEdits) out.push(`A piece edit removes whole separate pieces of the mesh (or splits them into meshes of their own); the pieces kept are unchanged.`);
  }
  if (extra.dataCredit) out.push(`Data credit: ${String(extra.dataCredit).replace(/\s+/g, " ")}`); // TASKS.csv #3717 — the data owner's credit travels with the mesh
  if (extra.epsg) out.push(`Project CRS: EPSG:${extra.epsg}`);
  else if (extra.crsUnset) out.push("Project CRS: not set (local grid, coordinates as imported)"); // TASKS.csv #2225
  // #1053 — the mesh's own box, in the coordinates written to the file (the params extent below is not)
  if (extra.worldBox) out.push(`Mesh extent (exported coordinates): E ${extra.worldBox[0].toFixed(1)} to ${extra.worldBox[3].toFixed(1)}, N ${extra.worldBox[1].toFixed(1)} to ${extra.worldBox[4].toFixed(1)}, elevation ${extra.worldBox[2].toFixed(1)} to ${extra.worldBox[5].toFixed(1)} m`);
  if (extra.densityTPerM3 != null) out.push(`Bulk density used for tonnage: ${extra.densityTPerM3} t/m3 (${extra.densityOver ? "entered by the user, not the blocks' own densities; " : ""}assumed, not measured)`);
  else if (extra.blockTonnes && !off) { // TASKS.csv #5756
    const { tonnes, mean, min, max, none } = extra.blockTonnes;
    out.push(`Tonnage: ${Math.round(tonnes)} t, each block at its own density in the block model (${+min.toFixed(3)} to ${+max.toFixed(3)}, mean ${+mean.toFixed(3)} t/m3)${none ? `; ${none} block(s) with no density left out` : ""}`);
  }
  if (extra.volumeM3 != null && extra.surfaceM3 != null) out.push(`Volume: ${extra.volumeM3.toFixed(1)} m3, the blocks in range (in-situ, dry, undiluted, no recovery applied); the surface drawn round them encloses ${extra.surfaceM3.toFixed(1)} m3`); // TASKS.csv #5725
  else if (extra.volumeM3 != null) out.push(`Enclosed volume: ${extra.volumeM3.toFixed(1)} m3 (in-situ, dry, undiluted, no recovery applied)`);
  if (off) out.push(WITHHELD);
  if (extra.withheld) out.push(extra.withheld); // #5720 — why this surface has no volume (withoutFigures.withheldLine)
  if (extra.crossing) out.push("The surfaces of this mesh cross: its volume is not sure, so no volume or tonnage is given"); // #5504
  if (extra.unchecked) out.push("Too many triangles to check for crossing surfaces: if they cross, the volume above is wrong");
  if (extra.openSurface) out.push("Open surface: it encloses no volume (no tonnage can be taken from it)"); // TASKS.csv #1028
  // TASKS.csv #276 — this block was written for the numeric grade shell's params and assumed its fields
  // (element/cutoff/method/...). Every GemPy-generated surface and the #272 alteration halo now carry a
  // params block too, with a different shape, so the lines are emitted per available field instead of
  // per assumed field — an implicit surface exported with no cutoff no longer stamps "cutoff: undefined".
  const own = provenance?.tool === OWN_SHELL; // #5448
  if (provenance && !own) {
    const q = provenance;
    out.push(`Tool: ${q.tool || "not recorded"}`);
    if (has(q.element)) out.push(bar(`Element: ${q.element}${pc(q.unit ?? q.gradeUnit, (u) => ` (${u})`) || ""}`, pc(q.cutoff, (c) => `cutoff: ${c}`)));
    if (q.surface) out.push(bar(`Surface: ${q.surface}`, pc(q.sourcePoints, (n) => `interface points: ${n}`), pc(q.orientations, (n) => `orientations: ${n}`)));
    if (q.target && q.isoLevel != null) out.push(`Alteration assemblage: ${q.target} | indicator iso-level: ${q.isoLevel}`);
    // TASKS.csv #144 — the vein/dyke tool's params have their own shape (no iso-level, no element), and
    // the numbers that matter for auditing a vein are the attitude, the TRUE-vs-downhole thickness and
    // the honesty diagnostics — an exported vein that stated its cell size but not that its thickness is
    // an interpolation between a handful of intercepts would be exactly the overclaim #269 guards against.
    if (q.construction && q.target) {
      out.push(`Vein/dyke: ${q.target} — this file is the ${q.part || "surface"} of a paired hangingwall/footwall model`);
      out.push(`Construction: ${q.construction}`);
      if (has(q.dip) && has(q.dipDir)) out.push(bar(`Reference attitude: ${fx(q.dip, 1)} dip / ${fx(q.dipDir, 1)} dip direction${pc(q.attitudeSource, (s) => ` (${s})`) || ""}`, pc(q.rmsOffReferencePlaneM, (v) => `intercept midpoints scatter ${v.toFixed(1)} m RMS off that plane`)));
      if (has(q.trueThicknessMinM) && has(q.trueThicknessMaxM)) out.push(bar(`TRUE thickness (corrected for oblique intersection): ${q.trueThicknessMinM.toFixed(2)}–${q.trueThicknessMaxM.toFixed(2)} m${pc(q.trueThicknessMeanM, (v) => `, mean ${v.toFixed(2)} m`) || ""}`, pc(q.downholeThicknessMeanM, (v) => `mean DOWNHOLE length was ${v.toFixed(2)} m`)));
      const grid = [pc(q.cellSizeM, (v) => `${fx(v, 1)} m cells${q.cellSizeAuto ? " (auto)" : ""}`), pc(q.searchRadiusM, (v) => `${Math.round(v)} m in-plane search${q.searchRadiusAuto ? " (auto)" : ""}`), q.gridCoarsened && "coarsened to stay under the grid limit", pc(q.informedNodes, (v) => `${v} informed nodes`)].filter(Boolean).join(", ");
      if (has(q.intercepts) || grid) out.push(bar(pc(q.intercepts, (n) => `Paired intercepts: ${n}`), grid && `grid: ${grid}`));
      out.push(`Hangingwall and footwall cannot cross: both are offsets of one midplane by ±half a non-negative thickness field${pc(q.minSeparationM, (v) => ` (minimum modelled thickness ${v.toFixed(3)} m${q.pinchOut ? ", the vein pinches out to zero" : ""})`) || ""}.`);
      if (has(q.contactResidualRmsM)) out.push(`Fit at the logged contacts: ${q.contactResidualRmsM.toFixed(2)} m RMS${pc(q.contactResidualMaxM, (v) => ` (max ${v.toFixed(2)} m)`) || ""} — measured AT the intercepts, where an inverse-distance field nearly reproduces its own data.`);
      if (has(q.midplaneLooRmsM)) out.push(`Leave-one-out cross-validation of the midplane: ${q.midplaneLooRmsM.toFixed(1)} m RMS${pc(q.midplaneLooMaxM, (v) => ` (worst ${v.toFixed(1)} m)`) || ""}${pc(q.searchRadiusM, (v) => ` against a ${Math.round(v)} m search radius`) || ""}${q.incoherentSheet ? " — NO predictive skill at this hole spacing: these intercepts are not one continuous sheet" : ""}`);
      // TASKS.csv #5585 — the solid runs one search radius past the last intercepts: how much of it that is, and the holes that say otherwise
      if (has(q.volumeBetweenHolesM3) && has(q.volumePastHolesM3)) out.push(`Volume as built: ${q.volumeBetweenHolesM3} m3 between the holes (inside the outline of the intercepts), ${q.volumePastHolesM3} m3 past them${extra.volumeM3 != null && Math.abs(extra.volumeM3 - q.volumeBetweenHolesM3 - q.volumePastHolesM3) > 0.01 * (q.volumeBetweenHolesM3 + q.volumePastHolesM3) ? " (the solid was changed since)" : ""}`);
      if (q.holeGroups > 1) out.push(`Holes in ${q.holeGroups} groups farther apart than the search reaches, so the volume is not split between and past them; a search of ${q.joinSearchM} m joins them`);
      if (q.patchyUnit) out.push("A patchy unit: of the holes nearest to those that cut it, under half cut it too, so it may not be one continuous vein");
      if (q.twoVeins) out.push(`Two veins under one code? The intercepts fit ${q.twoVeins.map(([d, a, n]) => `${d}°/${a}° (${n} holes)`).join(" and ")}, or are scattered veinlets: check the logs`);
      if (q.aboveGroundPercent > 0) out.push(`Not cut at the ground: ${q.aboveGroundOf === "collars" ? "about " : ""}${q.aboveGroundPercent} % of the volume as built is above ${q.aboveGroundOf === "collars" ? "the ground interpolated between the collars" : `the terrain (${q.aboveGroundOf})`}, by up to ${q.aboveGroundUpToM} m`); // TASKS.csv #5591
      if (q.searchUsualM > 0) out.push(`The automatic search is 1/20 of the unit's length; 1.5 times the median spacing of the intercepts would be ${q.searchUsualM} m`); // TASKS.csv #5616
      if (q.endedOnFaults?.length) out.push(`Ended on the built fault(s): ${q.endedOnFaults.join(", ")}`); // #5586
      if (q.barrenHoles?.length) out.push(`Holes that go through the modelled vein and logged none there: ${q.barrenHoles.length} (${q.barrenHoles.join(", ")})`);
      if (q.holesCutTwice?.length) out.push(`Holes that cut the vein twice with other rock between, where this is one sheet: ${q.holesCutTwice.length} (${q.holesCutTwice.join(", ")})`); // TASKS.csv #5985
      if (q.wasteBandHoles?.length) out.push(`Waste inside the volume as built: ${q.wasteInsideM3} m3, thin bands not logged as vein in ${q.wasteBandHoles.length} hole(s) (${q.wasteBandHoles.join(", ")})`); // TASKS.csv #6054
      if (veinMissM(q) != null) out.push(`WARNING: the walls miss the logged contacts by more than the vein's mean true thickness: a fault offset, more than one vein, or a vein that rolls`); // #5586
      if (q.nominalHwFwLabels) out.push(`This structure is near-vertical, so "hangingwall" and "footwall" are nominal labels.`);
      out.push(`Away from the drillholes this vein's shape, thickness and extent are the interpolation's, not the data's — it is an interpretation, not a measurement.`);
    }
    if (q.relation) out.push(`Unit relationship: ${q.relation === "erode" ? "erode (each unit truncates those below — unconformity)" : "onlap (conformable pile, one shared interpolated field)"}`);
    if (q.resolution) out.push(`Model grid resolution: ${q.resolution.join(" x ")} cells`);
    if (q.gempyRange != null) out.push(`GemPy potential-field range: ${q.gempyRange}${q.gempyRangeDefault != null ? ` (GemPy default ${q.gempyRangeDefault}${q.gempyRangeMultiplier ? `, multiplier ${q.gempyRangeMultiplier}` : ", used as-is"})` : ""}${q.gempyCO != null ? ` | c_o: ${q.gempyCO}` : ""}`);
    if (q.method) out.push(bar(`Interpolation: ${q.method}`, pc(q.searchRadiusM, (v) => `search radius: ${Math.round(v)} m${q.searchRadiusAuto ? (q.volumeWithheldWhy === "one" /* #5720: one hole gives none */ ? " (auto)" : " (auto, from hole spacing)") : ""}`), pc(q.cellSizeM, (v) => `cell size: ${fx(v, 2)} m${q.cellSizeAuto ? " (auto)" : ""}${q.cellSizeCoarsened ? " — coarsened to stay under the grid limit" : ""}`)));
    else if (!q.construction) for (const [k, said] of [["cellSizeM", "Cell size"], ["searchRadiusM", "Search radius"], ["dip", "Dip"], ["dipDir", "Dip direction"], ["attitudeSource", "Attitude from"], ["contactResidualRmsM", "RMS off the points (m)"], ["target", "Of"]]) if (has(q[k]) && !(k === "target" && q.isoLevel != null)) out.push(`${said}: ${fieldText(q[k])}${/^(cell|search)/.test(k) ? " m" : ""}`); // #5448 — these were known to no line without a method or a vein
    if (q.holeSpacingM != null) out.push(`Median hole spacing behind those auto values: ${Math.round(q.holeSpacingM)} m`);
    if (q.anisotropy) out.push(anisotropyLine(q.anisotropy)); // #674 — the #650 trend shape printed "undefined"
    if (q.searchEllipsoid) out.push(`Search ellipsoid: ${q.searchEllipsoid.azimuth}/${q.searchEllipsoid.dip} deg, ranges ${q.searchEllipsoid.major}/${q.searchEllipsoid.semiMajor}/${q.searchEllipsoid.minor} m${pc(q.searchEllipsoid.minSamples, (n) => `, min neighbours ${n}`) || ""}`);
    if (q.domain) out.push(`Model domain: ${q.domain}${q.clippedToDomain ? " (output mesh clipped to it)" : " (input points restricted to it)"}`);
    // #1053 — this is the solve grid's box relative to the scene origin (and, under a trend, in the warped frame): it
    // cannot be compared with the exported coordinates, so it says so; the mesh's own box is the "Mesh extent" line
    if (q.extent && Array.isArray(q.extentOrigin) && !q.anisotropy) { const o = q.extentOrigin, e = q.extent, r = (v) => Math.round(v); out.push(`Solve-grid extent (project coordinates, #1378): E ${r(e[0] + o[0])}-${r(e[1] + o[0])}, N ${r(e[2] + o[1])}-${r(e[3] + o[1])}, Z ${r(e[4] + o[2])}-${r(e[5] + o[2])}`); }
    else if (q.extent) out.push(`Solve-grid extent (internal frame: relative to the scene origin${q.anisotropy ? ", in the trend's warped frame" : ""}; not the exported coordinates): ${q.extent.join(", ")}`);
    if (q.samplePoints != null) out.push(`Sample points: ${q.samplePoints}${q.alteredSamplePoints != null ? ` (${q.alteredSamplePoints} inside the assemblage)` : ""}${q.cellsEstimated != null ? ` | cells estimated: ${q.cellsEstimated}` : ""}`);
    if (q.reachLimitM) out.push(`Reach limit: nothing farther than ${q.reachLimitM} m from a logged sample inside it (three quarters of the hole spacing)`); // #5590
    if (q.reachCutBetween > 0) out.push(`The reach limit cut away ${Math.round(100 * q.reachCutBetween)} % of the body between holes that all hit it: compare a run without the limit`); // #5721
    if (q.closure) out.push(`Closure mode: ${q.closure}${q.closure === "artificial" ? ` (part of the boundary is ${q.reachCut ? "the reach limit" : "the search-radius wall"}, NOT a logged boundary)` : ""}`);
    if (q.generatedAt) out.push(`Generated: ${localStamp(q.generatedAt)}`);
    constructionLines(q).forEach((l) => out.push(l)); // TASKS.csv #862
    // #862 — and every field no line above knows, so a tool added later never leaves with only "Tool: ..."
    const rest = Object.keys(q).filter((k) => (!PRINTED.has(k) || (k === "inputs" && !q.inputs?.points && !Array.isArray(q.inputs)) /* a pit's prices and costs */) && !constructionKeys(q).has(k) && !(has(q.element) && ["element", "cutoff", q.unit == null ? "gradeUnit" : "unit"].includes(k)) && has(q[k]) && typeof q[k] !== "function");
    if (rest.length) out.push(`Other parameters: ${rest.map((k) => `${k} = ${fieldText(q[k])}`).join(" | ")}`);
  } else if (provenance) {
    const q = provenance;
    out.push(`Tool: ${q.tool}`);
    out.push(bar(pc(q.element, (e) => `Element: ${e}${pc(q.unit, (u) => ` (${u})`) || ""}`), pc(q.cutoff, (c) => `cutoff: ${c}`)));
    // TASKS.csv #5451 — an envelope (#3673) interpolates 1 / 0, not grade, with its own ranges: the typed search radius and minimum holes are the tight areas' only
    const env = q.envelope && typeof q.envelope === "object" ? q.envelope : null, tightToo = !!env && /tight/.test(q.shellMode || ""), inTight = tightToo ? " (tight areas)" : "";
    envelopeLines(q, env, tightToo).forEach((l) => out.push(l));
    out.push(bar(pc(q.method, (m) => `Method: ${m}${env && !tightToo ? " on those 1 and 0 values" : ""}`), env && !tightToo ? null : pc(q.searchRadiusM, (v) => `search radius: ${Math.round(v)} m${q.searchRadiusWasUnlimited ? " (entered as unlimited)" : ""}${inTight}`), pc(q.cellSizeM, (v) => `cell size: ${v} m`), pc(q.paddingM, (v) => `padding: ${v} m`)));
    // TASKS.csv #262 — min coverage is a real estimation parameter (it decides whether a half-missing-core
    // composite counts as a full sample), so it belongs in the audit trail alongside the composite length.
    out.push(bar(q.composited == null ? null : `Compositing: ${q.composited ? `${pc(q.compositeLengthM, (v) => `${v} m`) || "yes"}${q.minCoverage != null ? `, min coverage ${Math.round(q.minCoverage * 100)}%` : ""}` : "none (raw intervals)"}`, q.capValue === undefined ? null : `high-grade cap: ${q.capValue == null ? "none" : q.capValue}`, env && !tightToo ? null : pc(q.minHoles, (n) => `min distinct holes: ${n}${inTight}`), q.includeQAQC == null ? null : `QC samples: ${q.includeQAQC ? "included" : "excluded"}`));
    if (q.closure) out.push(`Closure mode: ${q.closure}${q.closure === "artificial" ? ` (part of the boundary is ${q.reachLimit || q.searchPlanes?.some(Boolean) /* #5852 */ ? "its search or reach limit, NOT a grade boundary — volume depends on that limit" : "the search-radius wall, NOT a grade boundary — volume depends on the search radius"})` : ""}`);
    out.push(bar(pc(q.samplePoints, (n) => `Sample points: ${n}`), pc(q.cellsEstimated, (n) => `cells estimated: ${n}${q.singleHoleCells ? ` (${q.singleHoleCells} informed by a single hole)` : ""}`)));
    if (q.anisotropy) out.push(anisotropyLine(q.anisotropy)); // #674
    if (q.searchEllipsoidM) out.push(`Search ellipsoid semi-axes along the trend: ${q.searchEllipsoidM.join(" x ")} m (the block model's ellipsoid for the same radius)`);
    if (q.searchAlong) out.push(alongLine(q.searchAlong), "Thin lodes come out too thick along a surface: not for tonnes"); // #5990
    if (q.searchPlanes?.some(Boolean)) out.push(`Search planes, one per drilled area: ${fieldText(q.searchPlanes)}`); // #5448 — these three were in the shell's record and not in its file
    if (q.reachLimit?.fromCompositesAtCutoffM > 0) out.push(`Kept within ${q.reachLimit.fromCompositesAtCutoffM} m of the composites at the cut-off (${q.reachLimit.holeSpacingM > 0 ? `hole spacing ${q.reachLimit.holeSpacingM} m${q.reachLimit.towardsM != null ? `, over half the search radius: shortened evenly towards ${q.reachLimit.towardsM} m at the whole of it` : ""}` : `no hole spacing inside the search; usual run at the cut-off ${q.reachLimit.runAtCutoffM} m, the runs' mean weighted by length`}), in ${q.reachLimit.holeSpacingM > 0 ? `the ${q.reachLimit.areas} drilled area(s) with no search plane` : `${q.reachLimit.areas} drilled area(s)`}`); // #5852
    if (q.bodiesRemoved?.bodies) out.push(`Bodies removed for holding no composite at the cut-off: ${q.bodiesRemoved.bodies} (${q.bodiesRemoved.volumeM3} m3)`); // #5852
    if (q.variogram) out.push(`Variogram: ${fieldText(q.variogram)}`);
    if (q.truncatedBy?.length) out.push(`Cut after it was made by: ${q.truncatedBy.map((c) => c?.cutter).filter(Boolean).join(", ") || "another surface"}`);
    if (has(q.meanGradeInShell)) out.push(`${env && !tightToo ? "Mean grade of the composites inside the shell" : "Mean interpolated grade inside the shell"}: ${q.meanGradeInShell.toFixed(3)}${pc(q.unit, (u) => ` ${u}`) || ""} (not a resource grade)`);
    if (q.generatedAt) out.push(`Generated: ${localStamp(q.generatedAt)}`);
    for (let i = out.length - 1; i >= 0; i--) if (!out[i]) out.splice(i, 1); // a line with no piece left
  }
  // #674 — "No anisotropy" only when there was none (it followed the trend line above whenever a trend was used)
  const anis = provenance?.anisotropy || (own && (provenance.searchAlong /* #5990 */ || provenance.searchPlanes?.some(Boolean) || provenance.envelope?.areas?.some?.(Boolean) /* #5451 */));
  const modelled = /^geoML\b/.test(provenance?.tool || "") || !!provenance?.indicatorSearch; // #5448 — fitted by a covariance or searched along a plane: neither "no anisotropy" nor "no variogram" holds
  // #862 — a hand-built construction is not an interpolation: the grade-shell closing line ("No anisotropy, no
  // variogram...") read as if one had been run
  if (provenance && constructionKind(provenance)) out.push(`A geological interpretation built from the inputs listed above, not an estimate: no variogram, no classification, no dilution or recovery. Must not be reported publicly as a Mineral Resource under NI 43-101 or JORC.`);
  else out.push(`${[!anis && !modelled && "no anisotropy", !modelled && !(own && provenance.variogram) && "no variogram", "no classification"].filter(Boolean).join(", ").replace(/^n/, "N")}, no dilution or recovery. Must not be reported publicly as a Mineral Resource under NI 43-101 or JORC.`);
  return out;
}

// TASKS.csv #862 — the params fields the GemPy / alteration / vein branch of provenanceLines prints (or deliberately
// leaves out: builtKey is an internal rebuild key, the edit fields are stamped by the hand-edit block).
const PRINTED = new Set(["tool", "surface", "sourcePoints", "orientations", "target", "isoLevel", "construction", "part", "dip", "dipDir", "attitudeSource",
  "rmsOffReferencePlaneM", "trueThicknessMinM", "trueThicknessMaxM", "trueThicknessMeanM", "downholeThicknessMeanM", "intercepts", "cellSizeM", "cellSizeAuto",
  "searchRadiusM", "searchRadiusAuto", "gridCoarsened", "informedNodes", "minSeparationM", "pinchOut", "contactResidualRmsM", "contactResidualMaxM",
  "midplaneLooRmsM", "midplaneLooMaxM", "incoherentSheet", "nominalHwFwLabels", "relation", "resolution", "gempyRange", "gempyRangeDefault",
  "gempyRangeMultiplier", "gempyCO", "method", "cellSizeCoarsened", "holeSpacingM", "anisotropy", "searchEllipsoid", "domain", "clippedToDomain", "extent", "extentOrigin",
  "samplePoints", "alteredSamplePoints", "cellsEstimated", "closure", "reachLimitM", "reachCut", "reachCutBetween", "generatedAt", "builtKey", "manuallyEdited", "edits", "editCount",
  "blockVolumeM3", "surfaceVolumeM3", "savedEarlier", "modelId" /* #5725: in the volume's line */, "volumeBetweenHolesM3", "volumePastHolesM3", "holeGroups", "joinSearchM", "volumeWithheld" /* #5720: false says nothing; true, the reason has its own line */, "barrenHoles", "holesCutTwice", "wasteInsideM3", "wasteBandHoles", "sheetOf" /* in its name */, "patchyUnit", "twoVeins", "endedOnFaults", "searchUsualM", "aboveGroundPercent", "aboveGroundUpToM", "aboveGroundOf", "inputs", "runId", "logsMatch" /* #6001: the project report prints it */]); // #1101 — the run's points / orientations go to "Model inputs", not into the stamp

// TASKS.csv #5451 — which shell a Grade shell is, and an envelope's settings, from what its run recorded (shellMode and envelope, since #3673); a shell saved
// before says nothing. Each part only when it is there.
function envelopeLines(q, env, tightToo) {
  if (!env) return q.shellMode === "tight" ? ["Shell: tight (follows the composites at the cutoff)"] : [];
  const r = env.rangesInSpacings || {}, ranges = [r.major, r.semi, r.minor].every(has) ? `${r.major} x ${r.semi} x ${r.minor}` : null, areas = Array.isArray(env.areas) ? env.areas.filter(Boolean) : [], c = env.clean || {}, g = env.compositesInside || {};
  return [
    `Shell: ${tightToo ? "envelope in some drilled areas, tight in the others. Envelope" : "envelope"}: each composite counts 1 at or above ${has(env.indicatorAt) ? env.indicatorAt : "the cutoff"} and 0 below${pc(env.probability, (v) => `, and the surface is where their interpolation reaches ${v}`) || ""}. It keeps lower grades between good intervals.`,
    bar(ranges && `Envelope search: ${ranges} sample spacings${pc(env.sampleSpacingM, (v) => ` of ${v} m`) || ""}`, pc(env.maxSamples, (n) => `up to ${n} samples`), pc(env.smoothing, (v) => `smoothing: ${v}`), env.coarsen > 1 && `surface drawn on blocks of ${env.coarsen} cells`),
    areas.length ? `Envelope planes, by drilled area: ${areas.map((a) => bar2(pc(a.dip, (v) => `${v} deg towards ${has(a.dipAzimuth) ? a.dipAzimuth : "n/a"}`), Array.isArray(a.ellipsoidM) && `${a.ellipsoidM.join(" x ")} m`, pc(a.composites, (n) => `${n} composites`), pc(a.holes, (n) => `${n} holes`))).join("; ")}` : null,
    bar(pc(c.partsDropped, (n) => `Small parts dropped: ${n}`), pc(c.voidsFilled, (n) => `voids filled: ${n}`), pc(g.n, (n) => `composites inside: ${n}${pc(g.medianGrade, (v) => `, median ${+v.toPrecision(3)}${has(q.unit) ? ` ${q.unit}` : ""}`) || ""}${pc(g.shareAtCutoff, (v) => `, ${Math.round(100 * v)} % at or above the cutoff`) || ""}`)),
  ].filter(Boolean);
}
// #5990 — the surface a search followed, as a file states it; the block model's file says it too
export const alongLine = (r) => `Search along the surface "${r.name}" (${r.points} points, as it was then): ${r.alongM} m along it, ${r.acrossM} m across`;
const bar2 = (...pieces) => pieces.filter(Boolean).join(", ");
// #5448 — a stored value without what it does not hold: a null or NaN inside an object goes, in a list (where its place counts) it reads n/a
function stated(v) {
  if (Array.isArray(v)) return v.map((x) => (has(x) ? stated(x) : "n/a"));
  if (v && typeof v === "object" && (v.typed > 0 || (v.mean > 0 && "none" in v))) return densityFileText(v); // TASKS.csv #5762 — which density a pit, stope or solid took
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => has(x)).map(([k, x]) => [k, stated(x)]));
  return typeof v === "string" ? localStamp(v) : v; // #5871 — a stored time, on this computer's clock
}
// one value as text, short enough for a header line
function fieldText(v) {
  let s;
  v = stated(v);
  if (Array.isArray(v)) s = v.map((x) => (x && typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
  else if (typeof v === "object") s = JSON.stringify(v);
  else s = String(v);
  return s.length > 300 ? `${s.slice(0, 297)}...` : s;
}

// TASKS.csv #862 — the hand-built kinds: an explicit surface, a linked-outline wireframe, a vein solid, a unit volume
function constructionKind(q) {
  if (q.picks != null && q.sectionLines != null) return "explicit";
  if (q.pointsPerOutline != null) return "wireframe";
  if (q.hangingwall != null && q.footwall != null) return "veinSolid";
  if (q.cellsInRange != null) return null; // a range shell: its cellVolumeM3 is all its blocks' (#5725; it read as a unit volume, "? cells x ...")
  if (q.cellVolumeM3 != null || (q.slab && q.shellVolumeM3 != null)) return "unitVolume"; // slab: #5231
  return null;
}
const CONSTRUCTION_KEYS = {
  explicit: ["trend", "picks", "sectionLines", "sections", "lineSpacingM", "points", "mapContacts", "mapLines", "dipGuide", "drawnLines", "importedLines", "downholeGuide", "frame", "maxMisfitM", "marginM", "looRmsM", "looMaxM", "overshootM", "extrapolatedPct", "furthestFromInputM", "cutAtTerrain", "builtAt", "picksLeftOut", "maxOffPicksM", "heldPct"],
  wireframe: ["body", "sections", "pointsPerOutline", "volumeM3", "ends", "builtAt", "tiedOutlines", "foldedStrips"],
  veinSolid: ["hangingwall", "footwall", "volumeM3", "trueThicknessM", "attitude", "gridCellM", "nodesWhereWallsMeet", "ends", "builtAt"],
  unitVolume: ["unit", "model", "builtAt", "slab", "slabFrom", "cells", "cellVolumeM3", "cellsVolumeM3", "shellVolumeM3", "note", "volumeBandM3", "blockSizeM", "cutByBox"],
};
function constructionKeys(q) { return new Set(CONSTRUCTION_KEYS[constructionKind(q)] || []); }

function constructionLines(q) {
  const kind = constructionKind(q), out = [];
  const n = (v, d = 0) => (v == null || !Number.isFinite(+v) ? "?" : (+v).toLocaleString("en-US", { maximumFractionDigits: d }));
  if (kind === "explicit") {
    const secs = Array.isArray(q.sections) ? q.sections : [];
    const inputs = [`${q.picks} pick(s) on drillhole traces`, `${q.sectionLines} section line(s)${secs.length ? ` on ${secs.join(", ")}` : ""}${q.sectionLines && q.lineSpacingM ? ` (resampled every ${q.lineSpacingM} m)` : ""}`];
    if (q.mapLines) inputs.push(`${q.mapLines} mapped contact line(s)${q.mapContacts?.length ? ` (${q.mapContacts.join("; ")})` : ""}`);
    if (q.dipGuide) inputs.push(`${q.dipGuide.lines} dip guide line(s) projected ${q.dipGuide.depthM} m down dip (CONSTRUCTED, not observed)`);
    // TASKS.csv #1056 — image lines, imported DXF strings and the downhole dip guide were used but not named
    if (q.drawnLines) inputs.push(`${q.drawnLines} line(s) digitized on section images`);
    if (q.importedLines) inputs.push(`${q.importedLines} string(s) imported from DXF`);
    if (q.downholeGuide) { const g = q.downholeGuide; inputs.push(`${g.lines} downhole dip guide line(s) through ${g.picksMatched} pick(s), from ${g.type === "contact" ? "contact / bedding" : g.type ? `"${g.type}"` : "any"} measurements within ${g.windowM} m, ${g.reachM} m along dip and strike (CONSTRUCTED, not observed)`); }
    out.push(`Inputs: ${inputs.join(", ")}${pc(q.points, (n) => ` — ${n} distinct points used`) || ""}`);
    if (/^triangulated/.test(q.tool || "")) out.push("Method: triangulated in plan through every input point: no fit, no smoothing, nothing beyond the points"); // #5448 — it named the spline
    else {
      const how = /^over /.test(q.frame || "") ? q.frame : `as ${q.frame || "elevation over the map"}`;
      const held = q.heldPct ? `; ${q.heldPct}% of the surface held within the inputs' depths` : "";
      // TASKS.csv #5503 — 'exactly through every input' only when nothing was left out and the final surface meets every pick
      if (q.picksLeftOut || q.maxOffPicksM) out.push(`Method: thin-plate spline, fitted ${how}; ${q.maxOffPicksM ? `the surface is up to ${q.maxOffPicksM} m from the inputs used` : "passing through every input used"}${q.picksLeftOut ? `; ${q.picksLeftOut} input(s) left out` : ""}${held}`);
      else out.push(`Method: thin-plate spline passing exactly through every input point, fitted ${how}; ${pc(q.maxMisfitM, (v) => `solver misfit at the inputs ${v} m `) || ""}(exact by construction, so it says nothing about accuracy away from them)${held}`);
    }
    out.push(q.looRmsM != null ? `Leave-one-out at the inputs: ${q.looRmsM} m RMS, worst ${q.looMaxM} m (${q.looConstructed ? `over the ${q.looObserved} observed inputs, each predicted from all the others, the ${q.looConstructed} constructed guide points included` : "each point predicted from all the others"})` : `Leave-one-out at the inputs: not computed (over 300 points)`);
    if (q.overshootM != null) out.push(`Overshoot beyond the inputs' elevation range inside their outline: ${q.overshootM} m${pc(q.extrapolatedPct, (v) => ` | extrapolated beyond the inputs: ${v}% of the surface, up to ${n(q.furthestFromInputM)} m from the nearest input`) || ""}${pc(q.marginM, (v) => ` | margin around the inputs: ${v} m`) || ""}`);
    out.push(`Cut at the terrain: ${q.cutAtTerrain ? "yes" : "no"}`);
    if (q.trend) out.push(`Structural trend${q.trend.name ? ` "${q.trend.name}"` : ""}: the spline is ${q.trend.ratio} times smoother along ${q.trend.alongAzimuthDeg} deg (the trend's major axis in the surface's plane) than across; still exact at every input`); // #881
  } else if (kind === "wireframe") {
    const secs = Array.isArray(q.sections) ? q.sections : [];
    out.push(`${pc(q.body, (v) => `Body: ${v} | `) || ""}linked outlines on ${secs.length} section(s): ${secs.join(", ")} | resampled to ${q.pointsPerOutline} points per outline`);
    out.push(`Ends: ${q.ends || "flat caps on the first and last outline"} | between outlines the solid is straight-line interpolation, nothing else is inferred`);
    if (q.volumeM3 != null) out.push(`Volume when built: ${n(q.volumeM3)} m3`);
    if (q.tiedOutlines) out.push(`Tie points: ${q.tiedOutlines} outline(s) carry one; tied neighbours are paired tie to tie`); // #874
    if (q.foldedStrips) out.push(`WARNING: ${q.foldedStrips} strip quad(s) between outlines are folded (points that did not pair up): the volume there is unreliable`);
  } else if (kind === "veinSolid") {
    const t = q.trueThicknessM || {};
    out.push(`Walls: hangingwall "${q.hangingwall}", footwall "${q.footwall}"${pc(q.attitude, (v) => ` | attitude ${v}`) || ""}`);
    out.push(`TRUE thickness between the walls: ${n(t.min, 2)}–${n(t.max, 2)} m, mean ${n(t.mean, 2)} m${pc(q.gridCellM, (v) => ` | grid ${v} m cells (edges are stepped at that size)`) || ""} | ${q.nodesWhereWallsMeet || 0} node(s) where the walls meet or cross, left out`);
    if (q.ends) out.push(`Ends: ${q.ends}`);
    if (q.volumeM3 != null) out.push(`Volume when built: ${n(q.volumeM3)} m3`);
  } else if (kind === "unitVolume") {
    out.push(`Unit: ${q.unit || "not recorded"} | implicit model: ${q.model || "not recorded"}${q.builtAt ? ` (run ${localStamp(q.builtAt)})` : ""}`);
    // TASKS.csv #5231 — a layer-cake unit is the slab between its tops, not a count of blocks
    if (q.slab) out.push(`Volume = the slab between ${q.slabFrom === "surfaces" ? "the model's own surfaces" /* #5524 */ : "the layer-cake's gridded tops"} (roof on the unit's top, floor on the next top down, cut at the ground and the model box): ${n(q.shellVolumeM3)} m3`);
    else out.push(`Volume = a COUNT of model blocks: ${n(q.cells)} cells x ${q.cellVolumeM3} m3 = ${n(q.cellsVolumeM3)} m3 | the shell around those blocks encloses ${n(q.shellVolumeM3)} m3`);
    // TASKS.csv #877
    if (q.volumeBandM3 != null) out.push(`Up to +/- ${n(q.volumeBandM3)} m3 from the block size alone${q.blockSizeM ? ` (${q.blockSizeM.join(" x ")} m blocks; half a block at every contact)` : ""}`);
    if (q.cutByBox?.length) out.push(`Reaches the model box ${q.cutByBox.join(", ")}: there it is cut by the box, not by geology, and its volume depends on where the box was drawn.`);
    if (q.note) out.push(q.note);
  }
  if (kind && kind !== "unitVolume" && q.builtAt) out.push(`Built: ${localStamp(q.builtAt)}`);
  return out;
}

// TASKS.csv #674 — one line for either anisotropy shape: the #650 named structural trend (dip / dip azimuth / pitch +
// ratios) or the older two-angle ellipsoid (azimuth / dip + ranges).
export function anisotropyLine(a) {
  if (a.dipAzimuth != null) {
    const r = a.ratios || {};
    return `Structural trend${a.trend ? ` "${a.trend}"` : ""}: dip ${a.dip} deg towards ${a.dipAzimuth} deg, ${has(a.pitch) ? `pitch ${a.pitch} deg (from the right-hand-rule strike towards down dip), ` : ""}${has(r.max) && has(r.int) && has(r.min) ? `ratios ${r.max} : ${r.int} : ${r.min} (along pitch : across in the plane : across the plane)` : "ratios not recorded"}`;
  }
  return [a.azimuth, a.dip, a.major, a.semiMajor, a.minor].every(has) ? `Anisotropy trend: ${a.azimuth}/${a.dip} deg, ranges ${a.major}/${a.semiMajor}/${a.minor} m` : `Anisotropy trend: ${fieldText(a)}`;
}

// TASKS.csv #1072 (review #1016, performance #5) — the OBJ and DXF text is built in chunks of CHUNK entities from the flat
// world arrays, each vertex's coordinates formatted ONCE (a vertex is shared by ~6 triangles), one string per entity.
// The DXF built 29 strings per triangle and formatted every vertex for every face: 24 s and +1.8 GB at 1M triangles.
// The text is unchanged (test/meshText1072.test.mjs). The app saves them as UTF-8 bytes rather
// than one string of hundreds of MB.
// TASKS.csv #5450 — the writers are generators now: each yields its next piece of text (a few ms of work), or null where there is only work to
// pause after. In one go (the string or `bytes`) or, with `pause`, as a promise of the same bytes with the window answering in between.
const CHUNK = 1000;
function* objSteps(name, geometry, origin, provenance, extra) {
  const { vertices: V, indices: I } = sceneVertsToWorldFlat(geometry, origin, null, true); // typed (#5277): the same numbers
  const head = [`# ${name} — exported from GeoStrix`]; // TASKS.csv #143
  provenanceLines(name, provenance, extra).forEach((l) => head.push(`# ${l}`)); // TASKS.csv #269
  head.push(`o ${sanitizeName(name)}`);
  yield head.join("\n");
  let buf = [];
  const flush = () => { const text = buf.join("\n"); buf = []; return text; };
  for (let i = 0; i < V.length; i += 3) { buf.push(`v ${V[i].toFixed(4)} ${V[i + 1].toFixed(4)} ${V[i + 2].toFixed(4)}`); if (buf.length >= CHUNK) yield flush(); }
  if (buf.length) yield flush();
  for (let t = 0; t + 2 < I.length; t += 3) { buf.push(`f ${I[t] + 1} ${I[t + 1] + 1} ${I[t + 2] + 1}`); if (buf.length >= CHUNK) yield flush(); }
  if (buf.length) yield flush();
}
// the pieces as one UTF-8 file, each on its own line, a newline at the end
function* textBytesSteps(pieces) {
  const enc = new TextEncoder(), parts = [];
  let n = 0, o = 0;
  for (const piece of pieces) { if (piece !== null) { const b = enc.encode(`${piece}\n`); parts.push(b); n += b.length; } yield; }
  const out = new Uint8Array(n);
  for (const b of parts) { out.set(b, o); o += b.length; yield; }
  return out;
}
const written = (pieces, { bytes = false, pause = null }) => (pause ? pacedSteps(textBytesSteps(pieces), pause)
  : bytes ? runSteps(textBytesSteps(pieces)) : [...pieces].filter((x) => x !== null).join("\n") + "\n");

// OBJ — plain text, universally supported. 1-indexed faces per the OBJ spec.
export function exportSurfaceOBJ(name, geometry, origin, provenance = null, extra = {}, how = {}) {
  return written(objSteps(name, geometry, origin, provenance, extra), how);
}

// TASKS.csv #2928 (7) (review #2876) — GOCAD TSurf (.ts): GeoStrix read GOCAD (#1992) but wrote a surface only as OBJ, DXF, glTF, VTK or
// OMF. The ASCII TSurf as gocad.js reads it: a HEADER with the name, the coordinate system block (z up: ZPOSITIVE Elevation), one TFACE of
// VRTX (1-based) and TRGL lines, END; the provenance as '#' comment lines, which GOCAD readers skip. Built in chunks, as OBJ (#1072).
function* tsSteps(name, geometry, origin, provenance, extra) {
  const { vertices: V, indices: I } = sceneVertsToWorldFlat(geometry, origin, null, true); // typed (#5277): the same numbers
  const head = [`# ${name} — exported from GeoStrix`];
  provenanceLines(name, provenance, extra).forEach((l) => head.push(`# ${l}`));
  head.push("GOCAD TSurf 1", "HEADER {", `name:${String(name).replace(/[\r\n}]/g, " ")}`, "}",
    // TASKS.csv #3283 (6) — the coordinate system is named by the project's EPSG code, not 'Default' (the CRS was only a comment line)
    "GOCAD_ORIGINAL_COORDINATE_SYSTEM", `NAME ${extra?.epsg ? `EPSG:${extra.epsg}` : "Default"}`, 'AXIS_NAME "X" "Y" "Z"', unitLine(metresPerUnit(extra?.epsg)) /* #5684 */, "ZPOSITIVE Elevation", "END_ORIGINAL_COORDINATE_SYSTEM", "TFACE");
  yield head.join("\n");
  let buf = [];
  const flush = () => { const text = buf.join("\n"); buf = []; return text; };
  for (let i = 0; i < V.length; i += 3) { buf.push(`VRTX ${i / 3 + 1} ${V[i].toFixed(4)} ${V[i + 1].toFixed(4)} ${V[i + 2].toFixed(4)}`); if (buf.length >= CHUNK) yield flush(); }
  if (buf.length) yield flush();
  for (let t = 0; t + 2 < I.length; t += 3) { buf.push(`TRGL ${I[t] + 1} ${I[t + 1] + 1} ${I[t + 2] + 1}`); if (buf.length >= CHUNK) yield flush(); }
  if (buf.length) yield flush();
  yield "END";
}
export function exportSurfaceTS(name, geometry, origin, provenance = null, extra = {}, how = {}) {
  return written(tsSteps(name, geometry, origin, provenance, extra), how);
}

// DXF (ASCII, R12-compatible subset) — one 3DFACE entity per triangle, the standard way to hand a
// triangulated surface to AutoCAD-family and most mining packages (Vulcan/Surpac both read 3DFACE
// meshes). Minimal: the R12 HEADER ($ACADVER AC1009, as dxf.js's string writer: TASKS.csv #1114 — the file said
// nothing about its version before) and the ENTITIES section, no TABLES / BLOCKS. A 3DFACE always carries 4 vertex codes
// (10/20/30 .. 13/23/33) even for a triangular face — the 4th vertex is conventionally a repeat of the
// 3rd, per the DXF spec, not a degenerate/invalid entity.
// supported (#1103): per-triangle 1 / 0 (explicitSupport.supportedFaces); 0 = extrapolated, written on "<layer>_EXTRAPOLATED"
export function exportSurfaceDXF(name, geometry, origin, provenance = null, extra = {}, { supported = null, ...how } = {}) {
  return written(dxfSteps(name, geometry, origin, provenance, extra, supported), how);
}
function* dxfSteps(name, geometry, origin, provenance, extra, supported) {
  const { vertices: V, indices: I } = sceneVertsToWorldFlat(geometry, origin, null, true); // typed (#5277): the same numbers
  const layer = sanitizeLayerName(name || "SURFACE"); // #1114 — dxf.js's rule
  const head = [];
  // TASKS.csv #269 — group code 999 is the DXF spec's own comment record; readers ignore it, humans
  // and grep don't. Written before the ENTITIES section so it sits at the top of the file.
  provenanceLines(name, provenance, extra).forEach((l) => head.push("999", l));
  head.push(...DXF_R12_HEADER, "0", "SECTION", "2", "ENTITIES");
  // #1072 — each vertex's three coordinates, formatted once, as the text after each group code
  const nv = V.length / 3, X = new Array(nv), Y = new Array(nv), Z = new Array(nv);
  for (let i = 0; i < nv; i++) { X[i] = V[3 * i].toFixed(4); Y[i] = V[3 * i + 1].toFixed(4); Z[i] = V[3 * i + 2].toFixed(4); if ((i & 2047) === 2047) yield null; }
  const pre = `0\n3DFACE\n8\n${layer}\n`, preX = `0\n3DFACE\n8\n${`${layer}_EXTRAPOLATED`.slice(0, 255)}\n`; // #1103
  yield head.join("\n");
  let buf = [];
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    // the repeated 3rd vertex (13/23/33) is standard for a triangular 3DFACE
    buf.push(`${supported && !supported[t / 3] ? preX : pre}10\n${X[a]}\n20\n${Y[a]}\n30\n${Z[a]}\n11\n${X[b]}\n21\n${Y[b]}\n31\n${Z[b]}\n12\n${X[c]}\n22\n${Y[c]}\n32\n${Z[c]}\n13\n${X[c]}\n23\n${Y[c]}\n33\n${Z[c]}`);
    if (buf.length >= CHUNK) { yield buf.join("\n"); buf = []; }
  }
  if (buf.length) yield buf.join("\n");
  yield "0\nENDSEC\n0\nEOF";
}

// glTF (binary .glb) — via three.js's own GLTFExporter, which handles the format's chunk/JSON/buffer
// structure correctly (hand-rolling glTF would be a lot of low-value bookkeeping three.js already
// solved). Builds a throwaway THREE.Mesh with WORLD-space vertices baked directly into its geometry
// (not via mesh.position/matrix, which would just relocate the object without changing what's actually
// written to the exported vertex buffer the way we need) so the same real-world-coordinate convention
// as the OBJ/DXF exporters applies here too.
// TASKS.csv #413 — glTF vertex buffers are 32-bit floats: a UTM northing written directly loses its
// decimals (Math.fround(6298450.37) = 6298450.5, errors up to +-0.5 m). The vertices are written relative
// to a local origin (the bounding-box minimum, rounded to whole metres so it is exact) and that origin goes
// into the node's `translation`, which glTF stores as a full-precision JSON number — any viewer applies
// it, so the surface still lands at its real coordinates, now to float32 precision of LOCAL values (mm).
export function localizeVertices(vertices) {
  const off = [0, 1, 2].map((k) => { let m = Infinity; for (const v of vertices) if (v[k] < m) m = v[k]; return Number.isFinite(m) ? Math.floor(m) : 0; });
  return { offset: off, local: vertices.map((v) => [v[0] - off[0], v[1] - off[1], v[2] - off[2]]) };
}
// TASKS.csv #1031 (review #1016: software design, implicit modeller) — glTF is Y-UP (spec 3.4: +Y up, right-handed): the
// vertices went out as (E, N, Z), so every surface stood on its edge in Blender or a glTF viewer. Now x = easting,
// y = elevation, z = -northing (a rotation: winding and normals are kept), and the extras say so.
export function exportSurfaceGLTF(name, geometry, origin, provenance = null, extra = {}) {
  const { vertices, indices } = sceneVertsToWorld(geometry, origin);
  const { offset, local } = localizeVertices(vertices); // #413
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(local.flatMap(([e, n, z]) => [e, z, -n]), 3)); // #1031 Y-up
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: sanitizeName(name) }));
  mesh.name = sanitizeName(name);
  // TASKS.csv #269 — glTF has no comment syntax, but GLTFExporter copies a node's userData into that
  // node's `extras` object, which is exactly what extras is for and what every glTF inspector shows.
  mesh.userData = { GeoStrix: provenanceLines(name, provenance, extra), localOrigin: offset, axes: `glTF Y-up: x = easting, y = elevation, z = -northing (${axesText()})` }; // #413 / #1031; #5751: a project in feet is not in metres across
  mesh.position.set(offset[0], offset[2], -offset[1]); // written as node.translation (JSON doubles); #1031 Y-up
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      mesh,
      (result) => {
        geo.dispose();
        // binary:true below resolves an ArrayBuffer (.glb); non-binary would resolve a JSON object instead.
        resolve(result);
      },
      (err) => { geo.dispose(); reject(err); },
      { binary: true, trs: true }, // #413: trs -> node.translation (not a matrix), the readable form
    );
  });
}

function sanitizeName(name) {
  return String(name || "surface").replace(/[^a-zA-Z0-9_.-]+/g, "_").slice(0, 64) || "surface";
}
