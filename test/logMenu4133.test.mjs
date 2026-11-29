// TASKS.csv #4133 — the Downhole logs menu offered 303 entries, 302 of them borehole-EM channels (each EM layer keeps CH1 ... CHn as columns),
// and the real logs were lost among them. logMenu (lib/downholeLogs.js) makes a layer with more than LOG_MENU_MAX_COLUMNS numeric columns ONE
// entry, its columns picked in a second menu (DownholeLogsPane: "Channel"); every other log stays as it was. Synthetic layers only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { numericSourceChoices } from "../src/lib/numericSources.js";
import { orderLogSources, logMenu, logMenuKeyOf, LOG_MENU_MAX_COLUMNS } from "../src/lib/downholeLogs.js";

function layers() {
  const gamma = [], em = [], dens = [];
  for (let h = 0; h < 3; h++) for (let k = 0; k < 40; k++) {
    const hole_id = `DH-23-00${h + 1}`, depth = 5 * k + 2.5;
    gamma.push({ hole_id, depth, from: depth - 2.5, to: depth + 2.5, value: 80 + k });
    dens.push({ hole_id, depth, from: depth - 2.5, to: depth + 2.5, value: 2.7 + k / 1000, porosity: 0.05 + k / 1000 });
    const row = { hole_id, depth, from: depth - 2.5, to: depth + 2.5, value: 10 + k };
    for (let c = 1; c <= 30; c++) row[`CH${c}`] = 1000 / (c + k);
    em.push(row);
  }
  return [
    { id: 11, name: "Gamma (cps)", rows: gamma, unit: "cps" },
    { id: 12, name: "BHEM Z, CH23", rows: em },
    { id: 13, name: "Density", rows: dens, unit: "g/cm³" },
  ];
}

test("#4133: a many-column EM layer is one Log entry with its channels; the other logs keep their own entries", () => {
  const cl = layers();
  const sources = orderLogSources(numericSourceChoices({ layers: {}, customLayers: cl, models: false }));
  assert.ok(sources.length >= 33, `the sources still hold every column (${sources.length})`);
  const menu = logMenu(sources, (id) => cl.find((c) => c.id === id)?.name);
  const em = menu.filter((m) => m.columns);
  assert.equal(em.length, 1, "one entry for the EM layer");
  assert.equal(em[0].name, "BHEM Z, CH23");
  assert.equal(em[0].columns.length, 31, "its value and 30 channels in the second menu");
  assert.ok(menu.length <= 5, `a short Log menu (${menu.length})`);
  assert.ok(menu.some((m) => m.source?.label === "Gamma (cps)") && menu.some((m) => m.source?.label?.startsWith("Density")), "the real logs in view");
  const dens = menu.filter((m) => m.source?.layerId === 13);
  assert.ok(dens.length === 2 && dens.length <= LOG_MENU_MAX_COLUMNS, "a layer with a few columns keeps each one");
  const ch = em[0].columns.find((s) => s.field === "CH7");
  assert.equal(logMenuKeyOf(menu, ch), "layer:12", "a channel sits under its layer's entry");
  assert.equal(logMenuKeyOf(menu, dens[0].source), dens[0].key);
});

test("#4133: the pane builds the Log menu from logMenu and shows the Channel menu for a grouped layer", () => {
  const pane = readFileSync(new URL("../src/components/DownholeLogsPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /const menu = useMemo\(\(\) => logMenu\(sources,/);
  assert.match(pane, /\{menu\.map\(\(m\) => <option key=\{m\.key\} value=\{m\.key\}>/);
  assert.match(pane, /\{menuEntry\?\.columns && \(/);
  assert.match(pane, /setSourceKey\(m\?\.columns \? m\.columns\[0\]\.key : e\.target\.value\)/, "picking the layer opens on its first column");
});
