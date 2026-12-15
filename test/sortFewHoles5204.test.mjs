// TASKS.csv #5204 (user-sourced, from #5157's coal check) — "Sort by the holes" left a seam logged in only 1-2 holes where it was ("the holes do
// not show it with another unit in three or more holes"), though nothing contradicted its place; #5157 moved it by hand. A unit no pair of three
// or more holes places is now placed by the pairs its few holes do show, when they all agree and no clearer pair says otherwise, and the plan
// says it rests on few holes (plan.fewHoles). Synthetic holes DH-23-001 .. DH-23-012.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holesOrderPlan } from "../src/lib/holesOrder.js";

// 12 holes: SA in 3, IB1, SB in 11, IB2, SC in 2 (under IB2), IB3; SD in 1 (under IB3), IB4
const rows = [];
for (let h = 1; h <= 12; h++) {
  const id = `DH-23-${String(h).padStart(3, "0")}`;
  let d = 0;
  const add = (value, m) => { rows.push({ hole_id: id, from: d, to: d + m, value }); d += m; };
  if (h <= 3) add("SA", 1.5);
  add("IB1", 20);
  if (h <= 11) add("SB", 2);
  add("IB2", 10);
  if (h <= 2) add("SC", 1);
  add("IB3", 10);
  if (h === 1) add("SD", 0.8);
  add("IB4", 10);
}

test("#5204 a unit seen in 1-2 holes goes where those holes put it, and the plan says so", () => {
  const p = holesOrderPlan(rows, ["SC", "SA", "IB1", "SB", "IB2", "IB3", "SD", "IB4"]);
  assert.deepEqual(p.order, ["SA", "IB1", "SB", "IB2", "SC", "IB3", "SD", "IB4"]);
  assert.deepEqual(p.fewHoles, ["SC"], "SD is already where its hole puts it");
  assert.deepEqual(p.kept, []);
  const q = holesOrderPlan(rows, ["SA", "IB1", "SB", "IB2", "IB3", "IB4", "SD", "SC"]);
  assert.deepEqual(q.order, ["SA", "IB1", "SB", "IB2", "SC", "IB3", "SD", "IB4"]);
  assert.deepEqual([...q.fewHoles].sort(), ["SC", "SD"]);
});

test("#5204 its few holes disagreeing, or a clearer pair against them: it keeps its place, as before", () => {
  // SC above IB2 in one hole and under it in the other: split
  const split = rows.map((r) => ({ ...r }));
  const h2 = split.filter((r) => r.hole_id === "DH-23-002");
  const sc = h2.find((r) => r.value === "SC"), ib2 = h2.find((r) => r.value === "IB2");
  [sc.from, sc.to, ib2.from, ib2.to] = [ib2.from, ib2.from + 1, ib2.from + 1, sc.to];
  const p = holesOrderPlan(split, ["SA", "IB1", "SB", "IB2", "IB3", "IB4", "SC"]);
  assert.deepEqual(p.kept, ["SC"]);
  assert.equal(p.order.at(-1), "SC");
  assert.deepEqual(p.fewHoles, []);
});

test("#5204 the preview names the units placed from few holes", () => {
  const ui = readFileSync(new URL("../src/modules/viewer/SortByHoles.jsx", import.meta.url), "utf8");
  assert.match(ui, /plan\.fewHoles\?\.length > 0 && <div style=\{note\}>\{tr\("Placed from 1-2 holes only: \{list\}\."/);
});
