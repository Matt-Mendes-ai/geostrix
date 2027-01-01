// TASKS.csv #6143 — solid files dropped at once were read in the same millisecond and got one id (impl_<time>_imported): one mesh for several rows. Each import has its own id, and a
// project saved with two of one id opens with both told apart. The real import code; made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "./helpers/crsAsk.mjs"; // window and document
import { X, Y, file } from "./helpers/crsAsk.mjs";
import { buildStore } from "./helpers/twoTabStore.mjs";
import { freshId, ownIds } from "../src/lib/freshId.js";
import { reconcileSurfaces, useSurfaceUndo } from "../src/modules/viewer/surfaceUndo.js";
import React from "react";
import TestRenderer from "react-test-renderer";
import { FIELDS } from "../src/lib/projectFields.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const dxf = (...faces) => ["0", "SECTION", "2", "ENTITIES", ...faces.flatMap(([layer, x]) => ["0", "3DFACE", "8", layer, ...[[x, Y, 0], [x + 50, Y, 0], [x, Y + 50, 20], [x, Y + 50, 20]].flatMap(([a, b, c], i) => [`1${i}`, a, `2${i}`, b, `3${i}`, c])]), "0", "ENDSEC", "0", "EOF"].join("\n");

test("six solid files dropped in the same millisecond: six ids, six rows, each with its own mesh", async (t) => {
  const B = await buildStore(`export { importSolidFile } from "./src/modules/viewer/importSolid.js"; export { Group } from "three";`);
  const now = Date.now; Date.now = () => 1750000000000; t.after(() => { Date.now = now; }); // the clock stands still: every file in one millisecond
  let list = [];
  const meshes = { current: {} }, group = new B.Group(), ref = { current: { project: { epsg: 32609, crsSet: true }, collars: [] } };
  const c = { setTaskProgress() {}, setNotices() {}, project: ref.current.project, importStateRef: ref, originRef: { current: { x: X, y: Y, z: 0 } }, implicitMeshesRef: meshes, implicitGroupRef: { current: group }, setImplicitSurfaces: (f) => { list = f(list); }, fitBox() {} };
  const files = [0, 1, 2, 3, 4].map((i) => file(`s${i}.dxf`, dxf(["PIT", X + i * 100]))); files.push(file("two.dxf", dxf(["A", X + 500], ["B", X + 600])), file("two2.dxf", dxf(["A", X + 700], ["B", X + 800])));
  await Promise.all(files.map((f) => B.importSolidFile(c, f)));
  assert.equal(list.length, 9, "five of one layer, two of two");
  const ids = list.map((s) => s.id);
  assert.equal(new Set(ids).size, 9, ids.join(" "));
  assert.deepEqual(Object.keys(meshes.current).sort(), [...ids].sort()); assert.equal(group.children.length, 9);
  for (const s of list) { const m = meshes.current[s.id]; m.geometry.computeBoundingBox(); assert.ok(m.userData.tip.startsWith(s.name.replace(" (imported)", "")), `${s.name} has its own mesh`); }
  assert.equal(new Set(list.map((s) => meshes.current[s.id].geometry.boundingBox.min.x)).size, 9, "nine places");
  // Undo of the last file takes its two rows only, and Redo finds them again
  const before = ids.slice(0, 7), gone = reconcileSurfaces(ids, before, new Map());
  assert.deepEqual(gone.remove, ids.slice(7));
  assert.deepEqual(reconcileSurfaces(before, ids, new Map(ids.slice(7).map((i) => [i, {}]))).restore, ids.slice(7));
});

test("freshId: the wanted id when free, else the next number", () => {
  assert.equal(freshId({}, "a"), "a"); assert.equal(freshId({ a: 1 }, "a"), "a_2"); assert.equal(freshId({ a: 1, a_2: 1 }, "a"), "a_3"); assert.equal(freshId({}, "constructor"), "constructor");
});

test("a saved project with two solids of one id: both open, the first keeps the id, an id already in use is not taken", () => {
  const tri = (x) => ({ vertices: [x, 0, 0, x + 1, 0, 0, x, 1, 0], indices: [0, 1, 2] });
  const field = FIELDS.find((f) => f.key === "generatedSurfaces");
  const saved = [{ id: "i", name: "a", ...tri(0) }, { id: "i", name: "b", ...tri(0) }, { id: "i_2", name: "c", ...tri(5) }, { id: "i", name: "d", ...tri(0) }];
  const open = field.load({ generatedSurfaces: field.save(saved) });
  assert.deepEqual(open.map((s) => [s.id, s.name]), [["i", "a"], ["i_3", "b"], ["i_2", "c"], ["i_4", "d"]]);
  assert.deepEqual(open[1].vertices, saved[1].vertices);
  const fine = [{ id: "i" }, { id: "j" }]; assert.ok(ownIds(fine).every((s, k) => s === fine[k]), "nothing to fix: the same objects");
  assert.deepEqual(field.load({}), []);
});

test("the surfaces of one stack run do not share an id either", () => {
  assert.match(read("../src/modules/viewer/modellingRuns.js"), /const id = freshId\(implicitMeshesRef\.current, `impl_\$\{Date\.now\(\)\}_\$\{spec\.meshName\}`\);/);
});

// The undo list's own update used to be taken for an Undo when more solids came in with it: they went out, came back, went out... without end
test("files landing one after the other while the undo list follows: all stay; Undo and Redo still take them away and back", async () => {
  const v = {}, group = { add() {}, remove() {} }, meshes = { current: {} }, grave = { current: new Map() }, hydrationRef = { current: { seq: 1 } };
  let renders = 0;
  const Host = () => {
    const [list, setList] = React.useState([]), [ids, setIds] = React.useState([]); renders++; Object.assign(v, { list, ids, setList, setIds });
    useSurfaceUndo({ implicitSurfaces: list, setImplicitSurfaces: setList, implicitMeshesRef: meshes, implicitGroupRef: { current: group }, grave, hydrationRef, viewerUiStateSeq: 1, surfaceIds: ids, setSurfaceIds: (x) => { setIds(x); v.onIds?.(); }, undoCheckpoint() {}, setNotices() {}, updateTerrain() {} });
    return null;
  };
  const rest = () => new Promise((r) => setTimeout(r, 120)), add = (...n) => { for (const i of n) meshes.current["s" + i] = {}; v.setList((p) => [...p, ...n.map((i) => ({ id: "s" + i }))]); };
  const root = TestRenderer.create(React.createElement(Host)); await rest();
  v.onIds = () => { v.onIds = null; add(3, 4, 5, 6); }; // the other four land in the same update as the list of the first two
  add(1, 2); await rest(); const settled = renders; await rest();
  assert.equal(renders, settled, "it comes to rest"); assert.equal(v.list.length, 6); assert.equal(Object.keys(meshes.current).length, 6);
  const six = v.ids, none = []; assert.deepEqual(six, v.list.map((s) => s.id));
  v.setIds(none); await rest(); assert.equal(v.list.length, 0, "Undo"); assert.equal(grave.current.size, 6);
  v.setIds(six); await rest(); assert.deepEqual(v.list.map((s) => s.id), six, "Redo"); assert.equal(Object.keys(meshes.current).length, 6);
  v.setIds(none); await rest(); v.setIds(six); await rest(); assert.equal(v.list.length, 6, "and again"); assert.ok(renders < settled + 20);
  root.unmount();
});
