// TASKS.csv #4166 (from #4160) — the online fetches (Copernicus / SRTM terrain, satellite and spectral imagery, web layers) and IGRF / grid north
// were located through project.epsg, which is the placeholder EPSG:3156 while the project's CRS is not chosen (crsSet false). The pickers asked
// for the CRS first (#615), but the area lists, the default area, the fetch itself, the drawn-area picker, Macrostrat after the dialog, the
// index layer's scene colour and the RTP declination did not. Now nothing is located and no request is built while the CRS is not chosen: the
// Project CRS dialog opens, and the step runs again once it is set. #614's wrong-zone re-fetch (an explicit EPSG) still goes through.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fetchTargetEpsg, fetchAreasFor, fetchAreaChoices } from "../src/lib/fetchAreas.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const unset = { epsg: 3156, crsSet: false }, set = { epsg: 32610, crsSet: true };

test("#4166: the fetch CRS is never the placeholder", () => {
  assert.equal(fetchTargetEpsg(unset), null);
  assert.equal(fetchTargetEpsg(set), 32610);
  assert.equal(fetchTargetEpsg({ epsg: 26909 }), 26909, "a project from before #615 counts as chosen");
  assert.equal(fetchTargetEpsg(unset, null, { epsg: 28350 }), 28350, "a tied local grid fetches through its tie (#2648)");
  assert.equal(fetchTargetEpsg(set, 32609), 32609, "#614's re-fetch in the better zone");
  assert.equal(fetchTargetEpsg(unset, 32609), 32609);
  assert.equal(fetchTargetEpsg(null), null);
});

test("#4166: no area is located (lonLatOf never called) while the project's CRS is not chosen", async () => {
  const collars = [{ hole_id: "DH-23-001", x: 500000, y: 5500000 }, { hole_id: "DH-23-002", x: 500400, y: 5500300 }];
  const choices = fetchAreaChoices({ collars, survey: [], surfaceSamples: [], terrain: null, rasters: [], boundaries: [], mapLayers: [] });
  assert.ok(choices.length > 0, "there is something to locate");
  let calls = 0;
  const lonLatOf = async (x, y) => { calls++; return { lon: -123 + (x - 500000) / 1e5, lat: 49.6 + (y - 5500000) / 1e5 }; };
  assert.deepEqual(await fetchAreasFor(unset, null, choices, lonLatOf, collars), []);
  assert.equal(calls, 0, "nothing located through the placeholder");
  const opts = await fetchAreasFor(set, null, choices, lonLatOf, collars);
  assert.ok(opts.length > 0 && calls > 0, "once chosen, the areas are located");
});

test("#4166: every terrain / imagery / IGRF way in goes through the fetch CRS, and the fetches refuse before building a request", () => {
  const g = (read("../src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule")), r = read("../src/modules/RasterModule.jsx");
  // terrain (Copernicus / SRTM)
  assert.match(g, /const lonLatOf = \(x, y\) => \{ const tie = tieOf\(project\); if \(!tie\) \{ const e = fetchTargetEpsg\(project\); return e \? toLonLat\(x, y, e\) : Promise\.resolve\(null\); \}/);
  assert.match(g, /if \(!fetchTargetEpsg\(project, null, tieOf\(project\)\)\) return null; \/\/ #4166 — no area is located/, "the default area");
  assert.match(g, /const buildFetchAreas = async \(\) => fetchAreasFor\(project, tieOf\(project\),/);
  const run = g.slice(g.indexOf("const runSrtmFetch = async"), g.indexOf("const plan = planTerrainFetch(bboxLonLat"));
  assert.match(run, /const targetEpsg = fetchTargetEpsg\(project, epsgOverride, tie\);/);
  assert.ok(run.indexOf("if (!targetEpsg) {") > 0 && run.indexOf("if (!targetEpsg) {") < run.indexOf("askConfirm("), "refused before the replace question and the fetch");
  assert.match(g, /if \(project\?\.crsSet === false && !tieOf\(project\)\) \{ \/\/ #2648[^\n]*\n\s+const chosen = await ensureProjectCrs\(project, tr\("Terrain is downloaded/, "the picker: the dialog first (#615)");
  assert.match(g, /if \(!fetchTargetEpsg\(project, null, tieOf\(project\)\)\) \{ if \(await ensureProjectCrs\(project, ""\)\) setTimeout\(\(\) => openProjAreaRef\.current\?\.\(\), 0\); return; \}/, "Limit to a drawn area…");
  assert.match(g, /onClick=\{\(\) => openProjArea\(\)\}/);
  assert.match(g, /setTimeout\(\(\) => openMacrostratRef\.current\?\.\(\), 0\); return; \}/, "Macrostrat re-opens on the next render");
  assert.match(g, /runSrtmFetch\(\[[^\n]*\], better\.code\)/, "#614's re-fetch passes the better zone");
  // imagery
  assert.match(r, /const lonLatOf = \(x, y\) => \{ const tie = tieOf\(project\); if \(!tie\) \{ const e = fetchTargetEpsg\(project\);/);
  assert.match(r, /if \(!collars\.length \|\| !fetchTargetEpsg\(project, null, tieOf\(project\)\)\) return null;/);
  assert.match(r, /const buildSatAreaOptions = async \(\) => fetchAreasFor\(project, tieOf\(project\),/);
  const sat = r.slice(r.indexOf("const runSatFetch = async"), r.indexOf("setSatPickerOpen(false);", r.indexOf("const runSatFetch = async")));
  assert.match(sat, /const satTarget = fetchTargetEpsg\(project, null, tieOf\(project\)\);\n\s+if \(!satTarget\) \{/, "refused before anything starts");
  assert.match(r, /targetEpsg: satTarget \/\* #4166 \*\//);
  assert.match(r, /if \(!fetchTargetEpsg\(project, null, tieOf\(project\)\)\) \{ const chosen = await ensureProjectCrs\(project, imageryCrsFirst\(\)\); if \(chosen\) setTimeout\(\(\) => showSceneColourRef\.current\?\.\(r\), 0\); return; \}/);
  assert.match(r, /targetEpsg: fetchTargetEpsg\(project, null, tie\) \/\* #4166 \*\//, "the scene's colour picture");
  // IGRF and the RTP declination's grid north
  assert.match(r, /const fillIgrf = async \(r\) => \{\n\s+if \(!fetchTargetEpsg\(project, null, tieOf\(project\)\)\) \{ const chosen = await ensureProjectCrs\(project, crsFirstFor\(\)\); if \(chosen\) setTimeout\(\(\) => fillIgrfRef\.current\?\.\(r\), 0\); return; \}/);
  const rtp = r.slice(r.indexOf("const runFilter = async"), r.indexOf("const d = gridDeclination(D, cx, cy, project?.epsg);"));
  assert.match(rtp, /if \(!fetchTargetEpsg\(project, null, tieOf\(project\)\)\) \{[^\n]*\n\s+if \(ov\) \{ setError\(\{ info: false, text: crsFirstFor\(\) \}\); return; \}\n\s+const chosen = await ensureProjectCrs\(project, crsFirstFor\(\)\);/);
  assert.match(r, /showSceneColourRef\.current = showSceneColour; fillIgrfRef\.current = fillIgrf; runFilterRef\.current = runFilter;/);
});
