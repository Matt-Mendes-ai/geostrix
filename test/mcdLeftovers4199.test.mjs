// TASKS.csv #4199 (the remainder of #4193, the Kendal review) — the multi-element default takes more than twelve elements when more pass, the whole left-out list is on demand, and an element ticked by hand
// that sits mostly on the detection floor is cautioned on the result. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { defaultMcdElements, DEFAULT_MCD_MAX } from "../src/lib/mcd.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const syms = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, "0")}`);
const rows = Array.from({ length: 300 }, () => ({ values: Object.fromEntries(syms.map((s, i) => [s, Math.exp(rnd() * (1 + i / 6)) * 10])) }));
const els = syms.map((symbol) => ({ symbol, unit: "ppm" }));

test("up to twenty elements when more pass (it was twelve, cut by position), and still fewer than n / 5", () => {
  assert.equal(DEFAULT_MCD_MAX, 20);
  const d = defaultMcdElements(rows, els);
  assert.equal(d.length, 20, "24 clean elements: twenty, the widest spread first");
  assert.ok(d.includes("E24") && d.includes("E23") && !d.includes("E01"), d.join(","));
  assert.equal(defaultMcdElements(rows.slice(0, 60), els).length, 12, "n / 5 binds on 60 samples");
  assert.equal(defaultMcdElements(rows, els, { max: 8 }).length, 8, "a caller's own max still counts");
});

test("the panel: the whole left-out list on demand, and the floor caution on the result for a floored element ticked by hand", () => {
  const p = read("../src/components/McdAnomalyPanel.jsx");
  assert.match(p, /const \[allLeft, setAllLeft\] = useState\(false\);/);
  assert.match(p, /\(allLeft \? leftOut : leftOut\.slice\(0, 8\)\)\.map\(/);
  assert.match(p, /onClick=\{\(\) => setAllLeft\(\(v\) => !v\)\}>\{allLeft \? "−" : `\+\$\{leftOut\.length - 8\}`\}<\/button>/, "the control has no words: +N, then −");
  assert.match(p, /const floorPicked = useMemo\(\(\) => chosen\.filter\(\(s\) => \(floors\.get\(s\)\?\.share \|\| 0\) > 0\.25\)/);
  assert.match(p, /\{shown\.floor\.length > 0 && <div role="status"[^>]*>\{tr\("On the floor: \{list\}\. Near-constant log ratios\.", \{ list: shown\.floor\.join\(", "\) \}\)\}<\/div>\}/);
  assert.ok(p.indexOf("shown.floor.length > 0") > p.indexOf("data-mcd-result") && p.includes("floor: floorPicked }"), "on the result, where the score is read");
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    for (const k of ["On the floor: {list}. Near-constant log ratios."]) assert.ok(d[k], `${l}: ${k}`);
  }
});
