// TASKS.csv #5304 (Matt's yes, 2026-12-28) — "Work on the mine grid": a COPY of a project with a CRS and a mine grid beside it (lib/mineGrid.js), moved onto that
// grid. Every field is made beside the live project (projectReproject.js, through the tie), so stopping at any step leaves nothing behind; the store writes the
// file and opens it (saveCopy). The copy has no CRS: it is a local grid with the same tie, so files in the old CRS still come in and go out. Loaded on use.
import { offGrid, reprojectProject, saidError, unbuildable } from "./projectReproject.js";
import { mineGridOf, projectToMine } from "./mineGrid.js";
import { localToWorld } from "./localGridTie.js";
import { localBoxOf, tieGridToLocal, tieReaches } from "./rasterTie.js";
import { tieTerrainToLocal } from "./terrainTie.js";
import { bearingTurn, reprojectXY, turnGridBearing } from "./reproject.js";
import { metresPerUnit } from "./metreUnits.js";
import { b64ToF32, f32ToB64 } from "./base64.js";
import { datumPatch } from "./localGridDatum.js";
import { t as tr } from "./i18n.js";

const fin = Number.isFinite;
// a turned grid's frame is wider: up to 1.41 times the nodes keep the spacing
const room = (a, b) => Math.max(512, Math.ceil(1.45 * Math.max(a, b)));

// the grid's turn (degrees, 0-360: what is added to a bearing) and its scale as the tie's card shows it (CRS metres per grid metre); mg: mineGridOf(project)
export function gridFacts(mg, epsg, at = null) {
  const T = projectToMine(mg, epsg), p = at || [mg.tie.tx, mg.tie.ty];
  return { turn: ((bearingTurn(0, turnGridBearing(T, p[0], p[1], 0)) % 360) + 360) % 360, scale: mg.tie.scale };
}

// why this mine grid (mineGridOf) cannot carry the project: a sentence, or null. Depths, heights and volumes are in metres, so the grid has to be
export function gridRefusal(mg, epsg) {
  if (!tieReaches(mg.tie, epsg)) return unbuildable(epsg, mg.tie.epsg).message;
  const m = metresPerUnit(mg.tie.epsg) * mg.tie.scale; // metres on the ground per grid unit
  return Math.abs(m - 1) < 0.02 ? null : tr("The mine grid is not in metres.");
}

// the nodes a grid of values has once redrawn north-up on the mine grid: its box there at the spacing it had. bbox: its outer nodes
export function nodesOnGrid(mg, epsg, bbox, nx, ny) {
  const b = localBoxOf(mg.tie, epsg, bbox), d = Math.sqrt(((bbox[2] - bbox[0]) / Math.max(1, nx - 1)) * ((bbox[3] - bbox[1]) / Math.max(1, ny - 1))) / mg.tie.scale;
  return b && d > 0 ? [Math.round((b[2] - b[0]) / d) + 1, Math.round((b[3] - b[1]) / d) + 1] : null;
}

export const gridNameOf = (mg) => mg?.name || tr("Mine grid");
export const copyName = (project) => `${project.name || "project"}, ${gridNameOf(mineGridOf(project))}`;
// a saved database import whose table is in the project's own CRS (a blank Source CRS) says so from now on: in the copy "the project's" is the mine grid
const importInCrs = (rec, epsg) => {
  const c = rec.choices || {}, own = String(epsg), next = { ...c };
  if (rec.target === "collars") { if (!c.sourceEpsg) next.sourceEpsg = String(c.gridEpsg || own); if (c.localGridOn && !c.gridEpsg) next.gridEpsg = Number(next.sourceEpsg) || Number(own); }
  else if (c.mapping?.azimuth && !c.azimuthGridEpsg && (!c.azimuthRef || c.azimuthRef === "grid")) next.azimuthGridEpsg = own;
  return { ...rec, choices: next };
};

const HOLES = ["collars", "survey", "layers", "plannedHoles"], GROUND = ["terrain", "rasters"];
const some = (live, keys, keep) => Object.fromEntries(Object.entries(live).filter(([k]) => k === "project" || keys.includes(k) === keep));
// a place in the project, for a bearing that has none of its own (a trend with no collars): the first one any object has
function anyPlace(live, mg, epsg) {
  const v = live.generatedSurfaces?.[0]?.vertices, b = live.terrain?.bbox || live.mapLayers?.find((l) => l.bbox)?.bbox, c = live.voxelModels?.[0]?.cells?.[0], s = live.surfaceSamples?.[0];
  const p = [v && [v[0], v[1]], b && [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], c && [c.x, c.y], s && [s.x, s.y]].find((q) => q && fin(q[0]) && fin(q[1]));
  if (p) return p;
  const w = localToWorld(mg.tie, 0, 0), r = Number(epsg) === Number(mg.tie.epsg) ? w : reprojectXY(w.x, w.y, Number(mg.tie.epsg), Number(epsg));
  return r ? [r.x, r.y] : null;
}

// live: the project's fields (read only). rlOffset: grid RL = elevation + this, null when not given. picture(r, tie, epsg) -> { bbox, dataUrl } | null: a raster's
// picture redrawn (rasterImagesReproject.js; it needs a canvas). step(n) before part n (0 drillholes, 1 maps and measurements, 2 terrain and rasters), awaited: the
// place to draw and to stop (it throws). -> { fields, notes, turned (block models that turn) }; throws with the reason when anything cannot be moved
export async function mineGridFields(live, { rlOffset = null, picture = null, step = async () => {} } = {}) {
  const mg = mineGridOf(live.project), epsg = Number(live.project?.epsg), no = gridRefusal(mg, epsg);
  if (no) throw saidError(no);
  const { tie } = mg, name = gridNameOf(mg);
  const grid = {
    name, at: anyPlace(live, mg, epsg), localGrid: { name: mg.name, tie, ...datumPatch({ rlOffset }) },
    terrain: (t) => tieTerrainToLocal(t, tie, epsg, room(t.gridW, t.gridH)),
    values: (g) => {
      const r = tieGridToLocal({ ...g, values: b64ToF32(g.values) }, tie, epsg, room(g.nx, g.ny));
      if (!r?.valid) return null;
      const { maxValues: _hi, minValues: _lo, ...kept } = g; // the old cells' own limits (#4737)
      return { ...kept, ...r, values: f32ToB64(r.values) };
    },
  };
  const run = (part) => reprojectProject(part, epsg, epsg, { transform: projectToMine(mg, epsg), grid });
  await step(0);
  const holes = run(some(live, HOLES, true));
  await step(1);
  const { layers: _own, ...rest } = some(live, [...GROUND, "layers", "plannedHoles"], false);
  const { fields: { collars: _c, survey: _s, ...maps }, report } = run(rest); // the collars and surveys again: trends turn at their centre, picks are read on their traces
  await step(2);
  const ground = live.terrain ? run({ project: live.project, terrain: live.terrain }).fields : {};
  const rasters = [];
  for (const r of live.rasters || []) {
    await step(2);
    const moved = r.grid ? run({ project: live.project, rasters: [r] }).fields.rasters[0] : r;
    const pic = r.dataUrl && Array.isArray(r.bbox) && picture ? await picture(r, tie, epsg) : undefined;
    if (pic === null) throw offGrid(r.name, name);
    rasters.push({ ...moved, ...pic });
  }
  const view = maps.viewerUiState || live.viewerUiState;
  const fields = {
    ...holes.fields, ...maps, ...(ground.terrain ? { terrain: ground.terrain } : {}), ...(rasters.length ? { rasters } : {}),
    ...(view?.camera ? { viewerUiState: { ...view, camera: null } } : {}), // a camera over the old place looks at nothing: the view frames the holes
    ...(live.dbImports?.length ? { dbImports: live.dbImports.map((r) => importInCrs(r, epsg)) } : {}),
  };
  return { fields, notes: report.notes, turned: (fields.voxelModels || []).filter((m) => m.turnedDeg).map((m) => m.name) };
}
