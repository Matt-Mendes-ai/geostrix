// TASKS.csv #6072 — a refused WMS picture says the server's own reason: plain text, shortened when long, with no key or login in it. Made-up server.
import test from "node:test";
import assert from "node:assert/strict";
import { webServer } from "./helpers/webServer.mjs";

const S = {};
const AT = await webServer((ask, send) => send(...S.answer(ask)));
const L = await import("../src/lib/webLayers.js");
const says = async (answer, address = `${AT}/wms`) => { S.answer = typeof answer === "function" ? answer : () => answer; return L.fetchWmsMapAsRaster({ baseUrl: address, layerName: "units", bboxLonLat: [-123.05, 50.5, -122.95, 50.6], projectEpsg: 32610, longPx: 64 }).then(() => assert.fail("it should fail"), (e) => e.message); };
const report = (words) => `<?xml version="1.0"?><ServiceExceptionReport version="1.1.1"><ServiceException code="LayerNotDefined">${words}</ServiceException></ServiceExceptionReport>`;
const GENERAL = "Server rejected the map request — check the layer name and area.";

test("#6072 the server's reason is the message, however it comes", async () => {
  const want = "Server rejected the request: Layer units is not queryable at this scale";
  for (const type of ["text/xml", "application/vnd.ogc.se_xml", "text/xml;charset=UTF-8"]) assert.equal(await says([report("\n  Layer units is not\n  queryable at this scale \n"), type]), want);
  assert.equal(await says([report("<![CDATA[Layer units is not queryable at this scale]]>"), "text/xml"]), want);
  assert.equal(await says(["Layer units is not queryable at this scale", "text/plain"]), want);
  assert.equal(await says([report("Layer units is not queryable at this scale"), "text/xml", 400]), want);
});

test("#6072 plain text only: no tags, no scripts, no page styles", async () => {
  assert.equal(await says([report("<![CDATA[<b>No such layer</b><br/>units<script>alert(1)</script>]]>"), "text/xml"]), "Server rejected the request: No such layer units");
  assert.equal(await says([report("Scale 5 &lt; 10 is too small"), "text/xml"]), "Server rejected the request: Scale 5 < 10 is too small");
  assert.equal(await says(["<!DOCTYPE html><html><head><style>p { color: red }</style></head><body><!-- v2 --><h1>Map error</h1><p>Too many pixels</p></body></html>", "text/html"]), "Server rejected the request: Map error Too many pixels");
});

test("#6072 long words are shortened at a word", async () => {
  const m = await says([report("msDrawMap(): Image handling error. ".repeat(60)), "text/xml"]);
  assert.ok(m.length <= 301 && m.length > 250, String(m.length)); assert.match(m, /^Server rejected the request: msDrawMap\(\): .*\S…$/); assert.match(m, /(Image|handling|error\.|msDrawMap\(\):)…$/);
});

test("#6072 no key, login or address in the reason, also where it is cut", async () => {
  const KEY = "k7f3a9d2c4b8", ask = (n) => says(({ url, host }) => [report(`${"x ".repeat(n)}Key ${KEY} may not ask http://mina:rock55@${host}${url.replace(/&/g, "&amp;")}`), "text/xml"], `${AT}/wms?map=/a.map&key=${KEY}`);
  assert.match(await ask(0), /^Server rejected the request: Key … may not ask http:\/\/127\.0\.0\.1:\d+\/…$/);
  for (let n = 110; n < 140; n++) { const m = await ask(n); assert.doesNotMatch(m, /k7f|mina|rock55/, m); }
});

test("#6072 a server that gives no reason: the general sentence stays", async () => {
  assert.equal(await says([report("  "), "text/xml"]), GENERAL);
  assert.equal(await says(["", "text/plain"]), GENERAL);
  assert.equal(await says(["<Something/>", "text/xml"]), GENERAL);
});
