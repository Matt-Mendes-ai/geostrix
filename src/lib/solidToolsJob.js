// TASKS.csv #5358 / #5359 — the two long Solid tools as one job of plain data, so it can run in solidTools.worker.js. Pure.
import { trimByDistance } from "./trimByDistance.js";
import { mergeWithGround } from "./mergeGround.js";
import { cutUnits } from "./cutUnits.js";
import { meshBounds } from "./solidBoolean.js";
import { terrainGroundAt } from "./viewer/geomath.js";
import { terrainStepM } from "./cutAtGround.js";

// { kind: "trim", mesh, lines, distance, keep } | { kind: "merge", mesh, terrain, fill, units? }
export function runSolidToolJob(job) {
  if (job.kind === "trim") return trimByDistance(job.mesh, job.lines, job.distance, { keep: job.keep });
  const t = job.terrain;
  const groundAt = (x, y) => terrainGroundAt(t, x, y), step = terrainStepM(t);
  const r = mergeWithGround(job.mesh, groundAt, t.bbox, step, { fill: job.fill });
  if (job.units?.length && r.ok && !r.unchanged) r.units = cutUnits(job.units, r, meshBounds(job.mesh.positions, 0), groundAt, step);
  return r;
}
