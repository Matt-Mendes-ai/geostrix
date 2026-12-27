// TASKS.csv #1472 (Spectral index dialog) and #1473 (coordinate tools) — text slips from the #1352 Maps review
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#1472: Custom starts from a valid formula; the download note only where something is downloaded; steps in order", () => {
  const s = read("../src/components/SpectralIndexModal.jsx");
  assert.match(s, /if \(v === CUSTOM\) setCustom\(fetchMode \? \(preset\?\.expr \|\| /);
  assert.ok(s.includes('v: fetchMode ? tr(" Downloads one more band.") : ""'));
  assert.doesNotMatch(read("../src/components/HyperspectralTab.jsx"), /tr\("\d\. /); // #5779: no step numbers, so none can skip
});

test("#1473: a count of one has no wrong plural; the message cleared when the pane changes", () => {
  const c = read("../src/modules/CartographyModule.jsx");
  assert.ok(c.includes('`${tr(k)} ${n.toLocaleString()}`'), "the name, then its count: no singular to build (#5891)");
  assert.match(c, /useEffect\(\(\) => \{ setMsg\(null\); \}, \[pane\]\);/);
});
