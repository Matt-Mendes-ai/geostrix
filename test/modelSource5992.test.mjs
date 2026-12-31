// TASKS.csv #5992 — block models read from a geoh5 or GOCAD file follow the rules of an OMF one: no grade-tonnage while nobody has said what the values are, and their file's name on the card
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { offersGradeTonnage } from "../src/lib/gradeTonnage.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-source5992-")), out = path.join(dir, "card.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const noStore = { name: "no-store", setup(b) { b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => ({ getProjectToken: () => 1, voxelModels: [], project: {} }); export const useSetTaskProgress = () => () => {};" })); } };
writeFileSync(out, (await build({ plugins: [noStore], entryPoints: [path.join(root, "src/components/BlockModelCard.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", packages: "external", loader: { ".json": "json", ".css": "empty", ".py": "text" }, define: { "import.meta.env": "{}" }, logLevel: "silent" })).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: BlockModelCard } = await import(pathToFileURL(out).href);
const cells = [0, 1].flatMap((i) => [0, 1].map((j) => ({ x: i, y: j, z: 0, dx: 1, dy: 1, dz: 1, value: 1 + i })));
const model = (source, more = {}) => ({ id: "a", name: "Grid", source, cells, min: 1, max: 2, stops: [{ value: 1, color: "#000000" }, { value: 2, color: "#ffffff" }], colorMode: "continuous", ...more });
const card = (m) => renderToStaticMarkup(React.createElement(BlockModelCard, { model: m, open: true, onOpen() {}, onUpdate() {}, onRemove() {}, onTerrain() {} }));
const FILES = ["csv", "omf", "geoh5", "gocad", "ubc"], grade = { property: null, params: { element: "Au", unit: "g/t", declaredGrade: true } };
const chosen = (html) => html.match(/<option value="([^"]*)" selected="">([^<]*)</)?.slice(1);

test("#5992 no grade-tonnage from a file while its values are not stated; as soon as they are said to be a grade, offered", () => {
  for (const s of FILES) {
    assert.equal(offersGradeTonnage(model(s)), false, `${s}: not stated`);
    assert.equal(offersGradeTonnage(model(s, grade)), true, `${s}: a grade`);
    assert.equal(offersGradeTonnage(model(s, { property: "Au g/t", propertyChosen: true })), true, `${s}: typed`);
    assert.equal(offersGradeTonnage(model(s, { property: "Susceptibility (SI)", propertyChosen: true }), { geophysProperty: (p) => /^Suscept/.test(p) }), false, `${s}: physical`);
  }
});

test("#5992 a GOCAD property's name is the file's, not the user's word: only a grade's unit in the file says it is a grade", () => {
  assert.equal(offersGradeTonnage(model("gocad", { property: "Au" })), false);
  assert.equal(offersGradeTonnage(model("gocad", { property: "Density", unit: "g/cc" })), false);
  assert.equal(offersGradeTonnage(model("gocad", { property: "Au", unit: "g/t" })), true);
  assert.equal(offersGradeTonnage(model("gocad", { property: "Au", propertyChosen: true })), true, "the user kept or typed it");
});

test("#5992 the card: the file's name, and 'Not stated' where the button is missing for it", () => {
  for (const [s, want] of [["gocad", "GOCAD"], ["geoh5", "geoh5"], ["omf", "OMF"], ["csv", "CSV"], ["blockmodel-csv", "CSV"], ["ubc", "UBC"], ["res3dinv", "Res3DInv"], ["simpeg", "SimPEG"]]) assert.match(card(model(s)), new RegExp(`<small[^>]*>${want} · `), s);
  for (const m of [model("omf"), model("geoh5"), model("gocad", { property: "Au" })]) {
    const html = card(m);
    assert.match(chosen(html)?.[1] || "", /^Not stated/, m.source); assert.match(html, /A grade \(element, unit\)…/); assert.doesNotMatch(html, />Tonnage</);
  }
  assert.deepEqual(chosen(card(model("gocad", { property: "Density", unit: "g/cc" }))), ["__other", "Density"], "a file that names the unit has stated it");
  for (const s of FILES) assert.match(card(model(s, grade)), />Tonnage</, s);
});
