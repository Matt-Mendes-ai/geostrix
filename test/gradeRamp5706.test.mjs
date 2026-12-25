// TASKS.csv #5706 — the ramp while one element is shown, and the pale neutral shell. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import { rampWhileSingle, ownStyle, newShellColour, rampColour, NEUTRAL_SHELL, GRADE_RAMP } from "../src/lib/gradeRamp.js";
import { seedBreaks } from "../src/lib/colorRamp.js";
import { nextShellColour } from "../src/lib/shellColour.js";

const range = { min: 0, p50: 0.1, p90: 1, p975: 3, max: 20, unit: "g/t" };

test("one element shown: new seeded classes take the ramp; several keep their own hue", () => {
  const styles = { Au: { breaks: seedBreaks(range, "#e2a63c") }, Cu: { breaks: seedBreaks(range, "#56b4e9") } };
  const one = rampWhileSingle(styles, ["Au"]);
  const n = styles.Au.breaks.length;
  assert.deepEqual(one.Au.breaks.map((b) => b.color), styles.Au.breaks.map((_, i) => rampColour(i, n)));
  assert.equal(new Set(one.Au.breaks.map((b) => b.color)).size, n);
  assert.equal(one.Cu, styles.Cu);
  assert.equal(rampWhileSingle(styles, ["Au", "Cu"]), styles);
  assert.deepEqual(ownStyle(one.Au), styles.Au); // nothing edited: what is stored is unchanged
});

test("saved and user colours stay", () => {
  const saved = { Au: { breaks: seedBreaks(range, "#e2a63c").map(({ ramp, ...b }) => b) } };
  assert.equal(rampWhileSingle(saved, ["Au"]), saved);
  const shown = rampWhileSingle({ Au: { breaks: seedBreaks(range, "#e2a63c") } }, ["Au"]).Au;
  const edited = { ...shown, breaks: shown.breaks.map((b, i) => (i ? b : { ...b, color: "#123456", seeded: undefined })) };
  const stored = ownStyle(edited).breaks;
  assert.equal(stored[0].color, "#123456");
  assert.equal(stored[1].color, shown.breaks[1].hueColor);
});

test("a new shell is pale neutral while at most one element is shown, and only one of them", () => {
  rampWhileSingle({}, ["Au"]);
  assert.equal(newShellColour([], nextShellColour), NEUTRAL_SHELL);
  assert.equal(newShellColour([NEUTRAL_SHELL], nextShellColour), nextShellColour([NEUTRAL_SHELL]));
  rampWhileSingle({}, ["Au", "Cu"]);
  assert.equal(newShellColour([], nextShellColour), nextShellColour([]));
  assert.equal(rampColour(0, 5), GRADE_RAMP[0]);
});

test("the ramp darkens steadily with the grade, for any number of classes", async () => {
  const { labLightness } = await import("../src/lib/colorRamp.js");
  for (let n = 2; n <= 8; n++) {
    const L = Array.from({ length: n }, (_, i) => labLightness(rampColour(i, n)));
    L.forEach((l, i) => assert.ok(!i || l < L[i - 1] - 3, `${n} classes: ${L.map(Math.round)}`));
  }
});
