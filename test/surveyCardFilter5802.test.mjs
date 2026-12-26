// TASKS.csv #5802 — a survey card offered "Filter…" on a radiometric grid, and the Maps step it led to had every filter off (they are for magnetic
// and gravity grids, as the gridding note says). The chip is now on the grids a filter takes.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("#5802 the card's Filter… is on magnetic, gravity and unnamed grids, not on radiometric or EM ones", async (t) => {
  const cache = path.join(root, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-card5802-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "card.mjs");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { canFilter } from "./SurveyCard.jsx";', resolveDir: path.join(root, "src", "components") }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", packages: "external", loader: { ".js": "jsx" }, define: { "import.meta.env.DEV": "false" }, logLevel: "silent" }).outputFiles[0].text);
  const { canFilter } = await import(pathToFileURL(out).href);
  const grid = { nx: 2, ny: 2 }, surveys = { k: { method: "rad_k" }, m: { method: "mag" } };
  for (const m of ["mag", "mag_rtp", "grav", undefined]) assert.equal(canFilter({ grid, surveyMethod: m }, surveys), true, String(m));
  for (const m of ["rad_k", "rad_u", "rad_tc", "em_cond", "mt_rho"]) assert.equal(canFilter({ grid, surveyMethod: m }, surveys), false, m);
  // gridded from points before the raster kept its method: the survey's stands
  assert.equal(canFilter({ grid, provenance: { survey: "k" } }, surveys), false);
  assert.equal(canFilter({ grid, provenance: { survey: "m" } }, surveys), true);
  assert.equal(canFilter({ grid, geochem: {} }, surveys), false);
  assert.match((await import("node:fs")).readFileSync(path.join(root, "src", "modules", "GeophysicsModule.jsx"), "utf8"), /<SurveyCard [^>]*surveys=\{geophysSurveys\}/);
});
