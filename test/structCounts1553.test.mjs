// TASKS.csv #1553 — the Structures picker listed types with no oriented picks (VnGy: 13 picks, 0 oriented) and no counts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

test("each type shows how many of its picks are oriented, and a type with none cannot be chosen", () => {
  const s = modellingPanesSource();
  assert.match(s, /const structCounts = useMemo\(/);
  assert.match(s, /Number\.isFinite\(Number\(r\.dip\)\) && Number\.isFinite\(Number\(r\.azimuth\)\)/);
  assert.match(s, /only = modelArea === "checked"/); // #5779 — the chosen type shows its count beside its stereonet
  // #3282 — with Model area = checked holes, the area's counts first (ak / an), the project's after
  assert.match(s, /<option key=\{u\} value=\{u\} disabled=\{!\(only \? c\.ak : c\.k\)\}>\{u === structuralTarget \? u [^\n]*? : only \? tr\("\{type\} · \{k\} of \{n\} oriented in the model area \(\{k2\} of \{n2\} in the project\)", \{ type: u, k: c\.ak, n: c\.an, k2: c\.k, n2: c\.n \}\) : tr\("\{type\} · \{k\} of \{n\} oriented", \{ type: u, k: c\.k, n: c\.n \}\)\}<\/option>/);
});
