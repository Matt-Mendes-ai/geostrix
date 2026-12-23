// TASKS.csv #5436 — "use this file's coordinate system?" also ACTS on Cancel (keep the CRS and reproject into it): taken down by another project,
// it says so (undefined), and every importer that asks stops there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { askAdoptCrs, adoptImportCrs } from "../src/lib/adoptCrs.js";
import { registerConfirmHost, takeDownQuestions } from "../src/lib/confirmDialog.js";

globalThis.window ??= {}; // askConfirm answers false with no window at all
const asked = [];
registerConfirmHost((req) => asked.push(req)); // never answers: the dialog stays up
const tick = () => new Promise((r) => setTimeout(r, 0));
const ask = { isEmpty: true, currentEpsg: 32610, declaredEpsg: 32609, fileName: "soils.csv" };

test("the question taken down answers undefined, not Cancel's null", async () => {
  const p = askAdoptCrs(ask);
  await tick();
  assert.equal(asked.length, 1);
  takeDownQuestions();
  assert.equal(await p, undefined);
});

test("the importers' wrapper then gives no CRS at all to import into", async () => {
  const p = adoptImportCrs({ project: { epsg: 32610, crsSet: false, localGrid: null }, projectIsEmpty: true, declaredEpsg: 32609, fileName: "tem.csv" }, async () => null);
  assert.deepEqual(await p, { adopted: 32609, target: 32609 }, "an unset project takes the file's CRS with no question");
  assert.equal(await adoptImportCrs({ project: { epsg: 32610 }, projectIsEmpty: true, declaredEpsg: 32609, fileName: "tem.csv" }, async () => null), null);
});

test("answered Cancel, it is still null: the import goes on in the project's CRS", async () => {
  assert.equal(await askAdoptCrs(ask, async () => false), null);
});

const src = fileURLToPath(new URL("../src", import.meta.url));
const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(js|jsx)$/.test(f));

test("every importer that asks stops when the question is taken down", () => {
  const bare = [];
  let n = 0;
  for (const f of files) {
    const lines = readFileSync(join(src, f), "utf8").split(/\r?\n/);
    lines.forEach((l, i) => {
      if (!/await (askAdoptCrs|adoptImportCrs|adoptCrsIfEmpty)\(/.test(l)) return;
      n++;
      if (!/#5436 taken down/.test(lines.slice(i, i + 3).join("\n"))) bare.push(`${f}:${i + 1}`);
    });
  }
  assert.ok(n >= 14, `found ${n} callers`);
  assert.deepEqual(bare, []);
});
