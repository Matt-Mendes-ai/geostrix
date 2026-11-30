// TASKS.csv #4222 (Kendal review) — the Explicit surface's row 'Undo last pick, Undo, Redo, CSV, DXF, Delete' was wider than its 284 px pane at every text size
// (Delete out of sight at Normal) and gave the sidebar a sideways scroll bar. The row wraps.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4222 the picks row wraps, so every button stays in the pane", () => {
  const p = read("../src/components/ExplicitSurfacePanel.jsx");
  const at = p.indexOf('{tr("Undo last pick")}');
  const open = p.lastIndexOf("<div style=", at);
  assert.ok(p.slice(open, at).startsWith('<div style={{ ...row, flexWrap: "wrap" }}>'), p.slice(open, open + 60));
});
