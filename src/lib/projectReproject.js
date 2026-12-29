// TASKS.csv #485 — move a whole project from one CRS to another (Cartography > Project CRS > "reproject
// everything"). Every persisted object that holds world easting/northing is transformed; nothing that is
// hole-relative (intervals, assays, depths) changes. Heights (z) are never touched: GeoStrix has no
// vertical datum model, and every CRS it knows shares the same ellipsoidal/orthometric-agnostic z.
//
// AZIMUTHS. Every stored azimuth / dip direction in GeoStrix is GRID-north relative (import converts true or
// magnetic to grid, #33x). The physical direction of a drillhole does not change when the map projection
// does, but grid north does (convergence differs between UTM zones, Albers, etc.), so by default each one is
// re-expressed in the new grid: the bearing is rebuilt from two transformed points 10 m apart. For a datum
// change inside the same zone this is ~0; between neighbouring UTM zones it is a few degrees. opts.rotate-
// Azimuths = false keeps the numbers as they are (e.g. the numbers were already relative to true north).
//
// Pure and synchronous except for the raster IMAGES (a PNG per raster needs a canvas): those are handled by
// rasterImagesReproject.js in the browser; this module re-grids a raster's numeric value grid only.
//
// Returns { fields: { <only the fields that changed> }, report: { counts, notes, maxRotationDeg } }. Every
// changed object is a NEW object (the #321 / #374 compaction caches are keyed by object identity).
import { pointTransform, getProj4DefSync, turnGridBearing, bearingTurn, lineBearing } from "./reproject.js"; // lineBearing: #4756
import { reprojectGrid } from "./reprojectMore.js"; // TASKS.csv #3590
import { f32ToB64, b64ToF32 } from "./inversion.js";
import { fillNoData } from "./demFill.js";
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
export { movePlan } from "./planKept.js"; // TASKS.csv #4670 — for the store's two reprojections, loaded with them (not in the startup bundle)
import { b64ToBytes } from "./base64.js"; // TASKS.csv #1114

import { moveDesignsAndPicks } from "./reprojectDesign.js"; // TASKS.csv #4688, #4689
import { moveKept, unitScale } from "./reprojectKept.js"; // TASKS.csv #5311; unitScale: #5333
import { stampLengths } from "./feetGrids.js"; // TASKS.csv #5352
import { markDrawnWrong } from "./drawnWrong.js"; // TASKS.csv #5393
import { computeMeshVolume } from "./volumetrics.js";
import { moveUnits } from "./rockUnits.js"; // TASKS.csv #5516
import { roundVolume } from "./volumeCheck.js";
import { blocksNow, changedSince, shellAsMade } from "./shellVolume.js";
import { figuresOff } from "./metreUnits.js"; import { withoutFigures } from "./withoutFigures.js"; // TASKS.csv #5334
import { arrMin, arrMax } from "./arrayStats.js";
import { roundXY } from "./mapLayers.js";
import { moveReadings } from "./dcip3dReadings.js"; // TASKS.csv #5984
import { sectionTrueSize } from "./blockModelExport.js"; // TASKS.csv #5304
import { ANY_TURN, MARK_DEG, totalTurn, turnMarks } from "./turnedBlocks.js"; // TASKS.csv #5993
const fin = Number.isFinite;
// TASKS.csv #4694 (Codex GS-67) — Number(null) = Number("") = Number("  ") = 0: a missing coordinate or bearing became a real one (a DC/IP
// endpoint ~674 km west, a blank dip direction 4.92°). Blank is NaN here; real zeros and numeric strings still count.
const num = (v) => (v == null || (typeof v === "string" && !v.trim()) ? NaN : Number(v));

// TASKS.csv #1470 — the original NAD83 (GRS80 with a zero shift) and WGS 84: proj4 moves nothing between them (0.1 mm in the review)
const isWgs84 = (d) => /\+datum=WGS84\b/.test(d || "") || (/\+ellps=WGS84\b/.test(d || "") && !/\+towgs84=/.test(d || ""));
const isNad83Null = (d) => /\+ellps=GRS80\b/.test(d || "") && /\+towgs84=0,0,0(,0,0,0,0)?(\s|$)/.test(d || "");
export const nullDatumPair = (a, b) => (isWgs84(a) && isNad83Null(b)) || (isNad83Null(a) && isWgs84(b));

// TASKS.csv #5334 — a surface's stored figures on a move out of a CRS in feet or degrees: its own volume (the stored one is the enclosed volume of its
// mesh, exact or to 2 figures) is worked out again from the moved mesh; tonnes, metal and ratios cannot be, so they go and the surface is named.
const meshVolume = (v, indices) => {
  if (!indices?.length) return null;
  const r = computeMeshVolume({ attributes: { position: { count: v.length / 3, getX: (i) => v[3 * i], getY: (i) => v[3 * i + 1], getZ: (i) => v[3 * i + 2] } }, index: { count: indices.length, getX: (i) => indices[i] } });
  return r.watertight && r.volumeM3 > 0 ? r.volumeM3 : null;
};
function movedFigures(s, moved, dropped) {
  const { volumeM3: shown, surfaceVolumeM3, ...rest } = s.params, volumeM3 = (changedSince(s.params) ? null : surfaceVolumeM3) ?? shown /* a range shell's mesh, #5725 */, kept = withoutFigures(rest);
  let own = null;
  if (volumeM3 > 0) {
    const was = meshVolume(s.vertices, s.indices), is = was && meshVolume(moved, s.indices);
    if (is && Math.abs(volumeM3 - was) <= 1 + was * 1e-3) own = Math.round(is);
    else if (is && Math.abs(volumeM3 - roundVolume(was)) <= 1) own = roundVolume(is);
  }
  if ((volumeM3 != null && own == null) || JSON.stringify(kept) !== JSON.stringify(rest)) dropped.push(s.name || s.id);
  return own == null ? kept : { ...kept, volumeM3: own };
}

// TASKS.csv #5304 — opts.grid: the target is a mine grid, not a CRS (lib/mineGridCopy.js; with opts.transform and toEpsg = fromEpsg). { name, localGrid (the project's new
// one), at ([x, y] where a bearing without a place turns), terrain(t) and values(g): each redrawn on the grid, null when nothing lands there }. Coordinates are
// then kept to a tenth of a millimetre, so that the way back closes, and a block model turned at all is marked (turnedDeg: lib/turnedBlocks.js; from one CRS to another from 0.1 degree, #5993).
export const unbuildable = (fromEpsg, toEpsg) => new Error(tr("Can't reproject from EPSG:{fromEpsg} to EPSG:{toEpsg} — one of them isn't a CRS GeoStrix can build.", { fromEpsg, toEpsg }));
// said: a reason that is the tie's own and reads by itself (the copy's window shows it as it is, with "Check the tie")
export const saidError = (text) => Object.assign(new Error(text), { said: true });
export const offGrid = (name, grid) => saidError(tr("{name} has no place on {grid}.", { name, grid }));
const round4 = (x, y) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4];
export function reprojectProject(live, fromEpsg, toEpsg, opts = {}) {
  const G = opts.grid || null, gridName = G?.name || "", tidy = G ? round4 : roundXY;
  const raw = opts.transform || pointTransform(fromEpsg, toEpsg); // opts.transform: a mine grid's way in (TASKS.csv #2826), through its tie
  if (!raw) throw unbuildable(fromEpsg, toEpsg);
  const fromDef = getProj4DefSync(fromEpsg), toDef = getProj4DefSync(toEpsg);
  const rotate = opts.rotateAzimuths !== false;
  const counts = {}, notes = [];
  if (nullDatumPair(fromDef, toDef)) notes.push(tr("NAD83 and WGS 84 treated as one datum (no shift); they differ by 1–2 m in North America."));
  let maxRot = 0;
  const count = (k, n = 1) => { counts[k] = (counts[k] || 0) + n; };
  // TASKS.csv #5416 — a point with no place in the new CRS (latitude 90 in Web Mercator) came back NaN, was saved as null and counted as moved:
  // the move stops, names what the point was in, and changes nothing. A coordinate that was already missing stays missing.
  let what = "";
  const on = (name) => { what = String(name ?? ""); };
  const T = Object.assign((x, y) => {
    const p = raw(x, y);
    if (fin(x) && fin(y) && !(fin(p?.[0]) && fin(p?.[1]))) throw G ? offGrid(what, gridName) : new Error(tr("Not moved: {name} has no place in EPSG:{toEpsg}.", { name: what, toEpsg }));
    return p;
  }, { geographic: raw.geographic });
  const xy = (x, y) => (fin(x) && fin(y) ? T(x, y) : [x, y]);
  // grid bearing at (x, y) re-expressed in the new grid
  const az = (x, y, a) => {
    if (!rotate || !fin(a) || !fin(x) || !fin(y)) return a;
    const out = turnGridBearing(T, x, y, a);
    maxRot = Math.max(maxRot, Math.abs(bearingTurn(a, out)));
    return out;
  };
  const turn = bearingTurn;
  const f = {};

  // ---- drillholes ----
  const collarAt = new Map();
  if (live.collars?.length) {
    f.collars = live.collars.map((c) => {
      collarAt.set(c.hole_id, c);
      on(c.hole_id);
      const [x, y] = xy(c.x, c.y);
      return { ...c, x, y, ...(fin(c.azimuth) ? { azimuth: az(c.x, c.y, c.azimuth) } : {}) };
    });
    count("collars", f.collars.length);
  }
  const holeAz = (holeId, a) => { const c = collarAt.get(holeId); on(holeId); return c ? az(c.x, c.y, a) : a; };
  if (rotate && live.survey?.length && collarAt.size) {
    f.survey = live.survey.map((s) => (fin(s.azimuth) ? { ...s, azimuth: holeAz(s.hole_id, s.azimuth) } : s));
    count("survey stations", f.survey.length);
  }
  if (live.layers) {
    const L = { ...live.layers };
    let changed = false;
    if (live.layers.geophys_pts?.length) {
      L.geophys_pts = live.layers.geophys_pts.map((r) => { on(r._src || tr("Geophysics points")); const [x, y] = xy(r.x, r.y); return { ...r, x, y }; });
      count("survey points", L.geophys_pts.length); changed = true;
    }
    if (rotate && live.layers.structure?.length && collarAt.size) {
      L.structure = live.layers.structure.map((r) => (fin(r.azimuth) ? { ...r, azimuth: holeAz(r.hole_id, r.azimuth) } : r._dipWas ? { ...r, _dipWas: { ...r._dipWas, azimuth: holeAz(r.hole_id, r._dipWas.azimuth) } } /* #6012 */ : r));
      changed = true;
    }
    if (changed) f.layers = L;
  }
  if (live.plannedHoles?.length) {
    f.plannedHoles = live.plannedHoles.map((h) => {
      on(h.name);
      const [x, y] = xy(h.x, h.y);
      const target = h.target && fin(h.target.x) ? (() => { const [tx, ty] = xy(h.target.x, h.target.y); return { ...h.target, x: tx, y: ty }; })() : h.target;
      return { ...h, x, y, azimuth: az(h.x, h.y, h.azimuth), ...(h.target ? { target } : {}) };
    });
    count("planned holes", f.plannedHoles.length);
  }

  // ---- surface data ----
  if (live.surfaceSamples?.length) {
    f.surfaceSamples = live.surfaceSamples.map((r) => { on(r.sample_id || tr("Surface samples")); const [x, y] = xy(r.x, r.y); return { ...r, x, y }; });
    count("surface samples", f.surfaceSamples.length);
  }
  if (live.surfaceStructures?.length) {
    f.surfaceStructures = live.surfaceStructures.map((set) => ({
      ...set,
      rows: (set.rows || []).map((r) => {
        on(set.name);
        const [x, y] = xy(r.x, r.y);
        const dipDir = az(r.x, r.y, r.dipDir);
        // strike turns by exactly the same angle as the dip direction (whatever strike convention the file used)
        const strike = fin(r.strike) && fin(dipDir) && fin(r.dipDir) ? Math.round(((r.strike + turn(r.dipDir, dipDir)) % 360 + 360) % 360 * 1e6) / 1e6 : r.strike; // #1470: not to 0.01
        return { ...r, x, y, dipDir, ...(r.strike !== undefined ? { strike } : {}) };
      }),
    }));
    count("structure sets", f.surfaceStructures.length);
  }
  if (live.boundaries?.length) {
    f.boundaries = live.boundaries.map((b) => (on(b.name), { ...b, polylines: (b.polylines || []).map((line) => line.map((p) => { const [x, y] = xy(p.x, p.y); return { ...p, x, y }; })) }));
    count("boundaries", f.boundaries.length);
  }
  if (live.mapLayers?.length) {
    f.mapLayers = live.mapLayers.map((l) => {
      on(l.name);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const features = (l.features || []).map((ft) => ({
        ...ft,
        parts: (ft.parts || []).map((part) => part.map(([px, py, ...rest]) => {
          const [x, y] = xy(px, py);
          const [rx, ry] = tidy(x, y); // as at import; a move into degrees keeps 7 decimals (#5460)
          if (rx < x0) x0 = rx; if (rx > x1) x1 = rx; if (ry < y0) y0 = ry; if (ry > y1) y1 = ry;
          return [rx, ry, ...rest];
        })),
      }));
      return { ...l, features, ...(x0 <= x1 ? { bbox: [x0, y0, x1, y1] } : {}), crsNote: `${l.crsNote ? `Imported as ${l.crsNote}; ` : ""}${G ? `moved from EPSG:${fromEpsg} onto the mine grid${G.name ? ` "${G.name}"` : ""}` : `reprojected EPSG:${fromEpsg} → EPSG:${toEpsg}`} with the project.` };
    });
    count("map layers", f.mapLayers.length);
  }
  if (live.sectionImages?.length) { // TASKS.csv #630 — corners and the section line move; elevations don't
    f.sectionImages = live.sectionImages.map((im) => {
      on(im.name);
      const [ax, ay] = xy(im.line?.a?.x, im.line?.a?.y), [bx, by] = xy(im.line?.b?.x, im.line?.b?.y);
      const pts = (list) => list.map(([x, y, z]) => [...xy(x, y), z]);
      return { ...im, corners: pts(im.corners || []), ...(im.strip ? { strip: { ...im.strip, top: pts(im.strip.top || []), bottom: pts(im.strip.bottom || []) } } : {}) /* #616 */, ...(im.line ? { line: { a: { x: ax, y: ay }, b: { x: bx, y: by } } } : {}) };
    });
    count("section images", f.sectionImages.length);
  }
  if (live.omfObjects?.length) {
    f.omfObjects = live.omfObjects.map((o) => {
      on(o.name);
      const org = o.origin || [0, 0, 0];
      const [ox, oy] = xy(org[0], org[1]);
      const v = o.vertices;
      if (!v || !v.length) return { ...o, origin: [ox, oy, org[2]] };
      const out = Array.from(v);
      for (let i = 0; i < out.length; i += 3) {
        const [x, y] = xy(org[0] + out[i], org[1] + out[i + 1]);
        out[i] = x - ox; out[i + 1] = y - oy;
      }
      return { ...o, origin: [ox, oy, org[2]], vertices: out };
    });
    count("OMF objects", f.omfObjects.length);
  }

  // ---- sections: endpoints and contact points; along-line distance and azimuth rebuilt ----
  const drafts = { ...live.project?.sectionDrafts };
  if (live.sections?.length) {
    f.sections = live.sections.map((s) => {
      if (![s.ax, s.ay, s.bx, s.by].every(fin)) return s;
      on(s.name);
      const [ax, ay] = xy(s.ax, s.ay), [bx, by] = xy(s.bx, s.by);
      const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
      const azimuth = Math.round(lineBearing(T, ax, ay, bx, by) * 100) / 100; // #4756: in metres on the ground, a geographic target too
      const point = (p) => {
        if (!fin(p.x) || !fin(p.y)) return p;
        const [x, y] = xy(p.x, p.y);
        return { ...p, x, y, l: (x - ax) * ux + (y - ay) * uy };
      };
      const moved = (list) => (list || []).map((c) => ({ ...c, points: (c.points || []).map(point) }));
      const contacts = moved(s.contacts);
      const draft = live.project?.sectionDrafts?.[s.id]; // #5339 — the lines not saved yet move as the saved ones do
      if (draft) drafts[s.id] = { ...draft, contacts: moved(draft.contacts), drawPoints: (draft.drawPoints || []).map(point) };
      const auto = /^Section \d{1,3}°( \(\d+\))?$/.exec(s.name || ""); // the (2) suffix of #1960 survives the rename
      const name = auto ? `Section ${String(Math.round(azimuth) % 360).padStart(3, "0")}°${auto[1] || ""}` : s.name;
      return { ...s, ax, ay, bx, by, ...(fin(s.azimuth) ? { azimuth } : {}), contacts, name };
    });
    count("sections", f.sections.length);
  }

  // TASKS.csv #3678 — a bent line: every vertex, its two ends with them
  if (live.bentSections?.length) {
    f.bentSections = live.bentSections.map((s) => {
      if (s.crsOff || (s.epsg && s.epsg !== fromEpsg)) return s; // its points are not in the CRS being left
      const vertices = (s.vertices || []).map((v) => { const [x, y] = xy(v.x, v.y); return { ...v, x, y }; });
      const a = vertices[0], b = vertices.at(-1);
      return { ...s, epsg: G ? undefined : toEpsg, vertices, ...(a ? { ax: a.x, ay: a.y, bx: b.x, by: b.y } : {}) };
    });
    count("sections", f.bentSections.length);
  }

  // ---- generated / imported surfaces: every vertex ----
  const offUnit = figuresOff({ epsg: fromEpsg }), dropped = []; // TASKS.csv #5334 — volumes and tonnes counted in feet or degrees
  // TASKS.csv #5401 — the grid bearings a run records on what it made, turned as the anisotropy's are
  const turnBearings = (params, x, y) => {
    if (fin(params.dipDir)) params.dipDir = az(x, y, params.dipDir);
    if (fin(params.faultEvidence?.dipDir)) params.faultEvidence = { ...params.faultEvidence, dipDir: az(x, y, params.faultEvidence.dipDir) };
    if (fin(params.searchEllipsoid?.azimuth)) params.searchEllipsoid = { ...params.searchEllipsoid, azimuth: az(x, y, params.searchEllipsoid.azimuth) };
  };
  // TASKS.csv #5757 — the blocks a range shell was drawn from (#5727) go with its model's: their size in the new unit, and their start such that the block at the
  // shell's middle stays the model's (in a turned grid the model's blocks keep the old axes, so only one place can fit exactly)
  const movedLattice = (p, v) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < v.length; i += 3) { if (v[i] < x0) x0 = v[i]; if (v[i] > x1) x1 = v[i]; if (v[i + 1] < y0) y0 = v[i + 1]; if (v[i + 1] > y1) y1 = v[i + 1]; }
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, [dx, dy, dz] = p.latticeSpacingM, k = unitScale(T, x, y) || 1, o = p.latticeOriginM, out = { ...p, latticeSpacingM: [dx * k, dy * k, dz].map((v) => +v.toFixed(6)) };
    if (!Array.isArray(o) || !fin(o[0]) || !fin(o[1])) return out;
    const mid = (v, from, d) => from + (Math.floor((v - from) / d) + 0.5) * d, [cx, cy] = xy(mid(x, o[0], dx), mid(y, o[1], dy));
    return { ...out, latticeOriginM: [+(cx - (dx * k) / 2).toFixed(3), +(cy - (dy * k) / 2).toFixed(3), o[2]] };
  };
  // the points and orientations it was solved from, which a model run and the inputs export read ([x, y, z, ...]; [x, y, z, dip, dip direction])
  const movedInputs = (inputs) => ({
    ...inputs, points: inputs.points.map(([x, y, ...rest]) => [...xy(x, y), ...rest]),
    ...(inputs.orientations ? { orientations: inputs.orientations.map(([x, y, z, dip, dipDir]) => [...xy(x, y), z, dip, az(x, y, dipDir)]) } : {}),
  });
  if (live.generatedSurfaces?.length) {
    f.generatedSurfaces = live.generatedSurfaces.map((s) => {
      const v = s.vertices;
      if (!v || v.length < 3) return s;
      on(s.name || s.id);
      const out = ArrayBuffer.isView(v) ? new Float64Array(v.length) : new Array(v.length); // #5277 — a big surface stays typed
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < v.length; i += 3) {
        const [x, y] = xy(v[i], v[i + 1]);
        [out[i], out[i + 1]] = tidy(x, y); out[i + 2] = v[i + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      let params = s.params;
      if (params) {
        params = { ...(offUnit ? movedFigures(s, out, dropped) : params) };
        const cx = (v[0] + v[v.length - 3]) / 2, cy = (v[1] + v[v.length - 2]) / 2; // a point on the surface, for convergence
        const o = params.extentOrigin, e = params.extent;
        if (Array.isArray(e) && e.length === 6 && Array.isArray(o) && fin(o[0]) && fin(o[1])) { // #5401: offsets from an origin: the origin moves, the box's corners with it
          const [ox, oy] = xy(o[0], o[1]).map((v) => Math.round(v * 1000) / 1000);
          const at = [[e[0], e[2]], [e[1], e[2]], [e[1], e[3]], [e[0], e[3]]].map(([a, b]) => xy(o[0] + a, o[1] + b));
          const xs = at.map((p) => p[0] - ox), ys = at.map((p) => p[1] - oy);
          params.extentOrigin = [ox, oy, o[2]];
          params.extent = [Math.round(arrMin(xs)), Math.round(arrMax(xs)), Math.round(arrMin(ys)), Math.round(arrMax(ys)), e[4], e[5]];
        } else if (Array.isArray(e) && e.length === 6) params.extent = [Math.round(x0), Math.round(x1), Math.round(y0), Math.round(y1), e[4], e[5]];
        if (params.inputs?.points) params.inputs = movedInputs(params.inputs);
        if (params.latticeSpacingM?.[0] > 0 && params.latticeSpacingM[1] > 0) params = movedLattice(params, v);
        turnBearings(params, cx, cy);
        if (params.anisotropy && fin(params.anisotropy.azimuth)) params.anisotropy = { ...params.anisotropy, azimuth: az(cx, cy, params.anisotropy.azimuth) };
        if (fin(params.fallbackDipDirection)) params.fallbackDipDirection = az(cx, cy, params.fallbackDipDirection);
      }
      return { ...s, vertices: out, ...(params ? { params } : {}) };
    });
    count("surfaces", f.generatedSurfaces.length);
  }

  if (dropped.length) notes.push(tr("Volumes and tonnes dropped: {names}.", { names: dropped.slice(0, 3).join(", ") + (dropped.length > 3 ? ` +${dropped.length - 3}` : "") }));

  // ---- design linework and explicit-surface inputs (reprojectDesign.js: #4688, #4689) ----
  const d = moveDesignsAndPicks(live, f, T, on);
  Object.assign(f, d.fields);
  for (const [k, n] of d.counts) count(k, n);
  if (d.worst.off > 0.5) notes.push(tr("Design line {name}: up to {m} m off its ground position.", { name: d.worst.name, m: d.worst.off.toFixed(1) }));

  // ---- voxel models: cell centres (cells stay axis-aligned — see the note) ----
  if (live.voxelModels?.length) {
    const turned = new Map(); // #5993: the turn as shown -> the names of the models it marks
    f.voxelModels = live.voxelModels.map((m) => {
      const c0 = m.cells?.[0];
      on(m.name);
      // TASKS.csv #5333 — a block's plan size is in the CRS's unit as its centre is: from a foot CRS the centres came 3.28 times closer and the blocks kept
      // their size, so they overlapped. Its height is a height: kept.
      let k = (c0 && fin(c0.x) && fin(c0.y) && unitScale(T, c0.x, c0.y)) || 1, marks = null, section = null;
      if (c0 && fin(c0.x) && fin(c0.y)) {
        const step = turn(0, turnGridBearing(T, c0.x, c0.y, 0)) /* how far grid north turns here, whatever opts.rotateAzimuths says */, size = m.section && c0.dx > 0 && sectionTrueSize(m, c0);
        if (size) { // one DC / IP line: its boxes go round cells that lie along the line (#1093), so they are drawn round the turned ones
          const azimuthDeg = +((m.section.azimuthDeg + step + 360) % 360).toFixed(3), r = (azimuthDeg * Math.PI) / 180;
          section = { ...m.section, azimuthDeg, u: [Math.sin(r), Math.cos(r)], widthM: m.section.widthM * k };
        } else {
          marks = turnMarks(totalTurn(m, step), G ? ANY_TURN : MARK_DEG); // #5993: the total, so a way back clears it
          if (marks.turnedDeg) { const d = marks.turnedDeg.toFixed(1); turned.set(d, [...(turned.get(d) || []), m.name]); }
        }
        if (G && !size && Math.abs(step) <= ANY_TURN) { const [x0, y0] = T(c0.x, c0.y), [x1, y1] = T(c0.x + 1000, c0.y), s = Math.hypot(x1 - x0, y1 - y0) / 1000; if (k === 1 && Math.abs(s - 1) > 1e-9) k = s; } // no turn: the blocks still fit one another
      }
      const boxOf = (c) => { const q = sectionTrueSize(m, c), [ax, ay] = section.u.map(Math.abs); return q ? { dx: (ax * q.ds + ay * q.T) * k, dy: (ay * q.ds + ax * q.T) * k } : {}; };
      const cells = section ? m.cells.map((c) => { const [x, y] = xy(c.x, c.y); return { ...c, x, y, ...boxOf(c) }; }) : (m.cells || []).map((c) => { const [x, y] = xy(c.x, c.y); return k === 1 ? { ...c, x, y } : { ...c, x, y, ...(fin(c.dx) ? { dx: c.dx * k } : {}), ...(fin(c.dy) ? { dy: c.dy * k } : {}) }; });
      let params = m.params;
      if (params) {
        params = { ...params };
        if (typeof params.crs === "string" && /^EPSG:/i.test(params.crs)) params.crs = G ? `mine grid${G.name ? ` "${G.name}"` : ""}` : `EPSG:${toEpsg}`;
        const pt = (p) => (Array.isArray(p) && fin(p[0]) && fin(p[1]) ? [...xy(p[0], p[1]), ...p.slice(2)] : p);
        if (params.lineStart) params.lineStart = pt(params.lineStart);
        if (params.lineEnd) params.lineEnd = pt(params.lineEnd);
        if (Array.isArray(params.lineStart) && Array.isArray(params.lineEnd) && fin(params.lineAzimuth)) {
          params.lineAzimuth = +lineBearing(T, params.lineStart[0], params.lineStart[1], params.lineEnd[0], params.lineEnd[1]).toFixed(2); // #4756
        }
        if (params.localOrigin) params.localOrigin = pt(params.localOrigin);
        if (c0 && fin(c0.x) && fin(c0.y)) turnBearings(params, c0.x, c0.y); // #5401
      }
      let stationData = m.stationData;
      if (stationData?.base && stationData.x && stationData.y) {
        const bx = b64ToF32(stationData.x), by = b64ToF32(stationData.y);
        const pts = Array.from(bx, (dx, i) => xy(stationData.base[0] + dx, stationData.base[1] + by[i]));
        const base = pts.length ? [pts[0][0], pts[0][1]] : stationData.base;
        stationData = { ...stationData, base, x: f32ToB64(pts.map((p) => p[0] - base[0])), y: f32ToB64(pts.map((p) => p[1] - base[1])) };
      }
      return { ...m, cells, ...marks, ...(section ? { section } : {}), ...(params ? { params } : {}), ...(stationData ? { stationData } : {}), ...(m.readings3d?.n ? { readings3d: moveReadings(m.readings3d, xy) } : {}) /* #5984 */, ...(m.rockUnits?.at ? { rockUnits: moveUnits(m.rockUnits, xy, k) } : {}) /* #5516 */ };
    });
    // TASKS.csv #5725 — a range shell's volume is its blocks', which have just changed unit: by what they changed, while its model is as it was (else it is the surface's)
    if (offUnit) f.generatedSurfaces = f.generatedSurfaces?.map((s, i) => {
      const p = live.generatedSurfaces[i].params;
      if (!(p?.cellsInRange > 0) || !shellAsMade({ params: p }, live.voxelModels)) return s;
      const k = blocksNow(p, f.voxelModels).filled / blocksNow(p, live.voxelModels).filled, all = p.cellVolumeM3 * k;
      const own = p.blockVolumeM3 != null && !changedSince(p) ? { blockVolumeM3: p.blockVolumeM3 * k, volumeM3: Math.round(p.blockVolumeM3 * k), ...(s.params.volumeM3 != null ? { surfaceVolumeM3: s.params.volumeM3 } : {}) } : {};
      return { ...s, params: { ...s.params, cellVolumeM3: Math.round(all), ...own } };
    });
    count("voxel models", f.voxelModels.length);
    if (!G) for (const [deg, names] of turned) notes.push(tr("Block models turned {deg}°: {names}. Estimate, invert or import them again.", { deg, names: names.slice(0, 5).join(", ") + (names.length > 5 ? ` ${tr("and {n} more", { n: names.length - 5 })}` : "") })); // #5993
  }

  // ---- terrain (node grid) and raster value grids ----
  if (G && live.terrain?.elevations?.length && Array.isArray(live.terrain.bbox)) {
    f.terrain = G.terrain(live.terrain);
    if (!f.terrain) throw saidError(tr("The terrain would be empty on {grid}.", { grid: gridName }));
    count("terrain", 1);
  } else if (live.terrain?.elevations?.length && Array.isArray(live.terrain.bbox)) {
    const t = live.terrain, [xmin, ymin, xmax, ymax] = t.bbox;
    const src = Float32Array.from(t.elevations);
    const mask = t.noDataMask ? maskBits(t.noDataMask, src.length) : null;
    if (mask) for (let i = 0; i < src.length; i++) if (mask[i]) src[i] = NaN; // filled cells are not data
    const warp = (w, h) => reprojectGrid({ xmin, ymin, xmax, ymax, gridW: t.gridW, gridH: t.gridH, band: src }, fromDef, toDef, w, h, { nanAware: true }); // #2983 — no erosion of the ground
    // TASKS.csv #4693 (Codex GS-66) — the same node count over the target box: for a small grid the box's turned corners fall outside the source, so a
    // 2 x 2 terrain lost every node (3 x 3 kept one). Under half the source's share of ground: warped again on a grid 2, 4, 8, 16 times denser (up to
    // 4,096 nodes or 4 times the source), the best kept; no ground at all refuses the move; a loss that remains is said.
    const share = (e) => { let k = 0; for (const v of e) if (Number.isFinite(v)) k++; return k / Math.max(1, e.length); };
    const want = share(src) / 2;
    let rp = warp(t.gridW, t.gridH), got = share(rp.elevations);
    for (let k = 2; want > 0 && got < want && k <= 16 && t.gridW * k * t.gridH * k <= Math.max(4096, 4 * src.length); k *= 2) {
      const d = warp(t.gridW * k, t.gridH * k), g = share(d.elevations);
      if (g > got) { rp = d; got = g; }
    }
    if (want > 0 && !got) throw new Error(tr("Not moved: the terrain would be empty in EPSG:{toEpsg}.", { toEpsg }));
    if (got < want) notes.push(tr("Terrain: {pct}% kept; reload it in the new CRS.", { pct: Math.round(got * 100) }));
    const fill = fillNoData(rp.elevations);
    f.terrain = { ...t, gridW: rp.gridW, gridH: rp.gridH, bbox: rp.bbox, elevations: fill.elevations, noDataMask: fill.noDataMask };
    count("terrain", 1);
  }
  if (live.rasters?.some((r) => r.grid)) {
    f.rasters = stampLengths(live.rasters, fromEpsg).map((r) => {
      if (!r.grid) return r;
      const grid = G ? G.values(r.grid) : reprojectValueGrid(r.grid, fromDef, toDef);
      if (!grid) throw offGrid(r.name, gridName);
      return { ...r, grid };
    });
  }

  const surveyMeta = stampLengths(live.geophysSurveys, fromEpsg); // #5352 — which Euler depths were made in feet
  if (surveyMeta !== live.geophysSurveys) f.geophysSurveys = surveyMeta;

  // ---- layout: world anchors of captured viewports / north arrows ----
  const cs = (live.collars || []).filter((c) => fin(c.x) && fin(c.y));
  const cxy = cs.length ? [cs.reduce((a, c) => a + c.x, 0) / cs.length, cs.reduce((a, c) => a + c.y, 0) / cs.length] : G?.at || null;
  const at0 = cxy || (fin(live.voxelModels?.[0]?.cells?.[0]?.x) ? [live.voxelModels[0].cells[0].x, live.voxelModels[0].cells[0].y] : null);
  // #5334 — a move that changes the unit: the old pictures span their old width in the new one, and are no longer at the 1 : N asked for
  const kOf = (x, y) => { const k = fin(x) && fin(y) ? unitScale(T, x, y) : null; return k > 0 ? k : 1; };
  const kImg = at0 ? kOf(at0[0], at0[1]) : 1;
  const layoutEls = (els) => (els || []).map((e) => {
    on(tr("Layout"));
    if (e.type === "viewport" && e.targetWorld && fin(e.targetWorld.x)) { const [x, y] = xy(e.targetWorld.x, e.targetWorld.y); const k = kOf(e.targetWorld.x, e.targetWorld.y); return { ...e, targetWorld: { ...e.targetWorld, x, y }, ...(k !== 1 ? { capturedFixedScale: null, ...(e.worldHeightAtTarget > 0 ? { worldHeightAtTarget: e.worldHeightAtTarget * k } : {}) } : {}) }; }
    if (e.type === "image" && e.worldWidthAtCaptureM > 0 && kImg !== 1) return { ...e, worldWidthAtCaptureM: e.worldWidthAtCaptureM * kImg, verticalExaggeration: (e.verticalExaggeration || 1) * kImg };
    if (e.type === "north" && e.decl?.at && fin(e.decl.at.x)) { const [x, y] = xy(e.decl.at.x, e.decl.at.y); return { ...e, decl: { ...e.decl, at: { ...e.decl.at, x, y } } }; }
    return e;
  });
  if (live.layoutPages?.some((p) => p.elements?.some((e) => e.type === "viewport" || (kImg !== 1 && e.type === "image" && e.worldWidthAtCaptureM > 0) || (e.type === "north" && e.decl)))) {
    f.layoutPages = live.layoutPages.map((p) => ({ ...p, elements: layoutEls(p.elements) }));
    notes.push(tr("Layout pages: refresh each map viewport and north arrow (their pictures and grid-north angle were captured in the old CRS)."));
  }
  if (live.layoutTemplates?.length) f.layoutTemplates = live.layoutTemplates.map((t) => (Array.isArray(t.elements) ? { ...t, elements: layoutEls(t.elements) } : t));

  // ---- TASKS.csv #675 — structural trends, field structural references and saved DC/IP lines ----
  // Trends and field references carry a grid bearing but no position: they turn at the collar centroid (the
  // project's own centre). Before this they kept the old bearing while the structures beside them turned (5.0 deg
  // apart at the Golden Triangle, NAD83 UTM 9N -> 10N), and a saved DC/IP line kept its old coordinates, so re-running
  // it after a zone change placed its section ~400 km away.
  if (live.structuralTrends?.trends?.length) {
    if (cxy) {
      f.structuralTrends = { ...live.structuralTrends, trends: live.structuralTrends.trends.map((t) => (fin(num(t.dipAzimuth)) ? { ...t, dipAzimuth: az(cxy[0], cxy[1], num(t.dipAzimuth)) } : t)) };
      count("structural trends", f.structuralTrends.trends.length);
    } else notes.push(tr("Structural trends were not turned (no collars to tell where grid north changes); check their dip azimuths."));
  }
  // TASKS.csv #5311 — the named interpretations, the fence series' box, the evidence overlay's typed box (reprojectKept.js). A move of the drillholes
  // alone passes no structuralTrends: the shared trends stay as they are there, so the interpretations' bearings do too
  const kept = moveKept(live, raw, { az, at: cxy, turnSettings: !!live.structuralTrends });
  Object.assign(f, kept.fields);
  for (const [k, n] of kept.counts) count(k, n);
  notes.push(...kept.notes);
  if (live.fieldStructuralRefs?.length && cxy) {
    f.fieldStructuralRefs = live.fieldStructuralRefs.map((r) => (fin(num(r.dipDirDeg)) ? { ...r, dipDirDeg: az(cxy[0], cxy[1], num(r.dipDirDeg)) } : r));
  }
  if (live.dcipLines?.length) {
    const s2 = (v) => String(+v.toFixed(G ? 4 : 2));
    const pair = (o, kx, ky) => {
      const x = num(o[kx]), y = num(o[ky]);
      if (!fin(x) || !fin(y)) return {};
      const [nx, ny] = xy(x, y);
      return typeof o[kx] === "string" ? { [kx]: s2(nx), [ky]: s2(ny) } : { [kx]: nx, [ky]: ny };
    };
    f.dcipLines = live.dcipLines.map((d) => {
      if (!d.line) return d;
      on(d.name);
      const moved = (L) => {
        const line = { ...L, ...pair(L, "x0", "y0"), ...pair(L, "x1", "y1") };
        if (L.pts && typeof L.pts === "object") line.pts = { ...L.pts, ...pair(L.pts, "x1", "y1"), ...pair(L.pts, "x2", "y2") };
        if (L.stations?.list) line.stations = { ...L.stations, list: L.stations.list.map((st) => { const [x, y] = xy(st.x, st.y); return { ...st, x, y }; }) };
        return line;
      };
      return { ...d, line: moved(d.line), ...(d.section?.line ? { section: { ...d.section, line: moved(d.section.line) } } : {}) }; // the saved result keeps its own copy of the line (#5304)
    });
    count("DC/IP lines", f.dcipLines.length);
  }
  // a generated surface's #650 anisotropy is { trend, dip, dipAzimuth, pitch, ratios } — turn its dip azimuth too
  if (f.generatedSurfaces) {
    f.generatedSurfaces = f.generatedSurfaces.map((g, i) => {
      const a = g.params?.anisotropy, src = live.generatedSurfaces[i];
      if (!a || !fin(a.dipAzimuth) || !src?.vertices?.length) return g;
      const v = src.vertices, cx = (v[0] + v[v.length - 3]) / 2, cy = (v[1] + v[v.length - 2]) / 2;
      return { ...g, params: { ...g.params, anisotropy: { ...a, dipAzimuth: az(cx, cy, a.dipAzimuth) } } };
    });
  }

  // TASKS.csv #5333 — another unit of length (a US foot state plane to UTM): easting, northing, block plan sizes, the fence box and the evidence cells
  // change; what the project keeps as typed is said: hole depths and heights (metres here), search ellipsoid ranges, trend and model settings, design
  // line lengths and radii, distance evidence limits. Which unit a person typed them in cannot be told from the number.
  if (at0 && ![1, null].includes(unitScale(T, at0[0], at0[1]))) notes.push(tr("Typed distances are unchanged."));

  // TASKS.csv #5401 — a saved drill program is re-run from its pads and lists its holes: both are places
  const at = (p) => { if (!fin(p?.x) || !fin(p?.y)) return p; const [x, y] = xy(p.x, p.y); return { ...p, x, y }; };
  const programs = live.project?.drillPrograms?.map((g) => {
    on(tr("Drill program"));
    return {
      ...g, ...(g.inputs ? { inputs: { ...g.inputs, ...(g.inputs.pads ? { pads: g.inputs.pads.map(at) } : {}), ...(g.inputs.newPads ? { newPads: g.inputs.newPads.map(at) } : {}) } } : {}),
      ...(g.versions ? { versions: g.versions.map((v) => ({ ...v, holes: (v.holes || []).map((h) => ({ ...at(h), ...(fin(h.azimuth) ? { azimuth: az(h.x, h.y, h.azimuth) } : {}) })) })) } : {}),
    };
  });

  f.project = { ...live.project, epsg: Number(toEpsg), crsSet: true, ...(G ? { crsSet: false, localGrid: G.localGrid, mineGrid: null } : {}), ...(live.project?.sectionDrafts ? { sectionDrafts: drafts } : {}), ...(programs ? { drillPrograms: programs } : {}) }; // #615
  // TASKS.csv #5393 — what was built from hole paths drawn wrong in feet says so on itself, and is named
  const wrong = markDrawnWrong(fromEpsg, { surfaces: live.generatedSurfaces, models: live.voxelModels }, f);
  if (wrong.generatedSurfaces) f.generatedSurfaces = wrong.generatedSurfaces;
  if (wrong.voxelModels) f.voxelModels = wrong.voxelModels;
  if (wrong.names.length) notes.push(tr("Built in feet, run again: {names}.", { names: wrong.names.slice(0, 3).join(", ") + (wrong.names.length > 3 ? ` +${wrong.names.length - 3}` : "") }));
  if (maxRot > 0.005 && !G) notes.push(tr("Bearings turned up to {maxRot}° to keep their ground direction.", { maxRot: maxRot.toFixed(2) }));
  return { fields: f, report: { counts, notes, maxRotationDeg: maxRot } };
}

// Node-registered raster value grid (raster.js makeValueGrid) into the new CRS, same node count.
export function reprojectValueGrid(g, fromDef, toDef) {
  const vals = b64ToF32(g.values);
  const xmin = g.x0, xmax = g.x0 + (g.nx - 1) * g.dx, ymax = g.yTop, ymin = g.yTop - (g.ny - 1) * g.dy;
  const rp = reprojectGrid({ xmin, ymin, xmax, ymax, gridW: g.nx, gridH: g.ny, band: vals }, fromDef, toDef, g.nx, g.ny, { nanAware: true }); // #2983
  const [bx0, by0, bx1, by1] = rp.bbox;
  let valid = 0;
  for (const v of rp.elevations) if (fin(v)) valid++;
  // TASKS.csv #4737 (Codex GS-109) — a block-mean grid's per-cell highest / lowest values (#2831) belong to the old cells: kept, a resampled mean
  // fell outside its own limits (6.68 with min = max = 7). Dropped; the source range and the averaging factor still describe the file.
  const kept = { ...g };
  delete kept.maxValues; delete kept.minValues;
  return { ...kept, x0: bx0, yTop: by1, dx: (bx1 - bx0) / Math.max(1, g.nx - 1), dy: (by1 - by0) / Math.max(1, g.ny - 1), values: f32ToB64(rp.elevations), valid };
}

function maskBits(b64, n) {
  const by = b64ToBytes(b64); // base64.js: #1114
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (by[i >> 3] >> (i & 7)) & 1;
  return out;
}

// TASKS.csv #4687 (Codex audit 09, GS-60) — the store's two reprojections await the raster warp, then applied fields computed from the snapshot they
// read before it into whatever project was live: a switch to another tab gave it this project's collars, CRS and rasters, and an edit made meanwhile was
// lost, with Undo cleared. Checked just before applying: the same project shown (sameProject: its key, #3953) and the fields it replaces, plus the
// project record, still the objects it read. Otherwise nothing is applied (data and Undo as they are) and the person is told.
export function assertFreshRun(sameProject, before, now, fields) {
  // #5311 — of the view's state only the fence area is a moved field: a camera written meanwhile is no edit of what the run replaces
  const of = (p, k) => (k === "viewerUiState" ? p[k]?.fenceArea : p[k]);
  // #5416 — a move of the whole project (its fields hold the new project record) checks every field it can write, filled or not
  const keys = [...new Set([...Object.keys(fields), ...("project" in fields ? MOVED_KEYS : []), "project"])];
  const unchanged = (k) => {
    if (k in fields || k === "project") return of(before, k) === of(now, k);
    const held = HELD[k] || ((v) => [v]), a = held(before[k]), b = held(now[k]);
    return a.every((v, i) => v === b[i] || (none(v) && none(b[i])));
  };
  if (sameProject && keys.every(unchanged)) return;
  throw new Error(tr("Not moved: the project changed meanwhile. Nothing was lost."));
}

// TASKS.csv #5416 — every field a move can write. A list that was empty when it started made no field, so it was not looked at again, and the
// first sample added while the pictures were being moved stayed in the old CRS. test/reprojectStale5416 fails on a field missing here.
export const MOVED_KEYS = ["collars", "survey", "layers", "plannedHoles", "surfaceSamples", "surfaceStructures", "boundaries", "mapLayers", "sectionImages", "omfObjects", "sections",
  "generatedSurfaces", "voxelModels", "terrain", "rasters", "geophysSurveys", "layoutPages", "layoutTemplates", "structuralTrends", "fieldStructuralRefs", "dcipLines", "designLines",
  "designStrings", "explicitSurfaces", "interpretations", "evidenceOverlay", "viewerUiState"];
const none = (v) => v == null || (Array.isArray(v) && !v.length);
// of a field the move did not write, only what holds coordinates or bearings: a switch or a weight changed meanwhile is no reason to refuse
const anchored = (e) => (e.type === "viewport" && e.targetWorld) || (e.type === "image" && e.worldWidthAtCaptureM > 0) || (e.type === "north" && e.decl?.at);
const HELD = {
  layers: (v) => [v?.geophys_pts, v?.structure], viewerUiState: (v) => [v?.fenceArea], evidenceOverlay: (v) => [v?.grid?.box, v?.depths], interpretations: (v) => [v?.list],
  structuralTrends: (v) => [v?.trends], layoutPages: (v) => [v?.some((p) => p.elements?.some(anchored)) ? v : null], geophysSurveys: () => [],
};
