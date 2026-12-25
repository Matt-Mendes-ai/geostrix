// TASKS.csv #5763 — what an open says about custom layers that arrived wrong (v0.2.40 to v0.2.42 could save them so, #5718). Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import { layersInBackup, missingLayerIds, strayLayers } from "../src/lib/openFindings.js";
import { fieldsFromPayload, payloadFromFields, projectJson, setAppVersion } from "../src/lib/projectFields.js";

const collars = [{ hole_id: "SYN-01", x: 0, y: 0, z: 0 }, { hole_id: "SYN-02", x: 10, y: 0, z: 0 }];
const layer = (id, name, ...holes) => ({ id, name, rows: holes.map((hole_id, i) => ({ hole_id, depth: i + 1, value: i })) });

test("#5763 a layer none of whose holes is in the project is named; a partly matching one is not", () => {
  const layers = [layer("a", "other", "TWO-01", "TWO-02"), layer("b", "some", "TWO-01", "SYN-02"), layer("c", "mine", "SYN-01")];
  assert.deepEqual(strayLayers(collars, layers), ["other"]);
});

test("#5763 nothing is said with no collars, for an empty layer, or for rows that name no hole", () => {
  const stray = layer("a", "other", "TWO-01");
  assert.deepEqual(strayLayers([], [stray]), []);
  assert.deepEqual(strayLayers(undefined, [stray]), []);
  assert.deepEqual(strayLayers(collars, [layer("b", "empty"), layer("c", "blank", "", undefined)]), []);
  assert.deepEqual(strayLayers(collars, undefined), []);
});

const payload = (...customLayers) => ({ version: 36, project: { name: "syn" }, collars, customLayers });

test("#5763 two exact copies under one id are kept once and not said as left out", () => {
  const dropped = [];
  const out = fieldsFromPayload(payload(layer("a", "gamma", "SYN-01", "SYN-02"), layer("a", "gamma", "SYN-01", "SYN-02")), "syn", dropped);
  assert.equal(out.customLayers.length, 1);
  assert.deepEqual([...dropped], []);
  assert.deepEqual(dropped.twice, ["gamma"]);
});

test("#5763 copies that differ keep the fuller one and say what was left out", () => {
  const dropped = [];
  const out = fieldsFromPayload(payload(layer("a", "gamma", "SYN-01"), layer("a", "gamma", "SYN-01", "SYN-02")), "syn", dropped);
  assert.equal(out.customLayers[0].rows.length, 2);
  assert.deepEqual([...dropped], ["gamma (1)"]);
  assert.equal(dropped.twice, undefined);
  const same = [];
  const a = layer("a", "gamma", "SYN-01"), b = layer("a", "gamma", "SYN-02"); // as many rows, other rows
  fieldsFromPayload(payload(a, b), "syn", same);
  assert.deepEqual([...same], ["gamma (1)"]);
});

// a file as v0.2.36 to v0.2.43 write it: no stamp, and the id of every layer ever shown still in the view settings
const older = (layers, named) => ({ ...payload(...layers), viewerUiState: { customVisible: Object.fromEntries(named.map((id) => [id, true])) } });

test("#5763 an older file names the layers it lacks; today's stamp silences it until an older version changes the layers", () => {
  assert.deepEqual(missingLayerIds(older([layer("a", "gamma", "SYN-01")], ["a", "b"])), ["b"]);
  assert.deepEqual(missingLayerIds(older([layer("a", "gamma", "SYN-01")], ["a"])), []);
  const stamped = { ...older([layer("a", "gamma", "SYN-01")], ["a", "b"]), savedBy: { app: "0.2.44", layers: ["a"] } };
  assert.deepEqual(missingLayerIds(stamped), []);
  assert.deepEqual(missingLayerIds({ ...stamped, customLayers: [] }), ["a", "b"]); // v0.2.42 kept the stamp and dropped the layer
});

test("#5763 the .bak counts the missing layers it holds with rows, and says nothing when it cannot", () => {
  const bak = (over) => JSON.stringify({ ...payload(layer("a", "gamma", "SYN-01"), layer("b", "none")), ...over });
  assert.equal(layersInBackup(bak(), ["a", "b", "z"], collars), 1);
  assert.equal(layersInBackup(bak({ customLayers: [{ id: "a", name: "gamma", rows: { __compactTable: 1, n: 3000, cols: {} } }] }), ["a"], collars), 1);
  assert.equal(layersInBackup(bak().slice(0, 40), ["a"], collars), 0); // cut short
  assert.equal(layersInBackup("null", ["a"], collars), 0);
  assert.equal(layersInBackup(bak({ collars: [{ hole_id: "TWO-01" }] }), ["a"], collars), 0); // another project's
});

test("#5763 a save stamps the app and its layers and drops the ids of deleted ones; an undone delete has its setting again", () => {
  setAppVersion("9.9.9");
  const view = { customVisible: { a: false, b: true }, other: 1 };
  const live = { ...fieldsFromPayload(payload(layer("a", "gamma", "SYN-01"), layer("b", "susc", "SYN-02")), "syn"), viewerUiState: view };
  const after = payloadFromFields({ ...live, customLayers: live.customLayers.filter((l) => l.id !== "a") });
  assert.deepEqual(after.viewerUiState, { customVisible: { b: true }, other: 1 });
  assert.deepEqual(after.savedBy, { app: "9.9.9", layers: ["b"] });
  const undone = payloadFromFields(live);
  assert.equal(undone.viewerUiState, view);
  assert.deepEqual(undone.savedBy.layers, ["a", "b"]);
  assert.equal(projectJson(live), JSON.stringify(undone));
  const again = fieldsFromPayload(JSON.parse(JSON.stringify(after)), "syn");
  assert.equal(again.project.keptFields?.savedBy, undefined);
});

test("#5763 an open says each thing once, the .bak's only when it holds the layers; a sound file says nothing", async () => {
  let bak = null, asked = 0;
  globalThis.window = { desktop: { readProjectBackup: async () => { asked++; return bak === null ? { ok: false } : { ok: true, content: bak }; } }, requestIdleCallback: (f) => f() };
  const { registerConfirmHost } = await import("../src/lib/confirmDialog.js");
  const { openNotes } = await import("../src/lib/SaveRecoveredText.js");
  const said = [];
  const off = registerConfirmHost((r) => { said.push(r.message); r.resolve(); });
  const open = async (data) => {
    said.length = 0;
    const dropped = [], loaded = fieldsFromPayload(data, "syn", dropped);
    await openNotes({ ok: true, dropped, file: "C:\\made\\syn.geostrix.json", data, loaded });
    return said.join(" | ");
  };
  const two = [layer("a", "gamma", "SYN-01"), layer("b", "susc", "SYN-02")];
  bak = JSON.stringify(older(two, ["a", "b"]));
  assert.equal(await open(older(two, ["a", "b"])), "");
  assert.equal(asked, 0); // a sound file never reads the .bak
  assert.match(await open(older([two[0]], ["a", "b"])), /^The \.bak beside syn\.geostrix\.json holds a custom layer that is not in it\./);
  assert.match(await open(older([], ["a", "b"])), /holds 2 custom layers that are not in it/);
  bak = null;
  assert.equal(await open(older([], ["a", "b"])), "");
  assert.equal(await open(older([layer("z", "other", "TWO-01")], ["z"])), "Layers with no holes in this project: other.");
  assert.equal(await open(older([two[0], two[0]], ["a"])), "Saved twice, kept once: gamma.");
  off();
  delete globalThis.window;
});
