// TASKS.csv #4205 (Kendal review) — an alteration halo from 5 holes at 3 sites was 99 % farther than 50 m from any logged interval, yet it was drawn solid with its
// volume (1.4 billion m³) in the tooltip and the message, and the guided card and the Result step gave no volume and no shares. Now a halo half or more of which is
// far from the logs (#1740's count) is drawn faint with no volume, said on the card, in Result and in the surface list. Synthetic records.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { haloResult, ALTERATION } from "../src/modules/viewer/guided/guidedTools.js";
import { alterationResult } from "../src/lib/paneSteps.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const far = { name: "Alteration halo: EP", params: { tool: "alteration halo (indicator envelope)", target: "EP", generatedAt: "t1", searchRadiusM: 602.4, volumeWithheld: true, volumeWithheldWhy: "far",
  farFromLogs: { share: 0.99, beyondM: 50 }, beyondDrilling: { share: 0.26, holeSpacingM: 502 }, samplesInside: { inside: 101, of: 123 }, samplePoints: 225, alteredSamplePoints: 123 } };
const near = { name: "Alteration halo: SER", params: { tool: "alteration halo (indicator envelope)", target: "SER", generatedAt: "t2", searchRadiusM: 60, volumeM3: 2400000,
  farFromLogs: { share: 0.2, beyondM: 50 }, beyondDrilling: { share: 0.01, holeSpacingM: 50 }, samplesInside: { inside: 40, of: 40 }, volumeWithheld: false } };

test("#4205 the guided card says the volume, or why there is none, and the two shares", () => {
  assert.deepEqual(haloResult(far), [
    "Alteration halo: EP: no volume: 99 % of it is over 50 m from the logs, so its size is the 602 m search's.",
    "26 % of it is over one hole spacing (502 m) from the logs."]);
  assert.deepEqual(haloResult(near), ["Alteration halo: SER: about 2,400,000 m³.", "20 % of it is over 50 m from the logs."]);
  const unit = { name: "Envelope: P", params: { volumeWithheld: true, samplesInside: { inside: 3, of: 10 } } };
  assert.deepEqual(haloResult(unit), ["Envelope: P: no volume: it holds only 3 of its 10 sample points."]);
  assert.deepEqual(ALTERATION.result([far, near]).length, 4);
});

test("#4205 the Result step reads the volume, or why it is withheld", () => {
  const a = alterationResult([far]);
  assert.deepEqual([a.volumeM3, a.withheld], [null, "far"]);
  const b = alterationResult([far, near]);
  assert.deepEqual([b.volumeM3, b.withheld], [2400000, null]);
  assert.equal(alterationResult([{ name: "x", params: { tool: "unit body (indicator envelope)", volumeWithheld: true } }]).withheld, "samples");
  const pane = read("../src/modules/viewer/panes/AlterationPane.jsx");
  assert.ok(pane.includes('ar.withheld ? { label: tr("Volume"), value: ar.withheld === "far" ? tr("None: mostly far from the logs") : tr("None: misses its own samples"), level: "high" }'));
});

test("#4205 the run: far from the logs at half or more means faint, no volume in the tooltip, the message or the list", () => {
  const r = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(r.includes("const farWithheld = !isCode && !withheld && !!farLogs.inside && farLogs.share >= 0.5;"));
  assert.ok(r.includes("if (farWithheld) { mesh.material.opacity = 0.25; mesh.material.depthWrite = false; }"));
  assert.ok(r.includes('...(farWithheld ? { volumeWithheld: true, volumeWithheldWhy: "far" } : vol.watertight && !withheld ? { volumeM3: roundVolume(vol.volumeM3) } : {}),'));
  assert.ok(r.includes('m search${farWithheld ? `\\n${tr("No volume: mostly far from the logs")}`'));
  assert.ok(r.includes('v5: farWithheld ? tr(", closed (no volume: mostly far from the logs)")'));
  // the farWithheld test comes after the far count it reads, and the record after both
  assert.ok(r.indexOf("const farLogs = farFromSamples(") < r.indexOf("const farWithheld =") && r.indexOf("const farWithheld =") < r.indexOf('volumeWithheldWhy: "far"'));
  assert.ok(read("../src/modules/ViewerModule.jsx").includes('s.params.volumeWithheldWhy === "far" /* #4205 */ ? tr("No volume: {p} % of this halo is over {d} m'));
});
