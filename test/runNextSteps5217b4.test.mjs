// TASKS.csv #5217 B4 — a run's next step is said only where the user can take it, and where it does what it says. Made-up drilling.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spacingStep, unestimatedStep, noneInsideNotice } from "../src/modules/viewer/runNextSteps.js";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { estimateDenseGrid } from "../src/lib/estimation.js";
import { farFromSamples } from "../src/lib/haloSupport.js";
import { anisoScales, anisoWarpPoint, invScales } from "../src/lib/viewer/geomathModelling.js";
import { nothingLeftParts } from "../src/lib/modellingNothingLeft.js";
import { shellBlockModel } from "../src/lib/lastShellCells.js";
import * as shellCells from "../src/lib/lastShellCells.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the search distance is named only when the run would keep such a search", () => {
  assert.equal(spacingStep(50, 20), "Set Search (m) to 50 or less to leave that part out.");
  assert.equal(spacingStep(75.6, 20), "Set Search (m) to 75 or less to leave that part out.", "rounded down, never past the distance");
  assert.equal(spacingStep(50, 34), "", "1.5 cells is past it: the run would raise the search again");
  assert.equal(spacingStep(0, 20), "");
});

test("with a geology trend too, a search at that distance leaves nothing farther than it", () => {
  let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z); return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  let runs = 0, control = 0;
  for (let t = 0; t < 4; t++) {
    const sp = 70 + rnd() * 60, pts = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const top = 20 + rnd() * 80, len = 8 + rnd() * 25;
      for (let z = 1; z < 130; z += 5) pts.push({ x: i * sp + rnd() * 20, y: j * sp + rnd() * 20, z: -z, value: z >= top && z < top + len ? 1 : 0 });
    }
    const major = unit({ x: rnd() - 0.5, y: rnd() - 0.5, z: rnd() - 0.5 }), semiMajor = unit(cross(major, unit({ x: rnd() - 0.5, y: rnd() - 0.5, z: rnd() - 0.5 }))), basis = { major, semiMajor, minor: cross(major, semiMajor) };
    const scl = anisoScales({ major: 3 + rnd() * 2, semiMajor: 1.5, minor: 1 }), center = { x: sp, y: sp, z: -60 };
    const warped = pts.map((p) => anisoWarpPoint(p, center, basis, scl)), cell = 28, d = 50;
    const far = (radius) => { // as the run does it: search radius * scales.major on the warped points, "far" measured back in real metres
      const inside = warped.filter((p) => p.value >= 0.5), pad = radius * scl.major;
      const mm = (k) => [Math.min(...inside.map((p) => p[k])) - pad, Math.max(...inside.map((p) => p[k])) + pad];
      const [xmin, xmax] = mm("x"), [ymin, ymax] = mm("y"), [zmin, zmax] = mm("z");
      const g = estimateDenseGrid(warped, { bounds: { xmin, xmax, ymin, ymax, zmin, zmax }, cellSize: { dx: cell, dy: cell, dz: cell }, method: "idw2", searchRadius: radius * scl.major, minSamples: 1, maxSamples: 16, minHoles: 1 });
      return farFromSamples(g.values, g.nx, g.ny, g.nz, g.origin, g.cellSize, 0.5, pts, d, { toReal: (q) => anisoWarpPoint(q, center, basis, invScales(scl)) });
    };
    const at = far(d), past = far(d * 3);
    assert.ok(at.inside > 0, "there is a body to measure");
    assert.equal(at.far, 0, "nothing farther than the search");
    runs++; if (past.far > 0) control++;
  }
  assert.ok(runs === 4 && control > 0, "and a longer search does reach farther, so the measure can see it");
});

test("composites left out: only what the pane's own boxes reach", () => {
  assert.equal(unestimatedStep({ minHoles: 2, searchM: 100, envelope: false }), "Min holes 1 or a wider search may take more of them in.");
  assert.equal(unestimatedStep({ minHoles: 2, searchM: 0, envelope: false }), "Min holes 1 may take more of them in.", "no search radius to widen");
  assert.equal(unestimatedStep({ minHoles: 1, searchM: 100, envelope: false }), "A wider search may take more of them in.");
  assert.equal(unestimatedStep({ minHoles: 1, searchM: 0, envelope: false }), "");
  assert.equal(unestimatedStep({ minHoles: 3, searchM: 100, envelope: true }), "", "an envelope uses neither box");
});

test("a shell holding none of its composites is an error, as a partial miss is", () => {
  for (const minHoles of [1, 2]) {
    const n = noneInsideNotice({ label: "Au", above: 12, cutoff: 1, unit: "g/t", minHoles, outside: 0, noData: 12 });
    assert.equal(noticeLevel(n), "error");
    assert.match(noticeText(n), /contains NONE of the 12 composite/);
  }
  assert.match(read("src/modules/viewer/modellingRuns.js"), /inShell\.inside === 0\) setNotices\(\(p\) => \[\.\.\.p, noneInsideNotice\(/);
});

test("nothing left to model names the units; why each was left out is behind More", () => {
  const r = [{ kind: "tooFew", label: "Top of A", before: 1, after: 1 }, { kind: "empty", label: "Top of B" }];
  const p = nothingLeftParts(r);
  assert.equal(p.what, "Nothing left to model: Top of A, Top of B.");
  assert.match(p.details.message, /Top of A: it has 1 contact point.*Top of B: it has no contact points/);
  assert.deepEqual(nothingLeftParts([]), { what: "Nothing left to model: no unit has contact points to use." });
});

test("a grade shell that cannot go into blocks: the pane's words name no AI tool, and the tools keep their English", () => {
  const box = { nx: 1, ny: 1, nz: 1, origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 1, dy: 1, dz: 1 }, idx: [], value: [], envelope: false };
  const rec = { key: "k", surfaceId: "s", name: "Au shell", element: "Au", unit: "g/t", cutoff: 1, warped: false, boxes: [box] };
  const surfaces = [{ id: "s", name: "Au shell" }];
  const cases = [
    [shellBlockModel(null), "No grade shell has been built in this session. Build the grade shell again."],
    [shellBlockModel(rec, { surfaces: [] }), "The last grade shell (\"Au shell\") has been removed. Build the grade shell again."],
    [shellBlockModel({ ...rec, warped: true }, { surfaces }), "\"Au shell\" was built along a structural trend, on a grid that is not a block grid. Estimate grade into a block model instead."],
    [shellBlockModel(rec, { surfaces }), "\"Au shell\" has no cells at or above its cut-off. Lower the cut-off and build it again."],
    [shellBlockModel({ ...rec, boxes: [{ ...box, idx: [0, 1], value: [2, 2] }] }, { surfaces, maxCells: 1 }), "\"Au shell\" has 2 cells, over the 1 a block model takes here. Build it with larger cells."],
  ];
  for (const [r, line] of cases) {
    assert.equal(r.ok, false);
    const n = shellCells.refusedNotice(r);
    assert.equal(noticeText(n), line);
    assert.equal(noticeLevel(n), "error");
    assert.doesNotMatch(noticeText(n), /build_grade/);
  }
  assert.match(cases[0][0].error, /build_grade_shell/, "the tool's own answer is unchanged");
  assert.match(read("src/modules/viewer/panes/GradeShellPane.jsx"), /C\.refusedNotice\(r\)/);
});

test("the advice that depends on the dialog is chosen there", () => {
  assert.match(read("src/modules/viewer/domainUpdateRun.js"), /next: iso > 0\.5 \? tr\("Try a lower cut-off, a shorter New data reach \(m\) or a lower Probability\."\) : tr\("Try a lower cut-off or a shorter New data reach \(m\)\."\)/);
  const run = read("src/modules/viewer/modellingRuns.js");
  assert.match(run, /next: belowDl\.share < 1 \? tr\("Set a cut-off above \{dl\} \{unit\}\."/);
  assert.match(run, /spacingStep\(auto\.spacing, cell\)/);
  assert.match(run, /spacingStep\(farLogs\.dist, cell\)/);
});
