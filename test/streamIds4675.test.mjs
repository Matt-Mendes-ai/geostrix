// TASKS.csv #4675 — the streamed table reader (a survey file too big to read whole) dropped every data line starting with "#" or "/" and
// turned number-like ids into numbers: hole ids 001, #2, 003 came back as 1 and 3, and line names 0001 and 1 became one line. Comment
// lines are skipped only before the header (and, as the ordinary reader does, a short note line later on); id, line, fiducial and label
// columns stay text. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { streamTableRows, sniffTable } from "../src/lib/streamTable.js";
import { parseTableText } from "../src/lib/tabular.js";

const read = async (text, opts = {}) => {
  const sn = sniffTable(text);
  return streamTableRows(new Blob([text]), { delimiter: sn.delimiter, headers: sn.headers, skipLines: sn.headerLine + 1, ...opts });
};

test("hole ids 001, #2 and 003 come back as three text ids, whatever the chunk size", async () => {
  const text = "hole_id,x,y,grade\n001,1,2,0.5\n#2,3,4,0.6\n003,5,6,0.7\n";
  for (const chunkBytes of [7, 13, 64, 4 << 20]) {
    const { rows, seen } = await read(text, { chunkBytes });
    assert.deepEqual(rows.map((r) => r.hole_id), ["001", "#2", "003"], `chunk ${chunkBytes}`);
    assert.equal(seen, 3);
    assert.equal(rows[0].x, 1, "a measurement is still a number");
  }
  const ordinary = parseTableText(text).rows.map((r) => r.hole_id);
  assert.deepEqual(ordinary, ["001", "#2", "003"], "the same as the ordinary reader");
});

test("line names 0001 and 1 stay two lines when the line column is read as text", async () => {
  const text = "line,fid,x,y,mag\n0001,0010,1,2,50000\n1,10,3,4,50001\n";
  const { rows } = await read(text, { text: ["line", "fid"] });
  assert.deepEqual(rows.map((r) => r.line), ["0001", "1"]);
  assert.deepEqual(rows.map((r) => r.fid), ["0010", "10"]);
  assert.equal(rows[1].mag, 50001);
});

test("comment lines before the header are skipped; a short note line after it is not a reading", async () => {
  const text = "/ Survey export\n# made up\nline,x,y,mag\nL1,1,2,3\n/ a note\n# end of line L1\nL2,4,5,6\n";
  const { rows, seen } = await read(text, { text: ["line"] });
  assert.deepEqual(rows.map((r) => r.line), ["L1", "L2"]);
  assert.equal(seen, 2);
  const hashOnly = "# made up\nline,x,y,mag\nL1,1,2,3\n# end of line L1\nL2,4,5,6\n";
  assert.deepEqual(parseTableText(hashOnly).rows.map((r) => r.line), ["L1", "L2"], "the ordinary reader's rule for #");
  assert.deepEqual((await read(hashOnly)).rows.map((r) => r.line), ["L1", "L2"]);
});

test("a full-width data line starting with / or # is a reading", async () => {
  const text = "hole_id,x,y\n/7,1,2\n#8,3,4\n9,5,6\n";
  const { rows } = await read(text, { chunkBytes: 5 });
  assert.deepEqual(rows.map((r) => r.hole_id), ["/7", "#8", "9"]);
});
