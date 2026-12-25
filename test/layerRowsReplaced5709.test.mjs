// TASKS.csv #5709 — a tool outside the 3D view that gives a custom layer new rows under its own id: the view kept the old rows (its sync went by ids only),
// and its next change of any custom layer wrote them back over the new ones in the project. The tools' own update code is run here, cut from their source,
// between the view's sync and its write-back, as ViewerModule does. Made-up layers.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { customLayerSync, arrangeLikeStore } from "../src/modules/viewer/customLayerSync.js";
import { mirrorCustomLayers } from "../src/lib/viewerDirty.js";

const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
// the project's list and the 3D view's own, kept as ViewerModule keeps them
function app() {
  const a = { store: [], local: [], known: null };
  a.sync = () => { // ViewerModule's effect on the store's layers
    const { drop, missing } = customLayerSync(a.local, a.store, false, a.known);
    a.known = new Set(a.store.map((l) => l.id));
    const gone = new Set(drop.map((l) => l.id));
    if (drop.length || missing.length) a.local = arrangeLikeStore([...a.local.filter((l) => !gone.has(l.id)), ...missing.map((l) => ({ ...l, group: {} }))], a.store);
  };
  a.set = (u) => { a.store = u(a.store); a.sync(); }; // a tool outside the view
  a.edit = (u) => { a.local = u(a.local); a.store = mirrorCustomLayers(a.store, a.local); a.sync(); }; // a change in the view, written to the project
  return a;
}
const shown = (a, id) => a.local.find((l) => l.id === id), kept = (a, id) => a.store.find((l) => l.id === id);
const another = (p) => [...p, { id: "other", name: "Another layer", rows: [], group: {} }];

test("#5709 'On holes' run again for a model: the 3D view shows the new values, and its next change keeps them in the project", () => {
  const line = /setCustomLayers\((\(p\) => \(p\.some\(\(l\) => l\.id === id\).*)\);\r?\n/.exec(src("modules/GeophysicsModule.jsx"))[1];
  const update = new Function("id", "model", "out", "scale", `return ${line};`);
  const rows = (v) => [{ hole_id: "DH-23-001", from: 0, to: 5, value: v, modelled: true }], model = { id: "m1", name: "Model A", property: "SI" }, a = app();
  a.set(update("custom_1", model, rows(1), "linear"));
  assert.equal(shown(a, "custom_1").rows[0].value, 1);
  const first = a.store;
  a.set(update("custom_1", model, rows(9), "linear"));
  assert.equal(shown(a, "custom_1").rows[0].value, 9, "the 3D view takes the new values");
  a.edit(another);
  assert.equal(kept(a, "custom_1").rows[0].value, 9, "the project keeps them after a change in the view");
  a.set(() => first); assert.equal(shown(a, "custom_1").rows[0].value, 1, "Undo brings the old ones back to the view");
});

test("#5709 a borehole EM file added again at another channel: the view and the project have that channel", () => {
  const s = src("components/BoreholeEmPane.jsx"), from = s.indexOf("setCustomLayers((p) => {\n".replace("\n", s.includes("\r\n") ? "\r\n" : "\n")), to = s.indexOf("return next;", from);
  const body = s.slice(s.indexOf("{", from) + 1, to);
  const update = (ch) => new Function("cs", "emLayerRows", "holesOf", "ch", "idOf", "slug", "f", "t", "fmt", `return (p) => {${body} return next; };`)(
    ["Z"], () => [{ hole_id: "DH-23-001", from: 10, to: 10, value: ch * 100 }], [], ch, null, (x) => x, { file: "loop", holes: [] }, null, String);
  const a = app(), id = "custom_em_loop_Z";
  a.set(update(1)); a.set(update(4));
  assert.equal(shown(a, id).rows[0].value, 400); assert.match(shown(a, id).name, /CH4/);
  a.edit(another);
  assert.deepEqual([kept(a, id).rows[0].value, kept(a, id).em.valueChannel, /CH4/.test(kept(a, id).name)], [400, 4, true], "values, channel and name agree");
});

test("#5709 the view's own edits and an import still on its way are left alone", () => {
  const a = app();
  a.set(() => [{ id: "x", name: "X", rows: [{ value: 1 }], rev: 2 }]);
  a.edit((p) => p.map((l) => ({ ...l, rows: [{ value: 5 }] }))); // a file imported onto the layer in the view
  assert.equal(shown(a, "x").rows[0].value, 5); assert.equal(kept(a, "x").rows[0].value, 5); assert.equal(kept(a, "x").rev, 2);
  const s = customLayerSync([...a.local, { id: "new", rows: [] }], a.store, false, a.known);
  assert.deepEqual([s.drop.length, s.missing.length], [0, 0]);
});
