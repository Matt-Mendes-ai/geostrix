// TASKS.csv #4205 (Kendal review) — an alteration halo from 5 holes at 3 sites was 99 % farther than 50 m from any logged interval, yet it was drawn solid with its
// volume (1.4 billion m³) in the tooltip and the message, and the guided card and the Result step gave no volume and no shares. Now a halo half or more of which is
// far from the logs (#1740's count) is drawn faint with no volume, said on the card, in Result and in the surface list. Synthetic records.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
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

test("#4205 the guided card says the volume, or that there is none (one line; the shares are in the Result step and Help)", () => {
  assert.deepEqual(haloResult(far), ["Alteration halo: EP: no volume."]);
  assert.deepEqual(haloResult(near), ["Alteration halo: SER: about 2,400,000 m³."]);
  assert.deepEqual(haloResult({ name: "Envelope: P", params: { volumeWithheld: true, samplesInside: { inside: 3, of: 10 } } }), ["Envelope: P: no volume."]);
  assert.deepEqual(ALTERATION.result([far, near]).length, 2);
});

test("#4205 the Result step reads the volume, or why it is withheld", () => {
  const a = alterationResult([far]);
  assert.deepEqual([a.volumeM3, a.withheld], [null, "far"]);
  const b = alterationResult([far, near]);
  assert.deepEqual([b.volumeM3, b.withheld], [2400000, null]);
  assert.equal(alterationResult([{ name: "x", params: { tool: "unit body (indicator envelope)", volumeWithheld: true } }]).withheld, "samples");
  const pane = read("../src/modules/viewer/panes/AlterationPane.jsx");
  assert.ok(pane.includes('ar.withheld ? { label: tr("Volume"), value: ar.farBeforeLimit == null ? tr("Withheld") : tr("Withheld ({p}% before the limit)", { p: Math.round(ar.farBeforeLimit * 100) }) /* #5695 */, title: ar.withheld === "far" ? tr("Over {d} m from logs", { d: Math.round(ar.farM) }) : ar.withheld === "one" ? tr("One hole gives no spacing: no reach limit, no volume.") /* #5720 */ : tr("Misses its samples"), level: "high" }'));
});

test("#4205 the run: far from the logs at half or more means faint, no volume in the tooltip, the message or the list", () => {
  const r = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(r.includes("const farWithheld = !isCode && !withheld && !!drawn.inside && drawn.share >= 0.5;"));
  assert.ok(r.includes("if (farWithheld) { mesh.material.opacity = 0.25; mesh.material.depthWrite = false; }"));
  assert.ok(r.includes(': farWithheld ? { volumeWithheld: true, volumeWithheldWhy: "far" } : vol.watertight && !withheld ? { volumeM3: roundVolume(vol.volumeM3) } : {}),'));
  assert.ok(r.includes(': farWithheld ? `\\n${tr("No volume (far from the logs)")}`'));
  assert.ok(r.includes(': farWithheld ? tr(", no volume (far from the logs)")'));
  // the farWithheld test comes after the far count it reads, and the record after both
  assert.ok(r.indexOf("const farLogs = farFromSamples(") < r.indexOf("const farWithheld =") && r.indexOf("const farWithheld =") < r.indexOf('volumeWithheldWhy: "far"'));
  assert.ok(viewerWithSidebar().includes('s.params.volumeWithheldWhy === "far" /* #4205 */ ? tr("No volume (far from the logs)")'));
});
