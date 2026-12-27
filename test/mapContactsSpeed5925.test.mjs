// TASKS.csv #5925 (review of 2026-12-27) — a map of one unit answers at once (it meets no other unit), and one odd polygon among 1,600 costs no more than a map of two units: a point is
// tried against the polygons in its band of northings, not against all of them. Made-up squares, 40 x 40 of 100 m.
import test from "node:test";
import assert from "node:assert/strict";
import { extractMapContacts } from "../src/lib/mapLayers.js";

const square = (unit, x, y, w, hgt = w) => ({ attributes: { UNIT: unit }, parts: [[[x, y], [x + w, y], [x + w, y + hgt], [x, y + hgt], [x, y]]] });
const layerOf = (features) => ({ id: "map", geomType: "polygon", styleField: "UNIT", features });
const field = (unit) => layerOf(Array.from({ length: 1600 }, (_, k) => square(unit(k), (k % 40) * 100, Math.floor(k / 40) * 100, 100)));
test("#5925 one unit has no contact and nothing is searched; one odd polygon is not compared with all 1,600", () => {
  assert.deepEqual(extractMapContacts(field(() => "A"), "UNIT"), { contacts: [], diagnostics: { samples: 0, contactSamples: 0, overlapSamples: 0 } });
  assert.deepEqual(extractMapContacts(layerOf([]), "UNIT").contacts, []);
  const time = (l) => Math.min(...[0, 1, 2].map(() => { const t = performance.now(); extractMapContacts(l, "UNIT"); return performance.now() - t; }));
  const odd = field((k) => (k === 820 ? "B" : "A")), two = field((k) => ((k + Math.floor(k / 40)) % 2 ? "B" : "A"));
  const r = extractMapContacts(odd, "UNIT"); assert.equal(r.contacts.length, 1); assert.ok(Math.abs(r.contacts[0].lengthM - 400) < 60, String(r.contacts[0].lengthM));
  const a = time(odd), b = time(two); assert.ok(a < 6 * b, `${a.toFixed(0)} ms against ${b.toFixed(0)} ms (15 times before)`);
});

test("#5925 overlapping polygons: still the one drawn under the point, whichever band of the map it is in", () => {
  const under = [square("HOST", 0, 0, 1000), square("OTHER", 0, 1000, 1000), square("LOW", 300, 300, 100), square("DYKE", 320, 250, 20, 1500)]; // the dyke crosses both, and LOW, all drawn before it
  const r = extractMapContacts(layerOf(under), "UNIT"), of = (k) => r.contacts.find((c) => c.key === k)?.lengthM || 0;
  assert.ok(of("DYKE|HOST") > 1250 && of("DYKE|LOW") > 150 && of("DYKE|OTHER") > 1400, JSON.stringify(r.contacts.map((c) => [c.key, Math.round(c.lengthM)])));
});
