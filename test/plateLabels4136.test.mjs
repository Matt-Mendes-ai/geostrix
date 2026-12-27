// TASKS.csv #4136 — Inversion > Forward models > Test a body: the plate's nine inputs had no accessible name (a <span> beside each, not tied
// to it), so a screen reader read "edit text" nine times and a driver typed by position. Each row is a <label> now: its visible text names
// the input, with no second copy of the words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");

test("#4136: every plate input sits in a <label> with its visible text", () => {
  assert.match(src, /<label key=\{k\} className="tl-field" data-plate-field=\{k\} title=\{name\}><span>\{splitUnit\(label\)\[0\]\}<\/span><div className="tl-box" dir="ltr"><NumberInput allowEmpty value=\{plate\[k\]\}/);
  assert.doesNotMatch(src, /<div key=\{k\} style=\{row\}><span style=\{lbl\}>\{l\}<\/span><NumberInput allowEmpty value=\{plate\[k\]\}/);
  for (const f of ["cx", "cy", "cz", "dipDirection", "dip", "strikeLength", "dipExtent", "thickness", "contrast"]) assert.ok(src.includes(`plateField("${f}", `), f);
  const nl = readFileSync(new URL("../src/components/NumberInput.jsx", import.meta.url), "utf8");
  assert.match(nl, /<input id=\{id\} type="text"/, "NumberInput renders a real input, which the label names");
});
