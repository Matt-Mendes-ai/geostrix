// TASKS.csv #5487 — three gaps in late writes (Main's review): the writer not loaded yet or failing to load, what it keeps in memory,
// and writes the store itself makes after a load. Every lazy load here can be held open: the harness rewrites the import() in the build.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const gates = new Map(); // name -> the promise a load waits on
globalThis.__hold = (name) => gates.get(name) || Promise.resolve();
const hold = (name) => { let release; gates.set(name, new Promise((r) => { release = r; })); return () => { gates.delete(name); release(); }; };
let writer = null, lateLoad = (real) => real();
globalThis.__lateImport = (real) => lateLoad(async () => { const m = await real(); return { createLateWriter: () => (writer = m.createLateWriter()) }; });

const held = [["./lateWriter.js", (real) => `globalThis.__lateImport(() => ${real})`], ["./holeEdit.js", (real) => `globalThis.__hold("hole").then(() => ${real})`],
  ["./credits.js", (real) => `globalThis.__hold("credit").then(() => ${real})`], ["./layoutGeometry.js", (real) => `globalThis.__hold("kit").then(() => ${real})`]];
const holdLoads = { name: "hold-loads", setup(b) {
  b.onLoad({ filter: /[\\/]src[\\/]lib[\\/](store\.jsx|lateWrites\.js|holeEditLazy\.js)$/ }, (a) => {
    let text = fs.readFileSync(a.path, "utf8");
    for (const [from, make] of held) text = text.replaceAll(`import("${from}")`, make(`import("${from}")`));
    return { contents: text, loader: "jsx", resolveDir: path.dirname(a.path) };
  });
} };
const B = await buildStore("", { plugins: [holdLoads] });

const names = (list) => (list || []).map((x) => x.name);
const line = (name) => ({ name, polylines: [[{ x: 1, y: 1 }, { x: 2, y: 2 }]] });
const notAdded = /^Not added to "/;
async function inA() {
  const v = await mount(B);
  v.s.addBoundary(line("mine"));
  await wait(700);
  return { v, a: v.s, A: v.tab() };
}

test("the late writer still loading: the write waits for it, and what answers at once still does", async () => {
  const gate = hold("late");
  lateLoad = async (real) => { await globalThis.__hold("late"); return real(); };
  const { v, a, A } = await inA();
  await v.newTab();
  a.addBoundary(line("waited"));
  const gone = a.startBatch();
  assert.equal(typeof gone, "function");
  assert.equal(gone(true), true);
  await wait(200);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine"]);
  gate();
  await wait(400);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "waited"]);
  assert.deepEqual(names(v.s.boundaries), []);
  lateLoad = (real) => real();
});

test("the late writer still loading, its project shown again before it arrives: written there, not called gone", async () => {
  const gate = hold("late");
  lateLoad = async (real) => { await globalThis.__hold("late"); return real(); };
  const { v, a, A } = await inA();
  await v.newTab();
  a.addBoundary(line("back"));
  await v.show(A);
  gate();
  await wait(400);
  assert.deepEqual(names(v.s.boundaries), ["mine", "back"]);
  assert.equal(v.notes().some((t) => t.startsWith("Not added")), false, v.notes().join(" | "));
  lateLoad = (real) => real();
});

test("the late writer fails to load: said, nothing anywhere else, and the next write tries again", async () => {
  lateLoad = () => Promise.reject(new Error("no such file"));
  const { v, a, A } = await inA();
  await v.newTab();
  a.addBoundary(line("lost"));
  a.addBoundary(line("lost too"));
  await wait(400);
  assert.equal(v.notes().filter((t) => notAdded.test(t)).length, 1, v.notes().join(" | "));
  assert.deepEqual(names(v.s.boundaries), []);
  lateLoad = (real) => real();
  a.addBoundary(line("second try"));
  await wait(400);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "second try"]);
});

test("after a flush only the undo step is kept, a second write rebuilds, and closing the tab drops it all", async () => {
  const { v, a, A } = await inA();
  await v.newTab();
  a.addBoundary(line("one"));
  await wait(300);
  assert.deepEqual(writer.holds(A), { fields: false, steps: 1 });
  a.addBoundary(line("two"));
  await wait(300);
  assert.deepEqual(writer.holds(A), { fields: false, steps: 1 });
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "one", "two"]);
  await v.s.closeWorkspaceTab(A);
  await wait(400);
  assert.equal(writer.holds(A), undefined);
});

// ---- writes the store makes after a load
const hole = (id) => ({ hole_id: id, x: 1, y: 2, z: 3, length: 10 });
const holes = (rows) => (rows || []).map((r) => r.hole_id);
async function twoWithHoles(v) {
  v.s.setCollars([hole("H1"), hole("H2")]);
  await wait(300);
  const A = v.tab();
  const Bt = await v.newTab();
  v.s.setCollars([hole("H1")]);
  await wait(300);
  await v.show(A);
  return { A, Bt };
}

// the hole code stays in memory once loaded: each "while it loads" case has a build of its own
const unloaded = () => buildStore("", { plugins: [holdLoads] });

test("holes deleted and renamed while the code loads, another project shown meanwhile: in their own only", async () => {
  const fresh = await unloaded(), gate = hold("hole");
  const v = await mount(fresh);
  const { A, Bt } = await twoWithHoles(v);
  v.s.deleteHole("H1");
  v.s.renameHole("H2", "H9");
  await v.show(Bt);
  gate();
  await wait(500);
  assert.deepEqual(holes(v.s.collars), ["H1"], "the shown project keeps its hole");
  assert.deepEqual(holes(v.payload(A).payload.collars), ["H9"]);
});

test("a hole deleted by an old writer before the code is there: its own project's", async () => {
  const fresh = await unloaded(), gate = hold("hole");
  const v = await mount(fresh);
  const { A, Bt } = await twoWithHoles(v);
  const a = v.s;
  await v.show(Bt);
  a.deleteHole("H1");
  await wait(200);
  gate();
  await wait(500);
  assert.deepEqual(holes(v.s.collars), ["H1"]);
  assert.deepEqual(holes(v.payload(A).payload.collars), ["H2"]);
});

test("a hole deleted by an old writer with the code there: its own project's", async () => {
  const v = await mount(B);
  const { A, Bt } = await twoWithHoles(v);
  const a = v.s;
  await v.show(Bt);
  a.deleteHole("H1");
  await wait(500);
  assert.deepEqual(holes(v.s.collars), ["H1"]);
  assert.deepEqual(holes(v.payload(A).payload.collars), ["H2"]);
});

test("a page's data credit arriving after another project is shown goes on its own page", async () => {
  const gate = hold("credit");
  const v = await mount(B);
  v.s.setProjectDataCredit("Data © the owner");
  await wait(300);
  const A = v.tab(), [id] = v.s.addLayoutPages([{ name: "Figure", elements: [] }]);
  await wait(200);
  await v.newTab();
  await wait(200);
  const shown = JSON.stringify(v.s.layoutPages);
  gate();
  await wait(500);
  const page = v.payload(A).payload.layoutPages.find((p) => p.id === id);
  assert.match(JSON.stringify(page.elements), /\{credits\}/);
  assert.equal(JSON.stringify(v.s.layoutPages), shown, "the shown project's pages are as they were");
});

test("an element sent to another page while Layout's helpers load, another project shown meanwhile: not done, and said", async () => {
  const gate = hold("kit");
  const v = await mount(B);
  v.s.setLayoutElements(() => [{ id: "note1", type: "text", x: 40, y: 40, w: 120, h: 30, text: "a" }]);
  await wait(200);
  v.s.addLayoutPage();
  await wait(300);
  const [first, second] = v.s.layoutPages.map((p) => p.id);
  v.s.switchLayoutPage(first);
  await wait(300);
  v.s.sendLayoutElement("note1", second, false);
  await v.newTab();
  const shown = JSON.stringify(v.s.layoutPages);
  gate();
  await until(() => v.notes().some((t) => t.startsWith("Not done for")), "the note");
  assert.equal(JSON.stringify(v.s.layoutPages), shown);
});
