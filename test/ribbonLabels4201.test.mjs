// TASKS.csv #4201 (remainder of #4187, the Kendal review: at Text size Larger the Geochem ribbon on a 1,920 px window dropped the labels of 18 of 29 tools) — at the largest text the names stay: the tools that do not fit
// go into their group's More menu first, and a group is reduced to icons only when that was not enough. Source pins; the widths are measured in the live app (see the commit).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const r = fs.readFileSync(new URL("../src/components/Ribbon.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the fit order at Larger: snug, then tight and the More menu, and only then icons", () => {
  const a = r.indexOf("const fit = () => {"), b = r.indexOf("useLayoutEffect(", a);
  const f = r.slice(a, b);
  assert.match(f, /const keepLabels = textSizeNow === "larger";/);
  assert.match(f, /if \(!keepLabels\) compactGroups\(\);/);
  assert.match(f, /if \(keepLabels && el\.scrollWidth > el\.clientWidth \+ 1\) compactGroups\(\); \/\/ the last resort at Larger/);
  // the order inside the function: snug, (compact unless Larger), tight, overflow into More, (compact at Larger as a last resort)
  const order = ['setAttribute("data-snug"', "if (!keepLabels) compactGroups();", 'setAttribute("data-tight"', "fitByOverflow({", "if (keepLabels && el.scrollWidth"].map((s) => f.indexOf(s));
  assert.ok(order.every((x) => x > 0) && order.every((x, i) => i === 0 || x > order[i - 1]), order.join(","));
  // Normal and Large are as before: compaction stays where it was
  assert.match(f, /const compactGroups = \(\) => \{\n\s+for \(let i = groups\.length - 1; i >= 0 && el\.scrollWidth > el\.clientWidth \+ 1; i--\) \{/);
});
