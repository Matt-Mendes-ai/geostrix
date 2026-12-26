// TASKS.csv #5820 — in the import window, "Fine-tune…" closed by itself when the mine grid was unticked or the elevation shift was cleared (both are
// inside it): the fold's `open` went away with the value that had asked for it. It opens on request and only the user closes it. SYNTHETIC only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-fold5820-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const out = path.join(dir, "fold.mjs");
fs.writeFileSync(out, (await build({ entryPoints: [path.join(root, "src/components/AdvancedFold.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react"], logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true}' } })).outputFiles[0].text);
const Fold = (await import(pathToFileURL(out).href)).default;
const React = (await import("react")).default, TestRenderer = (await import("react-test-renderer")).default;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function steps(summary, values) { // each value of `open` in turn -> what the <details> is given each time
  const at = (open) => React.createElement(Fold, { summary, open, changes: open ? ["Elevation shift"] : [] });
  let r; const seen = [];
  for (const v of values) { await TestRenderer.act(async () => { if (r) r.update(at(v)); else r = TestRenderer.create(at(v)); }); seen.push(r.root.findByType("details").props.open); }
  await TestRenderer.act(async () => r.unmount());
  return seen;
}

test("#5820 a fold opened for a setting stays open when the setting is taken back", async () => {
  for (const summary of ["Fine-tune…", "Fine-tune… (rows, units)"]) { // both forms of the heading
    assert.deepEqual(await steps(summary, [undefined, true, undefined]), [undefined, true, true]);
  }
});

test("#5820 the import window's fold starts closed again on the next file", () => {
  const s = fs.readFileSync(path.join(root, "src/components/ImportMappingModal.jsx"), "utf8");
  assert.ok(s.includes('<AdvancedFold key={modal.fileName} summary={tr("Fine-tune… ({list})"'), "keyed by the file");
});
