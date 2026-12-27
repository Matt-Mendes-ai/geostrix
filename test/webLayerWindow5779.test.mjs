// TASKS.csv #5779 — Add web layer on one screen: what an import said stays in view beside the address, so it goes as soon as the address, the type or the service changes
// (its three steps kept them apart). Mounted, with a stand-in server and made-up features; and the sentences that left the view of this window and of Grade-tonnage are tooltips.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";
import { pageById } from "../src/help/content.js";

// a WFS with one layer of two claims; the browser's XML reader as far as the layer list needs it
globalThis.DOMParser = class { parseFromString() { const el = { querySelector: (t) => ({ Name: { textContent: "x:claims" }, Title: { textContent: "Claims" } })[t] || null }; return { querySelector: () => null, querySelectorAll: (t) => (t === "FeatureType" ? [el] : []) }; } };
const ring = (x) => [[[x, 50], [x + 0.1, 50], [x + 0.1, 50.1], [x, 50]]];
const asked = [];
globalThis.__webFetch = async (u) => { asked.push(u); const json = /GetFeature/.test(u); return { contentType: json ? "application/json" : "text/plain", arrayBuffer: new TextEncoder().encode(json ? JSON.stringify({ type: "FeatureCollection", features: [0, 1].map((i) => ({ type: "Feature", properties: { owner: `O${i}` }, geometry: { type: "Polygon", coordinates: ring(-120 + i) } })) }) : "<x/>") }; };

const { default: AddWebLayerModal } = await loadWindow("AddWebLayerModal.jsx");
test.afterEach(closeWindows);
const SAID = /Imported 2 feature\(s\) as a Map layer/;
async function imported() {
  const layers = [], w = await openWindow(React.createElement(AddWebLayerModal, { onClose() {}, addRaster() {}, addBoundary() {}, addMapLayer: (l) => layers.push(l), projectEpsg: 32610, defaultBboxLonLat: null }), { project: { name: "Made up" } });
  await w.click("WFS"); await w.set("URL", "https://example.test/wfs", "input"); await w.click("Fetch layers"); await wait(40);
  const row = w.host((n) => n.props.role === "option")[0]; await w.act(() => row.props.onClick());
  await w.click("Import this layer"); await wait(40);
  assert.equal(layers.length, 1); assert.match(w.text(), SAID, "what the import did is said");
  return w;
}

for (const [what, change] of [
  ["the address", (w) => w.set("URL", "https://other.test/wfs", "input")],
  ["the type", (w) => w.click("WMS")],
  ["the service", (w) => w.set("Common services", "bc-tenure")],
  ["the service, back to none", (w) => w.set("Common services", "")],
]) test(`#5779 the line of the last import goes when ${what} changes, and asks nothing of a server`, async () => {
  const w = await imported(), n = asked.length; await change(w);
  assert.doesNotMatch(w.text(), SAID); assert.equal(asked.length, n);
});

test("#5779 it stays while only what the layer comes in as is changed", async () => {
  const w = await imported(); await w.set("Import as", "lines"); assert.match(w.text(), SAID);
});

test("#5779 the sentences that left the view are tooltips of their fields, in every language, and Help quotes what the window shows", async () => {
  const w = await openWindow(React.createElement(AddWebLayerModal, { onClose() {} }), {});
  assert.equal(w.host((n) => n.type === "label" && /^Common services/.test(w.words(n)))[0].props.title, "Choosing a service only fills the URL.");
  assert.match(w.text(), /Nothing goes online until you press Fetch layers\./);
  assert.deepEqual(localeMissing(["Choosing a service only fills the URL.", "Enter a density to get tonnes: no default is assumed.", "required for tonnes"]), []);
  const said = pageById("grade-tonnage").warnings.find((x) => /no default is assumed/.test(x.means || ""));
  assert.equal(said.says, "required for tonnes"); assert.ok(readSrc("src/components/GradeTonnageModal.jsx").includes(`tr("${said.means}")`));
});
