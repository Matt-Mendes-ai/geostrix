// TASKS.csv #5439 — Large survey import: a 4 MB part was parsed in one go (0.6-0.8 s with quoted text). The three readers pause by elapsed time inside a
// part, the rows are the same, and a cancelled read stops at the next pause (the picker's Cancel left it running and the survey was imported). Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streamTableRows, streamXyzRows, takeLines } from "../src/lib/streamTable.js";
import { streamGdfRows } from "../src/lib/asegGdf.js";

const H = ["line", "x", "y", "mag", "note"];
const row = (i) => `L${i % 9},${5e5 + i},${6e6 - i},${(5e4 + i / 7).toFixed(3)},${i % 5 === 0 ? `"say ""${i}"", see\nnext é ${i}"` : i % 7 === 0 ? '"a,b"' : "Fjöll"}`;
const text = [H.join(","), ...Array.from({ length: 3000 }, (_, i) => row(i) + (i % 11 === 0 ? "\n" : "") + (i % 13 === 0 ? "\r" : ""))].join("\n");
const never = () => null, always = () => Promise.resolve();

test("#5439 the same rows whatever the part size and the pauses: quotes and characters cut by a part, breaks in quotes, blank lines, sampling", async () => {
  const b = new Blob([text]);
  for (const every of [1, 4]) {
    const whole = await streamTableRows(b, { delimiter: ",", headers: H, every, chunkBytes: b.size, pause: never });
    assert.equal(whole.seen, 3000); assert.equal(whole.rows[0].note, 'say "0", see\nnext é 0');
    for (const chunkBytes of [97, 4096, 4 << 20]) for (const pause of [undefined, always]) assert.deepEqual(await streamTableRows(b, { delimiter: ",", headers: H, every, chunkBytes, ...(pause ? { pause } : {}) }), whole, `${every} ${chunkBytes}`);
  }
  const x = new Blob([Array.from({ length: 900 }, (_, i) => (i % 100 ? ` ${i} ${i * 2} 5.5` : `Line ${i}`)).join("\n")]), o = { columns: ["x", "y", "v"] };
  assert.deepEqual(await streamXyzRows(x, { ...o, chunkBytes: 50, pause: always }), await streamXyzRows(x, { ...o, pause: never }));
});

test("#5439 the pause is asked for inside a part, not only between parts", async () => {
  let asked = 0; await streamTableRows(new Blob([text]), { delimiter: ",", headers: H, pause: () => { asked++; return null; } });
  assert.ok(asked > 90, `one 4 MB part, asked ${asked} times`);
  assert.equal(await takeLines("a\nb\nrest", () => {}, never), "rest");
});

test("#5439 a cancelled read stops at the next pause, in each reader", async () => {
  const lines = "1 2 3\n".repeat(5000);
  for (const read of [(o) => streamTableRows(new Blob([text]), { delimiter: ",", headers: H, ...o }), (o) => streamXyzRows(new Blob([lines]), { columns: ["x", "y", "v"], ...o }), (o) => streamGdfRows(new Blob([lines]), { layout: { records: [], fields: [] }, ...o })]) {
    const c = new AbortController(); let n = 0;
    await assert.rejects(read({ signal: c.signal, pause: () => { if (++n === 3) c.abort(); return Promise.resolve(); } }), { name: "AbortError" }); assert.equal(n, 3);
  }
});

test("#5439 wiring: the picker's going stops the read, and a stopped read imports nothing and reports nothing", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(g, /if \(s && s\.file !== xyzPending\?\.stream\?\.file\) s\.stop\.abort\(\); \}, \[xyzPending\]\);/);
  const f = g.slice(g.indexOf("const confirmStreamed = async"), g.indexOf("const cleaningDefaults"));
  assert.equal(f.split("onProgress, signal").length, 4, "all three readers"); assert.equal(f.split("if (signal.aborted) return;").length, 3);
  assert.ok(f.indexOf("if (signal.aborted) return;") < f.indexOf("confirmImportXYZ(rows"));
});
