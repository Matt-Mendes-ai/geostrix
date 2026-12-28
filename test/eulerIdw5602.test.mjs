// TASKS.csv #5602 — the Euler note said every depth was "good to 15 %": that is only the cut on each solution's formal error. On a synthetic
// gravity sphere at 150 m, gridded at 20 m by IDW, none of the 27 solutions near it came within 15 % (200 m windows, median 104 m).
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { madeByIdw } from "../src/lib/eulerPlace.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const idw = { name: "g", provenance: { tool: "IDW gridding" } }, level = { name: "l", provenance: { tool: "IDW gridding (level set)" } };
const mc = { name: "m", provenance: { tool: "Point survey gridding (minimum curvature with tension)" } };

test("an IDW grid is known by its record, also behind its filters", () => {
  const rtp = { name: "g — RTP", filter: { sourceRaster: "g" } }, up = { name: "g — up", filter: { sourceRaster: "g — RTP" } };
  const all = [idw, level, mc, rtp, up];
  for (const r of [idw, level, rtp, up]) assert.equal(madeByIdw(r, all), true, r.name);
  assert.equal(madeByIdw(mc, all), false);
  assert.equal(madeByIdw({ name: "x", filter: { sourceRaster: "m" } }, all), false);
  assert.equal(madeByIdw({ name: "an imported grid" }, all), false, "nothing is said of a grid with no record");
  assert.equal(madeByIdw({ name: "x", filter: { sourceRaster: "gone" } }, all), false);
  assert.equal(madeByIdw(null, all), false);
});

test("two rasters that name each other do not loop", () => {
  const a = { name: "a", filter: { sourceRaster: "b" } }, b = { name: "b", filter: { sourceRaster: "a" } };
  assert.equal(madeByIdw(a, [a, b]), false);
});

test("the note claims no accuracy, and the form warns before an IDW grid is used", () => {
  const src = (read("src/modules/RasterModule.jsx") + moved("RasterModule"));
  assert.doesNotMatch(src, /good to 15/);
  assert.match(src, /filt\.kind === "euler" && \(<>(?:(?!<\/>)[\s\S])*\{madeByIdw\(fr, rasters\) && <Note warn>/);
});
