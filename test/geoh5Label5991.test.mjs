// TASKS.csv #5991 — a block model read from a .geoh5 said "CSV" on its card: its source is "geoh5" (since the import exists, #1993), and the card had no word for it
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { geoh5FixtureBytes } from "./helpers/geoh5Fixture.mjs";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-label5991-")), out = path.join(dir, "card.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, (await build({ entryPoints: [path.join(root, "src/components/BlockModelCard.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", packages: "external", loader: { ".json": "json", ".css": "empty", ".py": "text" }, define: { "import.meta.env": "{}" }, logLevel: "silent" })).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: BlockModelCard } = await import(pathToFileURL(out).href);
const label = (model) => renderToStaticMarkup(React.createElement(BlockModelCard, { model, open: false, onOpen() {}, onUpdate() {}, onRemove() {} })).match(/<small[^>]*>([^<]*?) · /)?.[1];

test("#5991 a block model read from a .geoh5 says geoh5, also after the project is saved and opened", async () => {
  const { voxelModels } = await geoh5ToProjectObjects(await geoh5FixtureBytes({ blockUnits: true }), 1e6);
  assert.ok(voxelModels.length > 1);
  for (const m of expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels(voxelModels.map((q, i) => ({ id: `g${i}`, ...q }))))))) assert.equal(label(m), "geoh5", m.name);
});

test("#5991 the other files keep their names", () => {
  const cells = [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 1 }];
  for (const [source, want] of [["csv", "CSV"], ["omf", "OMF"], ["ubc", "UBC"], ["simpeg", "SimPEG"], ["res3dinv", "Res3DInv"]]) assert.equal(label({ id: "a", name: "a", source, cells, min: 1, max: 1, stops: [{ value: 1, color: "#000000" }] }), want);
});
