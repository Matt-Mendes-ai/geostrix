// TASKS.csv #4206 (Kendal review) — the guided Cover card's 'What I chose and why' described a run that did not happen: the contacts plus one drill spacing (186 m)
// across with 86.2 m cells, where the run used its own box and cells. After a run the card (and an AI app's build) states the run's box and cells from the
// surface's record, and calls the spacing what it is. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { autoSurface, runReasons } from "../src/lib/auto/autoSurface.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const collars = [0, 1, 2, 3, 4, 5].map((i) => ({ hole_id: `DH-23-00${i}`, x: 1000 + (i % 3) * 200, y: 5000 + Math.floor(i / 3) * 200, z: 500 }));
const contacts = collars.map((c, i) => ({ hole_id: c.hole_id, x: c.x, y: c.y, z: 480 - i }));

test("#4206 after the run, the box and cells are the run's, the spacing named for what it is", () => {
  const auto = autoSurface({ collars, contacts, hasLogs: true });
  assert.ok(auto.ok && auto.values.spacingM === 200 && auto.values.atHalfDepth === false);
  assert.ok(auto.reasons.some((r) => r.field === "extent"));
  const made = [{ name: "Base of OB", params: { extent: [-800, 554, -400, 369, -215, 831], blockCellM: [135.4, 128.2, 130.7], contactFit: { meshCellM: 51 } } }];
  assert.deepEqual(runReasons(auto, made), [
    "The run's model box: 1,354 × 769 × 1,046 m, in cells of 135 × 128 × 131 m.", // metres(): whole metres from 100 m
    "Its detail aims at cells half as wide as the drill sites are apart (200 m).",
    "The surface is drawn on cells of about 51 m.",
  ]);
  // spacing measured at half depth (a survey given): said so
  assert.match(runReasons({ ...auto, values: { ...auto.values, atHalfDepth: true } }, made)[1], /holes are apart at half depth \(200 m\)/);
  // no record of the run's box: the planned reasons, as before
  assert.deepEqual(runReasons(auto, [{ name: "x", params: {} }]), auto.reasons.map((r) => r.text));
});

test("#4206 the card and the AI build read the run's reasons for the box-sized tools only", () => {
  assert.ok(read("../src/modules/viewer/guided/GuidedTool.jsx").includes("...(tool.auto ? p.auto.reasons.map((x) => x.text) : runReasons(p.auto, made) /* #4206 — what the run used */)"));
  assert.ok(read("../src/modules/viewer/guided/guidedRun.js").includes("const reasons = (tool.auto ? (auto.reasons || []).map((x) => x.text) : runReasons(auto, made) /* #4206 — what the run used */).filter(Boolean);"));
  const r = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(r.includes("blockCellM: blockCellsM(extent, resolution).map((v) => Math.round(v * 10) / 10)") && r.includes("extent: extent.map((v) => Math.round(v)),"), "the record the card reads");
});
