// TASKS.csv #6071 — a WFS server that refuses the project's coordinate system or area is asked again, plainly (#417 meant to, and never did); a wrong layer or a dead
// server is not. The plain answer comes in the server's own coordinate system: it is read so that it lands where it is, or the import says why not. Made-up server and features.
import test from "node:test";
import assert from "node:assert/strict";
import { webServer, got } from "./helpers/webServer.mjs";

const ows = (words, where = "", code = "InvalidParameterValue") => `<?xml version="1.0"?><ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/1.1"><ows:Exception exceptionCode="${code}"${where ? ` locator="${where}"` : ""}><ows:ExceptionText>${words}</ows:ExceptionText></ows:Exception></ows:ExceptionReport>`;
const S = {}; // what the server does: refuse(ask) -> [body, type, status] for a request with a CRS or an area; plain(ask) -> the same for one without
const AT = await webServer((ask, send) => send(...(ask.one("srsname").length || ask.one("bbox").length ? S.refuse(ask) : S.plain(ask))));
const L = await import("../src/lib/webLayers.js"), { reprojectXY, getProj4Def } = await import("../src/lib/reproject.js");

// one claim of 100 m near 500000, 5600000 in EPSG:32610 (123 W, 50.55 N), as a server gives it in `epsg`, its axes turned or not, its CRS named or not
for (const c of [3005, 32611, 26710, 3857]) assert.ok(await getProj4Def(c), `EPSG:${c}`);
const HERE = [[500000, 5600000], [500100, 5600000], [500100, 5600100], [500000, 5600000]];
const answer = (epsg, { turned = false, crs } = {}) => [{ type: "FeatureCollection", ...(crs === null ? {} : { crs: crs || { type: "name", properties: { name: `urn:ogc:def:crs:EPSG::${epsg}` } } }), features: [{ type: "Feature", properties: { owner: "A" }, geometry: { type: "Polygon", coordinates: [HERE.map(([x, y]) => { const p = reprojectXY(x, y, 32610, epsg); return turned ? [p.y, p.x] : [p.x, p.y]; })] } }] }, "application/json"];
const AREA = [-123.05, 50.5, -122.95, 50.6], no = (...a) => () => [ows(...a)];
const claims = (o = {}) => { S.n = got.length; return L.fetchWfsFeaturesAsBoundary({ baseUrl: `${AT}/wfs?map=a`, typeName: "x:claims", projectEpsg: 32610, clipBboxLonLat: AREA, areaBboxLonLat: AREA, ...o }); };
const asked = () => got.length - S.n, lands = (r) => { const [p] = r.polylines[0]; assert.ok(Math.abs(p.x - 500000) < 1.5 && Math.abs(p.y - 5600000) < 1.5, `at ${p.x}, ${p.y}`); };
const fails = (p) => p.then(() => assert.fail("it should fail"), (e) => e.message);

test("#6071 a refused coordinate system or area: asked once more, plainly, and it comes in", async () => {
  S.plain = () => answer(4326);
  for (const refuse of [no("Unsupported SRS", "srsName"), no("Illegal bounding box", "bbox"), no("Could not process the request", "", "NoApplicableCode"), no("SRSNAME value should be valid for all the TYPENAMES", "srsname"),
    () => [ows("Unknown CRS", "srsName"), "text/xml", 400], () => [ows("Internal error in the transformation"), "application/xml", 500], () => ["Bad request", "text/plain", 400]]) {
    S.refuse = refuse; lands(await claims()); assert.equal(asked(), 2); const last = got.at(-1); assert.deepEqual([last.one("srsname"), last.one("bbox"), last.one("typenames"), last.one("map")], [[], [], ["x:claims"], ["a"]]);
  }
});

test("#6071 a wrong layer, no access, a server that is busy or gone: asked once, one message", async () => {
  S.plain = () => assert.fail("asked again");
  for (const [refuse, says] of [[no("Feature type x:claims unknown", "typeName"), /^Server rejected the request: Feature type x:claims unknown$/], [no("TYPENAME 'x:claims' doesn't exist in this server."), /doesn't exist in this server/],
    [() => [ows("Feature type unknown", "typeNames"), "text/xml", 400], /^Server rejected the request: Feature type unknown$/], [() => ["Sign in first", "text/plain", 401], /HTTP 401.*Sign in first/], [() => [ows("No access"), "text/xml", 403], /No access/], [() => ["", "text/plain", 503], /^Request failed \(HTTP 503\)\.$/]]) {
    S.refuse = refuse; assert.match(await fails(claims()), says); assert.equal(asked(), 1);
  }
  assert.match(await fails(L.fetchWfsFeaturesAsBoundary({ baseUrl: "http://127.0.0.1:1/wfs", typeName: "x", projectEpsg: 32610 })), /^Network error/);
});

test("#6071 refused both times: what the server says to the plain request is the message", async () => {
  S.refuse = no("Unsupported SRS", "srsName"); S.plain = no("Output format application/json is not supported", "outputFormat");
  assert.equal(await fails(claims()), "Server rejected the request: Output format application/json is not supported"); assert.equal(asked(), 2);
});

test("#6071 GML in place of GeoJSON is no refusal: asked once, and said", async () => {
  S.refuse = () => ["<wfs:FeatureCollection><gml:featureMember/></wfs:FeatureCollection>"]; S.plain = () => assert.fail("asked again");
  assert.match(await fails(claims()), /did not return valid GeoJSON/); assert.equal(asked(), 1);
});

test("#6071 the plain answer lands where it is, whatever its coordinate system and however it is named", async () => {
  S.refuse = no("Unsupported SRS", "srsName");
  const by = (name) => ({ crs: { type: "name", properties: { name } } });
  for (const plain of [answer(3005), answer(32611), answer(4326, { crs: null }), answer(4326, by("urn:ogc:def:crs:OGC:1.3:CRS84")), answer(3005, by("urn:ogc:def:crs:EPSG:6.9:3005")), answer(3005, by("http://www.opengis.net/def/crs/EPSG/0/3005")),
    answer(3005, by("http://www.opengis.net/gml/srs/epsg.xml#3005")), answer(3005, { crs: { type: "EPSG", properties: { code: "3005" } } }), answer(26710), answer(3857)]) { S.plain = () => plain; for (const clip of [AREA, null]) lands(await claims({ clipBboxLonLat: clip })); }
});

test("#6071 latitude before longitude, northing before easting: turned round when only that way fits", async () => {
  S.refuse = no("Unsupported SRS", "srsName");
  for (const plain of [answer(4326, { turned: true }), answer(4326, { turned: true, crs: null }), answer(3005, { turned: true })]) { S.plain = () => plain; for (const clip of [AREA, null]) lands(await claims({ clipBboxLonLat: clip })); }
  S.plain = () => answer(4326, { turned: true }); lands(await claims({ clipBboxLonLat: null, areaBboxLonLat: null })); // no area known: a latitude of 123 is none
  // one broken feature among good ones decides nothing
  const [some] = answer(4326), broken = { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [1e9, 1e9] } }; S.plain = () => [{ ...some, features: [...some.features, broken, ...some.features] }, "application/json"]; lands(await claims());
  // features far from the project either way stay as the server gave them
  const far = [{ features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [20, 40] } }] }, "application/json"], at = reprojectXY(20, 40, 4326, 32610);
  S.plain = () => far; assert.deepEqual((await claims({ clipBboxLonLat: null })).polylines, [[{ x: at.x, y: at.y }]]); assert.match(await fails(claims()), /outside the current project area/);
});

test("#6071 numbers that cannot be placed are refused, not drawn somewhere", async () => {
  S.refuse = no("Unsupported SRS", "srsName");
  S.plain = () => answer(3005, { crs: null }); assert.match(await fails(claims()), /without saying which coordinate system/);
  S.plain = () => answer(3005, { crs: { type: "name", properties: { name: "EPSG:4326" } } }); assert.match(await fails(claims()), /without saying which coordinate system/);
  S.plain = () => answer(3005, { crs: { type: "name", properties: { name: "EPSG:987654" } } }); assert.match(await fails(claims()), /EPSG:987654/);
});

test("#6071 a server that takes the project's coordinate system and area is asked once, as before", async () => {
  S.refuse = () => answer(32610); S.plain = () => assert.fail("asked again");
  const r = await claims(); lands(r); assert.equal(asked(), 1); assert.equal(r.clippedCount, 0); assert.match(got.at(-1).url, /SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A32610&BBOX=/);
});
