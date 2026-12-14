// TASKS.csv #4757 — no dictionary in src/locales repeats a key. JSON.parse keeps the last of two equal keys without a word, and so does
// every check that reads the dictionaries through it (i18n786): resolving a rebase conflict at the files' tails wrote one key three times
// into each of them (side 2, 2026-12-14; Main kept one at merge). This reads the text itself: each object's keys, in order, and names the
// file, the key and the lines of a repeat.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// [{ key, lines: [first, repeat] }] for every key repeated within one object (nested objects are scopes of their own)
function duplicateKeys(text) {
  const out = [], scopes = [];
  let i = 0, line = 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") { line++; i++; continue; }
    if (ch === "{") { scopes.push({ keys: new Map(), expectKey: true }); i++; continue; }
    if (ch === "}") { scopes.pop(); i++; continue; }
    if (ch === "[") { scopes.push(null); i++; continue; } // arrays have no keys
    if (ch === "]") { scopes.pop(); i++; continue; }
    if (ch === ",") { const s = scopes[scopes.length - 1]; if (s) s.expectKey = true; i++; continue; }
    if (ch === "\"") {
      let j = i + 1;
      while (j < text.length && text[j] !== "\"") j += text[j] === "\\" ? 2 : 1;
      const str = JSON.parse(text.slice(i, j + 1)), s = scopes[scopes.length - 1];
      if (s && s.expectKey) {
        if (s.keys.has(str)) out.push({ key: str, lines: [s.keys.get(str), line] }); else s.keys.set(str, line);
        s.expectKey = false;
      }
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

test("#4757 a repeated key is found, with its lines; the same key in another object, or as a value, is not", () => {
  const dup = '{\n  "a": "1",\n  "b \\"q\\" {n}": "2",\n  "c": "b \\"q\\" {n}",\n  "b \\"q\\" {n}": "3"\n}\n';
  assert.equal(JSON.parse(dup)['b "q" {n}'], "3", "JSON.parse keeps the last one, saying nothing");
  assert.deepEqual(duplicateKeys(dup), [{ key: 'b "q" {n}', lines: [3, 5] }]);
  assert.deepEqual(duplicateKeys('{ "a": { "x": 1 }, "b": { "x": 2 }, "c": ["a", "a"], "d": "a" }'), []);
  assert.deepEqual(duplicateKeys('{ "a": { "x": 1, "x": 2 } }'), [{ key: "x", lines: [1, 1] }]);
  // the case that reached a branch: the same line appended three times at a file's end
  const tail = '{\r\n  "k": "v",\r\n  "{n} pick(s)": "x",\r\n  "{n} pick(s)": "x",\r\n  "{n} pick(s)": "x"\r\n}\r\n';
  assert.deepEqual(duplicateKeys(tail).map((d) => d.lines), [[3, 4], [3, 5]]);
});

test("#4757 no dictionary in src/locales repeats a key", () => {
  const dir = new URL("../src/locales/", import.meta.url), files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.ok(files.length >= 4, files.join(", "));
  const found = files.flatMap((f) => duplicateKeys(fs.readFileSync(new URL(f, dir), "utf8")).map((d) => `${f}: "${d.key}" on lines ${d.lines.join(" and ")}`));
  assert.deepEqual(found, [], `repeated keys (JSON.parse keeps the last; keep one):\n${found.join("\n")}`);
});
