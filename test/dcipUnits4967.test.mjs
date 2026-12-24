// TASKS.csv #4967 — a current declared in amperes stays in amperes, whatever its size
import test from "node:test";
import assert from "node:assert/strict";
import { parseDcipWhitespaceText } from "../src/lib/dcip.js";

const file = (head) => `${head}\nA B M N Vp I\n0 10 20 30 10 25\n`;
const rho = (head) => Number(parseDcipWhitespaceText(file(head)).rows[0].RHO);
const AMPS = 0.0753982, MA = 75.3982;
const near = (v, w) => assert.ok(Math.abs(v - w) < w * 1e-4, `${v} is not ${w}`);

test("#4967 declared amperes are not read as milliamperes", () => {
  for (const head of ["Vp (mV), I (A)", "I (in A)", "I [A]", "Current in amps", "I in A."]) near(rho(head), AMPS);
});
test("#4967 declared milliamperes, and the note names the unit used", () => {
  near(rho("I (in mA)"), MA);
  assert.match(parseDcipWhitespaceText(file("I (in mA)")).note, /I \(mA\)/);
  assert.match(parseDcipWhitespaceText(file("I (A)")).note, /I \(A\)/);
  assert.ok(parseDcipWhitespaceText(file("LINE: 1")).needsCurrentUnit); // #5499 — no declaration: asked, not guessed from the size
});
