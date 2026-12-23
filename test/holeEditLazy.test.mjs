// Main, 2026-12-15 (performance first): startup JavaScript had grown 1,823.6 -> 1,828.0 kB with the rename / delete code of the hole-identity rows. lib/holeEdit.js runs on a user action, so
// nothing at startup imports it statically: the store and the viewer load it through lib/holeEditLazy.js when the Rename / Delete prompt opens. Pins that, and the loader's behaviour.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { holeEditNow, loadHoleEdit } from "../src/lib/holeEditLazy.js";

const root = new URL("../src/", import.meta.url);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|jsx)$/.test(e.name) ? [path.join(d, e.name)] : []));
const files = walk(root.pathname.replace(/^\/([A-Za-z]:)/, "$1").replace(/%20/g, " ").replace(/%C3%81/g, "Á"));

test("no source file imports lib/holeEdit.js statically: only the lazy loader reaches it, by a dynamic import", () => {
  const stat = [], dyn = [];
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    if (/(^|\n)\s*import[^;\n]*from\s*["'][^"']*holeEdit\.js["']/.test(s)) stat.push(path.basename(f));
    if (/import\(\s*["'][^"']*holeEdit\.js["']\s*\)/.test(s)) dyn.push(path.basename(f));
  }
  assert.deepEqual(stat, [], "static imports of holeEdit.js");
  assert.deepEqual(dyn, ["holeEditLazy.js"]);
});
test("the loader loads once, hands the module out synchronously afterwards, and the prompts ask for it as they open", async () => {
  assert.equal(holeEditNow(), null, "nothing loaded before the first request");
  const [a, b] = await Promise.all([loadHoleEdit(), loadHoleEdit()]);
  assert.equal(a, b, "one load");
  assert.equal(holeEditNow(), a);
  assert.equal(typeof a.renameInRows, "function");
  assert.equal(await loadHoleEdit(), a);
  const v = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /onClick: \(\) => \{ loadHoleEdit\(\); askPrompt\(tr\("New id for \{hole\}:"/, "the Rename prompt starts the load as it opens");
  assert.match(v, /const \{ renameProblem, renameConflicts, mapCustomLayers, renameInRows \} = await loadHoleEdit\(\);/);
  assert.match(v, /const \{ holeRowCounts, mapCustomLayers, deleteInRows \} = await loadHoleEdit\(\);/);
  const st = fs.readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(st, /const renameHole = useCallback\(\(from, to\) => \{ const H = holeEditNow\(\); if \(H\) renameWith\(H, from, to\); else afterLoad\(loadHoleEdit, "renameHole"/);
  assert.match(st, /const deleteHole = useCallback\(\(id\) => \{ const H = holeEditNow\(\); if \(H\) deleteWith\(H, id\); else afterLoad\(loadHoleEdit, "deleteHole"/);
});
