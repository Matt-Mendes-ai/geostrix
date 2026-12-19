// TASKS.csv #5260 (study #5256) — the Strat. stack's fault card has a remove control (an X icon made a button by iconAction: role, tab
// stop, Enter / Space). Its name, read by a screen reader and shown as its tooltip, gave the internal key:
// 'Remove fault "surf|impl_…" from the stack'. It now names the fault as the card shows it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/modules/viewer/panes/StackPane.jsx", import.meta.url), "utf8");

test("the fault card's remove control is named by the fault's shown name, not its key", () => {
  const call = src.match(/iconAction\(\(\) => setStackFaults\(\(p\) => p\.filter\(\(x\) => x !== k\)\), tr\("Remove fault \\"\{k\}\\" from the stack", \{ k: ([^}]+) \}\)\)/);
  assert.ok(call, "the remove control keeps iconAction (a keyboard button) and its label");
  assert.equal(call[1].trim(), "faultName", "the label takes the fault's name, not the key");
  assert.match(src, /const built = faultCandidates\.find\(\(c\) => c\.key === k && c\.built\), faultName = built \? built\.label : label\(k\);/, "a Faults-pane fault by its name, any other as its card reads");
});
