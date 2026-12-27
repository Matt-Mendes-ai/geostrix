// TASKS.csv #2775 (split from #2432) — Geophysics > Downhole logs shows the chosen log's layer notes (what the import left out, where readings
// sit) under its readings line, as the 3D View's custom-layer row does (#2432); the notes are English project text, wrapped in 'Layer notes: …'.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the pane reads the custom layer's notes and shows them under the readings line", () => {
  const src = readFileSync(new URL("../src/components/DownholeLogsPane.jsx", import.meta.url), "utf8");
  assert.match(src, /const layerNotes = source\?\.layerId != null \? String\(customLayers\.find\(\(c\) => c\.id === source\.layerId\)\?\.notes \|\| ""\)\.trim\(\) : "";/);
  assert.match(src, /\{layerNotes && <div data-log-notes="" tabIndex=\{0\} title=\{layerNotes\} style=\{\{ \.\.\.note, color: "var\(--color-text-muted\)", whiteSpace: "pre-wrap", maxHeight: "4\.4em", overflow: "auto" \}\}>\{tr\("Layer notes: \{v\}", \{ v: layerNotes \}\)\}<\/div>\}/);
  const i = src.indexOf("{layerNotes && <div"), j = src.indexOf("{overPct > 0 && <div"), k = src.indexOf('<Chip title={tr(source?.binM');
  assert.ok(k > 0 && j > k && i > j, "under the count of readings and the warnings");
  for (const lang of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"))["Layer notes: {v}"], lang);
});
