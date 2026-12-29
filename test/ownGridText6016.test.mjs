// TASKS.csv #6016 — on a local mine grid the import windows said "The project CRS isn't chosen yet" beside Source CRS: the numbers are the grid's own.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-owngrid6016-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(path.join(dir, "f.mjs"), buildSync({ entryPoints: [path.join(root, "src/components/SourceCrsField.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" } }).outputFiles[0].contents);
const { ownGridText } = await import(pathToFileURL(path.join(dir, "f.mjs")));

test("on a local grid, tied or not, the numbers are the project's own; elsewhere the window's own words stand", () => {
  assert.equal(ownGridText({ epsg: 3156, crsSet: false, localGrid: { name: "Mine 1" } }), "Local mine grid \"Mine 1\" (no CRS): the project's own numbers");
  assert.equal(ownGridText({ epsg: 3156, crsSet: false, localGrid: { name: "", tie: { epsg: 28351 } } }), "Local mine grid (no CRS): the project's own numbers");
  for (const p of [null, { epsg: 3156, crsSet: false }, { epsg: 28351, crsSet: true }, { epsg: 28351, crsSet: true, mineGrid: { name: "Mine" } }]) assert.equal(ownGridText(p), null);
});
test("the collar, sample, structure and point survey windows ask it first", () => {
  const n = (f, re) => (readFileSync(path.join(root, "src", f), "utf8").match(re) || []).length;
  assert.equal(n("components/ImportMappingModal.jsx", /ownGridText\(storeProject\) \|\| \(crsUnset \?/g), 2, "Source CRS and the azimuths' Grid of");
  assert.equal(n("components/SurfaceImportModal.jsx", /defaultText=\{ownGridText\(svStore\.project\) \|\| \(crsUnset \?/g), 1);
  assert.equal(n("components/SurfaceMappingPanel.jsx", /defaultText=\{ownGridText\(project\) \|\| \(project\?\.crsSet === false \? tr\("The project CRS — not chosen yet"\)/g), 1);
  assert.equal(n("modules/geophysics/SurveyPane.jsx", /ownGridText\(project\) \|\| \(project\?\.crsSet === false \?/g), 1);
});
