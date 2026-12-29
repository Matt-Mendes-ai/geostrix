// TASKS.csv #6025 — File > Export Project as OMF / Geoscience ANALYST: each row of a hole's log goes by its own depths. A mineralization, mag. susc. or structure row with from / to
// was dropped, and so was the smaller part of a custom layer holding intervals and readings. SYNTHETIC holes, and the bundled Cloncurry sample (GSQ, CC BY 4.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { parseGeoh5 } from "../src/lib/geoh5.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { drillholeTables, tableFiles } from "../src/lib/geoh5Import.js";
import { runImport, said } from "./helpers/importPipeline.mjs";
import { guessTargetFor, guessMapping } from "../src/lib/layersImport.js";
import { LAYER_META } from "../src/lib/layers.js";
import { normNumericInterval } from "../src/lib/viewer/importHelpers.js";

const NUM = NaN;
const STORE = {
  project: {},
  collars: [{ hole_id: "A", x: 0, y: 0, z: 100, length: 100 }, { hole_id: "B", x: 50, y: 0, z: 100, length: 100 }],
  survey: [],
  layers: {
    litho: [{ hole_id: "A", from: 0, to: 60, value: "TUFF", comment: "banded" }, { hole_id: "A", from: 60, to: 100, value: "RHY", comment: "massive" }, { hole_id: "B", from: 0, to: 100, value: "TUFF" }],
    mnlgy: [{ hole_id: "A", from: 10, to: 14, value: "PY", extra: 0, comment: "trace" }, { hole_id: "A", from: 20, to: 20, value: "CPY", extra: 2 }, { hole_id: "B", depth: 33, value: "SPH", extra: NUM }],
    magsusc: [{ hole_id: "A", from: 0, to: 2, value: 0 }, { hole_id: "A", from: 5, to: 5, value: 0.3 }, { hole_id: "A", depth: 7, value: 0 }],
    structure: [{ hole_id: "A", depth: 40, value: "FLT", dip: 0, azimuth: 90 }, { hole_id: "A", from: 41, to: 43, value: "SHR", alpha: 30 }],
  },
  customLayers: [{ name: "Water", rows: [{ hole_id: "A", from: 1, to: 3, value: "dry" }, { hole_id: "A", from: 3, to: 9, value: "wet" }, { hole_id: "A", depth: 11, value: "strike" }] },
    { name: "Temp", rows: [{ hole_id: "B", depth: 5, value: 0 }, { hole_id: "B", depth: 6, value: 4 }, { hole_id: "B", from: 10, to: 20, value: 7 }] }],
};
const readBack = async (store) => {
  const { elements, left } = projectGeoh5Elements(store);
  const { bytes, skipped } = await writeGeoh5(elements);
  const ws = await parseGeoh5(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  return { ws, left, skipped, holes: Object.fromEntries(ws.elements.filter((e) => e.kind === "drillhole").map((e) => [e.name, e])) };
};
const intervals = (h, name) => h.intervalSets.flatMap((s) => (name in s.columns ? s.from.map((f, i) => [f, s.to[i], s.columns[name][i]]) : [])).filter((r) => r[2] !== "" && !Number.isNaN(r[2]));
const readings = (h, name) => (h.points && name in h.points.columns ? h.points.depth.map((d, i) => [d, h.points.columns[name][i]]).filter((r) => r[1] !== "" && !Number.isNaN(r[1])) : []);

test("#6025 geoh5: intervals stay intervals and readings stay readings, in every layer, zeros kept", async () => {
  const { holes, left, skipped } = await readBack(STORE);
  assert.deepEqual([left, skipped], [[], []]);
  const { A, B } = holes;
  assert.deepEqual([intervals(A, "Mineralization"), readings(A, "Mineralization"), readings(B, "Mineralization")], [[[10, 14, "PY"]], [[20, "CPY"]], [[33, "SPH"]]]);
  assert.deepEqual([intervals(A, "extra"), readings(A, "extra"), readings(B, "extra")], [[[10, 14, 0]], [[20, 2]], []], "a percentage of 0 is a value; a missing one is none");
  assert.deepEqual([intervals(A, "Mag. susc."), readings(A, "Mag. susc.")], [[[0, 2, 0]], [[5, 0.3], [7, 0]]]);
  assert.deepEqual([intervals(A, "Structure planes"), intervals(A, "alpha"), readings(A, "Structure planes"), readings(A, "dip")], [[[41, 43, "SHR"]], [[41, 43, 30]], [[40, "FLT"]], [[40, 0]]]);
  assert.deepEqual([intervals(A, "Water"), readings(A, "Water")], [[[1, 3, "dry"], [3, 9, "wet"]], [[11, "strike"]]]);
  assert.deepEqual([readings(B, "Temp"), intervals(B, "Temp")], [[[5, 0], [6, 4]], [[10, 20, 7]]]);
  // a field name two logs share is in both of them
  assert.deepEqual(intervals(A, "comment"), [[0, 60, "banded"], [60, 100, "massive"], [10, 14, "trace"]]);
  // the import takes one log a table, and a second table of a log takes the place of the first in the same holes: a log is one table, intervals and readings, with all its fields
  const tables = drillholeTables(Object.values(holes), "t", true), rows = Object.fromEntries(tables.map((x) => [x.name, x.text.trim().split("\r\n")]));
  delete rows["t_collars.csv"];
  assert.deepEqual(rows, {
    "t_Lithology.csv": ["hole_id,from,to,Lithology,comment", "A,0,60,TUFF,banded", "A,60,100,RHY,massive", "B,0,100,TUFF,"],
    "custom_Water.csv": ["hole_id,from,to,depth,value", "A,1,3,,dry", "A,3,9,,wet", "A,,,11,strike"],
    "t_Mineralization.csv": ["hole_id,from,to,Mineralization,comment,extra", "A,10,14,PY,trace,0", "A,20,20,CPY,,2", "B,33,33,SPH,,"],
    "t_Mag_susc.csv": ["hole_id,from,to,Mag. susc.", "A,0,2,0", "A,5,5,0.3", "A,7,7,0"],
    "t_Structure_planes.csv": ["hole_id,from,to,depth,Structure planes,alpha,dip,azimuth", "A,41,43,41,SHR,30,,", "A,,,40,FLT,,0,90"],
    "custom_Temp.csv": ["hole_id,from,to,depth,value", "B,10,20,,7", "B,,,5,0", "B,,,6,4"] });
  for (const [name, key] of [["Lithology", "litho"], ["Mineralization", "mnlgy"], ["Mag_susc", "magsusc"], ["Structure_planes", "structure"]]) {
    const [head, ...body] = rows[`t_${name}.csv`].map((l) => l.split(",")), recs = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
    const target = guessTargetFor(head, `t_${name}.csv`, recs);
    assert.deepEqual([target, guessMapping(target, head, recs).value], [key, LAYER_META[key].label], `the import takes ${name} for what it is`);
  }
  assert.ok("t_points.csv" in Object.fromEntries(drillholeTables(Object.values(holes), "t").map((x) => [x.name, 1])), "another program's points stay one table");
});

// the tables go to the 3D View's import as files: a custom layer's was taken for Lithology there, and joined the project's own
test("#6025 geoh5: a custom layer comes back as the same layer, under its name, with nothing asked", async () => {
  const layers = [...STORE.customLayers, { name: "Eau / forage n° 2", rows: [{ hole_id: "A", from: 0, to: 5, value: "001", logger: "AB" }, { hole_id: "B", from: 0, to: 5, value: "a, b", logger: "" }] }];
  const store = { ...STORE, customLayers: layers }, { holes } = await readBack(store);
  const S = await runImport({ collars: STORE.collars }, async (P, St, withDialog) => {
    await P.handleDrop({ preventDefault() {}, dataTransfer: { files: tableFiles(drillholeTables(Object.values(holes), "t", true)) } });
    for (let i = 0, answered = 0; i < 200 && St.customLayers.length < 3; i++) { // the other tables' windows: Import
      if (St.asked.length > answered) await withDialog(St.asked[answered++]).commitImport();
      await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((r) => setTimeout(r, 300));
  });
  const bare = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== "" && v != null && !Number.isNaN(v) && !k.startsWith("_")))).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
  assert.deepEqual(S.customLayers.map((l) => [l.name, bare(l.rows)]).sort(), layers.map((l) => [l.name, bare(l.rows)]).sort(), said(S));
  assert.deepEqual([...new Set((S.layers.litho || []).map((r) => r.value))].sort(), ["RHY", "TUFF"], "nothing of theirs in Lithology");
  assert.ok(!S.asked.some((m) => /^custom_/.test(m.fileName)), "no window for them");
});

test("#6025 OMF: the intervals of those layers are segments", () => {
  const iv = omfElementsFromProject(STORE).elements.find((e) => e.name === "Drillholes (intervals)");
  const col = (n) => { const d = iv.data.find((x) => x.name === n); return Array.from(d?.strings || d?.values || []).filter((v) => v !== "" && !Number.isNaN(v)); };
  assert.equal(iv.segments.length / 2, 3 + 1 + 1 + 1 + 2 + 1);
  assert.deepEqual([col("Mineralization"), col("Mag. susc."), col("Structure planes"), col("Water"), col("Temp")], [["PY"], [0], ["SHR"], ["dry", "wet"], [7]]);
  assert.deepEqual(col("extra"), [0]);
});

test("#6025 a row with no depth, or on a hole with no collar, is counted", () => {
  const s = { ...STORE, layers: { litho: [...STORE.layers.litho, { hole_id: "A", from: 5, to: NaN, value: "X" }, { hole_id: "Z", from: 5, to: 6, value: "X" }] } };
  assert.deepEqual(projectGeoh5Elements(s).left, ["Log rows with no depth or collar: 2."]);
  assert.deepEqual(projectGeoh5Elements(STORE).left, []);
});

test("#6025 the Cloncurry sample: its mag. susc. log, read as the import reads it, is written and read back whole", async () => {
  const rd = (n) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_cloncurry/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const all = rd("magsus.csv"), ids = new Set([...new Set(all.map((r) => r.hole_id))].slice(0, 6));
  const rows = all.filter((r) => ids.has(r.hole_id)).map((r) => normNumericInterval(r, { hole_id: "hole_id", from: "from", to: "to", value: "magsus_si_e3" }));
  const collars = rd("collars.csv").filter((c) => ids.has(c.hole_id)).map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z, length: +c.length }));
  assert.ok(rows.length > 100 && collars.length === ids.size, `${rows.length} rows, ${collars.length} holes`);
  const { holes, left } = await readBack({ project: {}, collars, survey: [], layers: { magsusc: rows } });
  assert.deepEqual(left, []);
  const key = (r) => r.join("|"), f7 = (v) => +Number(v).toPrecision(7);
  const back = Object.values(holes).flatMap((h) => [...intervals(h, "Mag. susc."), ...readings(h, "Mag. susc.").map(([d, v]) => [d, d, v])].map(([f, t, v]) => key([h.name, f, t, v]))).sort();
  assert.deepEqual(back, rows.filter((r) => Number.isFinite(r.value)).map((r) => key([r.hole_id, f7(r.from), f7(r.to), f7(r.value)])).sort());
});
