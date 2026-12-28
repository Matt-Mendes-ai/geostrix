// TASKS.csv #5975 — an IP table with distances along the line can carry the contractor's flag column too: its rows were all inverted without a word about it. Said now by value, as
// for a table with map coordinates (#5960), and the user can untick the rejected ones. Each row is a reading of its own there: nothing is averaged, only kept or left out. Made-up readings.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { flagEach, flagRecord, savedFlagFile } from "../src/lib/ipFlag.js";
import { parseDcipRows, guessDcipColumns } from "../src/lib/dcip.js";

const headers = ["A", "B", "M", "N", "Rho", "Mx", "Error", "QC"];
// 24 dipole-dipole readings, two of them of the same array; the QC column says 1, R or nothing
const list = []; for (let a = 0; a < 6; a++) for (let n = 1; n < 5; n++) list.push([a * 50, a * 50 + 50, (a + n + 1) * 50, (a + n + 2) * 50, 100.123456 + list.length, 5 + list.length / 7, 0.5, list.length % 6 === 5 ? "R" : list.length % 8 === 0 ? "" : "1.0"]);
list.push([...list[1].slice(0, 4), 140, 9, 0.7, "R"]);
const csv = (rows) => [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
const objects = (rows) => rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i])])));
const table = (rows = list) => ({ headers, rows: objects(rows) }), m = guessDcipColumns(headers);

test("by value, every row used until one is unticked; then only those rows, to the last digit and in their order", () => {
  const t = table(), all = parseDcipRows(t.rows, m), f = flagEach(t, m);
  assert.deepEqual([f.flag.column, f.flag.values, f.flag.use], ["QC", [["1", 17], ["R", 5], ["", 3]], null]);
  assert.deepEqual(parseDcipRows(f.rows, m), all, "as before by default: two readings of one array stay two");
  const some = flagEach(f, m, [0, 2]), kept = list.filter((r) => r[7] !== "R");
  assert.deepEqual(parseDcipRows(some.rows, m), parseDcipRows(objects(kept), m));
  assert.equal(flagRecord(f.flag), "all 25 rows used (QC 1: 17, QC R: 5, QC blank: 3)");
  assert.equal(flagRecord(some.flag), "20 of 25 rows used: QC 1, QC blank; left out by the user: QC R (5)");
  assert.deepEqual(parseDcipRows(flagEach(some, m, [0, 1, 2]).rows, m), all); assert.equal(flagEach(some, m, []).flag.use, null, "nothing ticked is no choice");
});

test("no flag, one value, or a column in use as data: the table as it is", () => {
  const plain = { headers: headers.slice(0, 7), rows: table().rows }; assert.equal(flagEach(plain, guessDcipColumns(plain.headers)), plain);
  const one = table(list.map((r) => [...r.slice(0, 7), "1"])); assert.equal(flagEach(one, m), one);
  const taken = table(); assert.equal(flagEach(taken, { ...m, ip: "QC" }), taken);
  // a value only rows without a reading hold is no choice
  const empty = table([...list.map((r) => [...r.slice(0, 7), "1"]), [0, 50, 100, 150, "", "", "", "R"]]); assert.equal(flagEach(empty, m).flag, undefined);
});

test("other columns chosen by hand: the ticks stay and the values follow", () => {
  const some = flagEach(flagEach(table(), m), m, [0]), other = flagEach(some, { ...m, ip: "Error" });
  assert.deepEqual(other.flag.use, [0]); assert.equal(other.rows.length, 17); assert.equal(other.flag.each[0][5], 0.5);
  assert.equal(flagEach(some, { ...m, rho: undefined }), some, "half chosen: nothing changes yet");
});

test("kept with the line: the project file gives every row back, errors and an IP phase too", () => {
  const h = headers.map((x) => (x === "Mx" ? "Phase" : x)), t = { headers: h, rows: list.map((r) => Object.fromEntries(h.map((x, i) => [x, String(r[i])]))) }, g = guessDcipColumns(h);
  const all = parseDcipRows(t.rows, g), some = flagEach(flagEach(t, g), g, [0]), p = parseDcipRows(some.rows, g); assert.equal(p.ipKind, "phase");
  const saved = JSON.parse(JSON.stringify({ id: "a", name: "L", readings: p.readings, rho: p.rho, ip: p.ip, ipKind: p.ipKind, err: p.err, flag: some.flag }));
  const { file, mapping } = savedFlagFile(saved); assert.ok(!file.headers.includes("QC"));
  assert.deepEqual(parseDcipRows(file.rows, mapping), p); assert.deepEqual(file.flag, saved.flag);
  assert.deepEqual(parseDcipRows(flagEach(file, mapping, null).rows, mapping).err, all.err); assert.deepEqual(parseDcipRows(flagEach(file, mapping, [0, 1, 2]).rows, mapping), all);
});

// ---- in the pane; the engine is a stand-in
const runs = [];
globalThis.__engine = (request, o) => runs.push({ request, done: o.onDone });
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine(request, o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };
const B = await buildStore(`export { default as Dcip } from "./src/components/DcipPanel.jsx"; export { registerConfirmHost } from "./src/lib/confirmDialog.js";`, { plugins: [fake] });
const answer = (n) => ({ cells: { s: [50, 150], z: [90, 90], ds: [50, 50], dz: [10, 10], resistivity: [100, 100], support: [1, 1] }, electrodes: [], phi_d: n, target: n, reachedTarget: true, iterations: 20, history: [], predicted: Array(n).fill(100), standardDeviation: Array(n).fill(1), mesh: {}, versions: { simpeg: "x" } });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

test("in the pane: counted at import, the choice with the line, its result, the project file and the export", async () => {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  const line = () => v.s.dcipLines[0], pane = () => v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props, shown = () => words(v.root.children);
  const box = () => v.root.findAll((n) => n.props?.["data-ip-flag"] === "" && n.type === "div")[0], ticks = () => box().findAll((n) => n.type === "input");
  const open = (...names) => v.root.findAll((n) => n.type === "input" && n.props.type === "file" && /\.ipg/.test(n.props.accept || ""))[0].props.onChange({ target: { files: names.map((x) => new File([csv(list.map((r) => [...r.slice(0, 4), r[4] + (Number(x[1]) - 1), ...r.slice(5)]))], x)), value: "" } });
  open("L1.csv"); await until(() => line() && box(), "the line read");
  assert.match(words(box()), /Rows used, by QC.*QC 1: 17 rows.*QC R: 5 rows.*QC blank: 3 rows/); assert.ok(!/averaged/.test(shown()));
  const all = parseDcipRows(objects(list), m); assert.deepEqual([line().readings, line().rho, line().ip, line().err], [all.readings, all.rho, all.ip, all.err], "nothing is left out by itself");
  ticks()[1].props.onChange(); await until(() => line().flag.use, "the choice");
  const some = parseDcipRows(objects(list.filter((r) => r[7] !== "R")), m); assert.deepEqual([line().flag.use, line().readings, line().rho, line().ip, line().err], [[0, 2], some.readings, some.rho, some.ip, some.err]);
  const type = async (label, value) => { v.root.find((n) => n.type?.name === "NumberInput" && n.props["aria-label"] === label).props.onChange(value); await wait(20); };
  v.s.saveDcipLine({ name: "L1", line: { x0: "500000", y0: "7000000", x1: "500100", y1: "7000000", ground: "100", scale: "", stations: null } }); await wait();
  // saved, opened again: the ticks, and every row behind them
  let text = null; globalThis.desktop.saveFile = async (o) => { text = o.content ?? o.contents ?? o.data ?? o; return { ok: true, filePath: "C:/x/ip.geostrix.json" }; };
  assert.ok((await v.s.saveProject()).ok); await v.newTab(); await v.s.openProject({ ok: true, content: text, filePath: "C:/x/ip2.geostrix.json" }); await until(() => line()?.flag, "the project opened"); await wait();
  const pick = v.root.findAll((n) => n.props?.name === "Lines saved in the project" && n.props.onChange)[0]; pick.props.onChange(line().id); await until(() => box(), "the line shown");
  assert.deepEqual(ticks().map((x) => x.props.checked), [true, false, true]);
  await type("Resistivity uncertainty percent", 5); await type("Chargeability uncertainty percent", 5); await type("Chargeability uncertainty floor", 1);
  pane().action.onClick(); await until(() => runs.length === 1, "the run"); assert.deepEqual(runs[0].request.rho, some.rho);
  runs[0].done(answer(20)); await until(() => line().section, "its section"); await wait(50);
  assert.match(shown(), /20 of 25 rows used\. Left out: QC R\./);
  assert.ok(v.s.voxelModels.length && v.s.voxelModels.every((x) => x.params.rowsByFlag === "20 of 25 rows used: QC 1, QC blank; left out by the user: QC R (5)"));
  // every row again: asked first
  const asked = []; B.registerConfirmHost((q) => { asked.push(q); q.resolve(true); });
  ticks()[1].props.onChange(); await until(() => !line().flag.use, "every row again");
  assert.match(JSON.stringify(asked), /Use other rows\? The inverted section is removed\./); assert.deepEqual([line().readings, line().rho, line().ip, line().err, !!line().section], [all.readings, all.rho, all.ip, all.err, false]);
  // the same file read again keeps the line and its choice; several files at once are named
  ticks()[2].props.onChange(); await until(() => line().flag.use, "a choice"); open("L1.csv"); await wait(300); assert.equal(v.s.dcipLines.length, 1); assert.deepEqual(line().flag.use, [0, 1]);
  open("L2.csv", "L3.csv"); await until(() => v.s.dcipLines.length === 3, "two more lines"); await until(() => /With a flag column, all rows used: L2, L3\./.test(shown()), "the message");
});

test("the section's CSV says it", () => assert.match(fs.readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8"), /\$\{last\.obs\.flag\.each \? "Rows" : "Repeats"\}: \$\{flagRecord\(last\.obs\.flag\)\}/));

test("a plot-point table moved to the other end of the pole keeps its ticks", async () => {
  const { flipPoleRows, flipPoleReadings } = await import("../src/lib/tqipdbPlot.js"), h = ["A", "M", "N", "Rho", "QC"], g = guessDcipColumns(h);
  const rows = [0, 50, 100].map((a, i) => ({ A: String(a), M: String(a + 50), N: String(a + 100), Rho: String(10 + i), QC: i === 1 ? "R" : "1" }));
  const some = flagEach(flagEach({ headers: h, rows }, g), g, [0]), moved = flagEach({ ...some, all: flipPoleRows(some.all, g) }, g);
  assert.deepEqual(moved.flag.use, [0]); assert.deepEqual(parseDcipRows(moved.rows, g).readings, flipPoleReadings(parseDcipRows(some.rows, g).readings));
  assert.deepEqual(moved.flag.each.map((r) => r.slice(0, 4)), flipPoleReadings(parseDcipRows(rows, g).readings), "the rows left out are moved too");
});
