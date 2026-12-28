// TASKS.csv #5799 — files dropped with the mouse on "+ Add CSV layer" went to the window's general drop, which guessed them as Lithology. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runImport } from "./helpers/importPipeline.mjs";
import { buildZip } from "../src/lib/shapefile.js";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

globalThis.window ||= {}; // one file dropped: the pipeline asks whether it is a watched survey file
const COLLARS = [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, azimuth: 0, dip: 90, length: 100 }];
const log = (v) => `hole_id,from,to,value\nSYN-1,0,10,${v}\nSYN-1,10,20,${v}\n`;
const waitFor = async (ok) => { for (let i = 0; i < 160 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 150)); };
// where the mouse let go: an element inside the button marked data-drop-as, or anywhere else
const on = (as) => ({ closest: (sel) => (as && sel === "[data-drop-as]" ? { dataset: { dropAs: as } } : null) });

const drop = (files, target, ok) => runImport({ collars: COLLARS }, async (P, S) => {
  await P.handleDrop({ preventDefault() {}, target, dataTransfer: { files } });
  await waitFor(() => ok(S));
  if (files.length < 2 || !target.closest("[data-drop-as]")) return;
  P.processImportQueue(); // the person answers the first window
  await waitFor(() => S.asked.length >= 2);
});
const csv = (name, v) => new File([log(v)], name);

test("#5799 two files dropped on the button: both are asked about as a custom layer, none taken unseen", async () => {
  const S = await drop([csv("lithology_a.csv", "GRD"), csv("lithology_b.csv", "AND")], on("custom"), (s) => s.asked.length >= 1);
  assert.deepEqual(S.asked.map((m) => m.target), ["custom", "custom"]);
  assert.equal((S.layers.litho || []).length, 0, "not guessed into Lithology");
});

test("#5799 one file dropped on the button: its window, as a custom layer", async () => {
  const S = await drop([csv("lithology_a.csv", "GRD")], on("custom"), (s) => s.asked.length >= 1);
  assert.deepEqual(S.asked.map((m) => [m.target, m.fileName]), [["custom", "lithology_a.csv"]]);
});

test("#5799 a .zip of several tables dropped on the button goes as when picked there: each to its own layer", async () => {
  const tables = { "lithology.csv": "hole_id,from,to,lithology\nSYN-1,0,10,GRD\n", "alteration.csv": "hole_id,from,to,alteration\nSYN-1,0,10,SIL\n" };
  const zip = new File([buildZip(Object.entries(tables).map(([name, text]) => ({ name, data: new TextEncoder().encode(text) })))], "syn_tables.zip");
  const S = await drop([zip], on("custom"), (s) => (s.layers.litho || []).length === 1 && (s.layers.alt || []).length === 1);
  assert.deepEqual([(S.layers.litho || []).length, (S.layers.alt || []).length, S.customLayers.length], [1, 1, 0]);
});

test("#5799 dropped anywhere else, the files are detected as before", async () => {
  const S = await drop([csv("lithology_a.csv", "GRD"), csv("lithology_b.csv", "AND")], on(null), (s) => (s.layers.litho || []).length >= 2);
  assert.ok(S.asked.every((m) => m.target !== "custom"), JSON.stringify(S.asked.map((m) => m.target)));
  assert.ok(S.layers.litho.length >= 2);
});

test("#5799 the button is marked, and the drop says where it was let go", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/modules/${f}`, import.meta.url), "utf8");
  assert.match(viewerSource(), /dropAs: "custom"[^\n]*title: tr\("\+ Add CSV layer"\)/);
  assert.match(src("viewer/useImportPipeline.js"), /const \{ target \} = e;[^\n]*p\.handleDrop\(\{ preventDefault\(\) \{\}, target, dataTransfer/);
});
