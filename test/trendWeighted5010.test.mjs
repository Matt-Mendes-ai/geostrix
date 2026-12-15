// TASKS.csv #5010 (Codex audit 33, GS-357) — with Terzaghi ticked on core picks, switching to outcrop readings (no hole attitude) left the
// mean unweighted, but "Use as trend" still named and flagged it "Terzaghi-weighted" from the checkbox's state. The saved name and flag
// (and the figure caption) now follow the weighting actually done on the readings shown. Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fisherStats, DEFAULT_TERZAGHI_MAX_WEIGHT } from "../src/lib/stereonet.js";
import { trendWeighted, stereonetTrendName } from "../src/lib/stereonetGroups.js";
import { stereonetFurniture } from "../src/lib/figureFurniture.js";

const tz = { enabled: true, maxWeight: DEFAULT_TERZAGHI_MAX_WEIGHT };
const outcrop = [0, 1, 2, 3].map(() => ({ dip: 60, azimuth: 90, outcrop: true }));
const core = [{ dip: 60, azimuth: 90, holeAz: 0, holeDip: -60 }, { dip: 62, azimuth: 95, holeAz: 0, holeDip: -60 }, { dip: 58, azimuth: 85, holeAz: 0, holeDip: -60 }];

test("core to outcrop-only: correction ticked, nothing weighted, so the trend is not called weighted; mixed stays weighted", () => {
  const s = fisherStats(outcrop, { terzaghi: tz });
  assert.equal(s.terzaghi.applied, true); // the option was on…
  assert.equal(trendWeighted(s), false); // …but no reading was weighted
  assert.doesNotMatch(stereonetTrendName({ terzaghi: trendWeighted(s), dip: s.meanDip, azimuth: s.meanDipDir, label: null }), /Terzaghi/);
  const cap = stereonetFurniture({ view: "stereonet", plotted: 4, filtered: 4, total: 7, source: "surface", stats: s, types: [] }).caption.join(" | ");
  assert.match(cap, /Not Terzaghi-weighted/);
  const mixed = fisherStats([...core, ...outcrop], { terzaghi: tz });
  assert.equal(trendWeighted(mixed), true);
  assert.equal(trendWeighted(fisherStats(core, {})), false);
});

test("wired: Use as trend names and flags the trend from the weighting done", () => {
  const m = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(m, /onUseAsTrend\(\{ azimuth: stats\.meanDipDir, dip: stats\.meanDip, terzaghi: trendWeighted\(stats\), name: stereonetTrendName\(\{ terzaghi: trendWeighted\(stats\),/);
  assert.doesNotMatch(m, /terzaghi: !!terzaghiOn/);
});
