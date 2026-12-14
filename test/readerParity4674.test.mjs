// TASKS.csv #4674 / #4675 / #4676 — the same files through every table reader give the same record count and ids: comment lines above
// the header and a short note line after it, ids starting with "#", zero-padded ids past the first 2,000 rows, quoted line breaks, LF
// and CRLF, and several chunk sizes for the readers that read in pieces. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTableText, parseTableTextSliced, parseTableColumns, parseTableChunks } from "../src/lib/tabular.js";
import { streamTableRows, sniffTable } from "../src/lib/streamTable.js";

const enc = new TextEncoder();
const chunksOf = (text, size) => { const b = enc.encode(text), out = []; for (let i = 0; i < b.length; i += size) out.push(b.subarray(i, i + size)); return out; };

const lateIds = (() => {
  const a = ["Site_ID,x,y"];
  for (let i = 0; i < 20000; i++) a.push(`K${i}-SITE,${i},${i + 1}`);
  a.push("00042,3,4", "42,5,6");
  return a.join("\n") + "\n";
})();
const FILES = [
  { name: "comments and # ids", id: "hole_id", text: "# exported by a made-up tool\nhole_id,x,y,grade\n001,1,2,0.5\n#2,3,4,0.6\n003,5,6,0.7\n# end\n", ids: ["001", "#2", "003"] },
  // the chunked reader (files over 512 MB) looks for padded ids in its first part only (about 32 MB in the app): here, a part holding the whole file
  { name: "late zero-padded ids", id: "Site_ID", text: lateIds, text4: ["Site_ID"], tail: ["00042", "42"], count: 20002, chunkSizes: [1 << 20] },
  { name: "quoted line breaks (LF)", id: "line", text: 'line,x,y,grade,note\nL1,1,2,3,"a\nb"\nL2,4,5,6,plain\nL3,7,8,9,"say ""hi"",\nok"\n', ids: ["L1", "L2", "L3"] },
  { name: "quoted line breaks (CRLF)", id: "line", text: 'line,x,y,grade,note\r\nL1,1,2,3,"a\r\nb"\r\nL2,4,5,6,plain\r\n', ids: ["L1", "L2"] },
];

const check = (f, ids, label) => {
  if (f.ids) assert.deepEqual(ids.map(String), f.ids, label);
  else { assert.equal(ids.length, f.count, label); assert.deepEqual(ids.slice(-2), f.tail, label); }
  assert.ok(ids.every((v) => typeof v === "string"), `${label}: ids are text`);
};

for (const f of FILES) {
  test(`${f.name}: every reader gives the same records and ids`, async () => {
    check(f, parseTableText(f.text).rows.map((r) => r[f.id]), "row reader");
    check(f, (await parseTableTextSliced(f.text)).rows.map((r) => r[f.id]), "sliced reader");
    const cols = parseTableColumns(f.text, {});
    if (cols) check(f, cols.rows.map((r) => r[f.id]), "column reader"); // null = not eligible (a short note line): the row reader runs instead
    else assert.equal(f.name, "comments and # ids", "only the file with a short note line falls back");
    for (const size of f.chunkSizes || [5, 64, 1 << 20]) check(f, (await parseTableChunks(chunksOf(f.text, size))).rows.map((r) => r[f.id]), `chunked reader, ${size} B`);
    const sn = sniffTable(f.text);
    for (const chunkBytes of [3, 7, 64, 4096]) {
      const { rows } = await streamTableRows(new Blob([f.text]), { delimiter: sn.delimiter, headers: sn.headers, skipLines: sn.headerLine + 1, chunkBytes, text: f.text4 || [] });
      check(f, rows.map((r) => r[f.id]), `streamed reader, ${chunkBytes} B`);
    }
  });
}
