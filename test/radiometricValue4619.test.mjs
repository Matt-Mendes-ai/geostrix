// TASKS.csv #4619 — the Radiometrics importer refused "Pick an X, Y, and Value column before importing." with K, eTh and eU ticked and no
// Value picked, although the ticked channels are what it imports. With channels ticked, the Value (which the signal-quality floor and the
// despike read) is now the one picked, else the first ticked channel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valueColOrChannel } from "../src/lib/radiometricChannels.js";

test("#4619 no Value picked: the first ticked channel, in the list's order", () => {
  const channels = ["K_PCT", "ETH_PPM", "EU_PPM", "TC_RAW"];
  assert.equal(valueColOrChannel("", channels, ["ETH_PPM", "EU_PPM"]), "ETH_PPM");
  assert.equal(valueColOrChannel(undefined, channels, ["EU_PPM", "K_PCT"]), "K_PCT", "the list's order, not the order of ticking");
  assert.equal(valueColOrChannel(null, channels, channels), "K_PCT");
});

test("#4619 a picked Value stays; nothing ticked or no channels: still no Value, so Import still asks", () => {
  assert.equal(valueColOrChannel("EU_PPM", ["K_PCT", "EU_PPM"], ["K_PCT"]), "EU_PPM");
  assert.equal(valueColOrChannel("", ["K_PCT", "EU_PPM"], []), "");
  assert.equal(valueColOrChannel("", undefined, undefined), "");
  assert.equal(valueColOrChannel(null, null, null), null);
});

test("#4619 both import paths (read whole, and read in pieces) take the Value through it before the check", () => {
  const src = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  const whole = src.slice(src.indexOf("const confirmImportXYZ = async"), src.indexOf("const confirmImportXYZ = async") + 1400);
  assert.match(whole, /const valueCol = valueColOrChannel\(xyzPending\.valueCol, xyzPending\.channels, xyzPending\.channelPick\)/);
  assert.ok(whole.indexOf("valueColOrChannel(") < whole.indexOf("Pick X, Y and Value columns first"), "defaulted before the check");
  const pieces = src.slice(src.indexOf("const confirmStreamed = async"), src.indexOf("const confirmStreamed = async") + 900);
  assert.match(pieces, /const pValue = valueColOrChannel\(p\.valueCol, p\.channels, p\.channelPick\)/);
  assert.match(pieces, /if \(!p\.xCol \|\| !p\.yCol \|\| !pValue\)/);
});
