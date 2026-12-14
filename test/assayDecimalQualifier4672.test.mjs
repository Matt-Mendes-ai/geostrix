// TASKS.csv #4672 (Codex audit 07, GS-45) — '<0,05' was stored as 0 and '>1,25' as 1, and the export wrote '<0' and '>1': the qualifier stopped
// the comma-decimal conversion, then the number was read up to the comma.
import test from "node:test";
import assert from "node:assert/strict";
import { parseTableText } from "../src/lib/tabular.js";
import { readAssayCell, assayExportRows } from "../src/lib/geochem.js";

const stored = (text) => {
  const t = parseTableText(text);
  return t.rows.map((r) => { const c = readAssayCell(r.Au_ppm); return [c.value, c.qualifier]; });
};
const exported = (cells) => assayExportRows(cells.map(([v, q], i) => ({ hole_id: "H", from: i, to: i + 1, values: { Au: v }, ...(q ? { qualifiers: { Au: q } } : {}) })), [{ symbol: "Au", unit: "ppm" }]).map((r) => r.Au_ppm);

const SEMI = "hole_id;from;to;Au_ppm\n001;0;1;<0,05\n002;1;2;>1,25\n003;2;3;0,45\n";
const QUOTED = 'hole_id,from,to,Au_ppm\n001,0,1,"<0,05"\n002,1,2,">1,25"\n003,2,3,"0,45"\n';
for (const [name, text] of [["semicolon", SEMI], ["quoted comma", QUOTED], ["semicolon, spaced qualifier", SEMI.replace("<0,05", "< 0,05").replace(">1,25", "> 1,25")]]) {
  test(`#4672 stored values, qualifiers and exported limits: ${name}`, () => {
    const got = stored(text);
    assert.deepEqual(got, [[0.025, "<"], [1.25, ">"], [0.45, null]]);
    assert.deepEqual(exported(got), ["<0.05", ">1.25", 0.45]);
  });
}

test("#4672 a column of qualified values only, in a quoted comma file, is converted", () => {
  const got = stored('hole_id,from,to,Au_ppm\n1,0,1,"<0,05"\n2,1,2,"<0,05"\n');
  assert.deepEqual(got, [[0.025, "<"], [0.025, "<"]]);
});

test("#4672 three decimals after '0,' can only be a decimal comma", () => {
  assert.deepEqual(stored("hole_id;from;to;Au_ppm\n1;0;1;<0,005\n2;1;2;0,012\n3;2;3;1,250\n"), [[0.0025, "<"], [0.012, null], [1.25, null]]);
});

test("#4672 whole numbers in the column do not leave a qualified decimal unread", () => {
  assert.deepEqual(stored("hole_id;from;to;Au_ppm\n1;0;1;5\n2;1;2;7\n3;2;3;12\n4;3;4;<0,5\n"), [[5, null], [7, null], [12, null], [0.25, "<"]]);
});

test("#4672 a comma that can be a thousands separator is still not guessed", () => {
  const t = parseTableText('hole_id,from,to,Cu_ppm\n1,0,1,"<1,000"\n2,1,2,"12,500"\n');
  assert.equal(t.rows[1].Cu_ppm, "12,500");
  assert.match(t.note, /12,500|1,000/);
});
