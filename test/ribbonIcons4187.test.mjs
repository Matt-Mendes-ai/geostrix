// TASKS.csv #4187 — at Text size Larger the Geochem ribbon's Analyze, Report and Export tools show an icon with no label, and eleven of them could not be told apart by their picture: Grade stats,
// Thresholds, Level surveys and Domains shared one bar chart; Plan map, Catchments and Plan survey one map pin; QAQC and Surface QAQC one shield; Plot PNG and Plot SVG one picture. Each tool of
// the groups that can go icon-only has a picture of its own. (The hover card and the accessible name carry the label: Ribbon.jsx RibbonButton.) The Best intercepts Element box sizes to its longest entry.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = read("../src/modules/GeochemModule.jsx");
const iconOf = (label) => {
  const i = g.indexOf(`label="${label}"`);
  assert.ok(i > 0, label);
  const m = [...g.slice(Math.max(0, i - 260), i).matchAll(/icon=\{([A-Za-z0-9]+)\}/g)].pop();
  assert.ok(m, `${label}: its icon`);
  return m[1];
};

test("the tools that shared a picture have one each", () => {
  const sets = [["Grade stats", "Thresholds", "Level surveys", "Domains"], ["Plan map", "Catchments", "Plan survey"], ["QAQC", "Surface QAQC"], ["Plot PNG", "Plot SVG"]];
  for (const set of sets) { const icons = set.map(iconOf); assert.equal(new Set(icons).size, set.length, `${set.join(" / ")}: ${icons.join(", ")}`); }
});

test("no two tools of the whole Geochem ribbon's Analyze, Report and Export groups share an icon", () => {
  const labels = ["Isocon", "Correlation", "Anomaly score", "Grade stats", "Thresholds", "Plan map", "Level surveys", "Domains", "Catchments", "Plan survey", "QAQC", "Surface QAQC", "SQL", "Best intercepts", "Compositing", "Plot PNG", "Plot SVG"];
  const seen = new Map();
  for (const l of labels) { const ic = iconOf(l); if (seen.has(ic)) assert.fail(`${l} and ${seen.get(ic)} share ${ic}`); seen.set(ic, l); }
});

test("the Best intercepts Element box is as wide as its longest entry, not 130 px", () => {
  const b = read("../src/components/BestIntercepts.jsx");
  assert.match(b, /style=\{\{ \.\.\.inp, width: "auto", minWidth: 130, maxWidth: "100%" \}\}/);
});
