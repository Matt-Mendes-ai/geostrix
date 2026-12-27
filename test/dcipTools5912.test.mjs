// TASKS.csv #5912 — with "Merge lines, 3D arrays" folded and opened again by hand, a line taken from the list or a file left its own cards hidden behind the tools. Made-up readings.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { default as Dcip } from "./src/components/DcipPanel.jsx";`);
const ROWS = []; for (let n = 1; n <= 4; n++) for (let x = 0; x + 100 + n * 50 <= 500; x += 50) ROWS.push([x, x + 50, x + 50 + n * 50, x + 100 + n * 50]);
const TEXT = ["A,B,M,N,Rho", ...ROWS.map((r) => [...r, 100].join(","))].join("\n");

async function pane() {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  v.s.saveDcipLine({ name: "L1", readings: ROWS, rho: ROWS.map(() => 100), line: { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null }, opts: { cell: "25", depth: "100" }, savedAt: "2026-10-01T00:00:00Z" });
  await until(() => v.s.dcipLines.length === 1, "the saved line");
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  const tools = () => v.root.findAll((n) => n.type === "details" && n.props["data-more-dcip"] === "")[0], press = async () => { tools().findAll((n) => n.type === "summary")[0].props.onClick({ preventDefault() {} }); await wait(); };
  const lineShown = () => { let n = v.root.findAll((x) => x.props?.id === "dcip" && x.props.steps)[0].parent; while (n && !(n.type === "div" && "hidden" in n.props)) n = n.parent; return !n.props.hidden; };
  assert.equal(tools().props.open, true, "with no line the tools stand open");
  await press(); assert.equal(tools().props.open, false); await press(); assert.equal(tools().props.open, true);
  return { v, tools, press, lineShown };
}

test("#5912 a saved line taken from the list shows its cards, and the tools fold", async () => {
  const p = await pane();
  p.v.root.find((n) => n.type === "select" && n.props["aria-label"] === "Lines saved in the project").props.onChange({ target: { value: p.v.s.dcipLines[0].id } }); await wait();
  assert.deepEqual([p.lineShown(), p.tools().props.open], [true, false]);
  await p.press();
  assert.deepEqual([p.lineShown(), p.tools().props.open], [false, true], "opened by hand after it, the tools take the pane again");
});

test("#5912 so does a line file", async () => {
  const p = await pane(), file = new File([TEXT], "L2.csv", { type: "text/csv" });
  p.v.root.findAll((n) => n.type === "input" && n.props.type === "file" && /csv/.test(n.props.accept || ""))[0].props.onChange({ target: { files: [file], value: "L2.csv" } });
  await until(() => p.v.s.dcipLines.length === 2, "the line kept"); await wait();
  assert.deepEqual([p.lineShown(), p.tools().props.open], [true, false]);
});
