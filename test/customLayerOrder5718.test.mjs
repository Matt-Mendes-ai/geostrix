// TASKS.csv #5718 — the 3D View and the project in every order of events: the view is level with the project at the next commit and stays so, its
// sync never changes the project, and no project ever holds another's layer (seen on v0.2.42: A's layer alternating into C and B)
import test from "node:test";
import assert from "node:assert/strict";
import { customView } from "./helpers/customView.mjs";
import { sameList, viewLayerWrite } from "../src/modules/viewer/customLayerSync.js";
import { deleteInRows, mapCustomLayers, renameInRows } from "../src/lib/holeEdit.js";

const row = (hole_id, depth) => ({ hole_id, depth, value: "x" });
const layer = (id, rows = [row("A", 1), row("A", 2), row("B", 1)]) => ({ id, name: "layer " + id, rows });
const seen = (list) => JSON.stringify(list.map((l) => [l.id, l.name, l.rows]));

// the app as the view sees it: one project shown at a time, a counter that moves when another is shown, and the view's commit
function app() {
  const tabs = new Map(); // tab -> { list, past, future }
  const v = customView();
  let shown = null, seq = 0, lastSeq = null, view = [], lastStore = null;
  const tab = () => tabs.get(shown);
  const a = {
    show(name, list) { if (!tabs.has(name)) tabs.set(name, { list: list || [], past: [], future: [] }); shown = name; seq++; }, // open by any way, or a project tab
    write(update, into = shown) { const t = tabs.get(into), next = update(t.list); if (next !== t.list) { t.past.push(t.list); t.future = []; t.list = next; } },
    edit(update) { a.write(viewLayerWrite(update)); }, // an edit made in the view
    undo() { const t = tab(); if (t.past.length) { t.future.push(t.list); t.list = t.past.pop(); } },
    redo() { const t = tab(); if (t.future.length) { t.past.push(t.list); t.list = t.future.pop(); } },
    of: (name) => tabs.get(name).list,
    commit() {
      const store = tab().list;
      if (store === lastStore && seq === lastSeq) return false;
      const fresh = seq !== lastSeq; lastStore = store; lastSeq = seq;
      const { list } = v.sync(store, fresh);
      assert.equal(tab().list, store, "the sync never writes the project");
      if (sameList(view, list)) return false;
      view = list; return true;
    },
    settle() {
      let n = 0;
      while (a.commit()) assert.ok(++n <= 3, "not level after three commits");
      assert.equal(seen(view), seen(tab().list), "the view shows what the project holds");
      assert.deepEqual(Object.keys(v.groups).sort(), tab().list.map((l) => l.id).sort(), "one group per layer, none left over, none missing");
      assert.equal(v.root.children.length, tab().list.length);
    },
    view: () => view,
  };
  return a;
}

test("open, edit, remove, rename and delete a hole, Undo and Redo: level at every step, each layer once", () => {
  const a = app();
  a.show("p", [layer("c1"), layer("c2")]); a.settle(); // double-click, Open, Recent, Restore, a sample: the list arrives with a new counter
  for (let i = 0; i < 5; i++) assert.equal(a.commit(), false, "nothing moves by itself");
  a.edit((p) => [...p, layer("c3")]); a.settle(); // an import
  a.edit((p) => p.filter((l) => l.id !== "c1")); a.settle(); // remove
  a.undo(); a.settle();
  assert.deepEqual(a.of("p").map((l) => l.id), ["c1", "c2", "c3"]);
  a.redo(); a.settle();
  a.undo(); a.settle();
  a.write((p) => mapCustomLayers(p, (rows) => renameInRows(rows, "A", "Z"))); a.settle(); // the store's renameHole
  a.write((p) => mapCustomLayers(p, (rows) => deleteInRows(rows, "B"))); a.settle(); // the store's deleteHole
  assert.deepEqual(a.of("p").map((l) => l.rows.length), [2, 2, 2]);
  a.undo(); a.settle();
  assert.deepEqual(a.of("p").map((l) => [l.id, l.rows.length]), [["c1", 3], ["c2", 3], ["c3", 3]], "back once, not twice");
  a.edit(() => []); a.settle(); // Delete all
  a.undo(); a.settle();
});

test("A, C, B one after another: each keeps its own layers and nothing else, in every order of the commits", () => {
  const A = [layer("ca")], C = [layer("cc")], B = [];
  for (const commits of [[1, 1, 1], [0, 0, 1], [1, 0, 1], [0, 1, 1]]) {
    const a = app(), at = (name, list, run) => { a.show(name, list); if (run) a.settle(); };
    at("A", A, commits[0]); at("C", C, commits[1]); at("B", B, commits[2]);
    for (const name of ["A", "C", "B", "C", "A"]) at(name, undefined, true);
    assert.deepEqual([a.of("A"), a.of("C"), a.of("B")], [A, C, B]);
    assert.ok(a.of("A") === A && a.of("C") === C && a.of("B") === B, "no project was written to");
  }
});

test("a layer that arrives after the project was changed goes to the project it was asked for, and the shown one is not touched", () => {
  const a = app();
  a.show("A", [layer("ca")]); a.settle();
  const slow = viewLayerWrite((p) => [...p, layer("late")]); // the writer a slow job holds (#5487 sends it to its own project)
  a.show("C", [layer("cc")]); a.settle();
  a.write(slow, "A"); a.settle();
  assert.deepEqual(a.of("C").map((l) => l.id), ["cc"]);
  a.show("A"); a.settle();
  assert.deepEqual(a.of("A").map((l) => l.id), ["ca", "late"]);
});

test("the same id in two projects (a file saved under another name): each shows its own rows", () => {
  const a = app();
  a.show("A", [layer("c1")]); a.settle();
  a.show("A2", [layer("c1", [row("Q", 9)])]); a.settle();
  assert.equal(a.view()[0].rows[0].hole_id, "Q");
  a.show("A"); a.settle();
  assert.equal(a.view()[0].rows.length, 3);
});
