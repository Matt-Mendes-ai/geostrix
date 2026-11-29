// TASKS.csv #4120 (#4107 sweep) — the Variogram tool's 'Use this model in Estimation' was lost while the Estimation dialog was open: the dialog
// stored what it showed when it closed, over the hand-off. An open dialog on the same element now takes the model at once; one on another
// element keeps the hand-off when it closes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lastEstimateSettings, estimateSettingsKey, sendVariogramToEstimation, onVariogramHandoff, storeEstimateSettings } from "../src/lib/estimateMemory.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const fit = { symbol: "Au", model: "spherical", nugget: 0.006, sill: 0.19, range: 80, from: "All pairs, lag 17 m, r² 0.53" };

test("an open dialog hears the hand-off; one that stopped listening does not", () => {
  const project = { id: "p4120a" }, key = estimateSettingsKey(project), heard = [];
  const off = onVariogramHandoff((k, h) => heard.push([k, h.symbol, h.method, h.vgNugget, h.vgRange]));
  sendVariogramToEstimation(project, fit);
  off();
  sendVariogramToEstimation(project, { ...fit, symbol: "Cu" });
  assert.deepEqual(heard, [[key, "Au", "ok", "0.006", "80"]]);
  lastEstimateSettings.delete(key);
});

test("closing a dialog that did not take the hand-off keeps it over the dialog's own fields", () => {
  const project = { id: "p4120b" }, key = estimateSettingsKey(project);
  lastEstimateSettings.set(key, { symbol: "Au", method: "idw2", cellSize: 10 });
  const opened = lastEstimateSettings.get(key); // what the dialog read when it opened: no hand-off yet
  sendVariogramToEstimation(project, fit); // sent while it is open (another element in the dialog, so not taken live)
  const mine = { symbol: "Cu", method: "idw2", vgModel: "spherical", vgNugget: "", vgSill: "", vgRange: "", cellSize: 12, capValue: 900, handoffSeq: opened.handoffSeq || 0 };
  const s = storeEstimateSettings(key, mine);
  assert.deepEqual([s.symbol, s.method, s.vgModel, s.vgNugget, s.vgSill, s.vgRange, s.vgFrom, s.cellSize, s.sourceKey], ["Au", "ok", "spherical", "0.006", "0.19", "80", fit.from, 12, "assay"]);
  assert.equal(s.capValue, undefined); // the Cu cap does not follow the Au model
  assert.equal(lastEstimateSettings.get(key), s);
  lastEstimateSettings.delete(key);
});

test("a dialog that took the hand-off (or saw none) stores its own fields, edits included", () => {
  const project = { id: "p4120c" }, key = estimateSettingsKey(project);
  const sent = sendVariogramToEstimation(project, fit);
  const mine = { symbol: "Au", method: "ok", vgModel: "exponential", vgNugget: "0.01", vgSill: "0.2", vgRange: "90", handoffSeq: sent.handoffSeq };
  assert.equal(storeEstimateSettings(key, mine), mine);
  lastEstimateSettings.delete(key);
  const plain = { symbol: "Au", method: "idw2" };
  assert.equal(storeEstimateSettings(key, plain), plain);
  lastEstimateSettings.delete(key);
});

test("wiring: the dialog listens while open, remembers what it took, and closes through storeEstimateSettings", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /useEffect\(\(\) => onVariogramHandoff\(\(key, h\) => \{/);
  assert.match(m, /if \(key !== estimateSettingsKey\(project\) \|\| sourceKey !== "assay" \|\| h\.symbol !== symbol\) return;/);
  assert.match(m, /setMethod\("ok"\); setVgModel\(h\.vgModel\); setVgNugget\(h\.vgNugget\); setVgSill\(h\.vgSill\); setVgRange\(h\.vgRange\);/);
  assert.match(m, /vgFrom, handoffSeq: handoffTaken\.current \/\* #4120 \*\/ \};/);
  assert.match(m, /useEffect\(\(\) => \(\) => \{ storeEstimateSettings\(settingsKey, remember\.current\); \}, \[settingsKey\]\);/);
  assert.ok(!/lastEstimateSettings\.set\(/.test(m));
});
