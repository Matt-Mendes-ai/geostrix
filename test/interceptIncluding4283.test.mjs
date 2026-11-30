// TASKS.csv #4283 (Kendal review, a regression of #3866) — the Best intercepts table on a sheet printed its 'Including' column 4.5 mm past its frame
// and every cell at 5 pt: the column was not in the table's width. The heading gave the cut-off in ppm over a % column, and the Including cut-off
// and '+n' were not printed. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { columnNeedPx, tableTextFit } from "../src/lib/collarTable.js";

const measure = (t, px) => String(t).length * px * 0.55; // a stand-in for the canvas measure: 0.55 em a character
const fs = (7 * 96) / 72;

test("#4283 a table widened by its Including column's need keeps its 7 pt text and fits its frame", () => {
  const columns = ["Hole", "From (m)", "To (m)", "Length (m, downhole)", "Cu (%)", "Grade × length (% × m)", "Including (≥ 0.1 %)"];
  const rows = [["DH-23-001", "376.00", "476.71", "100.71", "0.0904", "9.106", "12.00 m @ 0.1244 % (412.00-424.00) +5"], ["DH-23-002", "252.50", "255.00", "2.50", "0.0484", "0.121", ""]];
  const base = 560 + 70; // the other columns' room, as the sheet gave it
  const incW = Math.ceil(columnNeedPx(columns.at(-1), rows.map((r) => r.at(-1)), fs, measure));
  assert.ok(incW > 150 && incW < 260, String(incW));
  const frame = (w) => w - 12 - 2; // the element's padding and frame
  const without = tableTextFit({ columns, parts: [rows], fsPx: fs, widthPx: frame(base), minPx: (5 * 96) / 72, measure });
  assert.ok(without.shrunk, "the column was not in the width: the text shrank");
  const withInc = tableTextFit({ columns, parts: [rows], fsPx: fs, widthPx: frame(base + incW), minPx: (5 * 96) / 72, measure });
  assert.equal(withInc.fs, fs, "7 pt, as set");
  assert.equal(withInc.fits, true);
});

test("#4283 the sheet's table: heading in the unit shown, the Including heading with its cut-off, and '+n'", () => {
  const b = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(b, /const incHead = tr\("Including \(≥ \{includeCutoff\}\)", \{ includeCutoff: `\$\{shownBox\(Number\(includeCutoff\)\)\} \$\{dispUnit\}` \}\);/);
  assert.match(b, /const incCell = \(r\) => \(r\.including \? `\$\{incText\(r\.including\[0\]\)\}\$\{r\.including\.length > 1 \? ` \+\$\{r\.including\.length - 1\}` : ""\}` : ""\);/);
  assert.match(b, /const incW = incOn \? Math\.ceil\(columnNeedPx\(incHead, results\.map\(incCell\), \(7 \* 96\) \/ 72, measureTableText\(layoutFontStack\(\)\)\)\) : 0;/);
  assert.match(b, /\.\.\.\(incOn \? \[incHead\] : \[\]\)\]; \/\/ dispUnit/);
  assert.match(b, /\.\.\.\(incOn \? \[incCell\(r\)\] : \[\]\)\]\);/);
  assert.match(b, /const from = tr\("\{symbol\} ≥ \{cutoff\} \{unit\}, dilution ≤ \{dil\} m, min \{min\} m", \{ symbol: gradeSym, cutoff: shownBox\(cutoff\), unit: dispUnit/);
  // Layout measures with the same function (it moved to lib/collarTable.js)
  const l = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.ok(!/function measureTableText/.test(l));
  assert.match(l, /measure: measureTableText\(FONT\)/);
});
