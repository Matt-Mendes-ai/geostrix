// TASKS.csv #5358 / #5359 — the two long Solid tools as one job of plain data, so it can run in solidTools.worker.js. Pure.
import { trimByDistance } from "./trimByDistance.js";
import { mergeWithGround } from "./mergeGround.js";
import { terrainGroundAt } from "./viewer/geomath.js";
import { terrainStepM } from "./cutAtGround.js";

// { kind: "trim", mesh, lines, distance, keep } | { kind: "merge", mesh, terrain, fill }
export function runSolidToolJob(job) {
  if (job.kind === "trim") return trimByDistance(job.mesh, job.lines, job.distance, { keep: job.keep });
  const t = job.terrain;
  return mergeWithGround(job.mesh, (x, y) => terrainGroundAt(t, x, y), t.bbox, terrainStepM(t), { fill: job.fill });
}
