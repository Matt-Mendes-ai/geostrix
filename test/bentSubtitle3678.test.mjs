// The figure of a bent section says it is unrolled, and states its exaggeration and buffer as a straight one does (#3678).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEYS = ["Unrolled along a bent line"];

test("the bent figure's subtitle, in every language", () => {
  const src = read("src/components/SectionWindow.jsx");
  for (const k of KEYS) assert.ok(src.includes(JSON.stringify(k)), k);
  for (const lang of ["ar", "es", "fr", "pt"]) {
    const dict = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of [...KEYS, "Turn over 90°.", "Legs too short."]) assert.ok(dict[k] && dict[k] !== k, `${lang}: ${k}`);
  }
});

test("the window's 'View only.' note is not printed: it came out as a first page of its own in the PDF", () => {
  const src = read("src/components/SectionWindow.jsx");
  assert.match(src, /@media print \{ \[data-bent-note\] \{ display: none !important; \} \}/);
  assert.match(src, /<div data-bent-note="" role="note"/);
});
