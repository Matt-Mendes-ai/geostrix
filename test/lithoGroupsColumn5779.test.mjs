// TASKS.csv #5779 group 17 (Matt, 2026-12-27) — Lithology groups in one column: one card for one rock under several codes, a card per group, the suggestions, New group.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-lg5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "lg.mjs");
writeFileSync(out, (await build({ entryPoints: [path.join(root, "src/modules/viewer/panes/LithoGroupsPane.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx" },
  plugins: [{ name: "no-suggest", setup(b) { b.onResolve({ filter: /LithoSuggestBox/ }, () => ({ path: "x", namespace: "s" })); b.onLoad({ filter: /.*/, namespace: "s" }, () => ({ contents: "export default () => null;", loader: "js" })); } }] })).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Pane } = await import(pathToFileURL(out).href);

const rows = (...vs) => vs.flatMap(([v, n]) => Array.from({ length: n }, (_, k) => ({ hole_id: "H1", from: k, to: k + 1, value: v })));
const off = () => {}, words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const draw = (more = {}) => renderToStaticMarkup(React.createElement(Pane, { toolPane: "groups", addLithoGroup: off, askPrompt: off, emptyPaneHint: (t) => t, expandedLithoGroupId: null, layers: { litho: rows(["BAS", 2], ["AND", 1]) }, lithoGroupCrossCuts: () => false, lithoGroupRole: () => "stratigraphic",
  lithoGroups: [], lithoUnitsAll: ["BAS", "AND", "FLT"], litho_units: ["BAS", "AND"], paneHeader: () => null, removeLithoGroup: off, setExpandedLithoGroupId: off, updateLithoGroup: off, ...more }));
const G = [{ id: "a", name: "Mafic", color: "#112233", codes: ["BAS"] }, { id: "b", name: "Faults", codes: ["FLT"] }];

test("nothing to group: no card for it; New group is the one gold button", () => {
  const html = draw();
  assert.ok(!html.includes("Same rock, several codes"));
  assert.equal(html.split("gs-btn--primary").length - 1, 1);
  assert.match(words(html), /New group$/);
});

test("one rock under several codes: a line each, 'Group all' for the spellings alone, the parts say what they become", () => {
  const html = draw({ layers: { litho: rows(["V2J", 3], ["v2j", 1], ["I3B", 2], ["I3b", 1], ["DID", 4], ["DID_U", 2], ["DID_L", 2]) } }), said = words(html);
  assert.match(said, /Same rock, several codes Group all/);
  assert.match(said, /V2J 3 \+ v2j 1 Group /);
  assert.match(said, /I3B 2 \+ I3b 1 Group /);
  assert.match(said, /DID_L 2.* Group as DID/);
  assert.ok(html.includes('title="Group all 2"'), "the two spellings, not the parts");
  assert.ok(html.includes("Leave them apart when the parts are units of their own."));
  const one = words(draw({ layers: { litho: rows(["V2J", 3], ["v2j", 1]) } }));
  assert.ok(one.includes("Same rock, several codes") && !one.includes("Group all"), "one line needs no 'all'");
});

test("a closed group: colour, name, badge and count; an open one its codes, its role, Rename and Delete", () => {
  const html = draw({ lithoGroups: G, lithoGroupCrossCuts: (g) => g.id === "b" });
  assert.match(words(html), /Mafic 1 Faults X-cut 1/);
  assert.ok(!html.includes("gs-chip"));
  const open = draw({ lithoGroups: G, expandedLithoGroupId: "a" });
  assert.deepEqual([...open.matchAll(/class="gs-chip" aria-pressed="(\w+)"( data-elsewhere="")?/g)].map((m) => m[1] + (m[2] ? " elsewhere" : "")), ["true", "false", "false elsewhere"]);
  assert.match(open, /Role: <b>stratigraphic<\/b>/);
  assert.ok(open.includes("from its codes (Modelling codes, the implicit picker and the stack all read it).") && words(open).includes("Rename Delete"));
});

test("a group with no code yet has no role to say", () => {
  assert.ok(!draw({ lithoGroups: [{ id: "a", name: "New", codes: [] }], expandedLithoGroupId: "a" }).includes("Role: "));
});

test("a code in two groups is said above the groups", () => {
  const said = words(draw({ lithoGroups: [G[0], { id: "c", name: "Volcanics", codes: ["BAS"] }] }));
  assert.ok(said.indexOf("BAS is in 2 groups (Mafic, Volcanics)") >= 0 && said.indexOf("BAS is in 2 groups") < said.indexOf("Mafic 1"));
});
