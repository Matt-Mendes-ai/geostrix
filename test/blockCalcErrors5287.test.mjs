// TASKS.csv #5287 — the block calculator's errors: its own reasons (a formula to enter, a name or a unit to give, a model on another grid) stay
// as they are, since they say what to do; anything else (a fault in GeoStrix, a worker that died) says what failed and how to go on, the raw
// words behind More. Every step dialog can show either (StepDialog draws a notice's details behind More, #5286).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { dialogError } from "../src/lib/describeError.js";
import { detailsText } from "../src/lib/noticeDetails.js";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5287 dialogError: a reason as it is; a fault in the standard shape", () => {
  assert.equal(dialogError("Calculation failed.", new Error("Enter a formula.")), "Enter a formula.");
  const bug = dialogError("Calculation failed.", new TypeError("Cannot read properties of undefined (reading 'cells')"));
  assert.equal(typeof bug, "object");
  assert.equal(bug.level, "error");
  assert.equal(bug.text, "Calculation failed. If it repeats, use Help → Report a problem.");
  assert.match(detailsText(bug.more.props.children.props.details), /Cannot read properties of undefined \(reading 'cells'\)/);
  const gone = dialogError("Calculation failed.", new Error("GeoStrix's Python engine isn't reachable (not started)"));
  assert.equal(gone.text, "Calculation failed. Click Py in the status bar.");
});

test("#5287 the block calculator and StepDialog are wired to it", () => {
  const b = src("components/BlockCalculatorModal.jsx");
  assert.ok(!b.includes("setError(err.message)"));
  assert.match(b, /catch \(err\) \{ if \(!err\.cancelled\) setError\(dialogError\(tr\("Calculation failed\."\), err\)\); \}/);
  assert.match(b, /\} catch \(err\) \{ setError\(dialogError\(tr\("Not added\."\), err\)\); \}/);
  const s = src("components/StepDialog.jsx");
  assert.match(s, /\{error && <div role="alert" style=\{S\.error\}>\{typeof error === "string" \? error : error\.text\}\{error\.more && <MoreFold/); // side 4's #5286 form
});
