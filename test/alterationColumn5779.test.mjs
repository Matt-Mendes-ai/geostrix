// TASKS.csv #5779 group 17 (Matt, 2026-12-27) — Alteration modelling in one column: the choices, cell and reach in view, and after a run its figures with the choices folded to one line.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-al5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "al.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/modules/viewer/panes/AlterationPane.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx", ".css": "empty" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Pane } = await import(pathToFileURL(out).href);

const off = () => {}, words = (html) => html.replace(/<option[\s\S]*?<\/option>/g, "").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const row = { hole_id: "H1", from: 0, to: 1, value: "x" };
const draw = (more = {}) => renderToStaticMarkup(React.createElement(Pane, { toolPane: "alteration", altCustomLayers: [], altPointLayers: [], altPoint: null, implicitSurfaces: [], altEmpty: false, altGroupOf: new Map(), altGroups: [], altLoggedM: new Map([["SER", 10], ["CHL", 0]]), altNumericFields: ["intensity"], altSource: { layer: "alt", field: "", min: "" },
  altSourceCodes: ["SER", "CHL"], altVocab: null, altVocabFields: [], alt_units: ["SER", "CHL", "N/A"], alterationBusy: false, alterationCellSize: 0, alterationReachLimit: true, setAlterationReachLimit: off, alterationSearchRadius: 0, alterationTarget: "SER", paneHeader: () => null, runAlterationModel: off, setAltSource: off, setAlterationCellSize: off,
  setAlterationSearchRadius: off, setAlterationTarget: off, storeLayers: { alt: [row], litho: [row] }, ...more }));
const halo = (params) => [{ id: "s1", name: "Alteration halo: SER", params: { tool: "alteration halo (indicator envelope)", target: "SER", generatedAt: "t1", samplePoints: 225, alteredSamplePoints: 123, samplesInside: { inside: 101, of: 123 }, cellSizeM: 14.145, searchRadiusM: 33.6, ...params } }];
const box = (html, name) => new RegExp(`<input[^>]*aria-label="${name.replace(/[()]/g, "\\$&")}"[^>]*>`).exec(html)?.[0] || "";

test("before a run: the choices, cell and search in view as auto, no fold and no step bar", () => {
  const html = draw(), said = words(html);
  assert.match(said, /^Layer Alteration Code SER Only where \(no filter\) ≥ Count blanks as unaltered Not logged: N\/A Cell m Search m Limit reach Build halo$/);
  for (const name of ["Cell (m)", "Search (m)"]) { assert.match(box(html, name), /placeholder="auto"/); assert.match(box(html, name), /value=""/); }
  assert.match(box(html, "At least"), /disabled/);
  assert.ok(!html.includes('role="tab"') && !html.includes("<details"));
  assert.match(html, /<option value="CHL" disabled="">CHL \(no logged length\)<\/option>/);
  assert.match(html, /Count logged rock with no alteration row as unaltered\. For a log that/);
});

test("a level list in place of the number; 'Altered from' for a point log; a typed cell stays", () => {
  const V = { field: "strength", levels: [{ rank: 1, label: "weak" }, { rank: 2, label: "strong" }] };
  assert.match(words(draw({ altNumericFields: [], altVocabFields: [V], altVocab: V, altSource: { layer: "alt", field: "strength", vocab: true, min: "2", minLabel: "strong" } })), /Only where strength \(weak \/ strong\) ≥ strong Count/);
  const point = draw({ altNumericFields: [], altPointLayers: [{ id: "p", name: "SWIR" }], altPoint: { min: 0.5, fields: ["SER"] }, altSource: { layer: "points:p", field: "", min: "0.5" } });
  assert.match(words(point), /Layer SWIR \(points\) Code SER Altered from Not logged/);
  assert.match(box(point, "Altered from"), /value="0.5"/);
  assert.match(box(draw({ alterationCellSize: 12.5 }), "Cell (m)"), /value="12.5"/);
});

test("the lists shown are the ones shown before: a lithology log alone brings no layer list", () => {
  assert.doesNotMatch(words(draw({ altNumericFields: [] })), /Layer|Count blanks/);
  assert.match(words(draw({ altNumericFields: [], altSourceCodes: [], alt_units: [], alterationTarget: "" })), /^No alteration log yet\. Code Choose a code…/);
});

test("after a run: one line for the choices, the volume and the samples large, every other figure under them", () => {
  const html = draw({ implicitSurfaces: halo({ volumeM3: 150000, reachLimitM: 21.2, reachCut: true, farFromLogs: { share: 0.12, beyondM: 50 }, beyondDrilling: { share: 0.6 } }) }), said = words(html);
  assert.match(html, /<details data-choices-fold="">/);
  assert.match(said, /Volume 150,000 m³ Samples inside 101 \/ 123 Altered samples 123 \/ 225 Over 50 m from logs 12 % Beyond the drilling 60 % Envelope At the limit Reach limit 21\.2 m Cell \/ search 14 m \/ 34 m$/);
  assert.equal(html.split('class="tl-bar"').length - 1, 2, "the two shares have a bar");
  assert.deepEqual([...html.matchAll(/data-level="(\w+)"/g)].map((x) => x[1]), ["some", "high"]);
  assert.ok(html.includes('title="14.145 m"'), "the whole cell size in the tooltip");
});

test("a volume held back says why, and what the share was before the limit", () => {
  assert.match(words(draw({ implicitSurfaces: halo({ volumeWithheld: true, volumeWithheldWhy: "far", shareFarBeforeLimit: 0.97 }) })), /Volume Withheld Over 50 m from logs 97% before the limit Samples inside/);
  assert.match(words(draw({ implicitSurfaces: halo({ volumeWithheld: true, volumeWithheldWhy: "one" }) })), /Volume Withheld One hole gives no spacing: no reach limit, no volume\. Samples inside/);
  assert.match(words(draw({ implicitSurfaces: halo({ volumeWithheld: true }) })), /Volume Withheld Misses its samples Samples inside/);
});

test("the text on a halo cut between holes stands under the figures", () => {
  assert.match(words(draw({ implicitSurfaces: halo({ volumeM3: 150000, reachLimitM: 21, reachCut: true, reachCutBetween: 0.25 }) })), /m \/ 34 m Limit reach cut away 25% between holes that all hit the body: switch it off and compare\.$/);
});
