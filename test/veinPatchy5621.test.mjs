// TASKS.csv #5621 — a patchy vein unit: cut by some holes and not by others between them. The test of #5585's third round: of the four nearest holes through
// the vein's plane to each hole that cut it, under half cut it too (mean share), with 8 cutting holes or more. Made-up holes only.
import test from "node:test";
import { readFileSync } from "node:fs";
import { provenanceLines } from "../src/lib/meshExport.js";
import assert from "node:assert/strict";
import { buildVeinModel } from "../src/lib/vein.js";
import { neighbourShare, patchyHoles, veinPlaneHoles, holeGroups, PATCHY } from "../src/lib/veinExtent.js";

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// an 8 x 8 drilling pattern at 50 m, each hole moved up to 10 m; hit(u, v, r) says whether it cut the unit
const layout = (seed, hit) => { const r = rng(seed), out = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const u = i * 50 + 20 * r() - 10, v = j * 50 + 20 * r() - 10; out.push({ u, v, hit: hit(u, v, r) }); } return out; };

test("the numbers of the study: 4 nearest, under half, 8 cutting holes or more", () => {
  assert.deepEqual(PATCHY, { nearest: 4, share: 0.5, minHits: 8 });
  const line = (hits) => [...hits].map((c, i) => ({ u: i * 10 + i * i * 0.01, v: 0, hit: c === "x" }));
  assert.equal(neighbourShare(line("xxxxx")), 1);
  assert.equal(neighbourShare(line("x....")), 0);
  assert.equal(neighbourShare([]), 1);
  const alternate = line("x.x.x.x.x.x.x.x.");
  assert.ok(neighbourShare(alternate) < 0.5 && patchyHoles(alternate));
  assert.equal(patchyHoles(line("x.x.x.x.x.x.x.")), false); // 7 cutting holes: too few to say
});

test("a lens is not patchy, a unit that comes and goes from hole to hole is", () => {
  let lenses = 0, flaggedLenses = 0, patches = 0, flaggedPatches = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const lens = layout(seed, (u, v) => ((u - 175) / 160) ** 2 + ((v - 175) / 100) ** 2 < 1), patchy = layout(seed + 500, (u, v, r) => r() < 0.35);
    lenses++; if (patchyHoles(lens)) flaggedLenses++;
    patches++; if (patchyHoles(patchy)) flaggedPatches++;
  }
  assert.ok(flaggedLenses <= 0.1 * lenses, `${flaggedLenses} of ${lenses} lenses`); // the study's mark
  assert.ok(flaggedPatches >= 0.8 * patches, `${flaggedPatches} of ${patches} patchy units`); // the study's mark
});

// vertical holes on a flat 2 m vein at elevation 0; every second hole of a 6 x 6 grid cut it
const TOP = 100;
const hole = (id, x, y) => ({ hole_id: id, pts: [{ md: 0, x, y, z: TOP }, { md: 200, x, y, z: TOP - 200 }] });
const all = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) all.push({ id: `DH-${i}${j}`, x: i * 40, y: j * 40, vein: (i + j) % 2 === 0 });
const traces = all.map((h) => hole(h.id, h.x, h.y));
const used = all.filter((h) => h.vein).map((h) => ({ holeId: h.id, hw: { x: h.x, y: h.y, z: 1 }, fw: { x: h.x, y: h.y, z: -1 } }));
const veinRows = used.map((i) => ({ hole_id: i.holeId, from: TOP - 1, to: TOP + 1 }));
const loggedRows = all.map((h) => ({ hole_id: h.id, from: 0, to: 200 }));

test("the holes of a vein's plane: those it was built from, and those logged through it without it", () => {
  const model = buildVeinModel(used, { planar: true }), H = veinPlaneHoles(model, traces, { used, veinRows, loggedRows });
  assert.equal(H.filter((h) => h.hit).length, 18);
  assert.equal(H.filter((h) => !h.hit).length, 18);
  assert.ok(patchyHoles(H));
  // a hole with no log where it crosses says nothing
  const unlogged = veinPlaneHoles(model, traces, { used, veinRows, loggedRows: loggedRows.map((r) => ({ ...r, to: 50 })) });
  assert.equal(unlogged.filter((h) => !h.hit).length, 0);
  // vein logged there but left out of the build: neither cut nor barren
  const left = veinPlaneHoles(model, traces, { used, veinRows: loggedRows.map((r) => ({ hole_id: r.hole_id, from: TOP - 1, to: TOP + 1 })), loggedRows });
  assert.equal(left.filter((h) => !h.hit).length, 0);
  // a curved sheet reads its midplane from the intercepts around: the same flat vein gives the same holes
  assert.equal(veinPlaneHoles(buildVeinModel(used), traces, { used, veinRows, loggedRows }).length, 36);
});

// two patchy drilled areas far apart: both facts hold
test("patchy and in groups apart: the patchy line, the groups in its tooltip, both in the export", async () => {
  const two = [0, 2000].flatMap((dx) => all.map((h) => ({ ...h, id: `${h.id}-${dx}`, x: h.x + dx })));
  const u = two.filter((h) => h.vein).map((h) => ({ holeId: h.id, hw: { x: h.x, y: h.y, z: 1 }, fw: { x: h.x, y: h.y, z: -1 } }));
  const model = buildVeinModel(u, { planar: true });
  assert.ok(holeGroups(model).n > 1);
  assert.ok(patchyHoles(veinPlaneHoles(model, two.map((h) => hole(h.id, h.x, h.y)), { used: u, veinRows: u.map((i) => ({ hole_id: i.holeId, from: TOP - 1, to: TOP + 1 })), loggedRows: two.map((h) => ({ hole_id: h.id, from: 0, to: 200 })) })));
  const pane = readFileSync(new URL("../src/modules/viewer/panes/VeinParts.jsx", import.meta.url), "utf8");
  assert.match(pane, /data-vein-patchy="" title=\{groups \|\| undefined\}/);
  const out = provenanceLines("Vein solid", { tool: "vein", construction: "midplane", target: "V1", holeGroups: 2, joinSearchM: 900, patchyUnit: true }).join("\n");
  assert.match(out, /Holes in 2 groups/);
  assert.match(out, /A patchy unit/);
});
