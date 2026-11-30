// TASKS.csv #4197 — the rest of #4191's StrixViewer slips (Kendal review): (2) raster names that differ only in their middle, (9) the fence series' placeholder
// azimuth, (10) a collar's dip in Identify, (11) a level plan above or below the drilling, (12) percentile classes with no value. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nameTail } from "../src/lib/middleName.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(2) a grid name of 13-24 characters keeps its last token whole, so names of one survey differ in the row", () => {
  assert.equal(nameTail("Survey_A_TMI_25m.grd"), "_TMI_25m.grd");
  assert.equal(nameTail("Survey_A_RTP_25m.grd"), "_RTP_25m.grd");
  assert.equal(nameTail("short.tif"), "");
  assert.equal(nameTail("bathurst_megatem_all_cond.GRD"), "tem_all_cond.GRD", "over 24 characters: the last 16, as before (#2852)");
});

test("(9) too few holes to read drill lines: the fence series says so instead of proposing 0° in silence", () => {
  assert.match(src("modules/viewer/drillLines.js"), /: \(collars\?\.length \? tr\("Too few holes for drill lines: set the azimuth\."\) : ""\)/);
});

test("(10) Identify prints a collar's dip as every hole's dip is printed (negative down)", () => {
  assert.match(src("lib/viewer/identify.js"), /own\[di\] = \["dip", `\$\{dipPrinted\(c\.dip, \{ downPositive: true \}\)\}°`\]/);
});

test("(11) a level plan with no pierce point says when the level is above or below the drilling", () => {
  const s = src("components/LevelPlanWindow.jsx");
  assert.match(s, /const statusText = statusText0 \+ \(pierceCount \? "" : Number\(rl\) > drillZ\.hi \? " " \+ tr\("Above the drilling \(top collar \{z\} m\)\."/);
  assert.match(s, /tr\("Below the drilling \(deepest end \{z\} m\)\."/);
});

test("(12) with one population the percentile classes give their values", async () => {
  const s = src("lib/anomalyMap.js");
  assert.match(s, /if \(pops\.length === 1\) \{ const q = cuts\.map\(\(x\) => quantileSorted\(pops\[0\]\.summary\.sorted, x\)\)/);
});
