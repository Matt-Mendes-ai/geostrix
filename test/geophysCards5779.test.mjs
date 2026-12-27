// TASKS.csv #5779, group 8 — the Geophysics panels as cards (CardPane): what folds, what stays mounted, what stops a run
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const B = await buildStore([`export { default as CardPane, FoldCard, titleAndSub } from "./src/components/CardPane.jsx";`, `export { default as DcipMoreTools } from "./src/components/DcipMoreTools.jsx";`].join("\n"));
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const el = React.createElement;

test("a result folds the cards to one line each; one: opening a card folds the others; every card stays mounted", async () => {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  let pressed = 0;
  const pane = (result) => () => el(B.CardPane, { id: "t", label: "Pane", one: true, result, action: { label: "Go", onClick: () => { pressed++; } },
    steps: [{ key: "a", label: "First", sum: "a is 5", body: el("p", null, "body a") }, { key: "b", label: "Second", sum: "b is 7", open: false, body: el("p", null, "body b") }] });
  v.put(pane(null)); await wait();
  const card = (k) => v.root.findAll((n) => n.props?.["data-step-body"] === k)[0], head = (k) => card(k).findAll((n) => n.type === "button")[0], open = (k) => !card(k).findAll((n) => n.props?.className === "cp-body")[0].props.hidden;
  await until(() => card("a"), "the cards");
  assert.deepEqual([open("a"), open("b")], [true, false]);
  assert.match(words(head("b")), /Second.*b is 7/); assert.doesNotMatch(words(head("a")), /a is 5/); // the line says what is inside, only while it is folded
  head("b").props.onClick(); await wait();
  assert.deepEqual([open("a"), open("b")], [false, true]);
  assert.match(words(card("a")), /body a/); // folded, still mounted
  v.put(pane({ key: {}, body: "0.87" })); await wait();
  assert.deepEqual([open("a"), open("b"), words(card("result"))], [false, false, "0.87"]);
  v.root.findAll((n) => n.type === "button" && words(n) === "Go")[0].props.onClick(); assert.equal(pressed, 1);
});

test("in a project in feet the action is off and says why", async () => {
  const v = await mount(B);
  v.s.setEpsg(2229); await wait(); // California zone 5, US survey feet
  v.put(() => el(B.CardPane, { id: "t2", label: "Pane", needsMetres: true, steps: [], action: { label: "Go", onClick() {} } })); await wait();
  assert.equal(v.root.findAll((n) => n.type === "button" && words(n) === "Go")[0].props.disabled, true);
  assert.ok(words(v.root.findAll((n) => n.props?.["data-metres-only"] === "")[0]).length > 20);
});

test("the 3D tools: three squares, one on screen, all mounted, their long names in the tooltips", async () => {
  const v = await mount(B); let tool = "";
  const put = () => v.put(() => el(B.DcipMoreTools, { lines: 2, open: true, setOpen() {}, tool, setTool: (t) => { tool = t; put(); } }));
  put(); const squares = () => v.root.findAll((n) => n.type === "button" && n.props["data-square"]);
  await until(() => squares().length === 3, "the squares");
  assert.deepEqual(squares().map((n) => words(n)), ["3D lines", "3D array", "Merge"]);
  for (const s of squares()) assert.ok(s.props.title.length > words(s).length, words(s));
  const on = () => squares().map((n) => n.props["aria-pressed"]);
  assert.deepEqual(on(), [true, false, false]); // two lines or more: 3D lines
  squares()[2].props.onClick(); await wait(); assert.deepEqual([tool, on()], ["merge", [false, false, true]]);
  const boxes = v.root.findAll((n) => n.props?.["data-dcip-tool"])[0].findAll((n) => n.type === "div" && "hidden" in n.props).slice(1).filter((n) => typeof n.props.hidden === "boolean");
  assert.ok(boxes.length >= 3 && boxes.some((n) => n.props.hidden) && boxes.some((n) => !n.props.hidden)); // the others hidden, not gone
});

test("the pane's title and the grey line under it come from one translated name", () => {
  const { title, sub } = B.titleAndSub("DC resistivity / IP line (2D, SimPEG)");
  assert.deepEqual([title, sub.props.children], ["DC resistivity / IP line", "2D, SimPEG"]);
});

test("the inversion's labels are said in full one click away, each with its own key", () => {
  const src = fs.readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  for (const s of ["Raw total field", "Terrain does not cover the mesh", "Terrain coarser than the cells", "Stations left out"]) assert.match(src, new RegExp(`short: tr\\("${s}"\\), full: `), s);
  assert.match(src, /true, "clearance"\)/);
});
