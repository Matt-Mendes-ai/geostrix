// The figure of a bent section says it is unrolled, and states its exaggeration and buffer as a straight one does (#3678).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEYS = ["Unrolled along a bent line · {v2}{v3} · elevation in m", "Unrolled along a bent line · {v2}{v3} · RL in m"];

test("the bent figure's subtitle, in every language", () => {
  const src = read("src/components/SectionWindow.jsx");
  for (const k of KEYS) assert.ok(src.includes(JSON.stringify(k)), k);
  for (const lang of ["ar", "es", "fr", "pt"]) {
    const dict = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of [...KEYS, "Turn over 90°.", "Legs too short."]) assert.ok(dict[k] && dict[k] !== k, `${lang}: ${k}`);
    for (const k of KEYS) assert.ok(dict[k].includes("{v2}{v3}"), `${lang}: ${k}`);
  }
});
