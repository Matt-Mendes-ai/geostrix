// TASKS.csv #1529 (review #1497, Lawyers) — custom-layer intervals use the shared interval prototype, so they batch
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #2176 — the drillhole build moved out of ViewerModule

const src = viewerSource().replace(/\r\n/g, "\n"); // a CRLF checkout (CI) reads the same
const block = src.slice(src.indexOf("customLayers.forEach((layer) => {\n      const log"), src.indexOf("layer.group.add(mesh);"));

test("a custom interval is the shared cylinder scaled between its ends, not a TubeGeometry per row", () => {
  assert.ok(block.length > 100);
  assert.ok(!block.includes("new THREE.TubeGeometry"), "no per-row tube");
  assert.ok(block.includes("intervalProto(stI.shape, (lt ? lt.length : layer.rows?.length) || 0) || PROTO_CYLINDER,") && block.includes("new PickStandIn(iproto,")); // #3620: the proto by the layer's size // a pick stand-in since #1500 (its batch draws it)
  assert.ok(block.includes("const R = (log ? LOG_RADIUS : 1.6) * stI.size; mesh.scale.set(R, len, R);")); // #5775: a mineral log is wider than the lithology
  assert.ok(block.includes("mesh.quaternion.setFromUnitVectors(PIN_AXIS, dipPinDir.set(dx / len, dy / len, dz / len));"));
});

test("custom groups are in layerGroupsRef, which the rebuild batches", () => {
  assert.ok(src.includes("syncViewLayers(storeCustomLayers, { groups: layerGroupsRef.current,")); // #5718: the view's sync makes them, in that map
  assert.ok(readFileSync(new URL("../src/modules/viewer/customLayerSync.js", import.meta.url), "utf8").includes("groups[l.id] = g; root.add(g);"));
  assert.ok(src.includes("Object.values(layerGroupsRef.current).forEach((g) => { if (g) buildLayerBatches(g); });"));
});
