// TASKS.csv #4269-#4274, #4284-#4287 (the #4143 Complete GeoStrix review on Kendal, Targeting): synthetic values only (nothing from the BC ARIS cut).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MINE_DESIGN_ENABLED } from "../src/lib/features.js";
import { PAGES } from "../src/help/content.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");
const MINE_IDS = ["pit-shell", "pit-design", "nested-pits", "stope-outlines", "drifts-ramps", "dump-stockpile", "design-strings"];

test("#4286 with Mine Design off no Help page and no tooltip sends the user to the pit shell, the stopes or the design strings", () => {
  assert.equal(MINE_DESIGN_ENABLED, false);
  const words = /pit shell|stope outline|nested pit|design (lines|strings)/i;
  const hits = [];
  for (const p of PAGES) { if (MINE_IDS.includes(p.id)) continue; const text = JSON.stringify(p); if (words.test(text)) hits.push(`${p.id}: ${(text.match(words) || [])[0]}`); }
  assert.deepEqual(hits, [], "a Help page of a tool the build does not offer is pointed at");
  assert.doesNotMatch(read("src/modules/GeochemModule.jsx"), /tr\("An index has no unit\.[^"]*pit shell/, "Calc. element's Unit tooltip");
});

test("#4272 the Evidence overlay's result rows keep their text a readable width: the button beside it is not full width", () => {
  const s = read("src/components/EvidenceOverlayPane.jsx");
  const row = s.slice(s.indexOf("{top.map((c, k) => ("), s.indexOf("{top.map((c, k) => (") + 1400);
  assert.doesNotMatch(row, /gs-btn--block/, "gs-btn--block is width 100 % and left the text 0 px wide");
  assert.match(row, /flexWrap: "wrap"/);
  assert.match(row, /flex: "1 1 120px", minWidth: 0/);
});
