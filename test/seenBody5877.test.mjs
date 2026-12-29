// TASKS.csv #5877 — a magnetic or gravity cell counts as seen where a stated cube would stand at least 5 times out of the noise. The cube can be changed on a
// finished model; the values never change, and a model made before keeps its own cut-off. Made-up cells.
import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { seenPatch, seenShare, startBody, seenCut, SEEN_SIDES } from "../src/lib/seenBody.js";
import { voxelCellShown, voxelCellCounted, measuredModel, writtenModel, blocksCounted } from "../src/lib/viewer/geomath.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { blockModelCsvText, blockModelParamLines } from "../src/lib/blockModelExport.js";
import { resultToVoxelModel } from "../src/lib/inversion.js";

const REF = { side: 100, contrast: 0.02 };
// one column of cells: the support falls with depth, 40 at the top to 0.001
const SUPPORT = [40, 12, 5, 4.9, 1, 0.7, 0.1, 0.041, 0.02, 0.001];
const col = (v) => SUPPORT.map((_, i) => v(i));
const result = (support = SUPPORT) => ({ method: "mag", style: "smooth", cells: { x: col(() => 500000), y: col(() => 6e6), z: col((i) => 950 - 100 * i), dx: col(() => 100), dy: col(() => 100), dz: col(() => 100), value: col((i) => 0.01 * (i + 1)), support } });
const make = (body = REF, support) => { const m = resultToVoxelModel(result(support), { surveyName: "s" }); return { ...m, id: "v1", min: 0.01, max: 0.1, params: { tool: "t" }, ...seenPatch(m, body, REF) }; };
const seen = (m) => m.cells.map((c) => (c.unmeasured ? 0 : 1)).join("");

test("5 times over the noise, for the cube stated: a 200 m cube asks an eighth, twice the contrast a half", () => {
  assert.equal(seenCut(REF, REF), 5);
  assert.equal(seenCut({ side: 200, contrast: 0.02 }, REF), 5 / 8);
  assert.equal(seenCut({ side: 100, contrast: 0.04 }, REF), 2.5);
  assert.equal(seen(make()), "1110000000"); // 5 is in
  assert.equal(seen(make({ side: 200, contrast: 0.02 })), "1111110000");
  assert.equal(seen(make({ side: 1000, contrast: 0.02 })), "1111111110");
});

test("it opens with the smallest of 100, 200, 500 and 1000 m that shows 2 % of the model, by volume; what the user stated wins", () => {
  const cells = (s) => resultToVoxelModel(result(s), { surveyName: "s" }).cells, all = (v) => col(() => v);
  assert.deepEqual(startBody(cells(SUPPORT), REF), REF);
  assert.equal(startBody(cells(all(0.7)), REF).side, 200);
  assert.equal(startBody(cells(all(0.05)), REF).side, 500);
  assert.equal(startBody(cells(all(0.006)), REF).side, 1000);
  assert.equal(startBody(cells(all(0)), REF).side, SEEN_SIDES[3]); // nothing helps: the largest
  assert.deepEqual(startBody(cells(all(0.05)), REF, { side: 150, contrast: 0.1 }), { side: 150, contrast: 0.1 });
  assert.deepEqual(startBody(cells(all(0.7)), REF, { side: null, contrast: 0.2 }), { side: 100, contrast: 0.2 }); // the contrast alone: the side still chosen
  const small = cells(SUPPORT.map((_, i) => (i ? 0 : 9))); small[0].dx = 10; // one seen cell of ten, but 1 % of the volume
  assert.ok(seenShare(small, REF, REF) < 0.02); assert.equal(startBody(small, REF).side, 1000);
});

test("only which cells count changes: the values, the places and the support are the engine's, whatever body is stated", () => {
  const strip = (m) => m.cells.map(({ unmeasured: _u, ...c }) => c), raw = resultToVoxelModel(result(), { surveyName: "s" }).cells;
  let m = make();
  for (const side of [100, 1000, 37, 500, 100]) { m = { ...m, ...seenPatch(m, { side, contrast: 0.02 }) }; assert.deepEqual(strip(m), raw); }
  assert.equal(seen(m), "1110000000"); // and back
  assert.equal(m.supportCutoff, 0);
});

test("unseen cells are grey as it opens and no figure counts them; hidden and in colour as chosen, also after another body", () => {
  const m = make();
  assert.equal(m.unmeasured, "grey");
  assert.equal(m.cells.filter((c) => voxelCellShown(m, c)).length, 10);
  assert.equal(m.cells.filter((c) => voxelCellCounted(m, c)).length, 3);
  assert.equal(measuredModel(m).cells.length, 3);
  const c = { ...m, unmeasured: "colour" }, next = { ...c, ...seenPatch(c, { side: 200, contrast: 0.02 }) };
  assert.equal(next.unmeasured, "colour");
  assert.match(blocksCounted(next), /^all blocks/);
  const whole = { ...m, ...seenPatch(m, { side: 9000, contrast: 0.02 }) };
  assert.equal(whole.unmeasured, undefined); // all seen: no choice to make
});

test("the record and the files say the body, and that being seen does not make the drawing right", () => {
  const m = { ...make({ side: 200, contrast: 0.02 }), name: "m" }, text = blockModelParamLines(writtenModel(m), "datamine").join("\n");
  assert.match(text, /6 of 10 blocks are inside it: there a 200 m cube of 0\.02 SI would stand at least 5 times out of the noise/);
  assert.match(text, /does not say that what is drawn there is right/);
  assert.match(text, /times out of the noise, for a 100 m cube of 0\.02 SI/);
  const g = seenPatch({ ...m, method: "grav" }, { side: 100, contrast: 0.2 }, { side: 100, contrast: 0.2 });
  assert.match(g.params.sensitivityLimit, /0\.2 g\/cm³/);
});

test("the CSV holds every block with its support and whether it is inside; Hidden leaves the unseen ones out", async () => {
  const rows = async (m) => (await blockModelCsvText(writtenModel(m), "datamine")).trim().split(/\r?\n/).filter((l) => !l.startsWith("#"));
  const all = await rows(make()), head = all[0].split(",");
  assert.equal(all.length, 11);
  assert.equal(all.slice(1).map((l) => l.split(",")[head.indexOf("INSIDE_LIMIT")]).join(""), "1110000000");
  assert.equal(all[1].split(",")[head.indexOf("SUPPORT")], "40");
  assert.equal((await rows({ ...make(), unmeasured: "hide" })).length, 4);
});

test("saved and opened: the body, the marks and the choice come back; a model from before keeps its cut-off and gets nothing", () => {
  const m = make({ side: 200, contrast: 0.05 }), old = { ...resultToVoxelModel(result([1, 0.5, 0.1, 0.02, 0.01, 0.006, 0.004, 0.003, 0.002, 0.001]), { surveyName: "s" }), id: "v0", supportCutoff: 0.005 };
  const [a, b] = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([m, old]))));
  assert.deepEqual(a.seenBody, { side: 200, contrast: 0.05, reference: REF });
  assert.equal(seen(a), seen(m)); assert.equal(a.unmeasured, "grey");
  assert.equal(seen({ ...a, ...seenPatch(a, REF) }), "1110000000"); // still can be changed
  assert.equal(b.seenBody, undefined); assert.equal(b.unmeasured, undefined);
  assert.equal(b.cells.filter((c) => voxelCellShown(b, c)).length, 6);
});

const B = await buildStore(`export { default as Seen, SeenSentence } from "./src/components/InversionSeen.jsx"; export { default as Card } from "./src/components/BlockModelCard.jsx"; export { setLanguage } from "./src/lib/i18n.js";`);
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
async function shown(which, props) {
  const v = await mount(B); v.put(() => React.createElement(B[which], props)); await wait();
  const all = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n));
  await until(() => all((p) => p["data-seen-body"] != null)[0], "the sentence");
  const line = all((p) => p["data-seen-body"] != null)[0], boxes = () => line.findAll((n) => n.type === "input");
  const type = async (i, text) => { boxes()[i].props.onChange({ target: { value: text } }); await wait(); boxes()[i].props.onBlur({ target: { value: text } }); await wait(); };
  return { line, boxes, type, text: words(line) };
}

test("the sentence holds the two boxes, and a new size marks the model again", async () => {
  const got = [], m = make(), v = await shown("Seen", { model: m, onUpdate: (id, p) => got.push([id, p]) });
  assert.equal(v.text, "Seen: a  m cube of  SI would stand out of the noise.");
  assert.deepEqual(v.boxes().map((b) => [b.props.value, b.props["aria-label"]]), [["100", "Size (m)"], ["0.02", "Contrast"]]);
  await v.type(0, "200");
  assert.equal(got.length, 1); assert.equal(got[0][0], "v1");
  assert.equal(seen(got[0][1]), "1111110000");
  await v.type(1, "0"); assert.equal(got.length, 1); // refused
  await v.type(0, ""); assert.equal(got.length, 1); // a finished model always has a size
});

test("a gravity model says g/cm³; a model from before, and one with no body, says nothing", async () => {
  const REFG = { side: 100, contrast: 0.2 }, base = { ...make(), method: "grav" }, g = { ...base, ...seenPatch(base, REFG, REFG) };
  assert.match((await shown("Seen", { model: g, onUpdate() {} })).text, /g\/cm³/);
  assert.equal(B.Seen({ model: { cells: [], supportCutoff: 0.005 }, onUpdate() {} }), null);
  assert.equal(B.Seen({ model: undefined, onUpdate() {} }), null);
});

test("before a run the size may stay empty: chosen from the result", async () => {
  const got = [], v = await shown("SeenSentence", { auto: true, method: "mag", contrast: 0.02, onChange: (b) => got.push(b) });
  assert.equal(v.boxes()[0].props.placeholder, "auto"); assert.equal(v.boxes()[0].props.value, "");
  await v.type(0, "300"); assert.deepEqual(got, [{ side: 300, contrast: 0.02 }]);
});

test("the count beside the range calls no block of such a model measured", () => {
  assert.match(fs.readFileSync(new URL("../src/modules/viewer/ViewerPartsLate.jsx", import.meta.url), "utf8"), /const measured = !model\.seenBody [^\n]*&& \(model\.unmeasured === "grey"/);
});
