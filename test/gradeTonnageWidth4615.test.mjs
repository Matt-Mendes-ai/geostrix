// TASKS.csv #4615 — the Grade-tonnage dialog opened 640 px wide, so a 10-column Result table hid half its columns behind a scroll bar. The Result
// step now opens as wide as its widest table (measured once it is drawn), capped at the window (96vw: a 1366 px laptop shows it whole), and the
// resize corner (#3594) stays. The other steps keep 640 px. Checked live at 1366 x 768 on Macpass; this pins the wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");

test("#4615 the Result step's width follows its tables, capped at the window; the other steps keep 640 px", () => {
  assert.match(s, /width=\{onResult && resultW \? `min\(\$\{resultW\}px, 96vw\)` : "min\(640px, 94vw\)"\}/);
  assert.match(s, /const onResult = steps\[Math\.max\(0, Math\.min\(steps\.length - 1, stepAt\)\)\]\?\.key === "result";/);
  assert.match(s, /<div style=\{col\} ref=\{resultRef\}>/, "the Result step's box is the one measured");
  assert.match(s, /box\.querySelectorAll\("table"\)\]\.map\(\(t\) => natural\(t\) - box\.clientWidth\)/, "every table of the step, the by-bench one too, at its width with no cell wrapped");
  assert.match(s, /t\.style\.width = "max-content"; const n = t\.offsetWidth; t\.style\.width = w;/);
  assert.match(s, /maxWidth: "96vw", resize: "horizontal"/, "the resize corner stays");
});

test("#4615 the hooks come before the dialog's return and after no early return", () => {
  const body = s.slice(s.indexOf("export default function GradeTonnageModal"));
  const eff = body.indexOf("useLayoutEffect(() => {"), ret = body.indexOf("return <StepDialog");
  assert.ok(eff > 0 && eff < ret);
  assert.doesNotMatch(body.slice(0, eff), /\n {2}if \([^)]*\) return\b/);
});
