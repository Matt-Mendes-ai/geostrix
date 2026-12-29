// TASKS.csv #693 step 2 — the per-kind scene rebuilds (raster drapes, boundaries, map layers, section images, surface
// structure symbols, OMF objects, terrain), moved out of ViewerModule.jsx's effects VERBATIM except for mechanical renames
// (xGroupRef.current -> group, the mesh cache ref -> cache, originRef.current -> origin, rendererRef.current ->
// renderer). Each takes the three.js group it owns, its id -> object cache (mutated in place; the caller keeps the
// object) and the store list, and makes the group match the list. ViewerModule calls them from the same effects, with
// the same dependencies. No React here, so they run in Node with three (test/sceneBuilders693.test.mjs).
import * as THREE from "three";
import { t as tr } from "../i18n.js"; // TASKS.csv #2958
import { symbolForReading, symbolFrame, symbolGeometry, projectSymbolChoices, strokeTriangles } from "../structureSymbols.js"; // TASKS.csv #3066; strokeTriangles: #3091
import { lineScaleOf } from "../structureSymbols.js"; // TASKS.csv #3091
import { sampleTerrainElevation, terrainGroundAt } from "./geomath.js"; // terrainGroundAt: #2753 — NaN off the terrain / over its gaps
import { drawMapLayer, mapDrapeBox, mapMipCanvases, mapStyleSignature, mapTextureSize, STRUCTURE_CLASS_COLORS, layerCategoryValue } from "../mapLayers.js"; // featureCategoryValue: #1601
import { decodeNoDataMask, isNoData } from "../demFill.js"; // TASKS.csv #421
import { buildAdaptiveTerrain } from "../terrainMesh.js"; // TASKS.csv #796
import { keyedCanvas } from "../rasterKey.js"; // TASKS.csv #1623
import { contourLabelSpots, indexLevels } from "../contourLabels.js"; // TASKS.csv #1466 / #1622
import { makeTextSprite } from "./textSprite.js"; // TASKS.csv #1466 / #1622
import { collarGround, collarsLookUnderground } from "../collarGround.js"; // TASKS.csv #2447; #3159: not pitShell.js, which put the pit solver in startup; collarsLookUnderground: #3368
import { outcropNoTerrainGround } from "./surfacePlacement.js"; // TASKS.csv #3368
import { terrainDrapeGrid, adaptiveDrape, trianglesNear } from "./terrainDrape.js"; // TASKS.csv #3380; adaptiveDrape: #3449; trianglesNear: #3252
import { STRUCTURE_MIN_PX } from "./symbolScale.js"; // TASKS.csv #3844
import { DRAW_ORDER } from "./drawOrder.js"; // TASKS.csv #2776
import { terrainColour } from "../terrainColour.js"; // TASKS.csv #3947 — the Maps hillshade's grey unless the user picked a colour

// TASKS.csv #2447 / #2576 (reviews #2325 / #2486) — a raster drawn on the collar surface (drapeMode "collars", a project with no terrain): a
// score map at the round level under the deepest hole (#1204) sat 43-137 m off its holes in Top view, the view being in perspective. The
// collars of surface drilling are surveyed points on the ground (#1353, #2470), so the sheet follows them. It is drawn first and writes no
// depth, so the holes, collars and models are drawn over it, never dimmed under a 75 % sheet.
const collarIds = new WeakMap();
let collarSeq = 0;
const collarsKey = (collars) => { if (!collarIds.has(collars)) collarIds.set(collars, ++collarSeq); return collarIds.get(collars); };
export const COLLAR_DRAPE_SEG = 64;
export function collarDrapeMaterial(material) {
  material.transparent = false; // the opaque list, drawn before the holes
  material.blending = THREE.CustomBlending; // still blended at its opacity (CustomBlending keeps the alpha an opaque material drops)
  material.depthWrite = false;
  return material;
}

// ---------- rebuild raster drapes (TASKS.csv #24, #81) ----------
// Deliberately its own effect, not folded into the geometry-rebuild effect above: rasters come from
// the store's persisted `rasters` list (imported once via the Geophysics module, not re-derived from
// collars/survey/layers every render), so it only needs to re-run when that list changes, the origin
// shifts (collars changing re-centers everything else in the scene, so the drape has to follow to
// stay aligned — reads originRef.current, which the effect above keeps current, and this effect is
// declared after it so within one render pass the origin is already up to date), or `terrain`
// changes (a "drape on terrain" raster needs to re-sample if the terrain surface itself changed).
export function syncRasterDrapes(group, cache, rasters, { origin, terrain, renderer, collars = null }) {
  rasters = rasters.filter((r) => r.dataUrl); // #6004: its picture was damaged and is left out
  const wantedIds = new Set(rasters.map((r) => r.id));
  // Drop meshes for rasters that were removed.
  Object.keys(cache).forEach((id) => {
    if (!wantedIds.has(id)) {
      const mesh = cache[id];
      group.remove(mesh); mesh.geometry?.dispose?.(); mesh.material?.map?.dispose?.(); mesh.material?.dispose?.();
      delete cache[id];
    }
  });
  const { x: ox, y: oy, z: oz } = origin;
  rasters.forEach((r) => {
    const [xmin, ymin, xmax, ymax] = r.bbox, box = r.bbox.join(",");
    const w = Math.max(0.001, xmax - xmin), h = Math.max(0.001, ymax - ymin);
    const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    const elevation = r.elevation ?? oz;
    // TASKS.csv #81 — "drape on terrain" only actually applies if a terrain surface exists; a
    // raster imported before any terrain was loaded (or with drapeMode explicitly "flat") stays a
    // flat plane at `elevation`, same as #24's original behavior.
    const drapeOnTerrain = (r.drapeMode === "terrain" || r.drapeMode === "collars") && !!terrain; // "collars": on a terrain once there is one (#2447)
    const ground = r.drapeMode === "collars" && !terrain && collars?.length >= 3 ? collarGround(collars) : null; // #2447
    // Rebuild geometry when the drape MODE changes (flat <-> terrain) or the terrain surface itself
    // changes (a re-imported/updated terrain would otherwise leave a stale drape shape) — everything
    // else (opacity, elevation for flat mode) is a cheap in-place update on the existing mesh.
    // TASKS.csv #4771 — a drape's vertices are elevations less the origin's: a moved origin elevation (collars added far above) rebuilds it
    // TASKS.csv #4778 — so do new bounds, and a picture replaced under the same id (userData.src; an opacity change keeps both)
    const geoKey = `${box}|${drapeOnTerrain ? `terrain:${terrain.id}@${oz}` : ground ? `collars:${collarsKey(collars)}@${oz}` : "flat"}${r.colourStyle ? JSON.stringify(r.colourStyle) : ""}${r.keyColour && !r.grid ? `|key:${r.keyColour}` : ""}`; // #1236 — a new style is a new texture; #1623 a keyed-out colour too
    let mesh = cache[r.id];
    if (mesh && (mesh.userData.geoKey !== geoKey || mesh.userData.src !== r.dataUrl)) {
      // Dispose geometry AND material/texture here — the `!mesh` branch below always builds a fresh
      // texture+material from `r.dataUrl` rather than reusing the old ones, so leaving the old
      // material/texture undisposed here leaked a full-resolution GPU texture on every drape-mode
      // toggle or terrain replacement (TASKS.csv bug pass).
      group.remove(mesh); mesh.geometry.dispose(); mesh.material?.map?.dispose?.(); mesh.material?.dispose?.();
      mesh = null;
    }
    if (!mesh) {
      let texture;
      if (r.keyColour && !r.grid) { // TASKS.csv #1623 - the background colour keyed out of a copy; the stored picture is unchanged
        texture = new THREE.Texture();
        const img = new Image();
        img.onload = () => { texture.image = keyedCanvas(img, r.keyColour); texture.needsUpdate = true; };
        img.src = r.dataUrl;
      } else texture = new THREE.TextureLoader().load(r.dataUrl);
      texture.colorSpace = THREE.SRGBColorSpace;
      // Sharpen oblique/close-up viewing of the drape (TASKS.csv "bad quality" report) — anisotropic
      // filtering only helps texels that ARE there look crisper at a grazing angle, it can't invent
      // resolution the source grid didn't have (see raster.js's MAX_TEXTURE_SIZE comment).
      texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
      const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: r.opacity ?? 0.85, side: THREE.FrontSide /* #3896 — the top face only: from below the ground is not drawn */, depthWrite: false });
      if (ground) collarDrapeMaterial(material); // #2447
      let geometry;
      if (ground) { // #2447 — sampled on the collar surface, lifted clear of the collars' own discs
        geometry = new THREE.PlaneGeometry(w, h, COLLAR_DRAPE_SEG, COLLAR_DRAPE_SEG);
        const pos = geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, ground(cx + pos.getX(i), cy + pos.getY(i)) - oz + 0.15);
        pos.needsUpdate = true;
        geometry.computeVertexNormals();
      } else if (drapeOnTerrain) {
        // TASKS.csv #3394 (#3380's follow-up) — on the terrain's own nodes and triangles (lib/viewer/terrainDrape.js), as the map layers are
        // since #3380. The plane of 48-160 even segments read bilinearly (#81's fix for 'zones of discrepancies') parted from the drawn
        // triangles inside twisted cells by up to a quarter of a cell's twist, far more than its 0.15 m lift, and the ground showed through.
        // Lifted 0.15 m (#81's z-fight margin) plus what the drape cannot match exactly, and drawn ahead of the ground in the depth test.
        // TASKS.csv #3449 — on a decimated (adaptive) terrain mesh the drape is that mesh's own triangles; see terrainDrapeGeometry.
        geometry = terrainDrapeGeometry(terrain, r.bbox, { cx, cy, oz, base: 0.15 });
        material.polygonOffset = true; material.polygonOffsetFactor = -2; material.polygonOffsetUnits = -2; // as the map layers' (#3380)
      } else {
        geometry = new THREE.PlaneGeometry(w, h);
      }
      mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2; // lie flat: plane's local Y (image "up"/north, per texture V) becomes -scene.z, matching the app's north = -z convention
      mesh.userData.geoKey = geoKey;
      mesh.userData.src = r.dataUrl;
      // TASKS.csv #1453 — a raster not draped on a terrain floats at a chosen level (a fuzzy score sat at 170 m on Silvertip): a
      // collar picked on it took that elevation, ~1,230 m under the pads. Collar picks pass through it (ViewerModule onPickHoleClick).
      mesh.userData.flatRaster = !drapeOnTerrain;
      if (ground) { mesh.renderOrder = -1; mesh.userData.collarDrape = true; } // #2447: drawn first, under everything else
      // TASKS.csv #2776 (Matt's #2777 decision (a); side 2's steps) — a flat raster (a scan floated a few metres above the collars, #1505 /
      // #2294) is drawn first in the transparent pass: the collar markers (6), traces (5) and boundary lines (7) come after it at full opacity,
      // so they show over it in plan, as the Maps plan draws them. It writes no depth, so they pass the depth test under it.
      else if (!drapeOnTerrain) mesh.renderOrder = DRAW_ORDER.flatRaster;
      group.add(mesh);
      cache[r.id] = mesh;
    } else {
      // Same shape as before — only position/material properties can change live via the sidebar
      // controls.
      mesh.material.opacity = r.opacity ?? 0.85;
    }
    mesh.visible = r.visible !== false;
    // A terrain-draped mesh's vertices already carry their own (terrain-relative) elevation — only
    // its X/Z footprint comes from cx/cy; a flat drape's single elevation still comes from `r.elevation`.
    mesh.position.set(cx - ox, drapeOnTerrain || ground ? 0 : elevation - oz, -(cy - oy));
  });
}

// ---------- rebuild boundary polylines (Geosoft .ply import) ----------
// Own effect/group, same reasoning as the raster-drape effect above. Each boundary can have multiple
// polylines (multi-part boundaries are real — see geosoft.js's parsePLYBoundary comment), rendered
// as one closed THREE.Line per part (#2673: was a LineLoop) under a per-boundary THREE.Group so visibility/color/opacity toggle
// the whole boundary at once. Every loop is closed (LineLoop, not Line) even for source files that
// don't explicitly repeat the first vertex — real samples are inconsistent about that, and a closed
// loop is the more useful default for a property/survey boundary either way.
// TASKS.csv #1466 / #1622 — a contour layer's group also holds its labels (userData.contourLabels: sprites, no geometry)
function disposeBoundaryGroup(g) {
  g.children.forEach((c) => {
    if (c.userData?.contourLabels) c.children.forEach((sp) => { sp.material?.map?.dispose?.(); sp.material?.dispose?.(); });
    else { c.geometry?.dispose?.(); c.material?.dispose?.(); }
  });
}
export function syncBoundaries(group, cache, boundaries, { origin, terrain }) {
  const wantedIds = new Set(boundaries.map((b) => b.id));
  Object.keys(cache).forEach((id) => {
    if (!wantedIds.has(id)) {
      const g = cache[id];
      group.remove(g);
      disposeBoundaryGroup(g);
      delete cache[id];
    }
  });
  const { x: ox, y: oy, z: oz } = origin;
  boundaries.forEach((b) => {
    // Rebuilt from scratch on every relevant change (own polylines, drape mode, terrain content, or
    // origin shift) rather than diffed in place — a boundary is a handful of vertices at most (real
    // samples: a few dozen), so this is cheap enough not to need the raster effect's more careful
    // geoKey-based reuse.
    let g = cache[b.id];
    if (g) { group.remove(g); disposeBoundaryGroup(g); }
    g = new THREE.Group();
    const drapeOnTerrain = b.drapeMode === "terrain" && !!terrain;
    const elevation = b.elevation ?? oz;
    const material = new THREE.LineBasicMaterial({ color: b.color || "#e2a63c", transparent: true }); // #2776 — opacity 1: in the pass after flat rasters
    // TASKS.csv #1466 / #1622 — a contour layer: the in-between levels drawn fainter than the index contours (lib/contourLabels.js),
    // which carry the labels. A layer of a few chosen levels (a geochemistry grid's) has every level as an index contour.
    const isContours = (b.contourLevels || []).length > 0;
    const index = isContours ? indexLevels(b) : null;
    const faint = isContours ? new THREE.LineBasicMaterial({ color: b.color || "#e2a63c", transparent: true, opacity: 0.45 }) : null;
    const elevAt = (p) => (drapeOnTerrain ? sampleTerrainElevation(terrain, p.x, p.y) + (b.lift || 0) : (b.useVertexZ && Number.isFinite(p.z) ? p.z : elevation));
    (b.polylines || []).forEach((pts, pi) => {
      if (pts.length < 2) return;
      const positions = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => {
        // TASKS.csv #408 — a 3D string (DXF with elevations) is drawn at its own vertex Z.
        // TASKS.csv #845 — b.lift (m): a draped line in a valley bottom (a stream) sits a little above the terrain mesh,
        // whose adaptive triangles (#796) can otherwise cover it between grid nodes
        const el = elevAt(p);
        positions[i * 3] = p.x - ox;
        positions[i * 3 + 1] = el - oz;
        positions[i * 3 + 2] = -(p.y - oy);
      });
      const geometry = new THREE.BufferGeometry();
      // TASKS.csv #408 — open strings stay open; only polylines flagged closed (or boundaries without
      // flags, i.e. every pre-#408 import) are drawn as loops.
      const isClosed = Array.isArray(b.closedFlags) ? !!b.closedFlags[pi] : true;
      // TASKS.csv #2673 — a loop is drawn as a Line that repeats its first vertex: three.js r160's raycast never tests a LineLoop's closing
      // segment, so hovering a square's fourth side named nothing. It looks the same.
      const drawn = isClosed && pts.length > 2 ? (() => { const q = new Float32Array(positions.length + 3); q.set(positions); q.set(positions.subarray(0, 3), positions.length); return q; })() : positions;
      geometry.setAttribute("position", new THREE.BufferAttribute(drawn, 3));
      const m = isContours && !index.has(Number(b.contourLevels[pi])) ? faint : material;
      const line = new THREE.Line(geometry, m);
      line.renderOrder = DRAW_ORDER.lines; // #2776
      // TASKS.csv #2673 (#1767) — the hover tip: the boundary's name and the part's own name (a claim block, a prospect outline)
      const part = b.partNames?.[pi];
      line.userData = { boundaryTip: part && part !== b.name ? `${b.name} — ${part}` : b.name };
      g.add(line);
    });
    // TASKS.csv #2673 — the parts' names as labels at each part's centre, when asked for on the boundary's row (partLabels)
    if (b.partLabels && b.partNames?.some(Boolean) && !isContours) {
      const labels = new THREE.Group();
      labels.userData = { contourLabels: true }; // sprites: disposed and left out of the pick targets as contour labels are
      (b.polylines || []).forEach((pts, pi) => {
        const name = b.partNames[pi];
        if (!name || !pts?.length) return;
        let sx = 0, sy = 0; for (const p of pts) { sx += p.x; sy += p.y; }
        const c = { x: sx / pts.length, y: sy / pts.length, z: pts[0].z };
        const sp = makeTextSprite(String(name), { color: "#1a2028", bg: "rgba(255,255,255,0.8)" });
        sp.center.set(0.5, 0.5);
        sp.position.set(c.x - ox, elevAt(c) - oz + 1, -(c.y - oy));
        sp.userData = { tip: String(name) };
        labels.add(sp);
      });
      if (labels.children.length) g.add(labels);
    }
    if (isContours && b.contourLabels !== false) {
      const labels = new THREE.Group();
      labels.userData = { contourLabels: true };
      for (const s of contourLabelSpots(b)) {
        const sp = makeTextSprite(s.text, { color: "#1a2028", bg: "rgba(255,255,255,0.8)" });
        sp.center.set(0.5, 0.5); // on the line, not above it
        sp.position.set(s.x - ox, elevAt(s) - oz + 1, -(s.y - oy));
        sp.userData = { tip: s.text };
        labels.add(sp);
      }
      g.add(labels);
    }
    g.visible = b.visible !== false;
    group.add(g);
    cache[b.id] = g;
  });
}

// ---------- rebuild draped map layers (TASKS.csv #316) ----------
// Each GIS map layer is rasterized into a canvas (mapLayers.js explains why a texture, not triangulated
// polygons) and laid on a terrain-conforming grid built the same way raster drapes are (#81), lifted a
// little higher than a raster (0.3 m vs 0.15 m) so a geology map sits over a hillshade or mag grid
// rather than z-fighting with it. Three levels of rebuild, cheapest first: opacity/visibility are
// material/mesh flags; a style change (colours, hidden units, outlines, colour-by field) re-rasterizes
// into the existing texture's canvas; only a drape change (terrain replaced, flat<->terrain, origin
// shift, flat elevation) rebuilds geometry.
// TASKS.csv #1601 (review #1497, Lawyers) — a point or line layer whose vertices carry their own elevation, drawn at it (drapeMode "file"):
// points as screen-sized dots, lines as segments, in the layer's category colours (the same rule as the 2D drawing); a vertex without
// one sits at the layer's Elev. One draw call per layer.
export function mapLayerAtOwnZ(l, origin) {
  const { x: ox, y: oy, z: oz } = origin;
  const catByValue = new Map((l.categories || []).map((c) => [c.value, c]));
  const fallback = { color: l.color || "#e2a63c", visible: true };
  const pos = [], col = [], c3 = new THREE.Color();
  const put = ([x, y, z], color) => { pos.push(x - ox, (Number.isFinite(z) ? z : l.elevation || 0) - oz, -(y - oy)); c3.set(color); col.push(c3.r, c3.g, c3.b); };
  for (const f of l.features || []) {
    const cat = l.styleField ? (catByValue.get(layerCategoryValue(l, f)) || fallback) : fallback; // #1600
    if (cat.visible === false) continue;
    for (const part of f.parts || []) {
      if (l.geomType === "point") part.forEach((v) => put(v, cat.color));
      else {
        for (let i = 1; i < part.length; i++) { put(part[i - 1], cat.color); put(part[i], cat.color); }
        const a = part[0], b = part[part.length - 1]; // a polygon ring drawn as its outline, closed
        if (l.geomType === "polygon" && part.length > 2 && (a[0] !== b[0] || a[1] !== b[1])) { put(b, cat.color); put(a, cat.color); }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.computeBoundingSphere();
  if (l.geomType === "point") return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: Math.max(0.5, l.opacity ?? 0.6) }));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: Math.max(0.5, l.opacity ?? 0.6) }));
}
// TASKS.csv #2768 (#2630 (3)) — with no terrain an interpretation layer lay flat at one RL (the median collar) while collars ran 160-330 m,
// so a line floated up to 96 m off the ground: it is now draped on the surface through the collar elevations (pitShell collarGround, as a
// raster's 'collars' drape, #2447), unless the layer is set flat (drapeMode "flat", the pane's 'Flat at one RL instead').
// TASKS.csv #3368 (#3195, Galore Creek) — every map layer drawn on the ground takes that surface with no terrain, not only the interpretation
// lines: a unit polygon lay flat at the median collar (867 m) while a fault traced on its edge followed the collars 168 m below it. Not a layer
// at its own z ("file") or set flat, and not on a project drilled from underground (flat at its Elev., the highest collar: planElevation).
export const mapLayerOnCollars = (l, terrain, collars) => !!l && !terrain && l.drapeMode !== "flat" && l.drapeMode !== "file" && (collars?.length || 0) >= 3
  && (!!l.interpretation || !collarsLookUnderground(collars).underground);
export const interpretationOnCollars = (l, terrain, collars) => !!l?.interpretation && mapLayerOnCollars(l, terrain, collars);
const isLevelLine = (f) => typeof f?.attributes?.level_rl === "number" && Number.isFinite(f.attributes.level_rl); // TASKS.csv #3972 (lib/interpretation.js lineLevel)
export function syncMapLayers(group, cache, mapLayers, { origin, terrain, renderer, collars = null }) {
  const disposeMesh = (mesh) => { group.remove(mesh); mesh.geometry?.dispose?.(); mesh.material?.map?.dispose?.(); mesh.material?.dispose?.(); };
  const wanted = new Set(mapLayers.flatMap((l) => [l.id, `${l.id}~level`])); // ~level: #3972
  Object.keys(cache).forEach((id) => { if (!wanted.has(id)) { disposeMesh(cache[id]); delete cache[id]; } });
  const { x: ox, y: oy, z: oz } = origin;
  const maxTex = Math.min(4096, renderer?.capabilities?.maxTextureSize || 4096);
  mapLayers.forEach((l0, li) => {
    if (!l0.bbox || !l0.features?.length) { for (const k of [l0.id, `${l0.id}~level`]) if (cache[k]) { disposeMesh(cache[k]); delete cache[k]; } return; } // #5853: its last line or polygon was removed, and stayed drawn
    // TASKS.csv #3972 — an interpretation layer's lines drawn on a level (attributes.level_rl, z on each vertex): at that depth as segments, as a
    // layer at its own z is (#1601); the other lines of the layer are draped as before
    let l = l0;
    if (l0.interpretation && l0.drapeMode !== "file") {
      const lvl = l0.features.filter(isLevelLine), lk = `${l0.id}~level`;
      if (lvl.length) {
        const key = `level|${ox},${oy},${oz}|${mapStyleSignature(l0)}|${JSON.stringify(lvl.map((f) => f.parts))}`;
        let obj = cache[lk];
        if (obj && obj.userData.geoKey !== key) { disposeMesh(obj); obj = null; delete cache[lk]; }
        if (!obj) { obj = mapLayerAtOwnZ({ ...l0, features: lvl }, origin); obj.userData = { geoKey: key, styleKey: key }; obj.renderOrder = 2 + li; group.add(obj); cache[lk] = obj; }
        obj.material.opacity = Math.max(0.5, l0.opacity ?? 0.6);
        obj.visible = l0.visible !== false;
      } else if (cache[lk]) { disposeMesh(cache[lk]); delete cache[lk]; }
      if (lvl.length === l0.features.length) { if (cache[l0.id]) { disposeMesh(cache[l0.id]); delete cache[l0.id]; } return; }
      if (lvl.length) l = { ...l0, features: l0.features.filter((f) => !isLevelLine(f)) };
    }
    if (l.drapeMode === "file" && l.hasZ) { // #1601 (a polygon: its outlines)
      const key = `file|${ox},${oy},${oz}|${mapStyleSignature(l)}|${l.elevation || 0}`;
      let obj = cache[l.id];
      if (obj && obj.userData.geoKey !== key) { disposeMesh(obj); obj = null; delete cache[l.id]; }
      if (!obj) { obj = mapLayerAtOwnZ(l, origin); obj.userData = { geoKey: key, styleKey: key }; obj.renderOrder = 2 + li; group.add(obj); cache[l.id] = obj; }
      // TASKS.csv #3035 — the subcrop points over the collar markers they sit under (and the traces): after them, with no depth test
      if (l.subcropFromCollars && l.geomType === "point") { obj.renderOrder = DRAW_ORDER.mapPoints + li; obj.material.depthTest = false; }
      obj.material.opacity = Math.max(0.5, l.opacity ?? 0.6);
      obj.visible = l.visible !== false;
      return;
    }
    // Later layers sit 0.2 m above earlier ones so two overlapping maps never z-fight with each other.
    const lift = 0.3 + li * 0.2;
    const bbox = mapDrapeBox(l); // a little wider than the layer, so outlines on its edge aren't clipped in half; #5868
    const w = bbox[2] - bbox[0], h = bbox[3] - bbox[1];
    const cx = (bbox[0] + bbox[2]) / 2, cy = (bbox[1] + bbox[3]) / 2;
    const drapeOnTerrain = l.drapeMode === "terrain" && !!terrain;
    const onCollars = mapLayerOnCollars(l, terrain, collars); // #2768; every map layer: #3368
    const geoKey = `${drapeOnTerrain ? `terrain:${terrain.id}` : onCollars ? `collars:${collarsKey(collars)}` : `flat:${l.elevation || 0}`}|${ox},${oy},${oz}|${lift}|${bbox.join(",")}`;
    const styleKey = mapStyleSignature(l);
    let mesh = cache[l.id];
    if (mesh && mesh.userData.geoKey !== geoKey) { disposeMesh(mesh); mesh = null; delete cache[l.id]; }
    if (!mesh) {
      const { width, height } = mapTextureSize(bbox, { targetMetresPerPixel: 1, maxSize: maxTex });
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
      const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: l.opacity ?? 0.6, side: THREE.FrontSide /* #3896 — the top face only: from below the ground is not drawn */, depthWrite: false,
        polygonOffset: drapeOnTerrain, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // #3380 — on the ground, ahead of it in the depth test
      let geometry;
      if (drapeOnTerrain) {
        // TASKS.csv #3380 — the drape on the terrain's own nodes and triangles (lib/viewer/terrainDrape.js): an even plane read bilinearly
        // parted from the drawn triangles inside twisted cells and the ground showed through the polygons. Lifted clear of what it cannot
        // match exactly (the box's edge cells, nodes skipped on a very large box). #3449: on a decimated terrain mesh, that mesh's own triangles.
        geometry = terrainDrapeGeometry(terrain, bbox, { cx, cy, oz, base: lift });
      } else if (onCollars) { // #2768 — on the surface through the collar elevations
        const ground = collarGround(collars);
        geometry = new THREE.PlaneGeometry(w, h, COLLAR_DRAPE_SEG, COLLAR_DRAPE_SEG);
        const pos = geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { const g = ground ? ground(cx + pos.getX(i), cy + pos.getY(i)) : NaN; pos.setZ(i, (Number.isFinite(g) ? g : l.elevation || 0) - oz + lift); }
        pos.needsUpdate = true;
      } else {
        geometry = new THREE.PlaneGeometry(w, h);
      }
      mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2; // plane local +Y (image top = north) becomes scene -z, the app's north
      mesh.position.set(cx - ox, drapeOnTerrain || onCollars ? 0 : (l.elevation || 0) - oz + lift - 0.3, -(cy - oy));
      mesh.renderOrder = 2 + li;
      mesh.userData = { geoKey, styleKey: null, canvas, ...(drapeOnTerrain ? { drapeBox: bbox } : {}) }; // drapeBox: TASKS.csv #3252 phase 3 (the terrain tiles draw it on their own surface)
      group.add(mesh);
      cache[l.id] = mesh;
    }
    if (mesh.userData.styleKey !== styleKey) {
      const { canvas } = mesh.userData;
      drawMapLayer(canvas.getContext("2d"), l, bbox, canvas.width, canvas.height);
      const mips = mapMipCanvases(l, bbox, canvas, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h })); // #5868 — a line seen from far away
      if (mips) mesh.material.map.mipmaps = mips;
      mesh.material.map.needsUpdate = true;
      mesh.userData.styleKey = styleKey;
    }
    mesh.material.opacity = l.opacity ?? 0.6;
    mesh.visible = l.visible !== false;
  });
}

// ---------- georeferenced section images (TASKS.csv #630) ----------
// One textured quad per image through its four world corners (sectionGeoref.js: an affine maps the image to a
// parallelogram, so plain UVs on two triangles reproduce it exactly). Double-sided, so it reads from either side
// of the section. Rebuilt only when the corners (a curtain's columns), the image (#4778: its content, not its length) or
// the scene origin change; opacity / visibility are applied in place.
export function syncSectionImages(group, cache, sectionImages, { origin, renderer, onTextureLoad }) {
  const { x: ox, y: oy, z: oz } = origin;
  const meshes = cache;
  const dispose = (m) => { group.remove(m); m.geometry?.dispose?.(); m.material?.map?.dispose?.(); m.material?.dispose?.(); };
  const wanted = new Set((sectionImages || []).map((im) => im.id));
  Object.keys(meshes).forEach((id) => { if (!wanted.has(id)) { dispose(meshes[id]); delete meshes[id]; } });
  (sectionImages || []).forEach((im) => {
    // TASKS.csv #616 — or a curtain hung along a track: strip.top / strip.bottom, one [x, y, z] per column. The GPR tool that made
    // them is gone (#1150); kept so a project saved with one still opens and shows it
    const strip = im.strip?.top?.length >= 2 && im.strip.bottom?.length === im.strip.top.length ? im.strip : null;
    if ((!strip && (!im.corners || im.corners.length !== 4)) || !im.dataUrl) return;
    const geoKey = `${ox},${oy},${oz}|${strip ? [...strip.top, ...strip.bottom].flat().join(",") : im.corners.flat().join(",")}|${strip?.u?.join(",") ?? ""}`;
    let mesh = meshes[im.id];
    if (mesh && (mesh.userData.geoKey !== geoKey || mesh.userData.src !== im.dataUrl)) { dispose(mesh); mesh = null; delete meshes[im.id]; }
    if (!mesh) {
      const geometry = new THREE.BufferGeometry();
      if (strip) {
        // columns placed by distance along the track, so the image is not stretched where the fixes bunch up
        const n = strip.top.length, s = [0];
        for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(strip.top[i][0] - strip.top[i - 1][0], strip.top[i][1] - strip.top[i - 1][1]));
        const L = s[n - 1] || 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
        for (let i = 0; i < n; i++) {
          const [tx, ty, tz] = strip.top[i], [bx, by, bz] = strip.bottom[i], u = im.strip.u ? im.strip.u[i] : s[i] / L;
          pos.set([tx - ox, tz - oz, -(ty - oy), bx - ox, bz - oz, -(by - oy)], i * 6);
          uv.set([u, 1, u, 0], i * 4);
          if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
        }
        geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        geometry.setIndex(idx);
      } else {
        const pos = new Float32Array(im.corners.flatMap(([x, y, z]) => [x - ox, z - oz, -(y - oy)]));
        geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); // TL, TR, BR, BL
        geometry.setIndex([0, 3, 1, 1, 3, 2]);
      }
      geometry.computeBoundingSphere();
      const texture = new THREE.TextureLoader().load(im.dataUrl, () => { onTextureLoad?.(); });
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
      // TASKS.csv #3929 — alphaTest drops a picture's fully transparent pixels (the margins a fit at each point adds) even at full opacity, where the
      // material is drawn opaque below and would paint them black; it is under 1/255, so a faded picture (the opacity slider) still draws
      const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, opacity: im.opacity ?? 1, alphaTest: 0.003 });
      mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { geoKey, src: im.dataUrl };
      group.add(mesh);
      meshes[im.id] = mesh;
    }
    mesh.material.opacity = im.opacity ?? 1;
    mesh.material.transparent = (im.opacity ?? 1) < 1;
    mesh.material.depthWrite = (im.opacity ?? 1) >= 1;
    mesh.material.needsUpdate = true;
    mesh.visible = im.visible !== false;
  });
}

// ---------- rebuild surface structure symbols (TASKS.csv #317) ----------
// One InstancedMesh of thin discs per imported file (a disc lying in the measured plane, i.e. its axis
// along the pole) plus one LineSegments of down-dip ticks from each disc's centre — two draw calls per
// file however many measurements it holds, same "don't do it one mesh per item" rule as #312. The tick
// is what makes a moderately dipping disc readable from above, where its tilt alone is hard to judge.
// TASKS.csv #2753 (side 2's steps) — an outcrop measurement's drawn elevation. On the terrain: the ground (snapToTerrain, or a row with no z).
// Off the terrain or over a no-data gap, a row with no z lies flat at flatZ, the elevation the surface samples are drawn flat at
// (lib/viewer/surfacePlacement.js surfaceFlatElevation), as the Surface Geology import notice says (#2485); it used to take the terrain's
// clamped edge or filled level. A row with its own z keeps it off the terrain. No flatZ: the scene origin, as before.
export function outcropZ(r, set, terrain, flatZ, oz) {
  const g = terrain ? terrainGroundAt(terrain, r.x, r.y) : NaN;
  if (r.z == null) {
    if (Number.isFinite(g)) return g;
    const c = !terrain ? outcropNoTerrainGround()?.(r.x, r.y) : NaN; // #3368 — no terrain: the surface through the collars, as the map layers
    return Number.isFinite(c) ? c : Number.isFinite(flatZ) ? flatZ : oz;
  }
  return Number.isFinite(g) && set.snapToTerrain !== false ? g : r.z;
}
// TASKS.csv #3066 (Matt, 2026-11-12) — "Discs should be reserved for drillhole structures": an outcrop measurement is drawn as its USGS (FGDC)
// map symbol lying on the ground (lib/structureSymbols.js; its family chosen per type, its variant by the reading's own dip), one
// LineSegments and one Mesh of filled parts per set, coloured by the structure class. The set's size is the symbol's strike line (the
// standard's 5.0 mm), so every part scales with it. An InstancedMesh of flat discs is kept for picking only (colour and depth writes
// off): Identify still reads hit.instanceId as the row (lib/viewer/identify.js).
// TASKS.csv #3844 (Scottie review: a symbol is `size` m, a few pixels zoomed out) — a readable floor on screen applied by the shader, as the survey
// points' (#3401): each vertex carries its symbol's anchor (aCentre); the symbol scales about it by max(1, uK), uK = floor metres / size,
// one uniform per set, set from the zoom (setStructureFloor). No per-symbol work per frame.
function floorMaterial(material, u) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uK = u;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aCentre;\nuniform float uK;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = aCentre + (transformed - aCentre) * max(1.0, uK);");
  };
  material.customProgramCacheKey = () => "structFloor";
}
// the zoom's floor for every set: minPx across its strike line at `mpp` metres a pixel. Cheap: one value per set, skipped when unchanged.
export function setStructureFloor(group, mpp, minPx = STRUCTURE_MIN_PX) {
  if (!group || !(mpp > 0)) return;
  for (const g of group.children) { const f = g.userData.floor; if (f) { const k = (minPx * mpp) / f.size; if (k !== f.u.value) f.u.value = k; } }
}
export function syncSurfaceStructures(group, cache, surfaceStructures, { origin, terrain, flatZ = null, symbolByType = null /* #3094 */, mpp = NaN }) {
  Object.values(cache).forEach((g) => { group.remove(g); g.children.forEach((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); c.dispose?.(); }); }); // #433 — InstancedMesh buffers
  for (const id of Object.keys(cache)) delete cache[id]; // the caller owns the object: emptied, not replaced
  const { x: ox, y: oy, z: oz } = origin;
  const choices = projectSymbolChoices(surfaceStructures, symbolByType); // #3066 — the per-type choice; the project's: #3094
  surfaceStructures.forEach((set) => {
    const rows = set.rows || [];
    if (!rows.length) return;
    const size = set.size ?? 25, perMm = size / 5; // the 5.0 mm strike line is `size` metres
    // TASKS.csv #3091 (Matt: "the option to adjust the thickness of lines of symbols") — the strokes are also drawn as ribbons on the ground,
    // the standard's weight x the set's Line thickness wide; the 1 px lines stay under them, so a symbol far off never thins to nothing
    const lineScale = lineScaleOf(set);
    const g = new THREE.Group();
    const pick = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), rows.length);
    pick.userData.pickProxy = true; // TASKS.csv #4774 — never drawn, there to be clicked: Identify keeps it (drawnObject.js)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(size, size, size), col = new THREE.Color();
    const lines = [], lineCol = [], tris = [], triCol = [], lineCtr = [], triCtr = [];
    const floorU = { value: Math.max(0, (STRUCTURE_MIN_PX * mpp) / size) || 0 };
    rows.forEach((r, i) => {
      const z = outcropZ(r, set, terrain, flatZ, oz), y = z - oz + 0.3 + size * 0.004; // just above the ground
      p.set(r.x - ox, y, -(r.y - oy));
      m.compose(p, q, sc);
      pick.setMatrixAt(i, m);
      col.set(STRUCTURE_CLASS_COLORS[r.cls] || STRUCTURE_CLASS_COLORS.other);
      const { symbol } = symbolForReading(r, choices), frame = symbolFrame(Number.isFinite(r.dipDir) ? r.dipDir : 0), geo = symbolGeometry(symbol);
      const at = (u, v) => { const [e, n] = frame(u, v); return [r.x - ox + e * perMm, y, -(r.y - oy + n * perMm)]; };
      const ctr = [r.x - ox, y, -(r.y - oy)]; // #3844
      for (const [u1, v1, u2, v2] of geo.segments) { lines.push(...at(u1, v1), ...at(u2, v2)); lineCol.push(col.r, col.g, col.b, col.r, col.g, col.b); lineCtr.push(...ctr, ...ctr); }
      for (const [u1, v1, u2, v2, u3, v3] of [...geo.triangles, ...strokeTriangles(geo, lineScale)]) { tris.push(...at(u1, v1), ...at(u2, v2), ...at(u3, v3)); triCtr.push(...ctr, ...ctr, ...ctr); for (let k = 0; k < 3; k++) triCol.push(col.r, col.g, col.b); } // the ribbons: #3091
    });
    pick.instanceMatrix.needsUpdate = true;
    pick.computeBoundingSphere();
    g.add(pick);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lines), 3));
    lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(lineCol), 3));
    lg.setAttribute("aCentre", new THREE.BufferAttribute(new Float32Array(lineCtr), 3));
    const lm = new THREE.LineBasicMaterial({ vertexColors: true }); floorMaterial(lm, floorU);
    g.add(new THREE.LineSegments(lg, lm));
    if (tris.length) {
      const tg = new THREE.BufferGeometry();
      tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris), 3));
      tg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(triCol), 3));
      tg.setAttribute("aCentre", new THREE.BufferAttribute(new Float32Array(triCtr), 3));
      const tm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); floorMaterial(tm, floorU);
      g.add(new THREE.Mesh(tg, tm));
    }
    g.userData.floor = { u: floorU, size }; // #3844
    g.visible = set.visible !== false;
    group.add(g);
    cache[set.id] = g;
  });
}

// TASKS.csv #1443 — the dip label beside each disc of the sets that ask for one (set.labels === "dip"): the same anchor and
// terrain snapping as the disc, so the number sits where the symbol is
export function outcropLabelItems(surfaceStructures, { origin, terrain, flatZ = null, symbolByType = null /* #3094 */ }) {
  const { x: ox, y: oy, z: oz } = origin;
  const items = [];
  for (const set of surfaceStructures || []) {
    if (set.labels !== "dip" || set.visible === false) continue;
    const size = set.size ?? 25;
    const choices = projectSymbolChoices(surfaceStructures, symbolByType); // #3066; #3094
    for (const r of set.rows || []) {
      if (!Number.isFinite(r.dip) || !Number.isFinite(r.x) || !Number.isFinite(r.y)) continue;
      const { symbol } = symbolForReading(r, choices);
      if (!symbol.label) continue; // #3066 — FGDC vertical and horizontal symbols carry no number
      const z = outcropZ(r, set, terrain, flatZ, oz); // #2753 — the symbol's own elevation
      const [le, ln] = symbolFrame(Number.isFinite(r.dipDir) ? r.dipDir : 0)(...symbol.label), perMm = size / 5;
      items.push({ x: r.x - ox + le * perMm, y: z - oz + 0.3 + size * 0.1, z: -(r.y - oy + ln * perMm), text: String(Math.round(r.dip)), tip: `${set.name || ""}\n${r.cls || "other"}: ${r.horizontal ? tr("horizontal") : `${Math.round(r.dip)}° → ${Math.round(r.dipDir)}°`}` }); // horizontal: #2958
    }
  }
  return items;
}

// ---------- rebuild OMF objects (TASKS.csv — Open Mining Format import) ----------
// Own effect/group, same reasoning as the boundary/raster effects above. Unlike boundaries (always a
// handful of vertices), an OMF point set/surface can be genuinely large (a real lithology wireframe
// or an assay-derived point set can run into the thousands to tens of thousands of vertices), so
// this deliberately uses ONE draw call per object (THREE.Points for point sets, THREE.LineSegments
// for line sets, a single indexed THREE.Mesh for triangulated surfaces) rather than one mesh per
// vertex/point the way e.g. the per-hole assay spheres do — same "don't do it the expensive way"
// lesson from this session's render-loop/geometry-grouping performance work, applied proactively
// here since OMF imports are exactly the kind of large external dataset that would suffer most from
// a one-mesh-per-point approach.
export function syncOmfObjects(group, cache, omfObjects, { origin }) {
  const disposeObj = (obj) => {
    group.remove(obj);
    obj.geometry?.dispose?.();
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    mats.forEach((m) => m.dispose?.());
  };
  const wantedIds = new Set(omfObjects.map((o) => o.id));
  Object.keys(cache).forEach((id) => {
    if (!wantedIds.has(id)) { disposeObj(cache[id]); delete cache[id]; }
  });
  const { x: ox, y: oy, z: oz } = origin;
  omfObjects.forEach((o) => {
    if (cache[o.id]) { disposeObj(cache[o.id]); delete cache[o.id]; }
    const [gox, goy, goz] = o.origin || [0, 0, 0];
    const n = (o.vertices || []).length / 3;
    if (!n) return;
    // Same world->scene convention as everywhere else in this file: scene x = world x - ox,
    // scene y = world z - oz (elevation is "up" in the 3D view), scene z = -(world y - oy).
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const wx = gox + o.vertices[i * 3], wy = goy + o.vertices[i * 3 + 1], wz = goz + o.vertices[i * 3 + 2];
      positions[i * 3] = wx - ox;
      positions[i * 3 + 1] = wz - oz;
      positions[i * 3 + 2] = -(wy - oy);
    }
    const color = o.color || "#5a9bd4";
    let obj;
    if (o.kind === "points") {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      obj = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: 3.5, sizeAttenuation: true }));
    } else if (o.kind === "lines") {
      const segs = o.segments || [];
      const segPositions = new Float32Array(segs.length * 3);
      for (let i = 0; i < segs.length; i++) {
        const vi = segs[i];
        segPositions[i * 3] = positions[vi * 3]; segPositions[i * 3 + 1] = positions[vi * 3 + 1]; segPositions[i * 3 + 2] = positions[vi * 3 + 2];
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(segPositions, 3));
      obj = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }));
    } else if (o.kind === "surface") {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(o.triangles || []);
      geometry.computeVertexNormals();
      obj = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    } else {
      return;
    }
    // TASKS.csv #3895 — the opacity set in StrixViewer's list (surfaces); 1 = opaque, as before
    if (Number.isFinite(o.opacity) && o.opacity < 1) { obj.material.transparent = true; obj.material.opacity = o.opacity; obj.material.depthWrite = false; }
    obj.visible = o.visible !== false;
    group.add(obj);
    cache[o.id] = obj;
  });
}

// ---------- rebuild terrain surface (TASKS.csv #77) ----------
// Own effect, own group, same reasoning as the raster-drape effect above: driven by the store's
// persisted (single) `terrain` object, not by layer-visibility churn, and needs to re-run when the
// scene origin shifts so it stays aligned with everything else.
// Removes and disposes `previous` (the mesh it returned last time, or null) and returns the new terrain mesh, or null
// with no terrain. #796: grids above ADAPTIVE_TERRAIN_NODES are drawn as an adaptive mesh, cached per terrain object
// so a re-centred scene does not rebuild it.
const ADAPTIVE_TERRAIN_NODES = 90000;
const adaptiveTerrainCache = new WeakMap();
// TASKS.csv #3449 — the adaptive mesh a terrain is drawn with (null: drawn as its full grid), built once per terrain object; the drapes
// read the same one, so they are built on the very triangles drawn (it was read only if syncTerrain had run first).
// TASKS.csv #3588 (8) — the triangle budget by grid size (shared by the synchronous build and the worker's)
const adaptiveBudget = (gridW, gridH) => (gridW * gridH > 1100 * 1100 ? 480000 : 160000);
// TASKS.csv #3588 (8) — the same mesh built in a worker while the user is elsewhere (Maps, where the terrain is made): the 3D View's first entry after a
// terrain then finds it in the cache. A later synchronous build (adaptiveMeshOf) does not wait for it and the first result kept wins; a newer terrain
// stops the older request. No Worker (Node, a test): nothing happens and the synchronous path is as it was.
let prewarmWorker = null, prewarmSeq = 0;
export function prewarmAdaptiveMesh(terrain) {
  if (!terrain || typeof Worker === "undefined") return;
  const { gridW, gridH, elevations } = terrain;
  if (!(gridW * gridH > ADAPTIVE_TERRAIN_NODES) || adaptiveTerrainCache.has(terrain)) return;
  try {
    prewarmWorker?.terminate();
    const w = prewarmWorker = new Worker(new URL("../terrainMesh.worker.js", import.meta.url), { type: "module" }), id = ++prewarmSeq;
    w.onmessage = (e) => {
      if (e.data.id !== id) return;
      if (e.data.am && !adaptiveTerrainCache.has(terrain)) adaptiveTerrainCache.set(terrain, e.data.am);
      w.terminate(); if (prewarmWorker === w) prewarmWorker = null;
    };
    w.onerror = () => { w.terminate(); if (prewarmWorker === w) prewarmWorker = null; };
    w.postMessage({ id, gridW, gridH, elevations, noDataMask: terrain.noDataMask, maxTriangles: adaptiveBudget(gridW, gridH) });
  } catch { prewarmWorker = null; }
}
function adaptiveMeshOf(terrain) {
  const { gridW, gridH, elevations } = terrain;
  if (gridW * gridH <= ADAPTIVE_TERRAIN_NODES) return null;
  let am = adaptiveTerrainCache.get(terrain);
  if (!am) {
    const mask = decodeNoDataMask(terrain.noDataMask);
    am = buildAdaptiveTerrain(gridW, gridH, elevations, mask ? (k) => isNoData(mask, k) : null, { maxTriangles: adaptiveBudget(gridW, gridH) } /* TASKS.csv #3251 — a Full (2,049-node) grid: three times the triangles, or it draws no finer than Very high */);
    adaptiveTerrainCache.set(terrain, am);
  }
  return am;
}
// TASKS.csv #3380 / #3394 / #3449 — a raster's or a map layer's drape on the terrain, in the plane's local frame (x east of cx, y north of cy,
// z up; the caller turns it -90 degrees about x), `base` metres above the ground; UVs u east, v north over the box. On a decimated terrain
// mesh it is that mesh's triangles inside the box (adaptiveDrape: exact, no lift); on a full grid the grid drape, each vertex lifted by its
// own rise (terrainDrapeGrid). Matt's #3449: a hillshade and imagery floated ~380-500 m over a Copernicus terrain, lifted by one number.
// TASKS.csv #3252 phase 2 — exported for the 3D detail tiles (lib/viewer/lodDrape.js), which drape each tile on this same path: uvBox is the box
// the picture covers (a tile's, of which `bbox` may be the part inside the raster), and `near` takes only the adaptive mesh's triangles near
// the box (trianglesNear: the same triangles adaptiveDrape would keep, without walking the whole mesh).
export function terrainDrapeGeometry(terrain, bbox, { cx, cy, oz, base, uvBox = null, near = false }) {
  const [x0, y0, x1, y1] = uvBox || bbox, w = Math.max(0.001, x1 - x0), h = Math.max(0.001, y1 - y0);
  const am = adaptiveMeshOf(terrain); // #3449
  let n, X, Y, Z, L = null, index;
  if (am) { const d = adaptiveDrape(terrain, near ? trianglesNear(terrain, am, bbox) : am, bbox); n = d.x.length; X = (q) => d.x[q]; Y = (q) => d.y[q]; Z = d.z; index = d.indices; }
  else { const dg = terrainDrapeGrid(terrain, bbox), W = dg.xs.length; n = W * dg.ys.length; X = (q) => dg.xs[q % W]; Y = (q) => dg.ys[(q - (q % W)) / W]; Z = dg.z; L = dg.lift; index = dg.indices; }
  const positions = new Float32Array(n * 3), uvs = new Float32Array(n * 2);
  for (let q = 0; q < n; q++) {
    const x = X(q), y = Y(q);
    positions[q * 3] = x - cx; positions[q * 3 + 1] = y - cy; positions[q * 3 + 2] = Z[q] - oz + base + (L ? L[q] : 0);
    uvs[q * 2] = (x - x0) / w; uvs[q * 2 + 1] = (y - y0) / h;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  geometry.userData.drapeLift = base;
  geometry.userData.drapeOn = am ? "adaptive mesh" : "grid";
  return geometry;
}
export function syncTerrain(group, previous, terrain, { origin }) {
  if (previous) {
    group.remove(previous);
    previous.geometry.dispose();
    previous.material.dispose();
  }
  if (!terrain) return null;
  const { x: ox, y: oy, z: oz } = origin;
  const [xmin, ymin, xmax, ymax] = terrain.bbox;
  const { gridW, gridH, elevations } = terrain;
  // Built directly as a custom BufferGeometry (not PlaneGeometry+per-vertex Z tweak like the raster
  // drape above) since every vertex here has an independently meaningful world position, not just a
  // displaced flat grid — keeps the row/column -> world -> scene mapping explicit and easy to check
  // against parseDEM's own row-0-is-north convention.
  const mask = decodeNoDataMask(terrain.noDataMask);
  if (gridW * gridH > ADAPTIVE_TERRAIN_NODES) {
    // TASKS.csv #796 — High / Very high detail grids: only the nodes an adaptive mesh needs (lib/terrainMesh.js)
    const am = adaptiveMeshOf(terrain); // #3449 — the one the drapes read
    const nv = am.vertexIds.length;
    const positions = new Float32Array(nv * 3), uvs = new Float32Array(nv * 2);
    for (let n = 0; n < nv; n++) {
      const idx = am.vertexIds[n], i = idx % gridW, j = (idx - i) / gridW;
      positions[n * 3] = xmin + (i / (gridW - 1)) * (xmax - xmin) - ox;
      positions[n * 3 + 1] = elevations[idx] - oz;
      positions[n * 3 + 2] = -(ymax - (j / (gridH - 1)) * (ymax - ymin) - oy);
      uvs[n * 2] = i / (gridW - 1);
      uvs[n * 2 + 1] = 1 - j / (gridH - 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(am.indices, 1));
    geometry.computeVertexNormals();
    geometry.userData.adaptive = { triangles: am.triangles, maxError: am.maxError, nodes: gridW * gridH };
    const material = new THREE.MeshLambertMaterial({ color: terrainColour(terrain), side: THREE.FrontSide /* #3896 — the top face only: from below the ground is not drawn */, transparent: (terrain.opacity ?? 1) < 1, opacity: terrain.opacity ?? 1 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = terrain.visible !== false;
    group.add(mesh);
    return mesh;
  }
  const positions = new Float32Array(gridW * gridH * 3);
  const uvs = new Float32Array(gridW * gridH * 2);
  for (let j = 0; j < gridH; j++) {
    const worldY = ymax - (j / (gridH - 1)) * (ymax - ymin); // row 0 = north/ymax edge
    for (let i = 0; i < gridW; i++) {
      const worldX = xmin + (i / (gridW - 1)) * (xmax - xmin);
      const el = elevations[j * gridW + i];
      const idx = j * gridW + i;
      positions[idx * 3] = worldX - ox;
      positions[idx * 3 + 1] = el - oz;
      positions[idx * 3 + 2] = -(worldY - oy);
      uvs[idx * 2] = i / (gridW - 1);
      uvs[idx * 2 + 1] = 1 - j / (gridH - 1);
    }
  }
  const indices = [];
  // TASKS.csv #421 — leave out every triangle touching a no-data node (filled only for sampling).
  for (let j = 0; j < gridH - 1; j++) {
    for (let i = 0; i < gridW - 1; i++) {
      const a = j * gridW + i, b = a + 1, c = a + gridW, d = c + 1;
      if (mask && (isNoData(mask, a) || isNoData(mask, b) || isNoData(mask, c) || isNoData(mask, d))) continue;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // TASKS.csv #3896 (Matt: "It should not be able to look from below and see above ground") — the terrain and every drape on it are drawn from
  // above only (their triangles face up: test/terrainFromBelow3896.test.mjs); from below the user sees the holes, solids and sections
  const material = new THREE.MeshLambertMaterial({ color: terrainColour(terrain), side: THREE.FrontSide, transparent: (terrain.opacity ?? 1) < 1, opacity: terrain.opacity ?? 1 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = terrain.visible !== false;
  group.add(mesh);
  return mesh;
}
