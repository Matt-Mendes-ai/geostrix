// TASKS.csv #5436 — the 3D View's row for an imported surface removed it at once, whatever was answered: the question is asynchronous and its
// Promise was read as a yes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));

test("Cancel keeps the imported surface; OK removes it, after the answer", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs5436-"));
  const out = path.join(dir, "rows.mjs");
  await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", "ImportedSurfaceRows.jsx")], bundle: true, outfile: out, format: "esm", platform: "node",
    jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' },
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  const { default: Rows } = await import(pathToFileURL(out).href);
  for (const yes of [false, true]) {
    const removed = [];
    let answer;
    const [row] = Rows({ surfaces: [{ id: "s1", type: "imported", name: "shell" }], meshesRef: { current: {} }, toggle() {}, zoom() {},
      remove: (id) => removed.push(id), confirmRemove: () => new Promise((ok) => { answer = ok; }) });
    const bin = [row.props.children].flat().find((c) => /^Remove surface/.test(c?.props?.["aria-label"] || ""));
    bin.props.onClick({ stopPropagation() {}, preventDefault() {} });
    assert.deepEqual(removed, [], "nothing is removed while the question is up");
    answer(yes);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(removed, yes ? ["s1"] : []);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
