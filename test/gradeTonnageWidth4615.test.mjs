// TASKS.csv #4615 — the Grade-tonnage dialog opened 640 px wide, so a 10-column table hid half its columns behind a scroll bar. Since #5779 it is one screen, 1160 px wide, wider when a
// set's metal columns need it (measured once drawn), capped at the window (96vw: a 1366 px laptop shows it whole), and the resize corner (#3594) stays. This pins the wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");

test("#4615 the width follows its tables, capped at the window", () => {
  assert.match(s, /width=\{resultW \? `min\(\$\{resultW\}px, 96vw\)` : "min\(1160px, 96vw\)"\}/);
  assert.match(s, /minWidth: 0 \}\} ref=\{resultRef\}>/, "the screen's box is the one measured");
  assert.match(s, /box\.querySelectorAll\("table"\)\]\.map\(\(t\) => natural\(t\) - box\.clientWidth\)/, "every table, the by-bench one too, at its width with no cell wrapped");
  assert.match(s, /t\.style\.width = "max-content"; const n = t\.offsetWidth; t\.style\.width = w;/);
  assert.match(s, /maxWidth: "96vw", resize: "horizontal"/, "the resize corner stays");
});

test("#4615 the hooks come before the dialog's return and after no early return", () => {
  const body = s.slice(s.indexOf("export default function GradeTonnageModal"));
  const eff = body.lastIndexOf("useLayoutEffect(() => {"), ret = body.indexOf("return <StepDialog");
  assert.ok(eff > 0 && eff < ret);
  assert.doesNotMatch(body.slice(0, eff), /\n {2}if \([^)]*\) return\b/);
});
