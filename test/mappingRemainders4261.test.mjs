// TASKS.csv #4261 — the Kendal mapping remainders: a class of the sample colouring is hidden by a click (#4244), a measured number is a ramp under Colour by (#4245), a mostly-numeric
// map-layer field can be forced into classes (#4246). Synthetic samples only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anomalyClasses, textAttrFieldGroups } from "../src/lib/anomalyMap.js";
import { numericAttrValues, textAttrFields } from "../src/lib/textAttrFields.js";
import { isMostlyNumeric, isNumericField, graduatedStyle } from "../src/lib/mapGraduated.js";
import { hiddenOf, toggleHidden } from "../src/lib/hiddenClasses.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const samples = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, medium: "rock", values: {}, attrs: { Wave: i < 30 ? String(2198.8 + i * 0.38) : "NULL", Flag: String(i % 2), Lith: i % 3 ? "Vm" : "Pf" } }));

test("a hidden class is a list of labels on the colouring's settings, toggled one at a time", () => {
  assert.deepEqual([...hiddenOf(undefined)], []);
  const a = toggleHidden({}, "Vm (27)"); assert.deepEqual(a, ["Vm (27)"]);
  const b = toggleHidden({ hiddenClasses: a }, "Pf (13)"); assert.deepEqual(b, ["Vm (27)", "Pf (13)"]);
  assert.deepEqual(toggleHidden({ hiddenClasses: b }, "Vm (27)"), ["Pf (13)"]);
});

test("a measured number kept as a sample attribute is offered under Colour by, and drawn as a ramp with a no-value class", () => {
  assert.equal(numericAttrValues(samples, "Wave").length, 30);
  assert.equal(numericAttrValues(samples, "Flag"), null, "a 0 / 1 flag is a flag, not a ramp");
  assert.equal(numericAttrValues(samples, "Lith"), null);
  assert.ok(textAttrFields(samples).includes("Wave"));
  assert.ok(textAttrFieldGroups(samples).main.includes("Wave"), "a measurement differs on every sample: not 'other' for that");
  const r = anomalyClasses(samples, { mode: "field", field: "Wave" });
  assert.ok(r.classes.length >= 4 && r.classes.length <= 6);
  assert.match(r.classes[0].label, /^< /); assert.match(r.classes[r.classes.length - 1].label, /^≥ /);
  const counted = r.classes.reduce((n, c) => n + Number(/\((\d+)\)$/.exec(c.label)[1]), 0);
  assert.equal(counted, 30);
  assert.equal(r.classOf[35], -1, "a NULL cell has no class");
  assert.ok(r.classOf[0] < r.classOf[29], "a higher number is a higher class");
  assert.equal(new Set(r.classes.map((c) => c.color)).size, r.classes.length, "one ramp colour a class");
  const flag = anomalyClasses(samples, { mode: "field", field: "Flag" });
  assert.ok(flag.classes.every((c) => /^(present|absent) \(/.test(c.label)), "the flag classes are unchanged (#4245)");
});

test("a field that is mostly numbers can be put in classes on request", () => {
  const feat = (v) => ({ attributes: { m: v } });
  const half = [...Array.from({ length: 12 }, (_, i) => feat(String(i * 3.1))), ...Array.from({ length: 10 }, () => feat("see log"))];
  assert.ok(!isNumericField(half, "m"), "by itself it stays categorical");
  assert.ok(isMostlyNumeric(half, "m"));
  assert.equal(graduatedStyle(half, "m"), null);
  const forced = graduatedStyle(half, "m", true);
  assert.ok(forced.styleBreaks.length > 0 && forced.categories.some((c) => c.value === null), "the text cells are the no-value class");
  const few = [feat("1"), feat("2"), feat("1"), feat("2")];
  assert.ok(!isMostlyNumeric(few, "m"), "a coded field of two values is not offered");
});

test("wiring: the legend rows are buttons, the 3D view skips a hidden class and rebuilds, the card offers the forced classes", () => {
  assert.match(rd("../src/components/SurfaceAnomalyControls.jsx"), /onClick=\{\(\) => set\(\{ hiddenClasses: toggleHidden\(cfg, c\.label\) \}\)\}/);
  const v = rd("../src/modules/ViewerModule.jsx");
  assert.match(v, /if \(cl >= 0 && hiddenClasses\.has\(an\.classes\[cl\]\.label\)\) return;/);
  assert.match(v, /surfaceDrawnIdx, layerStyles\.surface_anomaly\?\.hiddenClasses\]/);
  const p = rd("../src/components/SurfaceMappingPanel.jsx");
  assert.match(p, /isMostlyNumeric\(l\.features, l\.styleField\)/);
  assert.match(p, /changeStyleField\(l, l\.styleField, true\)/);
});

test("#4261 (#4245, #4256) wiring: a sample table with no hole is offered as surface samples; the hints; the Stereonet key and the legend name", () => {
  const m = rd("../src/components/ImportMappingModal.jsx");
  assert.match(m, /const sampleTable = useMemo\(\(\) => isSurfaceSampleTable\(modal\.headers \|\| \[\][^)]*\) && !!qcColumns\(modal\.headers \|\| \[\]\)\.sample_id/);
  assert.match(m, /requestModuleAction\("import-surface-file", \{ file \}\)/);
  assert.match(m, /!looksLikeSurfaceStructures\(modal\.headers\) && !sampleTable && looksLikeStationTable/, "survey stations only when it is not a sample table");
  assert.match(rd("../src/modules/GeochemModule.jsx"), /useModuleAction\(\["import-surface-file"\], \(_a, p\) => \{ if \(p\?\.file\) handleSurfaceFile\(p\.file\); \}\)/);
  const s = rd("../src/components/SurfaceMappingPanel.jsx");
  assert.match(s, /\{!mapLayers\.length && <div[^>]*>\{tr\("No map file\? Try Maps > Geology\./);
  assert.match(s, /\{!canSubcrop && <div[^>]*>\{tr\("Subcrop needs a lithology log/); // #5779: among the choices of Add map layer…
  const st = rd("../src/components/StereonetModal.jsx");
  assert.match(st, /const keyList = useMemo\(\(\) => \{ const on = new Set\(typed\.map\(typeKeyOf\)\)/);
  assert.match(st, /\(keyList\.length > 1 \|\| both \|\| \(showMean && stats\)\)/);
  assert.match(rd("../src/components/ViewportFigureOverlay.jsx"), /textOverflow: "ellipsis", minWidth: 0/);
});
