// TASKS.csv #2244 — 'Convert heights to elevations (terrain + height)' did nothing, silently, on a project with no terrain. The button is
// disabled with no terrain, and a visible line now says what it needs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

test("disabled without a terrain, and said under it", () => {
  const src = geophysicsSource();
  assert.match(src, /<button className="gs-btn gs-btn--block" style=\{\{ marginBottom: 0 \}\} type="button" disabled=\{!terrain\} onClick=\{\(\) => convertAgl\(key, g\)\}/);
  assert.match(src, /\{meta\.zMeaning === "agl" && <>[^]*?\{!terrain && <div className="cp-note">/);
  assert.match(src, /tr\("Needs a terrain: load or build one under Maps > Terrain \(a DEM, a fetch, or the project's own collars\)\."\)/);
});
