// TASKS.csv #148 / #414 — import a DXF / OBJ / MSH / TS / GP solid as model surfaces (one per DXF layer or OBJ object), parsed in a worker.
// TASKS.csv #3996 — moved out of ViewerModule.jsx as it was (its cap, and the startup bundle: loaded on the first import). c: the viewer's
// setters and refs it uses.
import * as THREE from "three";
import { parseSolidInWorker } from "../../lib/solidImportClient.js"; // TASKS.csv #414
import { drawnCorners } from "../../lib/bodyCorners.js"; // TASKS.csv #5928
import { solidBounds, SOLID_FACE_WARN } from "../../lib/solidImportMeta.js"; // TASKS.csv #148; #552 split
import { tieOf } from "../../lib/localGridTie.js"; // TASKS.csv #3186
import { landed } from "../../lib/projectJobs.js"; // TASKS.csv #3953
import { freshId } from "../../lib/freshId.js"; // TASKS.csv #6143
import { askConfirm } from "../../lib/confirmDialog.js"; // TASKS.csv #3957
import { infoNotice, notice, errorNotice, asFailure } from "../../lib/notices.js";
import { blockUnitStats } from "../../lib/blockUnitStats.js"; // TASKS.csv #877
import { readFailure } from "../../lib/importErrors.js"; // TASKS.csv #5285
import { outlinesKey } from "../../lib/explicitLog.js"; // TASKS.csv #5298 — linkWireframe below
import { t as tr } from "../../lib/i18n.js";
import { fig } from "../../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../../lib/metresBlock.js"; // TASKS.csv #5340

// TASKS.csv #414 — imported solids, one tone per layer (grey-blue family: never the generated-surface gold).
const IMPORTED_SOLID_COLORS = [0x8fa3b8, 0xa89bbd, 0x8fb8aa, 0xbfae92, 0x93b3c4, 0xb89aa4];

// extras: the other files picked or dropped with it, where a Surpac .dtm finds its string file (TASKS.csv #4620)
// TASKS.csv #4620 — a Surpac DTM: its triangles in the .dtm, its points in the string file its first line names (or of the same name), which must
// come with it. A string file alone holds lines, not a solid.
const fileText = async (f) => (f.text ? f.text() : new TextDecoder().decode(await f.arrayBuffer()));
async function readSurpacDtm(file, extras) {
  if (/\.str$/i.test(file.name)) throw new Error(tr("needs {str}", { str: ".dtm" }));
  const { parseSurpacDtm, surpacDtmSolid } = await import("../../lib/surpacDtm.js");
  const dtm = parseSurpacDtm(await fileText(file));
  const same = file.name.replace(/\.dtm$/i, ".str").toLowerCase(), named = (dtm.strName || "").toLowerCase();
  const strs = (extras || []).filter((f) => f && /\.str$/i.test(f.name || ""));
  const str = strs.find((f) => f.name.toLowerCase() === named) || strs.find((f) => f.name.toLowerCase() === same);
  if (!str) throw new Error(tr("needs {str}", { str: dtm.strName || same }));
  return surpacDtmSolid(dtm, await fileText(str), file.name.replace(/\.dtm$/i, ""));
}

// TASKS.csv #903 / #894 — link a body's section outlines (or its level-plan outlines) into a closed solid, listed with the generated surfaces.
// Moved out of ViewerModule.jsx as it was (TASKS.csv #5298, startup size), like the import below. c: the viewer's state, setters and refs it uses.
export async function linkWireframe(c, name) {
  const { sections, boundaries, wireframeEnds, originRef, implicitGroupRef, implicitSurfaces, implicitMeshesRef, setImplicitSurfaces, setNotices } = c;
  const outlines = [];
  for (const s of sections || []) for (const c of s.contacts || []) if (c.kind === "outline" && c.unit === name && c.points?.length >= 3) outlines.push({ ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, section: s.name, points: c.points.filter((p) => [p.x, p.y, p.z].every(Number.isFinite)) });
  try {
    const { linkOutlines, linkPlanOutlines, offPlaneText } = await import("../../lib/wireframe.js"); // TASKS.csv #903 — loaded on use, not at startup
    // #894 — no section outlines of that name: its level-plan outlines (boundaries drawn flat at their RL)
    const plans = outlines.length ? [] : (boundaries || []).filter((b) => b.name === name && b.drapeMode === "flat" && Number.isFinite(b.elevation) && b.polylines?.[0]?.length >= 3).map((b) => ({ name, rl: b.elevation, points: b.polylines[0].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) }));
    const { splitPinches } = await import("../../lib/pinches.js");
    const w = splitPinches(plans.length ? linkPlanOutlines(plans, { ends: wireframeEnds }) : linkOutlines(outlines, { ends: wireframeEnds })); // ends: #894; TASKS.csv #6124 — where it touches itself, a vertex for each side
    if (plans.length) outlines.push(...plans.map((p) => ({ section: `${name} at ${Math.round(p.rl)} m` })));
    // TASKS.csv #860 — the linked mesh must be a valid solid before it is offered for volumes and estimation
    const { validateSolid, isValidSolid } = await import("../../lib/meshValidate.js"); // on demand: not in the startup bundle
    const vs = validateSolid(w.positions, w.indices);
    if (!isValidSolid(vs)) throw new Error(tr("Check the outlines' shapes and order, then link again: they do not make a valid solid ({open} open edges, {pairs} self-crossing triangle pairs, {wind} edges facing both ways).", { open: vs.openEdges, pairs: vs.selfIntersectingPairs, wind: vs.windingConflicts }) + offPlaneText(outlines)); // #3768
    const scene = drawnCorners(w.positions, originRef.current);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
    geo.setIndex(new THREE.BufferAttribute(w.indices, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x9b6bd3, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
    const nVerts = scene.length / 3, nTris = w.indices.length / 3;
    mesh.userData = { tip: `${name} — explicit wireframe\n${w.sections} section outlines, ${fig((w.volume / 1e6).toFixed(3))} Mm³` };
    implicitGroupRef.current?.add(mesh);
    // TASKS.csv #874 — re-linking a body replaces its previous solid in place (same id, list entry and style)
    const prev = implicitSurfaces.find((x) => x.type === "explicit_wireframe" && x.params?.body === name);
    const id = prev?.id || `impl_${Date.now()}_wireframe`;
    const old = implicitMeshesRef.current[id];
    if (old) { implicitGroupRef.current?.remove(old); old.geometry?.dispose?.(); old.material?.dispose?.(); }
    implicitMeshesRef.current[id] = mesh;
    setImplicitSurfaces((p) => [...p.filter((x) => x.id !== id), {
      ...(prev || {}), id, name: plans.length ? tr("{name} (wireframe, {n} level plans)", { name, n: w.sections }) : `${name} (wireframe, ${w.sections} sections)`, visible: prev ? prev.visible : true, vertexCount: nVerts, faceCount: nTris,
      type: "explicit_wireframe", relationships: prev?.relationships || [], closure: "closed", edited: false, editCount: 0, edits: [],
      params: { tool: plans.length ? "explicit wireframe from linked level-plan outlines" : "explicit wireframe from linked section outlines", body: name, sections: outlines.map((x) => x.section), pointsPerOutline: w.pointsPerOutline, /* #894: not vertices / sections (extension copies, apexes) */ volumeM3: Math.round(w.volume), ends: wireframeEnds === "extend" ? "extended half a section spacing beyond the first and last outlines (copies of them, flat caps there)" : wireframeEnds === "pinch" ? "pinched out to a point half a section spacing beyond the first and last outlines" : "flat caps on the first and last outline (not extended beyond them)", builtAt: new Date().toISOString(), tiedOutlines: w.tied, foldedStrips: w.twisted.reduce((a, t) => a + t.folded, 0), sourceKey: outlinesKey(sections, name) }, /* tiedOutlines / foldedStrips: #874; sourceKey: #878 */
    }]);
    setNotices((p) => [...p, notice("Linked {n} \"{name}\" outlines into a closed solid: {v} m³. {ends} It is listed with the generated surfaces: volume, export, sections and \"Restrict to a modelled volume\" in Grade estimation.{warn}", { n: w.sections, name, ends: wireframeEnds === "extend" ? tr("Its ends are extended half a section spacing beyond the first and last outlines.") : wireframeEnds === "pinch" ? tr("It pinches out to a point half a section spacing beyond the first and last outlines.") : tr("It ends at the first and last section (flat caps, not extended beyond them)."), v: fig(Number(w.volume.toPrecision(3)).toLocaleString()), warn: (w.warnings.length ? tr(" Note: {v}.", { v: w.warnings.join("; ") }) : "") + (prev ? ` ${tr("It replaces the previous solid of {name}.", { name })}` : "") })]); // replaces: #874
  } catch (e) { setNotices((p) => [...p, e]); }
}

// TASKS.csv #5302 — Clip to a boundary (#4733) and Offset copy (#895) of a model surface, moved here from ViewerModule.jsx as they were (the startup
// bundle). c: the viewer's state and setters they use.
export async function makeClippedSurface(c, s) {
  const { boundaries, clipIn, surfaceWorldMesh, setNotices, originRef, implicitGroupRef, implicitMeshesRef, setImplicitSurfaces } = c;
  const b = (boundaries || []).find((x) => x.id === clipIn[s.id]);
  const m = surfaceWorldMesh(s.id);
  if (!b || !m) return;
  try {
    const [{ clipSurfaceToArea }, { pointInBoundary }] = await Promise.all([import("../../lib/clipMesh.js"), import("../../lib/pointInPolygon.js")]); // #4733: on use
    const r = clipSurfaceToArea(m.positions, m.indices, (x, y) => pointInBoundary(x, y, b.polylines));
    if (!r.indices.length) { setNotices((p) => [...p, notice("\"{name}\" has no part inside \"{b}\": nothing to keep.", { name: s.name, b: b.name })]); return; }
    const scene = drawnCorners(r.positions, originRef.current);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
    geo.setIndex(new THREE.BufferAttribute(r.indices, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x6bb38a, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
    const name = tr("{name} inside {b}", { name: s.name, b: b.name });
    mesh.userData = { tip: `${name}\n${scene.length / 3} vertices` };
    implicitGroupRef.current?.add(mesh);
    const id = `impl_${Date.now()}_clip`;
    implicitMeshesRef.current[id] = mesh;
    setImplicitSurfaces((p) => [...p, { id, name, visible: true, vertexCount: scene.length / 3, faceCount: r.indices.length / 3, type: s.type === "explicit_surface" ? "other" : s.type, relationships: [], closure: null,
      params: { tool: "surface clipped to a boundary", from: s.name, boundary: b.name, trianglesSplit: r.split, trianglesRemoved: r.removed, builtAt: new Date().toISOString() } }]);
    setNotices((p) => [...p, notice("Made \"{name}\": the part of \"{src}\" inside \"{b}\" ({split} triangles cut at the boundary, {removed} outside left out). The original is unchanged.", { name, src: s.name, b: b.name, split: r.split, removed: r.removed })]);
  } catch (e) { setNotices((p) => [...p, e]); }
}
export async function makeOffsetSurface(c, s) {
  const { offsetIn, surfaceWorldMesh, setNotices, originRef, implicitGroupRef, implicitMeshesRef, setImplicitSurfaces } = c;
  const o2 = offsetIn[s.id] || {}, d = Number(o2.d), mode = o2.mode === "vertical" ? "vertical" : "normal";
  if (mode === "normal" && metresBlock()) { setNotices((p) => [...p, errorNotice(metresBlock())]); return; } // TASKS.csv #5340: along the normal is across and up
  const m = surfaceWorldMesh(s.id);
  if (!m || !Number.isFinite(d) || d === 0) return;
  try {
    const { offsetSurface } = await import("../../lib/offsetSurface.js");
    const r = offsetSurface(m.positions, m.indices, d, { mode });
    const scene = drawnCorners(r.positions, originRef.current);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
    geo.setIndex(new THREE.BufferAttribute(r.indices, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x5a9bd4, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
    const ds = `${d > 0 ? "+" : ""}${d}`;
    const name = tr("{name} offset {d} m{v}", { name: s.name, d: ds, v: mode === "vertical" ? tr(" (vertical)") : "" });
    mesh.userData = { tip: `${name}\n${scene.length / 3} vertices` };
    implicitGroupRef.current?.add(mesh);
    const id = `impl_${Date.now()}_offset`;
    implicitMeshesRef.current[id] = mesh;
    setImplicitSurfaces((p) => [...p, { id, name, visible: true, vertexCount: scene.length / 3, faceCount: r.indices.length / 3, type: "other", relationships: [], closure: null,
      params: { tool: "offset copy of a surface", from: s.name, distanceM: d, direction: mode === "vertical" ? "vertical (z + distance)" : "along the surface normal at each vertex (positive = upper side)", builtAt: new Date().toISOString() } }]);
    setNotices((p) => [...p, notice("Made \"{name}\": a copy of \"{src}\" moved {d} m {how}. It is a construction: it follows the original's shape, not data of its own; where the original folds tighter than the offset, the copy can cross itself.", { name, src: s.name, d: ds, how: mode === "vertical" ? tr("vertically") : tr("along its normal (upper side positive)") })]);
  } catch (e) { setNotices((p) => [...p, e]); }
}

export async function importSolidFile(c, file, extras = []) {
  const { setTaskProgress, startProjectJob, setNotices, project, importStateRef, originRef, implicitMeshesRef, implicitGroupRef, setImplicitSurfaces, fitBox } = c;
    if (!file) return;
    // TASKS.csv #414 — parsed in a worker (a 1M-face DXF used to freeze the UI for ~11 s and take ~2 GB),
    // with progress in the status bar, and one surface per DXF layer / OBJ object instead of one merged mesh.
    const progLabel = `Reading ${file.name}`;
    const clearProgress = () => setTaskProgress((cur) => (cur && cur.label === progLabel ? null : cur));
    setTaskProgress({ label: progLabel, pct: 0 });
    const job = startProjectJob?.({ label: file.name }) || null; // TASKS.csv #3953 — the solid goes to the project it was imported in
    try {
      const solid = /\.(dtm|str)$/i.test(file.name) ? await readSurpacDtm(file, extras) /* #4620 */ : await parseSolidInWorker(file, (read, total) => setTaskProgress((cur) => (cur && cur.label === progLabel ? { ...cur, pct: Math.round((read / Math.max(1, total)) * 100) } : cur)));
      clearProgress();
      if (!(await landed(job))) return; // #3953
      const layered = solid.parts.length > 1;
      // #483: the saved size is the compact form (compactSurfaces.js, ~10 MB per million triangles measured); an
      // upper estimate here, at ~3 bytes per coordinate and ~2 per index, base64
      if (solid.triangleCount > SOLID_FACE_WARN && !await askConfirm(tr("\"{name}\" has {triangleCount} triangles{v}: it can slow the 3D view and add about {v2} MB to the project. Import it anyway?", { name: file.name, triangleCount: solid.triangleCount.toLocaleString(), v: layered ? tr(" in {parts} layers", { parts: solid.parts.length }) : "", v2: Math.round(((solid.vertexCount * 3 * 3 + solid.triangleCount * 3 * 2) * 4) / 3 / 1e6) }))) {
        setNotices((p) => [...p, notice("{name}: import cancelled ({triangleCount} triangles).", { name: file.name, triangleCount: solid.triangleCount.toLocaleString() })]);
        return;
      }
      // TASKS.csv #3186 — on a local grid tied to a real CRS: the file's numbers are local metres or the tie's CRS (one question, lib/solidTie.js)
      const gridTie = tieOf(project);
      let viaTie = false;
      if (gridTie) {
        const g = (await import("../../lib/solidTie.js")).solidTieGuess(solid.parts, gridTie, importStateRef.current?.collars);
        viaTie = await askConfirm(tr("Are the coordinates in \"{name}\" in EPSG:{epsg}, the CRS the local grid is tied to?{hint}\n\nOK: place them through the tie, onto the local grid. Cancel: use them as local-grid metres, as they are.", { epsg: gridTie.epsg, name: file.name, hint: g.suggest === "tie" ? tr("\n\nThe solid is about {d} m from the holes read that way, against {e} m as local metres: it looks like EPSG:{epsg}.", { d: Math.round(g.viaTieM).toLocaleString(), e: Math.round(g.asLocalM).toLocaleString(), epsg: gridTie.epsg }) : g.suggest === "local" ? tr("\n\nThe solid is about {e} m from the holes as local metres, against {d} m read through the tie: it looks like local-grid metres.", { d: Math.round(g.viaTieM).toLocaleString(), e: Math.round(g.asLocalM).toLocaleString() }) : "" }));
        if (viaTie === null) return; // #5435 taken down
        if (viaTie) solid.parts = (await import("../../lib/solidTie.js")).solidPartsToLocal(solid.parts, gridTie);
      }
      const bounds = solidBounds(solid.parts);
      // TASKS.csv #3428 — more than 100 km from the holes froze the view for about a minute (fitted, with a scene origin that far): asked first, and
      // when imported anyway the view stays where it is
      const farSolid = (await import("../../lib/solidFar.js")).solidFarFromHoles(bounds, importStateRef.current?.collars);
      if (farSolid?.far && !await askConfirm(tr("\"{name}\" lies about {km} km from your holes (E {e}, N {n}): probably another coordinate system or a local grid. A solid that far can freeze the 3D view. Import it anyway, leaving the view where it is?", { name: file.name, km: Math.round(farSolid.distM / 1000).toLocaleString(), e: Math.round(farSolid.solid[0]).toLocaleString(), n: Math.round(farSolid.solid[1]).toLocaleString() }))) {
        setNotices((p) => [...p, notice("{name}: import cancelled (it lies about {km} km from the holes).", { name: file.name, km: Math.round(farSolid.distM / 1000).toLocaleString() })]);
        return;
      }
      // TASKS.csv #6051 — it names no CRS, nor does the project: asked before it is added, once for the files picked together
      const { askCrsOfPoints, boxCorners, pickOf } = await import("./importPipelineCrs.js");
      const answer = !bounds ? null : await askCrsOfPoints(() => importStateRef.current?.project || project, { pick: pickOf(file), gone: () => job?.isLive?.() === false, file: file.name, points: boxCorners([bounds.min.x, bounds.min.y, bounds.max.x, bounds.max.y]) });
      if (answer === undefined) return;
      const now = importStateRef.current?.project || project; // with a CRS chosen for the file before it
      if (!(await landed(job))) return; // #3953 — again, right before it is added (the checks above take a moment)
      const o = originRef.current;
      const label = file.name.replace(/\.(dxf|obj|msh|ts|gp|dtm)$/i, "");
      const stamp = Date.now(), importedBefore = Object.keys(implicitMeshesRef.current).filter((i) => i.includes("_imported")).length;
      const box = new THREE.Box3();
      const added = solid.parts.map((part, k) => {
        // World (easting, northing, elevation) -> scene, the exact inverse of meshExport.js's
        // sceneVertsToWorld (scene x = east offset, y = elevation offset, z = -(north offset)).
        const w = part.positions, scene = drawnCorners(w, o);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
        geo.setIndex(new THREE.BufferAttribute(part.indices, 1));
        // #483 — normals come from the worker in world axes; scene = (x, elevation, -north), a rotation, so
        // the same component swap applies. (The main-thread fallback parser has none: compute them here.)
        if (part.normals?.length === w.length) {
          const wn = part.normals, sn = new Float32Array(wn.length);
          for (let i = 0; i < wn.length; i += 3) { sn[i] = wn[i]; sn[i + 1] = wn[i + 2]; sn[i + 2] = -wn[i + 1]; }
          geo.setAttribute("normal", new THREE.BufferAttribute(sn, 3));
        } else geo.computeVertexNormals();
        // Translucent grey-blue family, visually distinct from the gold/coloured generated surfaces — an
        // imported reference shape should not look like something this app modelled. Layers get neighbouring
        // tones so a pit shell and its stopes can be told apart (the #52 sync-out saves the material colour).
        const color = IMPORTED_SOLID_COLORS[(k + importedBefore) % IMPORTED_SOLID_COLORS.length]; // #3762 — one drop of files, each its own tone
        const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.45 });
        const mesh = new THREE.Mesh(geo, mat);
        const name = layered ? `${label} — ${part.layer}` : label;
        const nVerts = w.length / 3, nTris = part.indices.length / 3;
        mesh.userData = { tip: `${name} (imported ${solid.format})\n${nVerts} vertices, ${nTris} triangles` };
        implicitGroupRef.current?.add(mesh);
        const id = freshId(implicitMeshesRef.current, `impl_${stamp}_imported${layered ? `_${k}` : ""}`); // #6143 — files dropped together
        implicitMeshesRef.current[id] = mesh;
        // #491 — was box.expandByObject(mesh), which walks every vertex through the world matrix (~50 ms per
        // 250k vertices). The typed-array bounding box moved by the world matrix is the same box here: the
        // parents only translate and scale (vertical exaggeration).
        geo.computeBoundingBox();
        mesh.updateWorldMatrix(true, false);
        box.union(geo.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
        return {
          id, name: `${name} (imported)`, visible: true,
          vertexCount: nVerts, faceCount: nTris,
          type: "imported", relationships: [], closure: null,
          params: {
            tool: "imported solid", sourceFile: file.name, format: solid.format, ...(layered ? { layer: part.layer } : {}),
            detail: solid.note, vertices: nVerts, triangles: nTris,
            crsAssumed: viaTie ? `placed onto the local grid through its tie to EPSG:${gridTie.epsg} (x, y; elevation unchanged)` /* #3186 */ : answer ? `assumed already in EPSG:${answer}` : now?.crsSet === false ? "assumed on the project's local grid (CRS not set)" /* #2232 */ : now?.epsg ? `assumed already in EPSG:${now.epsg}` : "assumed already in the project CRS",
            importedAt: new Date().toISOString(),
          },
        };
      });
      setImplicitSurfaces((p) => [...p, ...added]);
      const bb = bounds
        ? ` Extent: E ${bounds.min.x.toFixed(0)}–${bounds.max.x.toFixed(0)}, N ${bounds.min.y.toFixed(0)}–${bounds.max.y.toFixed(0)}, Z ${bounds.min.z.toFixed(0)}–${bounds.max.z.toFixed(0)}.`
        : "";
      const layerNote = layered ? tr(" One surface per {v} ({v2}).", { v: solid.format === "DXF" ? "layer" : "object", v2: solid.parts.map((p) => p.layer).join(", ") }) : "";
      setNotices((p) => [...p, viaTie ? notice("Imported \"{name}\" as a solid: {vertexCount} vertices / {triangleCount} triangles ({format}, {note}).{layerNote} It is listed in 3D Modelling › Model with the same show/hide, remove and query controls.{bb} Placed onto the local grid through its tie to EPSG:{epsg} (x and y; elevation unchanged).", { name: file.name, vertexCount: solid.vertexCount.toLocaleString(), triangleCount: solid.triangleCount.toLocaleString(), format: solid.format, note: solid.note, layerNote, bb, epsg: gridTie.epsg }) /* #3186 */ : notice("Imported \"{name}\" as a solid: {vertexCount} vertices / {triangleCount} triangles ({format}, {note}).{layerNote} It is listed in 3D Modelling › Model with the same show/hide, remove and query controls.{bb} Coordinates are used as-is: if it lands away from your holes, the file is in another CRS.", { name: file.name, vertexCount: solid.vertexCount.toLocaleString(), triangleCount: solid.triangleCount.toLocaleString(), format: solid.format, note: solid.note, layerNote, bb })]);
      if (!farSolid?.far) fitBox(box); // #3428 — a far solid is imported where it is; the view is not moved to it
      import("../../lib/solidCheckNote.js").then(({ solidCheckNote }) => { const t = solidCheckNote(solid.parts, (k) => (layered ? `${label} — ${solid.parts[k].layer}` : label)); if (t) setNotices((p) => [...p, infoNotice(t)]); }).catch(() => {}); // #2801 — on demand
    } catch (e) {
      clearProgress();
      setNotices((p) => [...p, readFailure([{ file, error: e }])]); // #739; #5285
    } finally { job?.end(); }
}

// TASKS.csv #517 — each modelled unit as a CLOSED shell (outer cell faces, closed at the model box; exact volume at the cell size):
// listed with the model surfaces, exportable as DXF / OBJ, cut on sections and plans, measured by the volume
// readout, and usable to restrict a grade estimate ("inside modelled DACT"). Moved out of ViewerModule.jsx as it was.
export async function addUnitVolumes(c) {
  const { lastLithBlock, unitCellCount, BIG_UNIT_BLOCKS, originRef, implicitSurfaces, removeImplicitSurface, setNotices, lithUnitColor, implicitGroupRef, implicitMeshesRef, setImplicitSurfaces } = c;
  const lb = lastLithBlock; if (!lb) return;
  const { isOpenUnit, openUnitText } = await import("../../lib/viewer/openUnitVolume.js"); // #3112, on use
  const { unitSolid, volumeUnits, tooThin, shellRecord, meshVolume } = await import("../../lib/unitVolumes.js"); // #4264 — on use; shellRecord: #5231; the rest: #5524
  if (!lb.slabs) { const n = unitCellCount(lb); if (n > BIG_UNIT_BLOCKS && !await askConfirm(tr("The last model has {n} unit blocks: building their closed volumes takes a few seconds and makes large meshes. Build them anyway?", { n: n.toLocaleString() }))) return; } // #891
  const o = originRef.current, stamp = Date.now(), added = [], lines = [], counted = [], units = volumeUnits(lb); // #5524: with the youngest unit, up to the ground
  const ust = blockUnitStats({ ...lb.block, labels: lb.block.labels.map((l, i) => l ?? units.find((u) => u.at === i)?.label ?? null) }); // TASKS.csv #877
  // #3112 — the run's lowest unit with no base (openBelow, #2917) is everything to the box floor: built only when asked, and named so
  const ob = lb.openBelow, openLabel = lb.block.labels.find((l) => l != null && isOpenUnit(ob, l)), whereTr = openLabel == null ? "" : ob.floorRL != null ? tr("below {top}, to the box floor at RL {rl}", { top: ob.top, rl: ob.floorRL }) : tr("below {top}, to the box floor", { top: ob.top });
  const sm = await import("../../lib/viewer/sameModelBlocks.js"), rep = await sm.toReplace(sm.sameModelVolumes(implicitSurfaces, lb), "volumes"); // #3989
  if (rep.cancelled) return;
  const withOpen = openLabel != null && await askConfirm(tr("{unit} has no modelled base: its solid would be everything {where}, not the unit's own body. Build it too?", { unit: openLabel, where: whereTr }));
  if (withOpen === null) return; // #5435 taken down (asked before the earlier volumes go)
  rep.drop.forEach((id) => removeImplicitSurface(id));
  if (rep.drop.length) setNotices((p) => [...p, notice("Replaced {n} unit volume(s) of the same model.", { n: rep.drop.length })]);
  units.forEach((u) => {
    const { label, at: k } = u;
    const ot = openLabel != null && label === openLabel ? openUnitText(ob, label, lb.title, lb.when) : null;
    if (ot && !withOpen) return;
    // the block is in the model's API frame; lb.origin is the world origin it was built with
    const s = unitSolid(lb, u); // #5231 — a layer-cake's unit: its slab; #5524: a GemPy unit's too
    if (!s) return;
    const w = s.positions, scene = drawnCorners(w, o);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
    geo.setIndex(new THREE.BufferAttribute(s.indices, 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(lithUnitColor(lb, label)), side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const mesh = new THREE.Mesh(geo, mat);
    const vol = meshVolume(w, s.indices);
    const nTris = s.indices.length / 3, nVerts = w.length / 3;
    mesh.userData = { tip: `${ot ? ot.tip : `${label} — unit volume (${lb.title})`}\n${fig((vol / 1e6).toFixed(2))} Mm³ inside the model box, ${nTris} triangles` };
    implicitGroupRef.current?.add(mesh);
    const id = `impl_${stamp}_unitvol_${k}`;
    implicitMeshesRef.current[id] = mesh;
    added.push({
      id, name: ot ? ot.name : `${label} volume (${lb.title.replace(/^stack /, "")}, ${lb.when})`, visible: true, vertexCount: nVerts, faceCount: nTris,
      type: "unit_volume", relationships: [], closure: "closed",
      params: { tool: "unit volume from the implicit model's lithology block", unit: label, model: lb.title, ...(ot ? { openBelow: ot.where } : {}), builtAt: lb.builtAtIso || lb.when, ...(lb.source ? { sourceKey: lb.source.key, sourceIds: lb.source.ids, sourceRecipe: lb.source.recipe } : {}), /* builtAtIso / source: #878 */ ...shellRecord(s, vol, lb.slabs?.from) /* #5231: a slab has no block count */,
        ...(ust.units[label] ? (lb.slabs ? { cutByBox: ust.units[label].box } : { volumeBandM3: Math.round(ust.units[label].bandM3), blockSizeM: ust.blockM.map((v) => +v.toFixed(2)), cutByBox: ust.units[label].box }) : {}), /* TASKS.csv #877; a slab has no block band (#5231) */ note: lb.block.resampledFromTrend ? tr("Built from the trend model resampled onto a grid, so the shell follows its steps; the exact volume is in the Model check message. A unit beyond the model box is closed there.") : tr("Cut at the model box: a unit that continues beyond it is closed there.") },
    });
    const band = lb.slabs ? null : ust.units[label]?.bandM3; if (band != null) counted.push({ label, volume: vol, bandM3: band }); // #5524 — cells only: half a cell at every contact
    lines.push(ot ? tr("{label} {v} Mm³ ({where})", { label, v: fig((vol / 1e6).toFixed(2)), where: whereTr }) : tr("{label} {v} Mm³", { label, v: fig((vol / 1e6).toFixed(2)) + (band != null ? ` ± ${fig((band / 1e6).toFixed(2))}` : "") }));
  });
  if (openLabel != null && !withOpen) setNotices((p) => [...p, notice("{unit} was left out: no base is modelled, so its solid would be everything {where}. Model the surface under it to close it, or choose to build it the next time.", { unit: openLabel, where: whereTr })]);
  if (!added.length) { if (openLabel == null || withOpen) setNotices((p) => [...p, asFailure(notice("The last model has no modelled unit cells inside its box — no volumes to build."))]); return; }
  setImplicitSurfaces((p) => [...p, ...added]);
  setNotices((p) => [...p, notice("Added {added} closed unit volume(s) from {title}: {lines} (closed at the model box). They are listed with the model surfaces.{thin}{young}", { added: added.length, title: lb.title, lines: lines.join(", "),
    thin: tooThin(counted).length ? " " + tr("Too thin for the {m} m cells: {list}.", { m: Math.round(Math.max(ust.blockM[0], ust.blockM[1], ust.blockM[2])), list: tooThin(counted).join(", ") }) : "", young: lb.youngest && !lb.youngest.ground ? " " + tr("{unit}, the youngest, needs the ground.", { unit: lb.youngest.unit }) : "" })]); // #5524
}
