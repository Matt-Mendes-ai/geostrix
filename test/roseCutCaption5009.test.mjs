// TASKS.csv #5009 (Codex audit 33, GS-356) — three planes at 65°/090° and three at 5°/270° with "Dips of at least 50°": the rose drew three
// readings, but the saved figure's caption said 6 of 6 plotted, a mean near 30° and the weighting of all six. The rose figure's counts, mean
// and weighting now come from the readings its cut-off keeps (roseCut, lib/stereonet.js). Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { roseCut, roseDiagramBins } from "../src/lib/stereonet.js";
import { stereonetFurniture } from "../src/lib/figureFurniture.js";

const picks = [...[0, 1, 2].map(() => ({ dip: 65, azimuth: 90 })), ...[0, 1, 2].map(() => ({ dip: 5, azimuth: 270 }))];

test("six readings, a 50° cut-off: the caption reads 3 of 3 plotted and the 65° mean the rose shows", () => {
  const c = roseCut(picks, 50, null);
  assert.deepEqual([c.rows.length, c.plotted], [3, 3]);
  assert.equal(Math.round(c.stats.meanDip), 65);
  const rose = roseDiagramBins(c.rows, { binSizeDeg: 10, mode: "dipdir" });
  const cap = stereonetFurniture({ view: "rose", roseMode: "dipdir", roseBin: 10, roseMinDip: 50, roseN: rose.n, plotted: c.plotted, filtered: c.rows.length, total: 6, source: "surface", stats: c.stats, types: [] }).caption.join(" | ");
  assert.match(cap, /n = 3 of 3 picks plotted \(6 in all\)/);
  assert.match(cap, /Mean plane 65\.0° \/ 90\.0°/);
  assert.equal(roseCut(picks, 0, null), null); // no cut-off: the dialog's own set
});

test("wired: the rose and the saved figure use the cut-off's readings and statistics", () => {
  const m = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const cut = useMemo\(\(\) => \(view === "rose" \? roseCut\(filtered, roseMinDip, terzaghi\) : null\), \[view, filtered, roseMinDip, terzaghi\]\);/);
  assert.match(m, /roseDiagramBins\(cut \? cut\.rows : filtered,/);
  assert.match(m, /plotted: cut \? cut\.plotted : plotted, filtered: cut \? cut\.rows\.length : filtered\.length,/);
  assert.match(m, /stats: cut \? cut\.stats : stats, shape: \(cut \? cut\.fabric : fabric\)\?\.shape,/);
});
