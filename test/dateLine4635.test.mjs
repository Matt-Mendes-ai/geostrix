// TASKS.csv #4635 (audit GS-15) — longitudes were subtracted directly when ranking a typed place's CRSs, checking the collars' spread and
// saying how far one place is from another: across the 180th meridian 0.2° became 359.8° (the true zone ranked third at 39,932 km, zone
// 60 first at 644 km). One shortest signed difference (lonDelta) for all three.
import test from "node:test";
import assert from "node:assert/strict";
import { crsCandidatesByLanding, collarSpread, offsetFrom, lonDelta } from "../src/lib/projectCrs.js";
import { reprojectXY } from "../src/lib/reproject.js";

test("lonDelta: the shortest signed difference, east positive", () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(lonDelta(179.9, -179.9), 0.2));
  assert.ok(near(lonDelta(-179.9, 179.9), -0.2));
  assert.equal(lonDelta(180, -180), 0);
  assert.equal(lonDelta(-180, 180), 0);
  assert.equal(lonDelta(10, 20), 10);
  assert.equal(lonDelta(20, 10), -10);
  assert.equal(lonDelta(0, 180), 180);
  assert.equal(lonDelta(0, -180), 180);
  assert.ok(near(lonDelta(170, -170), 20));
});

test("a collar just across the date line ranks its own zone first, about 22 km away (audit repro)", () => {
  const collar = [{ x: 177212.731, y: 110672.818 }]; // 179.9° W, 1° N in EPSG 32601
  const list = crsCandidatesByLanding(179.9, 1, collar);
  assert.equal(list[0].code, 32601);
  assert.equal(list[0].km, 22);
  // the nearest group (the CRSs that round to the same km) is zone 1 only: NAD27 / NAD83 zone 1 tie with WGS 84 and keep the family order
  const best = list.filter((c) => c.km === list[0].km);
  assert.ok(best.every((c) => c.zone === 1), JSON.stringify(best.map((c) => [c.code, c.zone, c.km])));
  assert.ok(list.filter((c) => c.zone === 60 && c.km != null).every((c) => c.km > 600));
});

test("the other way: typed 179.9° W, collar at 179.9° E in zone 60", () => {
  const p = reprojectXY(179.9, 1, 4326, 32660);
  const list = crsCandidatesByLanding(-179.9, 1, [{ x: p.x, y: p.y }]);
  assert.equal(list[0].code, 32660);
  assert.equal(list[0].km, 22);
});

test("the place offset across the date line, both ways; equivalent longitudes; a normal pair", () => {
  assert.deepEqual(offsetFrom({ lon: 179.9, lat: 0 }, { lon: -179.9, lat: 0 }), { km: 22, dir: "E" });
  assert.deepEqual(offsetFrom({ lon: -179.9, lat: 0 }, { lon: 179.9, lat: 0 }), { km: 22, dir: "W" });
  assert.deepEqual(offsetFrom({ lon: 180, lat: 10 }, { lon: -180, lat: 10 }), { km: 0, dir: "N" });
  assert.deepEqual(offsetFrom({ lon: -121, lat: 52 }, { lon: -120, lat: 52 }), { km: 68, dir: "E" });
});

test("collar spread across the date line: two collars 11 km apart are not 40,000 km apart", () => {
  const a = reprojectXY(179.95, 1, 4326, 32601), b = reprojectXY(-179.95, 1, 4326, 32601);
  const s = collarSpread([{ x: a.x, y: a.y }, { x: b.x, y: b.y }], 32601);
  assert.deepEqual(s, { far: 0, total: 2, km: 0 });
  const far = collarSpread([{ x: a.x, y: a.y }, { x: b.x, y: b.y }], 32601, 5); // the median of two is the eastern one: the other is 11 km off
  assert.equal(far.far, 1);
  assert.equal(far.km, 11);
});

test("the CRS dialog's distance from the typed place uses the same difference", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/components/ProjectCrsModal.jsx", import.meta.url), "utf8");
  assert.match(src, /const kmFromStated = [^\n]*lonDelta\(at\.lon, landing\.lon\)/);
  assert.doesNotMatch(src, /landing\.lon - at\.lon/);
});
