// TASKS.csv #4750 — a one-button notice (askAlert) passed no label, so ConfirmHost drew its only button blank.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { askAlert, askConfirm, registerConfirmHost } from "../src/lib/confirmDialog.js";

test("a notice's button is labelled OK; a question keeps the labels it was given", async () => {
  globalThis.window = globalThis;
  const seen = [];
  const off = registerConfirmHost((req) => { seen.push(req); req.resolve(false); });
  try {
    await askAlert("Saved.");
    await askConfirm("Sure?", { okLabel: "Remove" });
    assert.deepEqual(seen.map((r) => r.okLabel), ["OK", "Remove"]);
    assert.match(readFileSync(new URL("../src/components/ConfirmHost.jsx", import.meta.url), "utf8"), /onClick=\{\(\) => answer\(true\)\}>\{tr\(req\.okLabel\)\}/);
    for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")).OK, l);
  } finally { off(); delete globalThis.window; }
});
