// TASKS.csv #5487 — a store writer used after another project is shown writes into the project it was taken for, never the shown one.
import test from "node:test";
import assert from "node:assert/strict";
import { createLateWriter } from "../src/lib/lateWriter.js";
import { tableFromRows } from "../src/lib/rowTableBuild.js";
import { buildStore, mount, wait, until, autosaved, asked, session } from "./helpers/twoTabStore.mjs";

const B = await buildStore();
const names = (list) => (list || []).map((x) => x.name);
const line = (name) => ({ name, polylines: [[{ x: 1, y: 1 }, { x: 2, y: 2 }]] });
const finished = /^Finished for ".*", which is open in another tab\.$/;

// project A on screen with one boundary of its own -> { v, a: A's writers as taken now, A: its tab }
async function inA(own = "mine") {
  const v = await mount(B);
  v.s.addBoundary(line(own));
  await wait(700); // its undo step
  return { v, a: v.s, A: v.tab() };
}

test("a late write goes into its own project, said once, and nothing of it reaches the shown one", async () => {
  const { v, a, A } = await inA();
  await v.newTab();
  await wait(700);
  const undoable = v.s.canUndo;
  a.addBoundary(line("late 1"));
  a.addBoundary(line("late 2"));
  await wait(700);
  assert.deepEqual(names(v.s.boundaries), [], "the shown project has none of it");
  assert.equal(v.s.canUndo, undoable, "and no undo step for it");
  assert.equal(v.notes().filter((t) => finished.test(t)).length, 1, v.notes().join(" | "));
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "late 1", "late 2"]);
  assert.equal(v.payload(A).dirty, true);
  await v.show(A);
  assert.deepEqual(names(v.s.boundaries), ["mine", "late 1", "late 2"]);
  assert.equal(v.s.canUndo, true);
  v.s.undo();
  await wait(200);
  assert.deepEqual(names(v.s.boundaries), ["mine"], "one step for what was added while away");
  v.s.redo();
  await wait(200);
  assert.deepEqual(names(v.s.boundaries), ["mine", "late 1", "late 2"]);
});

test("the recovery copy holds a late write", async () => {
  const { v, a } = await inA();
  await v.newTab();
  session.ending(); // the copy as it is before the write
  await until(() => autosaved.length, "the first copy");
  a.addBoundary(line("late for the copy"));
  await wait(100);
  await until(() => (session.ending(), autosaved.some((t) => t.includes("late for the copy"))), "a copy with the late write"); // as the next tick would
});

test("its project closed meanwhile: left out, said once, the shown one untouched", async () => {
  const { v, a, A } = await inA();
  const B2 = await v.newTab();
  await v.s.closeWorkspaceTab(A);
  await wait(200);
  assert.equal(v.tab(), B2);
  a.addBoundary(line("late 1"));
  a.addBoundary(line("late 2"));
  await wait(200);
  assert.deepEqual(names(v.s.boundaries), []);
  assert.equal(v.notes().filter((t) => t === "Not added: the project it was for is no longer open.").length, 1, v.notes().join(" | "));
});

test("another project opened into the same tab: left out", async () => {
  const { v, a } = await inA();
  const tab = v.tab();
  v.s.newProject();
  await wait(200);
  a.addBoundary(line("late"));
  await wait(200);
  assert.equal(v.tab(), tab);
  assert.deepEqual(names(v.s.boundaries), []);
  assert.ok(v.notes().includes("Not added: the project it was for is no longer open."), v.notes().join(" | "));
});

const hole = (holeId) => ({ holeId, x: 1, y: 2, z: 3, length: 10 });
const ids = (rows) => (rows || []).map((r) => r.holeId);

test("a whole value that would drop newer work is refused and said; an added one goes on top of it", async () => {
  const v = await mount(B);
  v.s.setCollars([hole("H1")]);
  v.s.addBoundary(line("mine"));
  await wait(700);
  const A = v.tab(), old = v.s; // taken before the newer work below
  const C = await v.newTab();
  await v.show(A);
  v.s.setCollars((rows) => [...rows, hole("H2")]);
  await wait(200);
  await v.show(C);
  old.setCollars([hole("H1"), hole("H9")]); // worked out from the rows as they were
  await wait(200);
  assert.deepEqual(ids(v.payload(A).payload.collars), ["H1", "H2"]);
  assert.ok(v.notes().some((t) => /^Not added to ".*": it changed in the meantime\.$/.test(t)), v.notes().join(" | "));
  old.addBoundary(line("late"));
  old.setCollars((rows) => [...rows, hole("H3")]);
  await wait(200);
  assert.deepEqual(ids(v.payload(A).payload.collars), ["H1", "H2", "H3"]);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "late"]);
});

test("a whole value with nothing newer to lose goes in", async () => {
  const { v, a, A } = await inA();
  await v.newTab();
  a.setCollars([hole("H1")]);
  await wait(200);
  assert.deepEqual(ids(v.payload(A).payload.collars), ["H1"]);
  assert.deepEqual(ids(v.s.collars), []);
});

test("late writes from two projects at once each go into their own", async () => {
  const { v, a, A } = await inA("a own");
  const second = await v.newTab();
  v.s.addBoundary(line("b own"));
  await wait(200);
  const b = v.s;
  await v.newTab();
  a.addBoundary(line("a late"));
  b.addBoundary(line("b late"));
  a.addBoundary(line("a later"));
  await wait(200);
  assert.deepEqual(names(v.s.boundaries), []);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["a own", "a late", "a later"]);
  assert.deepEqual(names(v.payload(second).payload.boundaries), ["b own", "b late"]);
  assert.equal(v.notes().filter((t) => finished.test(t)).length, 2, v.notes().join(" | "));
});

test("a write made before the switch is rendered still reaches its project", async () => {
  const { v, A } = await inA();
  const C = await v.newTab();
  await v.show(A);
  const taken = v.s, key = taken.getProjectToken().key;
  v.s.switchToTab(C); // not awaited: written the moment the other project is loaded, before React has drawn it
  for (let i = 0; i < 50 && taken.getProjectToken().key === key; i++) await null;
  assert.notEqual(taken.getProjectToken().key, key, "loaded");
  assert.equal(v.tab(), A, "and not drawn yet");
  taken.addBoundary(line("in the gap"));
  await wait(300);
  assert.equal(v.tab(), C);
  assert.deepEqual(names(v.s.boundaries), []);
  assert.deepEqual(names(v.payload(A).payload.boundaries), ["mine", "in the gap"]);
});

test("its own project shown again: an old writer is simply its writer", async () => {
  const { v, a, A } = await inA();
  await v.newTab();
  await v.show(A);
  a.addBoundary(line("back"));
  await wait(200);
  assert.deepEqual(names(v.s.boundaries), ["mine", "back"]);
  assert.deepEqual(v.notes(), []);
});

test("closing a project that took a late write asks first", async () => {
  const { v, a, A } = await inA();
  await v.newTab();
  v.payload(A).dirty = false; // as if it had been saved
  a.addBoundary(line("late"));
  await wait(200);
  asked.length = 0;
  await v.s.closeWorkspaceTab(A);
  await wait(200);
  assert.equal(asked.length, 1, asked.join(" | "));
  assert.match(asked[0], /has unsaved changes/);
});

test("what stops by itself keeps stopping: a batch taken for the project left, before the switch or after", async () => {
  const { v, a } = await inA();
  const before = a.startBatch();
  assert.equal(before(), false);
  await v.newTab();
  assert.equal(before(), true);
  assert.equal(a.startBatch()(), true, "one taken with an old writer is for its own project");
  assert.equal(v.s.startBatch()(), false);
});

test("a job started with an old writer is its own project's; moving a whole project's coordinates is refused and said", async () => {
  const { v, a, A } = await inA();
  const key = a.getProjectToken().key, epsg = a.project.epsg;
  await v.newTab();
  const job = a.startProjectJob({ label: "Task" });
  assert.equal(job.key, key);
  job.end();
  assert.deepEqual(await a.reprojectProjectTo(32610), { cancelled: true });
  await wait(100);
  assert.ok(v.notes().some((t) => /^Not done for ".*": another project was opened meanwhile\.$/.test(t)), v.notes().join(" | "));
  await v.show(A);
  assert.equal(v.s.project.epsg, epsg, "nothing moved");
});

test("an update worked out from the data (derived) is left for the project's next showing", async () => {
  const { v, A } = await inA();
  v.s.addRaster({ name: "r", bbox: [0, 0, 1, 1] });
  await wait(300);
  const old = v.s, id = old.rasters[0].id;
  await v.newTab();
  old.updateRaster(id, { opacity: 0.1 }, { derived: true });
  await wait(100);
  assert.equal(v.payload(A).payload.rasters[0].opacity, 0.85);
  old.updateRaster(id, { opacity: 0.2 });
  await wait(100);
  assert.equal(v.payload(A).payload.rasters[0].opacity, 0.2);
});

test("rows held as a compact table are compared as rows", () => {
  const said = [], rows = [{ hole_id: "H1", from: 0, to: 1 }, { hole_id: "H1", from: 1, to: 2 }];
  const tab = { id: "t", name: "A", payload: {} }, writer = createLateWriter();
  const set = Object.assign(() => { said.push("wrote"); }, { field: "survey" });
  const env = (now) => ({ tabOf: () => tab, tabById: () => tab, expand: () => ({ survey: now }), pack: () => ({}), put: () => {}, run: (into, fn, args) => fn(...args), edited: () => {},
    say: (k) => said.push(k), pending: () => false, later: () => {}, revs: { changedSince: () => true, wrote: () => {} } });
  const table = tableFromRows(rows);
  assert.equal(table.__table, 1);
  writer.write("setSurvey", { key: "A", said: new Set() }, set, [rows.slice(0, 1)], env(table));
  assert.deepEqual(said, ["newer"]);
});
