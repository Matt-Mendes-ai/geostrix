// TASKS.csv #5322 (data loss review, findings 7 and 11) — a run belongs to the interpretation it started in, whatever is active when it lands, and Undo of
// Delete brings the block models back. The real store, pane, sync and undo hook; made-up ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mount, asked, model, B, wait } from "./helpers/interpHarness.mjs";
const { runOwner, landAway, unitBlockOf } = B.interp;
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const contact = (id, extra) => ({ id, name: id, type: "stratigraphic_contact", visible: true, ...extra });
const block = (n = 1) => Array.from({ length: n }, (_, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 1 }));

// a project with two interpretations, A (surface "old") active; owner: a run started in A
async function twoWithRun() {
  const m = await mount();
  await m.run(() => m.s.newProject()); await m.settle();
  await m.addSurfaces([contact("old")]); await m.settle();
  await m.press("Duplicate"); await m.settle();
  const [A, C] = m.s.interpretations.list.map((r) => r.id);
  await m.switchTo(A); await m.settle();
  return { m, A, C, owner: runOwner(() => m.s.interpretations, m.s.interpretations.active) };
}
// what modellingRuns does when a run lands
const land = (m, owner, ids, extra = {}) => m.run(() => {
  m.setSurfaces((p) => [...p, ...ids.map((id) => contact(id))]);
  for (const id of ids) m.meshes.current[id] = { visible: true };
  const to = owner.away();
  if (to) landAway({ to, surfaceIds: ids, setImplicitSurfaces: m.setSurfaces, meshes: m.meshes.current, setInterpretations: m.s.setInterpretations, ...extra });
  m.setLast(model(2, { interp: owner.id() }));
}, 300);

test("#5322 a run started in A that lands while B is shown: its surfaces, block and stamp are A's, and B is untouched", async () => {
  const { m, A, C, owner } = await twoWithRun();
  await m.switchTo(C); await m.run(() => m.setLast(model(1)), 200); await m.settle();
  const bBlock = m.rec(C).block; assert.ok(bBlock);
  await land(m, owner, ["run1", "run2"], { hidden: ["old"] }); await m.settle();
  assert.deepEqual(m.rec(A).outputs.sort(), ["old", "run1", "run2"]);
  assert.deepEqual([m.rec(A).hidden, m.rec(A).block.title, m.rec(A).block.built, [...unitBlockOf(m.rec(A)).codes][0]], [["old"], "m2", "s1", 2]);
  assert.deepEqual([m.shown(), m.rec(C).block, m.last?.title], [[], bBlock, "m1"], "B: nothing of A's drawn, its own block and last model");
  await m.switchTo(A);
  assert.deepEqual([m.shown(), m.last?.title], [["run1", "run2"], "m2"], "back in A: the run's surfaces, its earlier run hidden, its model");
  await m.switchTo(C); await m.press("Delete"); await m.settle();
  assert.deepEqual(m.surfaces.map((s) => s.id).sort(), ["old", "run1", "run2"], "deleting B leaves A's run alone");
  await m.unmount();
});

test("#5322 one Undo of that landing takes the run out of A and shows A's earlier surfaces again", async () => {
  const { m, A, C, owner } = await twoWithRun();
  await m.switchTo(C); await m.settle();
  await land(m, owner, ["run1"], { hidden: ["old"] }); await m.settle();
  await m.run(() => m.s.undo(), 300); await m.settle();
  assert.equal(m.s.interpretations.active, C, "the switch is a step of its own");
  assert.deepEqual([m.surfaces.map((s) => s.id), m.rec(A).hidden], [["old"], []]);
  await m.run(() => m.s.redo(), 300); await m.settle();
  await m.switchTo(A);
  assert.deepEqual(m.shown(), ["run1"]);
  await m.unmount();
});

test("#5322 a run whose interpretation was deleted meanwhile is gone; Undo of the Delete before it lands makes it land there", async () => {
  const { m, A, C, owner } = await twoWithRun();
  assert.deepEqual([owner.gone(), owner.away(), owner.id()], [false, null, A]);
  await m.press("Delete"); await m.settle();
  assert.deepEqual([m.s.interpretations.active, owner.gone(), owner.away(), owner.id()], [C, true, null, null]);
  await m.run(() => m.s.undo(), 300);
  assert.deepEqual([owner.gone(), owner.id()], [false, A]);
  await m.unmount();
});

test("#5322 a run started before the first Duplicate belongs to the original; with no interpretations nothing changes", async () => {
  const m = await mount();
  await m.run(() => m.s.newProject()); await m.settle();
  const owner = runOwner(() => m.s.interpretations, null);
  assert.deepEqual([owner.gone(), owner.away(), owner.id()], [false, null, null]);
  await m.press("Duplicate"); await m.settle();
  const [first] = m.s.interpretations.list;
  assert.deepEqual([owner.gone(), owner.away()?.id, owner.id()], [false, first.id, first.id], "the copy is active, the run is the original's");
  const inCopy = runOwner(() => m.s.interpretations, m.s.interpretations.active), inFirst = runOwner(() => m.s.interpretations, first.id);
  await m.run(() => m.s.undo(), 400);
  assert.equal(m.s.interpretations, null);
  assert.deepEqual([owner.gone(), inFirst.gone(), inCopy.gone()], [false, false, true], "the Duplicate undone: the original is the project again, the copy is gone");
  await m.unmount();
});

test("#5322 Undo of Delete brings the block models back whole, big ones too; Redo takes them away; one removed by hand stays removed", async () => {
  const m = await mount();
  await m.run(() => m.s.newProject()); await m.settle();
  await m.press("Duplicate"); await m.settle();
  const [A, C] = m.s.interpretations.list.map((r) => r.id);
  await m.switchTo(A); await m.settle();
  let big, small;
  await m.run(() => { big = m.s.addVoxelModel({ name: "Units", source: "gempy", cells: block(20000), params: { note: "n".repeat(120000), nested: { values: new Float64Array(5000).fill(3) } } }); small = m.s.addVoxelModel({ name: "P(TUF)", source: "gempy-ensemble", cells: block(3), visible: false }); });
  await m.settle();
  const was = m.s.voxelModels.map((v) => ({ ...v }));
  await m.press("Delete"); await m.settle();
  assert.deepEqual([m.s.voxelModels.length, m.s.interpretations.list.map((r) => r.id)], [0, [C]]);
  await m.run(() => m.s.undo(), 400); await m.settle();
  assert.deepEqual(m.s.interpretations.list.map((r) => r.id), [A, C]);
  assert.deepEqual(m.s.voxelModels.map((v) => [v.id, v.name, v.visible, v.cells.length]), [[big, "Units", true, 20000], [small, "P(TUF)", false, 3]]);
  assert.deepEqual([m.s.voxelModels[0].params.note.length, m.s.voxelModels[0].params.nested.values.length, m.s.voxelModels[0].max], [120000, 5000, was[0].max], "nothing of it was let go meanwhile (#5312)");
  await m.run(() => m.s.redo(), 400); await m.settle();
  assert.deepEqual([m.s.voxelModels.length, m.s.interpretations.list.length], [0, 1], "Redo deletes them again");
  await m.run(() => m.s.undo(), 400); await m.settle();
  assert.equal(m.s.voxelModels.length, 2);
  await m.run(() => m.s.removeVoxelModel(small)); await m.switchTo(C); await m.settle();
  assert.deepEqual(m.s.voxelModels.map((v) => v.id), [big], "removed by hand: a switch does not bring it back");
  assert.match(asked.at(-1), /^Delete "/);
  await m.unmount();
});

test("#5322 the kept block models are capped by memory, whole Deletes at a time, and what cannot come back is counted", () => {
  const { keepModels, modelsPlan } = B.interp, I = (...l) => ({ active: l[0], list: l.map((id) => ({ id, outputs: [], hidden: [] })) }), vm = (id, n) => ({ id, cells: { length: n } });
  keepModels([vm("v1", 10), vm("v2", 10)], "X", 5000); keepModels([vm("v3", 20), vm("v4", 20)], "Y", 5000); // 4,000 then 8,000 bytes
  assert.deepEqual([modelsPlan(I("Z"), []), modelsPlan(I("Z", "Y"), []).add.map((v) => v.id)], [{ add: [], remove: [], lost: 0 }, ["v3", "v4"]]);
  assert.deepEqual(modelsPlan(I("Z", "Y", "X"), [vm("v3", 20), vm("v4", 20)]), { add: [], remove: [], lost: 2 });
  assert.deepEqual(modelsPlan(I("Z"), [vm("v4", 20), vm("other", 1)]).remove, ["v4"], "Redo: only what Undo had brought back and is still there");
  assert.deepEqual(modelsPlan(I("Z", "Y"), []).add.map((v) => v.id), ["v4"]);
});

test("#5322 wiring: a GemPy or layer-cake run records its interpretation at the click and files what it makes there", () => {
  const um = read("../src/modules/viewer/useModelling.js"), mr = read("../src/modules/viewer/modellingRuns.js"), v = read("../src/modules/ViewerModule.jsx");
  assert.match(um, /startedIn: store\.interpretations\?\.active/);
  assert.match(mr, /const owner = runOwner\(ctx\.interpretationsNow, ctx\.startedIn\);/);
  assert.equal((mr.match(/if \([^\n]*owner\.gone\(\)\) \{[^\n]*return; \}/g) || []).length, 2, "the solve and its spread");
  assert.equal((mr.match(/fileAway\(\{/g) || []).length, 2);
  assert.match(mr, /setLastLithBlock\(\{ [^\n]*interp: owner\.id\(\)/);
  assert.match(v, /<InterpretationSync [^\n]*setNotices=\{setNotices\}/);
});
