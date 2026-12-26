// TASKS.csv #5616 — on a long unit the automatic vein Search is 1/20 of its length, far over 1.5 times the hole spacing: one line says both. No solid changes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { buildVeinModel } from "../src/lib/vein.js";
import { veinFarSearch, veinResult } from "../src/lib/paneSteps.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const rows = (n, d) => Array.from({ length: n * 3 }, (_, k) => ({ holeId: `DH-${k}`, from: 99, to: 101, hw: { x: Math.floor(k / 3) * d, y: (k % 3) * d, z: 1 }, fw: { x: Math.floor(k / 3) * d, y: (k % 3) * d, z: -1 } }));
const grid = (list, o) => buildVeinModel(list, { planar: true, dip: 0, dipDir: 90, ...o }).grid;

test("the build gives the usual rule's figure beside the Search it used", () => {
  const long = grid(rows(101, 50)); assert.equal(long.searchRadius, 250); assert.equal(long.usualSearch, 75);
  const short = grid(rows(11, 50)); assert.equal(short.searchRadius, 75); assert.equal(short.usualSearch, 75);
  assert.equal(grid(rows(101, 50), { searchRadius: 250 }).usualSearch, null); // typed
});

const p = { tool: "vein/dyke (midplane + thickness field)", target: "LV", part: "solid", construction: "one midplane", volumeBetweenHolesM3: 100, volumePastHolesM3: 100, searchRadiusM: 250.4, searchUsualM: 75 };
test("the pane, the card and the export have both; not a solid edited or cut since, nor one with no such figure", () => {
  assert.deepEqual(veinFarSearch(p), { searchM: 250, usualM: 75 });
  assert.deepEqual(veinResult([{ params: p }]).far, { searchM: 250, usualM: 75 });
  assert.deepEqual(veinFarSearch({ ...p, holeGroups: 3, joinSearchM: 400 }), { searchM: 250, usualM: 75 });
  for (const q of [{ ...p, searchUsualM: undefined }, { ...p, manuallyEdited: true }]) assert.equal(veinFarSearch(q), null);
  assert.equal(veinFarSearch(p, 150), null);
  assert.match(provenanceLines("x", p).join("\n"), /1\/20 of the unit's length; 1\.5 times the median spacing of the intercepts would be 75 m/);
});

test("recorded from twice the usual on", () => {
  assert.match(readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"), /searchRadius >= 2 \* usualM/);
});

// the line as drawn: in the pane's result, on the guided card and on the solid's card
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = mkTemp(path.join(root, "test", ".tmp-5616-")), file = path.join(dir, "VeinParts.mjs"); // inside the repo: react resolves
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(file, buildSync({ entryPoints: [path.join(root, "src/modules/viewer/panes/VeinParts.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), Parts = await import(pathToFileURL(file).href);

test("one line: patchy unit, then hole groups, then the Search; the others in its tooltip", () => {
  const P = "Patchy unit: many nearby holes miss it.", G = "3 hole groups apart: Search 400 m joins them.", S = "Search 250 m, usual rule 75 m: check walls between far holes.";
  const groups = { volumeBetweenHolesM3: undefined, volumePastHolesM3: undefined, holeGroups: 3, joinSearchM: 400 };
  for (const [q, line, tip] of [[{ ...p, ...groups, patchyUnit: true }, P, `${G} ${S}`], [{ ...p, patchyUnit: true }, P, S], [{ ...p, ...groups }, G, S], [p, S, null], [{ ...p, searchUsualM: undefined }, null, null]]) {
    const vr = veinResult([{ params: q }]);
    for (const el of [React.createElement(Parts.VeinGroups, vr), React.createElement(Parts.VeinCardResult, { made: [{ id: "a", name: "V", params: q }] }), React.createElement(Parts.default, { params: q })]) {
      const html = renderToStaticMarkup(el), m = [...html.matchAll(/<div data-vein-(patchy|groups)=""(?: title="([^"]*)")?[^>]*>([^<]*)</g)];
      assert.equal(m.length, line ? 1 : 0, html); if (!line) continue;
      assert.equal(m[0][1], q.patchyUnit ? "patchy" : "groups"); assert.equal(m[0][3], line); assert.equal(m[0][2] ?? null, tip);
    }
  }
  assert.match(readFileSync(path.join(root, "src/modules/viewer/panes/VeinPane.jsx"), "utf8"), /<VeinGroups parts=\{vr\.parts\} patchy=\{vr\.patchy\} far=\{vr\.far\} two=\{vr\.two\} \/>/);
});

// TASKS.csv #5587 — two crossing planes under one code: asked as a question on the line, the two attitudes in its tooltip
test("two veins: the question on the line, the attitudes and the way out in the tooltip", () => {
  const html = renderToStaticMarkup(React.createElement(Parts.VeinGroups, { two: [[62, 110, 5], [48, 200, 4]] }));
  assert.match(html, /data-vein-two=""/);
  assert.match(html, />Two veins under one code\?</);
  assert.match(html, /title="62° \/ 110° \(5 holes\) and 48° \/ 200° \(4 holes\)\. Or scattered veinlets: check the logs\. Give each its own\."/);
});
