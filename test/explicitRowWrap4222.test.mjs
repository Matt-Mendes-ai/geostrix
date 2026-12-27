// TASKS.csv #4222 (Kendal review) — the Explicit surface's row 'Undo last pick, Undo, Redo, CSV, DXF, Delete' was wider than its 284 px pane at every text size
// (Delete out of sight at Normal) and gave the sidebar a sideways scroll bar. The row wraps.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4222 the picks' buttons stay in the pane: five squares that wrap, the others a line each under More (#5779)", () => {
  const p = read("../src/components/ExplicitSurfacePanel.jsx");
  const sq = p.slice(p.indexOf("<Squares items={["), p.indexOf("]} />", p.indexOf("<Squares items={[")));
  assert.deepEqual([...sq.matchAll(/id: "(\w+)"/g)].map((m) => m[1]), ["pick", "edit", "undo", "redo", "more"]);
  const more = p.slice(p.indexOf("{more && <div"), p.indexOf("</div>}", p.indexOf("{more && <div")));
  assert.equal((more.match(/className="sp-line/g) || []).length, 5); assert.match(more, /tr\("Undo last pick"\)/); assert.match(more, /exportInputs\(/); assert.match(more, /dxfInputRef/); assert.match(more, /confirmDestructive\(/);
  assert.match(read("../src/styles/app.css"), /\.sp-squares--wrap \{ display: flex; flex-wrap: wrap; \}/);
});
