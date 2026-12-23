// TASKS.csv #5536 — a defined section's name starts with its azimuth; A / B stand at the line's own ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("the azimuth comes first", () => assert.match(read("../src/modules/ViewerModule.jsx"), /`Section \$\{\+g\.azimuth\.toFixed\(1\)\}° at /));
test("a grown frame's corner has no letter", () => {
  const s = read("../src/components/SectionWindow.jsx");
  assert.match(s, /zoomed \|\| offB \? "" : "  B"/);
  assert.match(s, /data-line-end=\{t\}/);
});
