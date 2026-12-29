// TASKS.csv #4269-#4274, #4284-#4287 (the #4143 Complete GeoStrix review on Kendal, Targeting): synthetic values only (nothing from the BC ARIS cut).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MINE_DESIGN_ENABLED } from "../src/lib/features.js";
import { PAGES } from "../src/help/content.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
const MINE_IDS = ["pit-shell", "pit-design", "nested-pits", "stope-outlines", "drifts-ramps", "dump-stockpile", "design-strings"];

test("#4286 with Mine Design off no Help page and no tooltip sends the user to the pit shell, the stopes or the design strings", () => {
  assert.equal(MINE_DESIGN_ENABLED, false);
  const words = /pit shell|stope outline|nested pit|design (lines|strings)/i;
  const hits = [];
  for (const p of PAGES) { if (MINE_IDS.includes(p.id)) continue; const text = JSON.stringify(p); if (words.test(text)) hits.push(`${p.id}: ${(text.match(words) || [])[0]}`); }
  assert.deepEqual(hits, [], "a Help page of a tool the build does not offer is pointed at");
  assert.doesNotMatch(read("src/modules/GeochemModule.jsx"), /tr\("An index has no unit\.[^"]*pit shell/, "Calc. element's Unit tooltip");
});

test("#4272 the Evidence overlay's result rows keep their text a readable width: the button beside it is not full width", () => {
  const s = read("src/components/EvidenceOverlayPane.jsx");
  const rows = read("src/components/TargetRows.jsx"), row = rows.slice(rows.indexOf("export default function PlaceRows")), css = read("src/styles/app.css"); // #5779: a shared row
  assert.match(s, /<PlaceRows wide action=/);
  assert.doesNotMatch(row, /gs-btn--block/, "gs-btn--block is width 100 % and left the text 0 px wide");
  assert.match(css, /\.tl-places > div > div \{ flex: 1; min-width: 0; \}/, "the text takes the width the button leaves"); assert.match(css, /\.tl-places button \{[^}]*width: 28px;[^}]*flex-shrink: 0;/);
});

import { twinShare } from "../src/lib/drillPlanner/program.js";
import { coverageNote } from "../src/lib/drillPlanner/coverageNote.js";

// a straight candidate hole from a pad: trace points every 5 m at azimuth az, dip (down)
const traceOf = (x0, y0, z0, az, dip, L) => Array.from({ length: Math.round(L / 5) + 1 }, (_, i) => { const md = i * 5, h = Math.cos((dip * Math.PI) / 180) * md, a = (az * Math.PI) / 180; return { md, x: x0 + Math.sin(a) * h, y: y0 + Math.cos(a) * h, z: z0 + Math.sin((dip * Math.PI) / 180) * md }; });
const indexOf = (pts) => ({ nearest: (x, y, z, r) => pts.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) <= r) });

test("#4269 a step-out fanned from a pad is not a twin of the pad's own holes; a hole running along an existing one still is", () => {
  const P = { x: 1000, y: 2000, z: 500 }, minSpacing = 127.1;
  const drilled = traceOf(P.x, P.y, P.z, 90, -60, 250).filter((p) => p.md > 0).map((p) => ({ x: p.x, y: p.y, z: p.z })); // the pad's own hole, azimuth 90
  const near = indexOf(drilled);
  const stepOut = { trace: traceOf(P.x, P.y, P.z, 270, -60, 250) };              // the other way: it only shares the pad
  const along = { trace: traceOf(P.x, P.y, P.z, 90, -60, 250) };                 // the same line again
  const alongOld = (c) => { // the old rule: every centre, the pad's first metres included
    const pts = c.trace.filter((p) => p.md > 0 && p.md % 5 === 0); let k = 0; for (const p of pts) if (near.nearest(p.x, p.y, p.z, minSpacing)) k++; return k / pts.length; };
  assert.ok(alongOld(stepOut) > 0.5, "the old rule called the step-out a twin: over half its length is within the spacing of the pad's own hole's near end");
  assert.ok(twinShare(stepOut, 5, near, minSpacing) <= 0.5, `the step-out: ${twinShare(stepOut, 5, near, minSpacing).toFixed(2)}`);
  assert.ok(twinShare(along, 5, near, minSpacing) > 0.9, "the same line again is a twin");
  assert.equal(twinShare({ trace: traceOf(P.x, P.y, P.z, 0, -60, 60) }, 5, near, minSpacing), 0, "a hole shorter than the spacing has no part beyond it: not a twin");
});

test("#4269 Max. length starts from the drilled median, and an empty result says why on its line", () => {
  const d = read("src/components/DrillProgramSection.jsx");
  assert.match(d, /\[maxLength, setMaxLength\] = useState\(null\)/);
  assert.match(d, /Math\.max\(100, Math\.round\(L\[L\.length >> 1\] \/ 50\) \* 50\)/);
  assert.match(d, />\{noFitText\(result\)\}<\/div>/);
  assert.match(d, /No hole fits: \{t\} of \{n\} are twins, \{b\} beyond the drilling\./);
  const med = (L) => { const s = [...L].sort((a, b) => a - b); return Math.max(100, Math.round(s[s.length >> 1] / 50) * 50); };
  assert.equal(med([395, 508, 605, 450, 530]), 500, "holes of 395 to 605 m: 500, not the fixed 250");
});

test("#4270 the prediction line says how much of the hole it covers when more than a few metres are beyond the drilling", () => {
  const p = { lengthM: 354.3, beyondM: 324, beyond: false };
  assert.equal(coverageNote(p), "Predicts 30 of 354 m; 324 m are beyond the drilling.");
  assert.equal(coverageNote({ lengthM: 300, beyondM: 4 }), null, "a few metres: nothing to say");
  assert.equal(coverageNote({ lengthM: 300, beyondM: 15 }), "Predicts 285 of 300 m; 15 m are beyond the drilling.");
  assert.equal(coverageNote({ lengthM: 100, beyondM: 5 }), "Predicts 95 of 100 m; 5 m are beyond the drilling.", "5 % of a short hole");
  assert.equal(coverageNote({ lengthM: 354, beyondM: 354, beyond: true }), null, "fully beyond: the line already says so");
  assert.match(read("src/components/PlannedHoleGradeRows.jsx"), /coverageNote\(p\) && <small data-prediction-coverage=""/); // under the hole's row and in its card: #5946
  assert.match(read("src/components/PlannedHoleGradeRows.jsx"), /ok = pred && !pred\.beyond[\s\S]*\{ok && coverageNote\(pred\) && <small/); // #5779
});

test("#4271 a handed-over target opens the Direction step and says what arrived; a pick opens Collar; a greyed Solve button says why", () => {
  const s = read("src/components/PlannedHoleParts.jsx");
  assert.match(s, /requestStep\("plan", "direction"\);/);
  assert.match(s, /requestStep\("plan", "collar"\); \/\/ #4271/);
  assert.match(s, /Target: E \{x\}, N \{y\}\. Type its Elev\./);
  assert.match(s, /\{handNote && [^\n]*?<Note data-hand-note=""/);
  assert.match(s, /Needs the target's E, N and Elev\./);
  assert.match(s, /Needs the target, azimuth and dip\./);
});

test("#4273 the pierce table's closed-solid heading and run cells wrap instead of ending in an ellipsis", () => {
  const s = read("src/components/PlannedHoleParts.jsx");
  assert.match(s, /const tdWrap = \{ overflowWrap: "anywhere", verticalAlign: "top" \};/);
  assert.match(s, /<td colSpan=\{4\} style=\{tdWrap\} title=\{g\.surfaceName\}>/);
  assert.match(s, /<td style=\{\{ \.\.\.tdWrap, paddingInlineStart: 8 \}\}>\{tr\("\{a\}, \{b\} \(\{m\} m\)"/);
});

// ---------- #4284
// (the lift / drift rows are in test/surveyDeviation1733.test.mjs)

// ---------- #4287 (the slips with a code answer)
test("#4287 (1) a solved azimuth keeps the digits it was rounded to: 289.7 is not 289.70000000000005", () => {
  const wrapAz = (v) => Math.round((((v % 360) + 360) % 360) * 1e6) / 1e6;
  assert.equal(((289.7 % 360) + 360) % 360, 289.70000000000005, "the old arithmetic");
  assert.equal(wrapAz(289.7), 289.7);
  assert.equal(wrapAz(-70.3), 289.7);
  assert.match(read("src/components/PlannedHoleParts.jsx"), /const wrapAz = \(v\) => Math\.round\(\(\(\(v % 360\) \+ 360\) % 360\) \* 1e6\) \/ 1e6/);
});

test("#4287 (2) (3) the drill program: no cost line that prints the metres again, no '1 holes', a decimal comma is said", () => {
  const d = read("src/components/DrillProgramSection.jsx");
  assert.match(d, /\[tr\("Holes"\), n\][\s\S]*\[tr\("Metres"\)[\s\S]*result\.money && \[tr\("Cost"\)/); // #5779: figures; no rate, no cost
  assert.match(d, /tr\("#\{n\} from \{pad\}: az \{a\}° \/ dip \{d\}° \/ \{L\} m \(total \{cum\}\)"/);
  assert.match(d, /Program of \{date\}: \{n\} hole, \{k\} drilled\./);
  assert.ok(d.includes('{/\\d,\\d/.test(dipsText) && <span role="note"'), "the dips box flags a comma between digits");
  assert.equal(/\d,\d/.test("-62,5"), true); assert.equal(/\d,\d/.test("-50, -65, -80"), false, "a list with spaces is not flagged");
});

test("#4287 (4) (5) (6) (12) the planned collar slips: the pattern's wording follows a function label, a far pick keeps one note, a refused Solve clears the old collar, a listed collar says when the terrain differs", () => {
  assert.match(read("src/components/PlannedHolePattern.jsx"), /typeof groundLabel !== "function" && placed\.some\(\(h\) => h\.zSource !== groundLabel\)/);
  const p = read("src/components/PlannedHoleParts.jsx");
  assert.match(p, /setCollarNote\(\{ warn: true, far: true, text: farText\(fc\) \}\); setPickInForm\(false\);/);
  assert.match(p, /lastSolved\.current && Number\(draft\.x\) === lastSolved\.current\[0\] && Number\(draft\.y\) === lastSolved\.current\[1\]\) \{ setDraft\(\(p\) => \(\{ \.\.\.p, x: "", y: "", z: "" \}\)\)/); // #4311: and its z_source with it
  assert.match(p, /Terrain here: \{g\} m\./);
});

test("#4287 (7) (8) (11) a Max at or above the model's highest block does not name the shell's range; the open-mesh line says the way on; length-weighted is said", () => {
  const v = read("src/modules/ViewerModule.jsx") + read("src/modules/viewer/voxelShellRun.js"); // the shell's run: its own file since #5725
  assert.match(v, /const hiBinds = Number\.isFinite\(hi\) && !\(Number\.isFinite\(model\.max\) && hi >= model\.max\);/);
  assert.match(v, /const rangeText = Number\.isFinite\(lo\) && hiBinds \?/);
  assert.match(read("src/components/UndrilledZonesPane.jsx"), /An open mesh has no inside to search\. Make a closed shell on a block model's card \(3D Modelling > Block models\)\./);
  assert.match(read("src/components/EvidenceOverlayPane.jsx"), /assays, length-weighted, no QC; 90th of the \{m\} mapped values/);
});
