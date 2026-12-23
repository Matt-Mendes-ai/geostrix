// TASKS.csv #4659 (Codex review batch 06, GS-37) — the remembered Estimation settings, the variogram hand-off and the anisotropy
// were kept under the project's NAME, so two 'Untitled project' tabs shared them (ordinary kriging with the other one's nugget,
// sill and range). They are kept under the open project's key (#3953) now, which a tab carries and a rename or Save As keeps.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as mem from "../src/lib/estimateMemory.js";
import { newProjectKey, syncTabKeys } from "../src/lib/projectJobs.js";

const read = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const model = { symbol: "Au", model: "spherical", nugget: 0.1, sill: 2, range: 875 };
const settingsOf = (key) => mem.lastEstimateSettings.get(mem.estimateSettingsKey(key));

test("#4659 two open projects of one name (two untitled tabs, one file name in two folders) share nothing", () => {
  const a = newProjectKey(), b = newProjectKey(), heard = [];
  const off = mem.onVariogramHandoff((key) => heard.push(key));
  mem.sendVariogramToEstimation(a, model);
  mem.sendFlatSearchToEstimation(a, { radiusM: 60, reachM: 6 });
  mem.rememberAnisotropy(a, "Au", { ratio: 7 });
  off();
  assert.equal(settingsOf(a).vgRange, "875");
  assert.equal(settingsOf(b), undefined, "the other tab opens on its own defaults");
  assert.equal(mem.anisotropyFor(b, "Au"), null);
  assert.deepEqual(heard, [mem.estimateSettingsKey(a)]);
  assert.notEqual(mem.estimateSettingsKey(b), heard[0], "an open dialog of the other project does not take the model");
});

test("#4659 a project keeps its settings while it is open (rename, Save As, tab switches) and loses them when it is closed or replaced", () => {
  const keys = new Map(), a = newProjectKey(), b = newProjectKey();
  syncTabKeys(keys, ["t1"], "t1", a);
  mem.sendVariogramToEstimation(a, model);
  mem.rememberAnisotropy(a, "Au", { ratio: 7 });
  mem.rememberAnisotropy(a, "Cu", { ratio: 2 });
  mem.rememberAnisotropy(b, "Au", { ratio: 3 });
  assert.deepEqual(syncTabKeys(keys, ["t1", "t2"], "t2", b), [], "another tab: nothing is gone");
  assert.equal(settingsOf(a).vgRange, "875");
  assert.deepEqual(syncTabKeys(keys, ["t2"], "t2", b), [{ key: a, reason: "closed" }]);
  mem.forgetEstimates(a);
  assert.equal(settingsOf(a), undefined);
  assert.equal(mem.anisotropyFor(a, "Au"), null);
  assert.equal(mem.anisotropyFor(a, "Cu"), null);
  assert.deepEqual(mem.anisotropyFor(b, "Au"), { ratio: 3 });
  assert.equal(settingsOf(newProjectKey()), undefined, "the same file opened again starts from the defaults");
});

test("#4659 every reader and writer passes the open project's key, and the store drops a closed project's", () => {
  const dialog = read("components/GradeEstimationModal.jsx"), vg = read("components/VariogramModal.jsx"), shell = read("modules/viewer/panes/GradeShellPane.jsx"), store = read("lib/store.jsx");
  assert.match(dialog, /const \[openedKey\] = useState\(\(\) => estimateSettingsKey\(getProjectToken\(\)\.key\)\);/);
  assert.doesNotMatch(dialog, /estimateSettingsKey\(project\)/);
  assert.match(vg, /sendVariogramToEstimation\(result\.projectKey, /);
  assert.match(vg, /sendFlatSearchToEstimation\(kept\.projectKey, /);
  assert.match(vg, /rememberAnisotropy\(kept\.projectKey, /);
  assert.match(shell, /anisotropyFor\(getProjectToken\(\)\.key, numericSymbol\)/);
  assert.match(store, /\{ jobsRef\.current\.projectClosed\(key, reason\); forgetEstimates\(key\); planKeptModule\(\)\.then\(\(m\) => m\.forgetPlan\(key\)\); lateRef\.current\.late\.writer\?\.closed\(key\); \}/); // forgetPlan: #4670
});

test("#4659 a reprojection gives the same project a new key: its settings move, without the typed grid origin when the coordinates changed", () => {
  const a = newProjectKey(), b = newProjectKey(), c = newProjectKey();
  mem.sendVariogramToEstimation(a, model);
  mem.lastEstimateSettings.set(mem.estimateSettingsKey(a), { ...settingsOf(a), originE: "500000", originN: "6200000", originZ: "900" });
  mem.rememberAnisotropy(a, "Au", { ratio: 7 });
  mem.moveEstimates(a, b); // one object reprojected: the project's own coordinates are as they were
  assert.equal(settingsOf(a), undefined);
  assert.equal(settingsOf(b).originE, "500000");
  assert.deepEqual(mem.anisotropyFor(b, "Au"), { ratio: 7 });
  mem.moveEstimates(b, c, { newCoordinates: true });
  assert.equal(settingsOf(c).vgRange, "875");
  assert.equal(settingsOf(c).originE, undefined);
  assert.equal(settingsOf(c).originN, undefined);
  assert.equal(settingsOf(c).originZ, "900", "elevations do not change");
  assert.match(read("lib/store.jsx"), /moveEstimates\(keyBefore, projectKeyRef\.current, \{ newCoordinates: true \}\);[\s\S]*moveEstimates\(keyBefore, projectKeyRef\.current\);/);
});
