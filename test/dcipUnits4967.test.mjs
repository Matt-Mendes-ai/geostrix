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
test("#4967 declared and inferred milliamperes, and the note names the unit used", () => {
  near(rho("I (in mA)"), MA);
  near(rho("LINE: 1"), MA); // no declaration, 25 is above the threshold
  assert.match(parseDcipWhitespaceText(file("LINE: 1")).note, /I \(mA\)/);
  assert.match(parseDcipWhitespaceText(file("I (A)")).note, /I \(A\)/);
  near(Number(parseDcipWhitespaceText("A B M N Vp I\n0 10 20 30 10 2.5\n").rows[0].RHO), AMPS * 10); // below it: amperes
});
