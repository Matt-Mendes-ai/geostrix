// TASKS.csv #5455 — a notice's "more" from readFailure / describeError is a React element: joined or interpolated as text it reads
// "[object Object]". joinMore puts it beside other lines, and no source file may turn such a "more" into a string.
import test from "node:test";
import assert from "node:assert/strict";
import { createElement, isValidElement } from "react";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { joinMore } from "../src/lib/importErrors.js";

const said = (n) => (typeof n === "string" ? [n] : Array.isArray(n) ? n.flatMap(said) : n && typeof n === "object" ? Object.values(isValidElement(n) ? n.props : n).flatMap(said) : []);

test("lines stay a string; an element stays an element beside them", () => {
  assert.equal(joinMore(["a", "", undefined, "b"]), "a\nb");
  assert.equal(joinMore([]), "");
  const el = createElement("i", null, "reason");
  assert.equal(joinMore([undefined, el]), el);
  const both = joinMore([el, "f.geojson\n1 ring left out"]);
  assert.ok(isValidElement(both));
  const words = said(both).join("|");
  assert.ok(words.includes("reason") && words.includes("1 ring left out"), words);
});

const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
// the lines where the "more" of a readFailure / describeError result is made into text
export function moreAsText(src) {
  const names = [...src.matchAll(/(?:const|let) (\w+) = [^;\n]*?\b(?:readFailure|describeError)\(/g)].map((m) => m[1]);
  const bad = [];
  for (const line of src.split("\n")) for (const n of names) {
    const use = `\\b${n}\\??\\.more\\b`;
    if (new RegExp(`\\[[^\\]]*${use}[^\\]]*\\](\\.filter\\([^)]*\\))?\\.join\\(|\\$\\{[^}]*${use}|String\\([^)]*${use}|${use}\\s*\\+[^=]|\\+\\s*${use}`).test(line)) bad.push(line.trim().slice(0, 120));
  }
  return bad;
}

test("the scan catches each way of making text of it", () => {
  for (const s of ['const n = readFailure(a);\nx = [n.text, n.more].filter(Boolean).join("\\n");', 'const n = describeError(a);\nx = `${n.more}`;', 'const r = e ? readFailure(a) : null;\nx = [r?.more, ...b].join(" ");', 'const n = readFailure(a);\nx = "a " + n.more;'])
    assert.equal(moreAsText(s).length, 1, s);
  assert.equal(moreAsText('const n = readFailure(a);\nset({ text: [msg, n.text].join(" "), more: n.more });').length, 0);
});

test("no source file makes text of a notice's details", () => {
  const src = new URL("../src", import.meta.url);
  const root = path.resolve(decodeURIComponent(src.pathname).replace(/^\/(\w:)/, "$1"));
  const bad = files(root).flatMap((f) => moreAsText(readFileSync(f, "utf8")).map((l) => `${path.relative(root, f)}: ${l}`));
  assert.deepEqual(bad, []);
});
