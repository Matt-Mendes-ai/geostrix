// TASKS.csv #4293 part b — the reaches taken from the drill spacing get their ceilings, and Estimation says how far a search reaches past a few drill sites. Main's rules (2026-11-30): subcrop reach at most
// 250 m, Evidence reach at most 1 km, the halo stays 1 km, terrain none; Estimation / grade shell search NO hard ceiling (a wide-spaced porphyry legitimately searches further than a vein): when
// the drilling is sparse (fewer than 5 drill sites) one short sentence says how far the search reaches past the holes. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { defaultReach, SUBCROP_REACH_CEIL_M } from "../src/lib/subcropOutlines.js";
import { pickDefaultReachM, EVIDENCE_REACH_CEIL_M } from "../src/lib/evidenceSources.js";
import { autoHaloParams } from "../src/lib/viewer/geomathModelling.js";
import { searchFromSpacingM } from "../src/lib/holeSpacing.js";
import { siteYardstick } from "../src/lib/siteYardstick.js";

const col = (pts) => pts.map(([x, y], i) => ({ hole_id: "H" + i, x, y }));
const KENDAL = col([[0, 0], [0, 0], [500, 0], [505, 5], [250, 430]]);
const FANS = col([0, 1, 2, 3, 4].flatMap((k) => [[k * 300, 0], [k * 300 + 2, 1]]));
const GRID40 = col(Array.from({ length: 25 }, (_, i) => [(i % 5) * 40, Math.floor(i / 5) * 40]));
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the subcrop reach stops at 250 m: 995 m on 3 pads, 600 m on the fans, and a 40 m grid keeps its 80 m", () => {
  assert.equal(SUBCROP_REACH_CEIL_M, 250);
  assert.equal(defaultReach(KENDAL), 250);
  assert.equal(defaultReach(FANS), 250);
  assert.equal(defaultReach(GRID40), 80);
  assert.equal(defaultReach([{ x: 0, y: 0 }]), 50, "one hole: as before");
});

test("the Evidence reach stops at 1 km; a small grid and one hole are as before", () => {
  assert.equal(EVIDENCE_REACH_CEIL_M, 1000);
  assert.equal(pickDefaultReachM(8300, 497), 1000, "3 x 497 m was 1,491 m");
  assert.equal(pickDefaultReachM(8290, 188), 564, "Woodjam: three hole spacings, not 8.3 km");
  assert.equal(pickDefaultReachM(200, 188), 200);
  assert.equal(pickDefaultReachM(8290, null), 8290, "one hole: no spacing to go on");
});

test("the halo and the search keep what they had: the halo's 1 km, the search no ceiling", () => {
  assert.equal(autoHaloParams(col([[0, 0], [5000, 0], [10000, 0]])).radius, 1000);
  assert.equal(searchFromSpacingM(siteYardstick(KENDAL).spacingM), 1240, "2.5 x 496.5 m, as before: a typed or wide-spaced search is not capped");
  assert.equal(searchFromSpacingM(4000), 10000);
});

test("Estimation says how far the search reaches past a few drill sites: one sentence, under 5 sites, in every language", () => {
  const m = read("../src/components/GradeEstimationModal.jsx");
  assert.match(m, /import \{ SPARSE_SITES \} from "\.\.\/lib\/siteYardstick\.js";/);
  assert.match(m, /const sitesLong = spacing && \[[\s\S]{0,900}?spacing\.sites < SPARSE_SITES && searchRadius > 0 && tr\("\{sites\} drill sites: the search reaches \{r\} m past the holes\.", \{ sites: spacing\.sites, r: Math\.round\(searchRadius\) \}\)/);
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    const v = d["{sites} drill sites: the search reaches {r} m past the holes."];
    assert.ok(v && v.includes("{sites}") && v.includes("{r}"), l);
  }
});
