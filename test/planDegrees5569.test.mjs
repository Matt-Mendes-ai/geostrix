// TASKS.csv #5569 — in a geographic CRS the underground checks and the drill lines work in approximate metres; a projected project is unchanged
import test from "node:test";
import assert from "node:assert/strict";
import proj4 from "proj4";
import { setPlanInDegrees } from "../src/lib/planFrame.js";
import { collarsLookUnderground, undergroundCollars } from "../src/lib/collarGround.js";
import { drillLineGeometry } from "../src/modules/viewer/drillLines.js";

const toLonLat = proj4("+proj=utm +zone=18 +datum=NAD83 +units=m +no_defs", "+proj=longlat +datum=NAD83 +no_defs");
const degreesOf = (rows) => rows.map((c) => { const [x, y] = toLonLat.forward([c.x, c.y]); return { ...c, x, y }; });
// run f as a project in degrees does
function inDegrees(f) { setPlanInDegrees(true); try { return f(); } finally { setPlanInDegrees(false); } }

// 2,000 surface holes on 20 drill lines bearing 35°, 200 m apart, 50 m along, beside zone 18's central meridian (grid north is true north there)
function fences() {
  const out = [], a = (35 * Math.PI) / 180, u = [Math.sin(a), Math.cos(a)], v = [Math.cos(a), -Math.sin(a)];
  for (let line = 0; line < 20; line++) for (let k = 0; k < 100; k++) {
    const s = (k - 50) * 50 + ((k * 7 + line) % 5), t = (line - 10) * 200 + ((k * 3 + line) % 4);
    out.push({ hole_id: `L${line}-${k}`, x: 500000 + s * u[0] + t * v[0], y: 5200000 + s * u[1] + t * v[1], z: 300 + 4 * Math.sin(k / 7) + line / 10, dip: 60 });
  }
  return out;
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

test("surface holes in degrees: not underground, and the same drill lines as in metres", () => {
  const m = fences(), d = degreesOf(m);
  const ug = collarsLookUnderground(m, []), line = drillLineGeometry(m);
  inDegrees(() => {
    assert.deepEqual(collarsLookUnderground(d, []), ug);
    assert.equal(ug.underground, false);
    const g = drillLineGeometry(d);
    assert.equal(g.lines, line.lines);
    near(g.azimuth, line.azimuth, 1, "azimuth");
    near(g.spacing, line.spacing, 3, "spacing");
    near(g.alongM, line.alongM, line.alongM * 0.01, "extent");
    near(g.lengthM, line.lengthM, line.lengthM * 0.01, "length");
    // the centre stays a place in the project's own degrees
    const [lon, lat] = toLonLat.forward([line.centre.x, line.centre.y]);
    near(g.centre.x, lon, 0.001, "centre longitude");
    near(g.centre.y, lat, 0.001, "centre latitude");
  });
});

// mine levels: collars over one another 30 m apart, fans with upholes, and a drill station under a surface collar
function mine() {
  const out = [{ hole_id: "S1", x: 500000, y: 5200000, z: 400, dip: 70 }, { hole_id: "FLAT", x: 500008, y: 5200004, z: 340, dip: 2 },
    { hole_id: "FAR", x: 503000, y: 5202000, z: 480, dip: 70 }, { hole_id: "LOW", x: 498000, y: 5198000, z: 300, dip: 5 }];
  for (let st = 0; st < 6; st++) for (let level = 0; level < 3; level++) for (let h = 0; h < 4; h++)
    out.push({ hole_id: `U${st}-${level}-${h}`, x: 500200 + st * 60 + h, y: 5200300 + h, z: 200 + level * 30, dip: h - 2 === 0 ? 0 : (h - 2) * 25 });
  return out;
}

test("a mine in degrees is judged as in metres: levels, upholes and drill stations", () => {
  const m = mine(), d = degreesOf(m), ug = collarsLookUnderground(m, []), each = undergroundCollars(m, []);
  assert.equal(ug.underground, true);
  assert.ok(ug.stacked > 0);
  assert.equal(each.ids.get("FLAT"), "under");
  assert.equal(each.ids.has("LOW"), false, "a higher collar kilometres away puts nobody underground");
  inDegrees(() => {
    assert.deepEqual(collarsLookUnderground(d, []), ug);
    assert.deepEqual([...undergroundCollars(d, []).ids].sort(), [...each.ids].sort());
  });
});

test("degrees with a latitude that is none: no plan distances, upward holes still count", () => {
  const rows = mine().map((c) => ({ ...c }));
  inDegrees(() => {
    const ug = collarsLookUnderground(rows, []);
    assert.equal(ug.stacked, 0);
    assert.ok(ug.upward > 0);
    assert.equal(drillLineGeometry(rows), null);
  });
  assert.ok(collarsLookUnderground(rows, []).stacked > 0, "the same arrays asked as metres are answered as metres");
});

test("a projected project is unchanged, bit for bit", () => {
  const g = drillLineGeometry(fences());
  assert.deepEqual({ azimuth: g.azimuth, spacing: g.spacing, alongM: g.alongM, lengthM: g.lengthM, centre: g.centre, share: g.share }, PROJECTED);
});
const PROJECTED = { azimuth: 35, spacing: 197, alongM: 4954.000000000064, lengthM: 4952.999999999944, centre: { x: 499905.95726518723, y: 5200037.363988809 }, share: 1 }; // as up to v0.2.40
