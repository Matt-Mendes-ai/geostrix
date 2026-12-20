// TASKS.csv #5287 — the 3D Modelling runs' failures in the standard shape (lib/notices.js describeError, #5214): what failed, then how to go on
// by the kind of failure (the Python engine not reachable, a run too heavy, contact lost, a fault in GeoStrix itself), the engine's or the
// code's own words behind More. A message that is the run's own reason stays in the line (it is what the user acts on).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { describeError, failureKind, runFailure } from "../src/lib/describeError.js";
import { plainEngineError } from "../src/lib/gempyLimits.js";
import { detailsText } from "../src/lib/noticeDetails.js";
const moreOf = (n) => detailsText(n.more.props.children.props.details); // #5214: the More text is formatted lazily

const UNREACHABLE = "GeoStrix's Python engine isn't reachable (not started, still starting, or blocked) — click \"Py\" in the status bar for what to check.";

test("#5287 the kinds of failure, from the texts desktop.js and desktopJobs.js give", () => {
  assert.equal(failureKind(UNREACHABLE), "unreachable");
  assert.equal(failureKind("GeoStrix's Python engine didn't answer within 30 s — it may still be busy"), "heavy");
  assert.equal(failureKind("Stopped after 15 minutes. Try a coarser resolution or fewer points/orientations."), "heavy");
  assert.equal(failureKind("Timed out after 5 minutes waiting on the sidecar."), "heavy");
  assert.equal(failureKind("MemoryError: Unable to allocate 12.4 GiB"), "heavy");
  assert.equal(failureKind("Lost contact with the Python engine during the run (3 status checks in a row failed: x)"), "restart");
  assert.equal(failureKind("This Python engine is older than the app: restart GeoStrix."), "restart");
  assert.equal(failureKind(new TypeError("Cannot read properties of undefined (reading 'x')")), "bug");
  assert.equal(failureKind(new Error("Too few contacts for Top of B: 2 (3 needed).")), "reason");
  assert.equal(failureKind("not enough points"), "reason");
});

test("#5287 a failure says what failed and how to go on; the raw words are behind More", () => {
  const n = describeError(runFailure("Stack model failed.", UNREACHABLE));
  assert.equal(n.level, "error");
  assert.equal(n.text, "Stack model failed. Click Py in the status bar.");
  assert.match(moreOf(n), /^Message: GeoStrix's Python engine isn't reachable/);
  const b = describeError(runFailure("Vein model failed.", new TypeError("x.map is not a function")));
  assert.equal(b.text, "Vein model failed. If it repeats, use Help → Report a problem.");
  assert.equal(moreOf(b), "Message: x.map is not a function");
  // the run's own reason: in the line, and the names of what it was solving behind More
  const r = describeError(runFailure("Stack model failed.", "not enough points", { names: "Top of A, Top of B" }));
  assert.equal(r.text, "Stack model failed. not enough points.");
  assert.equal(moreOf(r), "Message: Top of A, Top of B: not enough points");
  // the engine's list-length refusal in words (#3162), and more said after the reason
  const l = describeError(runFailure("Stack model failed.", "surfaces: List should have at most 16 items after validation, not 17", { also: "Check the stack.", word: plainEngineError }));
  assert.equal(l.text, "Stack model failed. The modelling engine takes at most 16 units in one model, and this one has 17. Check the stack.");
});

test("#5287 the runs use it: no 3D Modelling failure prints a bare message", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const runs = src("modules/viewer/modellingRuns.js");
  for (const k of ["{label} failed: {error}", "Unit body failed: {v}", "Alteration halo failed: {v}", "Vein model failed: {v}", "Numeric model failed: {v}"]) assert.ok(!runs.includes(`"${k}"`), k);
  for (const k of ["{label} failed.", "Unit body failed.", "Alteration halo failed.", "Vein model failed.", "Numeric model failed."]) assert.ok(runs.includes(`runFailure(tr("${k}"`), k);
  assert.match(src("modules/viewer/domainUpdateRun.js"), /runFailure\(tr\("Updating \\"\{name\}\\" failed\."/);
  assert.match(src("modules/viewer/useModelling.js"), /errorNotice\(tr\("The modelling tools didn't load\. Restart GeoStrix and try again\."\), String\(err\)\)/);
  assert.doesNotMatch(src("modules/viewer/useModelling.js"), /import[^;]*describeError/, "startup loads no describeError (#5214)");
});
