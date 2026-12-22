// TASKS.csv #5298 — a plane measured on a point cloud: the points clicked on an outcrop face, their least-squares plane (faultEvidence.js fitPlane: the
// smallest axis of their scatter), and the outcrop structure row it is saved as. Pure.
import { fitPlane } from "./faultEvidence.js";
import { inMetresXY, mapUnitMetres } from "./metreUnits.js"; // TASKS.csv #5367

const norm360 = (a) => ((a % 360) + 360) % 360;

// points [{ x, y, z }] (project coordinates) -> { ok, why? ("few" | "line"), dip, dipDir, strike, rms (m: the points' scatter off the plane), n, centroid }.
// fitPlane's own "flat" test is for map traces (under 1 m across is no plane); a face on a phone scan can be a few decimetres, so here the points only need
// to leave a line: the second axis of their scatter at least 2% of the first
export function measurePlane(points) {
  const k = mapUnitMetres(), f = fitPlane(inMetresXY(points)); // #5367: the angle from metres all round; the centre goes back to the project's unit
  if (f.n < 3) return { ok: false, why: "few", n: f.n };
  const [s0, s1] = f.spread;
  if (!(s0 > 1e-9) || s1 < 0.02 * s0) return { ok: false, why: "line", n: f.n };
  const c = k === 1 ? f.centroid : { x: f.centroid.x / k, y: f.centroid.y / k, z: f.centroid.z };
  let radius = 0;
  for (const p of points) if ([p.x, p.y, p.z].every(Number.isFinite)) radius = Math.max(radius, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z));
  return { ok: true, dip: f.dip, dipDir: f.dipDir, strike: norm360(f.dipDir - 90), rms: f.rms, n: f.n, centroid: c, radius };
}

// the row saved in an outcrop structure set (store.jsx surfaceStructures): English, as project data is. placement / headingDeg: the cloud's (lib/ply.js
// placeCloud); a phone scan left at heading 0 has a dip direction nobody checked, and the comment says so
export function planeStructureRow(m, { file = "", headingDeg = 0, placement = "as-is" } = {}) {
  const r1 = (v) => Math.round(v * 10) / 10;
  const unverified = placement !== "as-is" && !headingDeg;
  const comment = [`${file ? `Measured on point cloud ${file}` : "Measured in 3D"}: ${m.n} points, RMS ${m.rms < 0.1 ? m.rms.toFixed(3) : m.rms.toFixed(2)} m.`,
    unverified ? "Heading left at 0: the dip direction is unverified (the scan's north was taken as true north)." : ""].filter(Boolean).join(" ");
  return { x: m.centroid.x, y: m.centroid.y, z: m.centroid.z, dip: r1(m.dip), dipDir: r1(m.dipDir), strike: r1(m.strike), type: "plane", cls: "plane", source: file ? "point cloud" : "3D view", comment }; // no file: clicked on surfaces (a three-point problem)
}

// the outcrop set a cloud's planes go in (one per cloud file), and how to add a row to it -> { add: set } (a new set) | { id, patch } (the set
// already made). A new set's discs are about the size of the clicked patch and drawn where they were measured, not on the terrain
export function planeSetChange(sets, row, { file = "", radius = 1 } = {}) {
  const name = file ? `Point cloud planes (${file})` : "Planes measured in 3D", source = file ? "point cloud" : "3D view";
  const have = (sets || []).find((s) => s.name === name && s.source === source);
  if (have) return { id: have.id, patch: { rows: [...(have.rows || []), row] } };
  return { add: { name, source, rows: [row], snapToTerrain: false, size: Math.max(0.5, Math.round(2 * radius * 10) / 10) } };
}
