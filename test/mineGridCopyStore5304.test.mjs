// TASKS.csv #5304 — "Work on the mine grid" in the real store: the copy is saved to its own file and opened in its own tab, and the project it was made from
// (its tab, its file, its unsaved mark, its recovery copy) stays as it was, whether the copy is made, stopped or fails. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { buildStore, mount, wait, until, autosaved, session } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { mineGridFields, copyName } from "./src/lib/mineGridCopy.js"; export { mineGridOf, projectToMine } from "./src/lib/mineGrid.js"; export { tieFromOrigin } from "./src/lib/localGridTie.js"; export { projectJson } from "./src/lib/projectFields.js"; export { rlOffsetOf } from "./src/lib/localGridDatum.js";`);
const X = 648000, Y = 5349000, tie = B.tieFromOrigin({ lx: 10000, ly: 20000, wx: X, wy: Y, rotationDeg: 24.3, scale: 1.0003, epsg: 26917 });
const cells = [0, 1, 2, 3].map((i) => ({ x: X + 10 + 20 * (i % 2), y: Y + 10 + 20 * (i >> 1), z: 200, dx: 20, dy: 20, dz: 4, value: 50 + i }));
const source = () => JSON.stringify({ version: 35, project: { name: "SYN", epsg: 26917, crsSet: true, mineGrid: { name: "Main: grid", tie } },
  collars: [{ hole_id: "H1", x: X + 25, y: Y - 77, z: 300, azimuth: 198.5, dip: -60, length: 100 }], survey: [{ hole_id: "H1", depth: 0, azimuth: 198.5, dip: -60 }, { hole_id: "H1", depth: 100, azimuth: 201.25, dip: -58 }],
  voxelModels: [{ id: "v", name: "Fe", source: "estimate-idw", params: { element: "Fe", unit: "%" }, cells }],
  bentSections: [{ id: "bent", name: "Bent 1", epsg: 26917, vertices: [{ x: X, y: Y }, { x: X + 100, y: Y + 40 }], ax: X, ay: Y, bx: X + 100, by: Y + 40 }] });
const writes = [];
let answer = () => ({ ok: true, filePath: "C:/work/Copy.geostrix.json" });
globalThis.desktop.saveFile = async (a) => { const r = answer(a); writes.push(a); return r; };
globalThis.desktop.saveFileTo = async (a) => { writes.push(a); return { ok: true, filePath: a.filePath }; };
const open = async () => { const v = await mount(B); writes.length = 0; await v.s.openProject({ ok: true, content: source(), filePath: "C:/work/SYN.geostrix.json" }); await until(() => v.s.collars.length === 1, "the project"); await wait(); return v; };
const make = async (live) => ({ ...(await B.mineGridFields(live, { rlOffset: 1000 })), name: B.copyName(live.project) });

test("the copy is in its own file and tab, on the grid; the project it was made from is as it was", async () => {
  const v = await open(), first = v.tab();
  v.s.setProjectTitle("Client"); await wait(); // an edit not saved yet
  const was = B.projectJson(v.s), { savedBy: _b, ...before } = JSON.parse(was);
  const r = await v.s.saveCopy(make);
  assert.equal(r.ok, true, r.error); await wait();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].suggestedName, "SYN, Main- grid.geostrix.json"); // no ":" in a file name
  assert.deepEqual(writes[0].avoid, ["C:/work/SYN.geostrix.json"], "it cannot be saved over the project it is of");
  assert.notEqual(v.tab(), first); assert.equal(v.s.project.name, "Copy"); assert.equal(v.s.project.title, "Client");
  assert.equal(v.s.workspaceTabs.find((t) => t.id === v.tab()).filePath, "C:/work/Copy.geostrix.json"); assert.equal(v.s.activeTabDirty, false);
  assert.equal(v.s.project.crsSet, false); assert.equal(v.s.project.localGrid.name, "Main: grid"); assert.equal(B.rlOffsetOf(v.s.project), 1000); assert.equal(B.mineGridOf(v.s.project), null);
  const [gx, gy] = B.projectToMine({ tie }, 26917)(X + 25, Y - 77);
  assert.ok(Math.hypot(v.s.collars[0].x - gx, v.s.collars[0].y - gy) < 0.001 && gx < 11000, `on the grid: ${gx} ${gy}`);
  assert.ok(Math.abs(v.s.voxelModels[0].turnedDeg - 24.3) < 1e-3, "marked, and read back from the file"); assert.equal(v.s.bentSections[0].epsg, undefined);
  const tab = v.payload(first);
  assert.equal(tab.filePath, "C:/work/SYN.geostrix.json"); assert.equal(tab.dirty, true, "still unsaved");
  await v.show(first);
  const { savedBy: _a, ...after } = JSON.parse(B.projectJson(v.s));
  assert.deepEqual(after, before);
  assert.equal(writes.length, 1, "its file was not written");
});

test("stopped or failed at any step: one tab, no file, nothing changed", async () => {
  const v = await open(), first = v.tab(), same = async (what) => { await wait(); assert.equal(v.tab(), first, what); assert.equal(v.s.workspaceTabs.filter((t) => t.filePath).length, 1, what); assert.equal(v.s.activeTabDirty, false, what); assert.equal(v.s.collars[0].x, X + 25, what); assert.equal(v.s.project.crsSet, true, what); };
  await assert.rejects(v.s.saveCopy(async () => { throw new Error("The terrain would be empty"); }), /terrain/); await same("the move failed");
  await assert.rejects(v.s.saveCopy(make, async () => { throw new Error("stopped"); }), /stopped/); await same("stopped before the file");
  assert.equal(writes.length, 0);
  answer = () => ({ ok: false }); assert.equal((await v.s.saveCopy(make)).ok, false); await same("the Save window was cancelled");
  answer = () => ({ ok: false, error: "The disk is full" }); assert.equal((await v.s.saveCopy(make)).error, "The disk is full"); await same("the write failed");
  answer = () => ({ ok: false, inUse: true, filePath: "C:/work/SYN.geostrix.json" }); assert.equal((await v.s.saveCopy(make)).inUse, true); await same("the project's own file was picked");
  answer = () => ({ ok: true, filePath: "C:/work/Copy.geostrix.json" });
});

test("the recovery copy of the project it was made from holds its own numbers", async () => {
  const v = await open(), first = v.tab();
  v.s.setProjectTitle("Client"); await wait();
  assert.equal((await v.s.saveCopy(make)).ok, true); await wait();
  await v.show(first); v.s.setProjectTitle("Client 2"); await wait(); session.ending(); // a recovery copy now
  const text = await until(() => autosaved.find((t) => t.includes("Client 2")), "a recovery copy");
  assert.ok(text.includes(String(X + 25)), "the CRS's numbers");
});
