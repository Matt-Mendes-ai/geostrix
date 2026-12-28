// TASKS.csv #1593 — the 3D View's palette link opens that block model's legend editor in the Block models panel (3D Modelling since #5944).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

test("the request names the model; its card opens its legend (now, or when it mounts after the pane switch)", () => {
  const g = geophysicsSource();
  assert.match(g, /asked\[kind\] = \{ value, at: Date\.now\(\) \};\n\s*if \(typeof window !== "undefined"\) window\.dispatchEvent\(new CustomEvent\(EVENT\)\);/);
  assert.match(g, /useEffect\(\(\) => linked \? onAsked\(\(\) => \{\n\s*if \(takeAsked\("legend"/);
  assert.match(fs.readFileSync("src/modules/ViewerModule.jsx", "utf8"), /requestModuleAction\("open-pane", \{ pane: "blocks", ask: \["legend", v\.id\] \}\)/);
});
