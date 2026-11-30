// TASKS.csv #4192 — Catchments ranked 199 rock chips as stream sediments ('Productivity', 'Follow-up reach' for outcrop samples): with no stream sample in the project the sample-type list fell
// back to EVERY medium. A catchment means something only for a sample taken from a stream, so only the stream media are offered and with none, step 1 says so and Next stays off. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { streamMediaOf, STREAM_MEDIA } from "../src/lib/catchments.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const s = (medium) => ({ sample_id: medium, medium, x: 0, y: 0, values: {} });

test("only stream media: a project of rock chips and soils offers none; a mixed project offers its stream media", () => {
  assert.deepEqual(streamMediaOf([s("rock chip"), s("rock chip"), s("soil")]), [], "the old fallback offered 'rock chip' here");
  assert.deepEqual(streamMediaOf([s("rock chip"), s("stream sediment"), s("soil")]), ["stream sediment"]);
  assert.deepEqual(streamMediaOf([s("moss mat"), s("stream sediment"), s("BLEG"), s("talus fines")]), ["stream sediment", "moss mat", "BLEG"], "in the tool's own order");
  assert.deepEqual(streamMediaOf([]), []); assert.deepEqual(streamMediaOf(null), []);
  for (const m of STREAM_MEDIA) assert.deepEqual(streamMediaOf([s(m)]), [m]);
});

test("wired: the panel uses it with no fallback, says so on the Sites step and keeps Next off; the sentence is in every language", () => {
  const p = read("../src/components/CatchmentsPanel.jsx");
  assert.match(p, /const media = useMemo\(\(\) => streamMediaOf\(surfaceSamples\), \[surfaceSamples\]\);/);
  assert.doesNotMatch(p, /\[\.\.\.have\]/, "no fall back to every medium");
  assert.match(p, /\{!media\.length && <div role="status" style=\{note\}>\{tr\("No stream samples\."\)\}<\/div>\}/);
  assert.match(p, /primary: \{ label: tr\("Next: anomaly"\), disabled: !route \|\| !media\.length \}/);
  assert.match(p, /route && opts\.symbol && media\.length \? analyseCatchments\(/, "nothing is ranked without a stream sample");
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`../src/locales/${l}.json`)); assert.ok(d["No stream samples."], l); }
});
