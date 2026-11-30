// TASKS.csv #4282 (Kendal review) — 'Draw it again at … px/m' reopened a strip log without the custom-layer tracks it was sent with (three SWIR
// tracks gone; its Add to Layout replaced the sheet's picture with the rest). The spec now carries the tracks (layer id : field, in their order)
// and the side-by-side choice; a track whose layer or field is gone is named in the pane. Source checks (the pane is a React component).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sl = readFileSync(new URL("../src/components/StripLog.jsx", import.meta.url), "utf8");

test("#4282 the spec a log is sent with holds its custom tracks, in order, and side by side", () => {
  assert.match(sl, /stripSpec: \{ holeId, assaySymbol, extraSymbols, logScale, rangeFrom, rangeTo, pxPerMeter, customTracks: customTracks\.filter\(\(k\) => customChoices\.some\(\(c\) => c\.key === k\)\), sideBySide \}/);
});

test("#4282 reopened from Layout, the log starts with those tracks and says which could not come back", () => {
  assert.match(sl, /const \[customTracks, setCustomTracks\] = useState\(\(\) => \(Array\.isArray\(initial\?\.customTracks\) \? initial\.customTracks\.filter\(\(k\) => typeof k === "string"\) : \[\]\)\);/);
  assert.match(sl, /const \[sideBySide, setSideBySide\] = useState\(!!initial\?\.sideBySide\);/);
  assert.match(sl, /const lostTracks = useMemo\(\(\) => customTracks\.filter\(\(k\) => !customChoices\.some\(\(c\) => c\.key === k\)\)/);
  assert.match(sl, /\{lostTracks\.length > 0 && <span role="note"[^\n]*tr\("Not restored: \{names\}", \{ names: lostTracks\.join\(", "\) \}\)/);
  // the track keys are the pane's own choice keys (layer id : field), so the same layer and field reopen the same track
  assert.match(sl, /out\.push\(\{ key: `\$\{l\.id\}:\$\{f\}`, layer: l, field: f, numeric: true/);
});
