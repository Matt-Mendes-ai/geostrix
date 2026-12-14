// TASKS.csv #4676 — the streamed table reader cut records at every line end, so a quoted note holding a line break ("a<newline>b") made
// a third, spurious reading 'b' with no coordinates, and changed which readings 1-in-n kept. Quote state now carries across lines and
// chunks. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { streamTableRows, sniffTable, splitLine } from "../src/lib/streamTable.js";
import { parseTableText } from "../src/lib/tabular.js";

const read = async (text, opts = {}) => {
  const sn = sniffTable(text);
  return streamTableRows(new Blob([text]), { delimiter: sn.delimiter, headers: sn.headers, skipLines: sn.headerLine + 1, ...opts });
};

test("a quoted line break is part of its cell, at every chunk size", async () => {
  const text = 'line,x,y,grade,note\nL1,1,2,3,"a\nb"\nL2,4,5,6,plain\n';
  for (let chunkBytes = 1; chunkBytes <= 40; chunkBytes++) {
    const { rows, seen } = await read(text, { chunkBytes });
    assert.equal(seen, 2, `chunk ${chunkBytes}`);
    assert.deepEqual(rows.map((r) => r.line), ["L1", "L2"]);
    assert.equal(rows[0].note, "a\nb");
  }
  assert.equal(parseTableText(text).rows.length, 2, "the ordinary reader agrees");
});

test("CRLF files and escaped quotes split over chunks", async () => {
  const text = 'line,x,y,note\r\nL1,1,2,"say ""hi""\r\nthere, again"\r\nL2,3,4,"x"\r\n';
  for (const chunkBytes of [1, 2, 3, 5, 8, 4096]) {
    const { rows } = await read(text, { chunkBytes });
    assert.deepEqual(rows.map((r) => r.line), ["L1", "L2"], `chunk ${chunkBytes}`);
    assert.equal(rows[0].note, 'say "hi"\r\nthere, again');
    assert.equal(rows[1].note, "x");
    assert.equal(rows[1].y, 4);
  }
});

test("1-in-2 sampling counts records, not lines", async () => {
  const text = 'line,x,y,note\nL1,1,1,"one\ntwo\nthree"\nL2,2,2,b\nL3,3,3,"c\nd"\nL4,4,4,e\n';
  const { rows, seen } = await read(text, { every: 2, chunkBytes: 6 });
  assert.equal(seen, 4);
  assert.deepEqual(rows.map((r) => r.line), ["L1", "L3"]);
});

test("a quote inside an unquoted cell is a character, not the start of a quoted cell", async () => {
  const text = 'line,x,y,core\nL1,1,2,5" core\nL2,3,4,ok\n';
  const { rows } = await read(text, { chunkBytes: 4 });
  assert.deepEqual(rows.map((r) => r.line), ["L1", "L2"]);
  assert.equal(rows[0].core, '5" core');
  assert.deepEqual(splitLine('L1,1,2,5" core', ","), ["L1", "1", "2", '5" core']);
});

test("the sample read for the column picker counts a quoted line break as one record", () => {
  const sn = sniffTable('line,x,y,note\nL1,1,2,"a\nb"\nL2,3,4,c\n');
  assert.equal(sn.sample.length, 2);
  assert.equal(sn.sample[0].note, "a\nb");
});
