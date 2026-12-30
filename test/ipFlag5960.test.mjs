// TASKS.csv #5960 — the contractor's flag column of an IP table: the repeats of an array were averaged without a word about it. Said now, by value, and the
// user chooses which rows go into the averages; all of them unless they choose. The choice stays with the line, its result, the project file and the export.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { electrodeLines } from "../src/lib/dcipElectrodes.js";
import { flagColumn, chooseRows, flagRecord, keptChoice } from "../src/lib/ipFlag.js";
import { parseDcipRows, guessDcipColumns, savedLineToFile } from "../src/lib/dcip.js";
import { mergeSavedLine } from "../src/lib/dcipBind.js";

const read = (name) => { const t = Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_edinburgh_park/geophysics/ip/${name}.csv`, import.meta.url), "utf8"), { header: true, skipEmptyLines: true }); return { headers: t.meta.fields, rows: t.data }; };
const line = (t) => electrodeLines(t.headers, t.rows, { base: "L" }).lines[0];
const key = (r) => [r.A, r.B, r.M, r.N].join("|");

test("the six Edinburgh Park lines: the rows by flag, every row averaged until the user chooses, and what choosing changes", () => {
  // line: rows with QC = 1, rows with none, arrays, resistivities and chargeabilities that change when only QC = 1 is averaged
  const want = { L7785400: [843, 52, 265, 30, 44], L7784600: [956, 45, 222, 34, 39], L7783800: [1104, 117, 314, 88, 102], L563200: [938, 135, 286, 71, 78], L563600: [1057, 51, 295, 36, 42], L564000: [1296, 403, 325, 117, 123] };
  for (const [name, [yes, blank, arrays, rho, ip]] of Object.entries(want)) {
    const t = read(name), l = line(t);
    assert.deepEqual([l.flag.column, l.flag.values, l.flag.use], ["QC", [["1", yes], ["", blank]], null], name);
    // as it was before the choice existed: the same table with no flag column in it
    const plain = line({ headers: t.headers.filter((h) => h !== "QC"), rows: t.rows });
    assert.equal(plain.flag, undefined);
    assert.deepEqual(l.rows, plain.rows, `${name}: all rows is the starting choice`);
    assert.deepEqual(chooseRows(l.flag, null, l.headers).rows, plain.rows, `${name}: and going back to it gives the same numbers`);
    const only = chooseRows(l.flag, [0], l.headers), was = new Map(plain.rows.map((r) => [key(r), r]));
    // the same as a table that never had the other rows
    const cut = line({ headers: t.headers, rows: t.rows.filter((r) => r.QC === "1") });
    assert.deepEqual(new Map(only.rows.map((r) => [key(r), r])), new Map(cut.rows.map((r) => [key(r), r])), name);
    assert.deepEqual([only.rows.length, only.rows.filter((r) => r.ResMeas !== was.get(key(r)).ResMeas).length, only.rows.filter((r) => r.Mx !== was.get(key(r)).Mx).length], [arrays, rho, ip], name);
  }
});

const headers = ["C1X", "C1Y", "C2X", "C2Y", "P1X", "P1Y", "P2X", "P2Y", "Rho", "Mx", "Flag"];
const row = (d, rho, mx, flag) => Object.fromEntries(headers.map((h, i) => [h, String([500000 + d, 7000000, 500025 + d, 7000000, 500050 + d, 7000000, 500075 + d, 7000000, rho, mx, flag][i])]));

test("no meaning is assumed: any value can be left out, and an array whose rows all go is not a reading any more", () => {
  const l = line({ headers, rows: [row(0, 100, 2, "x"), row(0, 200, 4, ""), row(25, 300, 6, ""), row(50, 400, 8, "R")] });
  assert.deepEqual(l.flag.values, [["x", 1], ["R", 1], ["", 2]]);
  assert.deepEqual(l.rows.map((r) => r.Rho), [150, 300, 400]);
  assert.deepEqual(chooseRows(l.flag, [0, 1], l.headers).rows.map((r) => r.Rho), [100, 400]);
  assert.deepEqual(chooseRows(l.flag, [2], l.headers).rows.map((r) => [r.Rho, r.Mx]), [[200, 4], [300, 6]]);
  assert.equal(chooseRows(l.flag, [0, 1, 2], l.headers).flag.use, null, "every value ticked is all rows");
  assert.deepEqual(chooseRows(l.flag, [], l.headers).rows.map((r) => r.Rho), [150, 300, 400], "nothing ticked is no choice");
});

test("which column is a flag: by its name, and by how few values it holds", () => {
  const rows = (vals) => vals.map((v) => ({ X: v }));
  const is = (name, vals) => !!flagColumn([name], rows(vals).map((r) => ({ [name]: r.X })));
  for (const n of ["QC", "qc_flag", "Flag", "Accepted", "Reject", "Status", "Deleted", "Use"]) assert.ok(is(n, ["1", "", "1"]), n);
  for (const n of ["StdDev", "SP", "Vp", "Stack", "RDNG"]) assert.ok(!is(n, ["1", "", "1"]), n);
  assert.ok(!is("QC", ["1", "1.0", " 1 "]), "one value: nothing to choose");
  assert.ok(!is("QC", ["0.1", "0.2", "0.3", "0.4", "0.5", "0.6", "0.7", "0.8", "0.9"]), "a measured quality, not a flag");
});

test("the choice is written out, kept with the line, and taken up again when the same file is read", () => {
  const t = read("L7785400"), l = line(t), only = chooseRows(l.flag, [0], l.headers);
  assert.equal(flagRecord(l.flag), "all 895 rows averaged (QC 1: 843, QC blank: 52)");
  assert.equal(flagRecord(only.flag), "843 of 895 rows averaged: QC 1; left out by the user: QC blank (52)");
  assert.equal(flagRecord(null), null);
  // one array of the review: all rows 638.333 and 2.51667, only QC = 1 638.5 and 2.45
  const at = (rows) => rows.filter((r) => key(r) === "1100|1000|300|200").map((r) => [r.ResMeas, r.Mx]);
  assert.deepEqual([at(l.rows), at(only.rows)], [[[638.333, 2.51667]], [[638.5, 2.45]]]);
  // saved, reopened (JSON) and read back
  const p = parseDcipRows(only.rows, guessDcipColumns(l.headers));
  const saved = JSON.parse(JSON.stringify({ id: "a", name: "L", readings: p.readings, rho: p.rho, ip: p.ip, flag: only.flag, section: {} }));
  assert.ok(JSON.stringify(saved.flag).length < 40000, "small beside the line itself");
  const back = savedLineToFile(saved).file, all = chooseRows(saved.flag, null, back.headers);
  assert.deepEqual(all.rows.map((r) => r["Apparent resistivity"]), l.rows.map((r) => r.ResMeas), "all rows again, from the project file");
  // the same file read again takes up the line's choice; another file does not
  assert.deepEqual(keptChoice(l.flag, [{ name: "other" }, saved]), [0]);
  assert.equal(keptChoice(line(read("L7784600")).flag, [saved]), null);
  // other readings under the name take the choice away, with the section
  const merged = mergeSavedLine(saved, { name: "L", readings: [[0, 1, 2, 3]], rho: [5], ip: null });
  assert.deepEqual([merged.flag, merged.section], [undefined, undefined]);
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
const B = await buildStore([`export { default as Dcip } from "./src/components/DcipPanel.jsx"; export { default as Dcip3d } from "./src/components/Dcip3dPanel.jsx";`, `export { keptIn, scopeOf } from "./src/lib/keptState.js"; export { registerConfirmHost } from "./src/lib/confirmDialog.js";`].join("\n"), { plugins: [fake] });
const answer = (n, fit) => ({ cells: { s: [50, 150], z: [90, 90], ds: [50, 50], dz: [10, 10], resistivity: [100, 100], support: [1, 1] }, electrodes: [], phi_d: fit * n, target: n, reachedTarget: fit <= 1.05, iterations: 20, history: [], predicted: Array(n).fill(100), standardDeviation: Array(n).fill(5), mesh: {}, versions: {}, seconds: 4 });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

test("in the pane: every row averaged at import, the user's choice kept with the line and its result, and asked about before a result goes", async () => {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait(); v.s.setEpsg(28355); await wait(); // with a CRS set: without one it is asked (#6051)
  const line = () => v.s.dcipLines[0], pane = () => v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props, shown = () => words(v.root.children);
  const box = () => v.root.findAll((n) => n.props?.["data-ip-flag"] === "" && n.type === "div")[0], ticks = () => box().findAll((n) => n.type === "input");
  const text = fs.readFileSync(new URL("../sample_data/gsq_edinburgh_park/geophysics/ip/L7785400.csv", import.meta.url), "utf8"), file = () => new File([text], "L7785400.csv");
  const open = () => v.root.findAll((n) => n.type === "input" && n.props.type === "file" && /\.ipg/.test(n.props.accept || ""))[0].props.onChange({ target: { files: [file()], value: "" } });
  open(); await until(() => line()?.readings.length === 265 && box(), "the line read");
  assert.match(words(box()), /Rows averaged, by QC.*QC 1: 843 rows.*QC blank: 52 rows/);
  assert.deepEqual([ticks().map((x) => x.props.checked), line().flag.use], [[true, true], null], "nothing is left out by itself");
  const all = line().rho;
  ticks()[1].props.onChange(); await until(() => line().flag.use, "the choice");
  assert.deepEqual(line().flag.use, [0]); assert.equal(line().readings.length, 265); assert.equal(line().rho.filter((x, i) => x !== all[i]).length, 30);
  assert.ok(ticks()[0].props.disabled, "the last one ticked stays");
  // inverted: the choice is with the result
  const type = async (label, value) => { v.root.find((n) => n.type?.name === "NumberInput" && n.props["aria-label"] === label).props.onChange(value); await wait(20); };
  await type("Flat ground (m)", 100); await type("Resistivity uncertainty percent", 5); await type("Chargeability uncertainty percent", 5); await type("Chargeability uncertainty floor", 1);
  pane().action.onClick(); await until(() => runs.length === 1, "the run");
  assert.deepEqual(runs[0].request.rho, line().rho);
  runs[0].done(answer(265, 0.99)); await until(() => line().section, "its section"); await wait(50);
  assert.match(shown(), /843 of 895 rows averaged\. Left out: QC blank\./);
  assert.ok(v.s.voxelModels.length && v.s.voxelModels.every((m) => m.params.rowsByFlag === "843 of 895 rows averaged: QC 1; left out by the user: QC blank (52)"), "in the block model's parameters");
  // another choice: asked first, then the old result goes
  const asked = []; let answerWith = false; B.registerConfirmHost((q) => { asked.push(q); q.resolve(answerWith); });
  ticks()[1].props.onChange(); await wait(100);
  assert.equal(asked.length, 1); assert.match(JSON.stringify(asked[0]), /Use other rows\? The inverted section is removed\./);
  assert.deepEqual([line().flag.use, !!line().section], [[0], true], "answered no: nothing changed");
  // the same file read again keeps the line, its choice and its result
  open(); await wait(400);
  assert.equal(v.s.dcipLines.length, 1); assert.deepEqual(line().flag.use, [0]); assert.ok(line().section);
  answerWith = true; ticks()[1].props.onChange(); await until(() => !line().flag.use, "every row again");
  assert.deepEqual([line().rho, !!line().section], [all, false], "the readings as first imported; the result of the others is gone");
});

test("the section's CSV says it", () => assert.match(fs.readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8"), /"Repeats"\}: \$\{flagRecord\(last\.obs\.flag\)\}`\]/));
