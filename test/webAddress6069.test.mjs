// TASKS.csv #6069 — what a pasted WMS / WFS address holds after its "?" is kept (a MapServer's map=, a key, a vendor's setting); only what GeoStrix sends itself is
// replaced, and what is left of a pasted request goes. The requests are real ones: the app's own guarded fetch, to a made-up map server on this computer that is
// as strict as a MapServer (no map= is no map, a setting sent twice is refused). Made-up addresses, keys and features only.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createRequire } from "node:module";
const { guardedFetch } = createRequire(import.meta.url)("../electron/netGuard.js");

const got = []; // every request the server saw: { path, all: [[name, value]] in order, one(name) }
const xml = (res, body) => { res.setHeader("content-type", "text/xml"); res.end(`<?xml version="1.0"?>${body}`); };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://h"), all = [...u.searchParams], one = (n) => all.filter(([k]) => k.toLowerCase() === n).map(([, v]) => v);
  got.push({ url: req.url, path: u.pathname, all, one });
  const refuse = (m) => xml(res, `<ServiceExceptionReport><ServiceException>${m}</ServiceException></ServiceExceptionReport>`);
  if (u.pathname === "/closed") { res.statusCode = 403; res.setHeader("content-type", "text/plain"); return res.end(`No access: http://${req.headers.host}${req.url}`); }
  if (u.pathname === "/mapserv" && one("map")[0] !== "/maps/geology.map") return refuse(`No map: ${req.url}`);
  for (const n of ["service", "request", "version", "layers", "styles", "bbox", "width", "format", "typenames", "count", "outputformat", "srs", "srsname"]) if (one(n).length > 1) return refuse(`${n} is given twice`);
  for (const n of ["sld", "exceptions", "crs", "typename", "maxfeatures", "startindex", "resulttype", "updatesequence", "sections", "acceptversions"]) if (one(n).length) return refuse(`${n} spoils the request`);
  const what = one("request")[0];
  if (what === "GetCapabilities") return xml(res, one("service")[0] === "WMS" ? "<WMT_MS_Capabilities><Layer><Name>units</Name></Layer></WMT_MS_Capabilities>" : "<WFS_Capabilities><FeatureType><Name>x:claims</Name></FeatureType></WFS_Capabilities>");
  if (what === "GetMap") { res.setHeader("content-type", "image/png"); return res.end("png"); }
  if (one("cql_filter").length && one("bbox").length) return refuse("bbox and cql_filter are mutually exclusive");
  res.setHeader("content-type", "application/json");
  return res.end(JSON.stringify({ type: "FeatureCollection", crs: { properties: { name: "EPSG:32610" } }, features: [{ type: "Feature", properties: { owner: "A" }, geometry: { type: "LineString", coordinates: [[500000, 5600000], [500100, 5600100]] } }] }));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const AT = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

// the bridge as electron/main.js answers it: the guarded fetch, here allowed to reach this computer; `guard` puts the real check back
let guard = false;
globalThis.window = { desktop: { netAbort() {}, fetchWebLayerUrl: async (url) => {
  const r = await guardedFetch(String(url), { timeoutMs: 10000, ...(guard ? {} : { blocked: () => false }) });
  if (r.message) return { ok: false, status: r.status, message: r.message };
  if (!r.ok) return { ok: false, status: r.status, message: `Request failed (HTTP ${r.status}): ${r.buffer.toString("utf8").slice(0, 300)}` };
  return { ok: true, status: r.status, contentType: r.contentType, base64: r.buffer.toString("base64") };
} } };
// as much of the browser's XML reader and canvas as these requests need
globalThis.DOMParser = class { parseFromString(s) {
  const root = /<([A-Z]\w+)/.exec(s)?.[1] || "", said = /<ServiceException>([\s\S]*?)<\/ServiceException>/.exec(s)?.[1], names = [...s.matchAll(/<Name>([^<]*)/g)].map((m) => m[1]);
  const els = names.map((n) => ({ querySelector: (t) => (/Name$/.test(t) ? { textContent: n } : null), parentElement: null }));
  return { documentElement: { tagName: root }, querySelector: (t) => (/Exception/.test(t) && said ? { textContent: said } : null), querySelectorAll: (t) => (t === "Layer" || t === "FeatureType" ? els : []) };
} };
globalThis.createImageBitmap = async () => ({});
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.document = { createElement: () => ({ getContext() { const c = this; return { drawImage() {}, putImageData() {}, getImageData: () => ({ data: new Uint8ClampedArray(c.width * c.height * 4) }) }; }, toDataURL: () => "data:image/png;base64," }) };

const L = await import("../src/lib/webLayers.js");
const AREA = [-123.01, 50.5, -122.99, 50.52];
const map = (baseUrl) => L.fetchWmsMapAsRaster({ baseUrl, layerName: "units", bboxLonLat: AREA, projectEpsg: 32610, longPx: 128 });
const claims = (baseUrl, clip = null) => L.fetchWfsFeaturesAsBoundary({ baseUrl, typeName: "x:claims", projectEpsg: 32610, clipBboxLonLat: clip });
const last = () => got.at(-1), said = (p) => p.then(() => assert.fail("it should fail"), (e) => `${e.message}\n${e.stack}`);

test("#6069 a MapServer address: map= goes with the layer list, the picture and the features", async () => {
  const a = `${AT}/mapserv?map=/maps/geology.map`;
  assert.deepEqual((await L.fetchWmsLayers(a)).map((l) => l.name), ["units"]);
  assert.deepEqual((await L.fetchWfsFeatureTypes(a)).map((l) => l.name), ["x:claims"]);
  assert.equal((await map(a)).failedTiles, 0); assert.deepEqual([last().one("request"), last().one("map")], [["GetMap"], ["/maps/geology.map"]]);
  assert.equal((await claims(a, AREA)).totalFeatures, 1); assert.deepEqual([last().one("request"), last().one("map"), last().one("bbox").length], [["GetFeature"], ["/maps/geology.map"], 1]);
});

test("#6069 a key and a vendor's settings stay, as they were typed; a repeated one stays repeated", async () => {
  await L.fetchWmsLayers(`${AT}/ows?apikey=aB%2Bc%2F9%3D&viewparams=a:1;b:2&time=2020&tag=x&tag=y&empty=&flag`);
  assert.ok(last().url.startsWith("/ows?apikey=aB%2Bc%2F9%3D&viewparams=a:1;b:2&time=2020&tag=x&tag=y&empty=&flag&SERVICE=WMS&REQUEST=GetCapabilities&"), last().url);
  assert.deepEqual([last().one("apikey"), last().one("tag")], [["aB+c/9="], ["x", "y"]]);
});

test("#6069 a whole request pasted from a browser: ours replaces it, whatever the case, and nothing is sent twice", async () => {
  const caps = `${AT}/mapserv?map=%2Fmaps%2Fgeology.map&Service=wfs&REQUEST=getcapabilities&version=1.3.0&updateSequence=7&Sections=ServiceIdentification&AcceptVersions=1.0.0`;
  await L.fetchWmsLayers(caps); assert.deepEqual([last().one("service"), last().one("version"), last().one("map")], [["WMS"], ["1.1.1"], ["/maps/geology.map"]]);
  await map(`${AT}/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&map=/maps/geology.map&layers=old&Styles=pink&CRS=EPSG:3857&BBox=0,0,1,1&width=9&HEIGHT=9&format=image/tiff&exceptions=INIMAGE&sld=http://x/y&bgcolor=0xFF0000&%62box=2,2,3,3`);
  assert.deepEqual(["layers", "styles", "srs", "crs", "format", "exceptions", "bgcolor"].map((n) => last().one(n).join()), ["units", "", "EPSG:4326", "", "image/png", "", ""]);
  assert.equal(last().one("bbox").length, 1); assert.ok(last().one("bbox")[0].startsWith("-123.")); assert.notEqual(last().one("width")[0], "9");
  assert.equal((await claims(`${AT}/mapserv?map=/maps/geology.map&service=WFS&typeName=old&maxFeatures=1&startIndex=50&resultType=hits&srsName=EPSG:4326&outputFormat=GML3&count=1`)).totalFeatures, 1);
  assert.deepEqual([last().one("typenames"), last().one("count"), last().one("outputformat")], [["x:claims"], ["2000"], ["application/json"]]);
});

test("#6069 a bare ?, an & at the end, a # part, and an address copied out of XML", async () => {
  const plain = "SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.1.1";
  for (const [typed, sent] of [["/wms?", `/wms?${plain}`], ["/wms?&", `/wms?${plain}`], ["/wms#top", `/wms?${plain}`], ["/wms?a=1&", `/wms?a=1&${plain}`], ["/wms?a=1&&b=2#top?c=3", `/wms?a=1&b=2&${plain}`],
    ["/wms?a=1&amp;b=2&amp;", `/wms?a=1&b=2&${plain}`], ["/wms?a=x?y", `/wms?a=x?y&${plain}`], ["/wms?bad=%E0%A4%A", `/wms?bad=%E0%A4%A&${plain}`]]) { await L.fetchWmsLayers(AT + typed); assert.equal(last().url, sent, typed); }
});

test("#6069 an address with nothing after it sends what it sent before", async () => {
  await L.fetchWmsLayers(`${AT}/geo/ows`); assert.equal(last().url, "/geo/ows?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.1.1");
  await L.fetchWfsFeatureTypes(`${AT}/geo/ows`); assert.equal(last().url, "/geo/ows?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0");
  await claims(`${AT}/geo/ows`); assert.equal(last().url, "/geo/ows?SERVICE=WFS&REQUEST=GetFeature&VERSION=2.0.0&TYPENAMES=x%3Aclaims&OUTPUTFORMAT=application%2Fjson&COUNT=2000&SRSNAME=urn%3Aogc%3Adef%3Acrs%3AEPSG%3A%3A32610");
  await map(`${AT}/geo/ows`); assert.match(last().url, /^\/geo\/ows\?SERVICE=WMS&REQUEST=GetMap&VERSION=1\.1\.1&LAYERS=units&STYLES=&SRS=EPSG%3A4326&BBOX=[^&]+&WIDTH=\d+&HEIGHT=\d+&FORMAT=image%2Fpng&TRANSPARENT=TRUE$/);
});

test("#6069 a filter in the address and the project area cannot both be asked of a server: the filter is, and the area is cut here", async () => {
  const n = got.length; assert.equal((await claims(`${AT}/ows?CQL_FILTER=owner='A'`, AREA).catch((e) => e.message)), "Every feature fell outside the current project area after clipping — try without clipping, or check this is really the right layer.");
  assert.equal(got.length - n, 1, "asked once"); assert.deepEqual([last().one("cql_filter"), last().one("bbox")], [["owner='A'"], []]);
});

test("#6069 no key, password or address part is in what a failure says", async () => {
  for (const p of [() => L.fetchWmsLayers(`${AT}/mapserv?map=/maps/no.map&apikey=SECRET-1`), () => map(`${AT}/closed?token=SECRET-1`), () => claims(`${AT}/mapserv?access_token=SECRET%2D1`), () => L.fetchWfsFeatureTypes(`${AT}/closed?key=SECRET-1`)]) {
    const m = await said(p()); assert.doesNotMatch(m, /SECRET/); assert.match(m, /No map: |No access: /, "the server's own words stay");
  }
  assert.doesNotMatch(await said(L.fetchWmsLayers(`http://ann:SECRET-1@127.0.0.1:1/wms?map=a`)), /SECRET|ann:/);
  assert.match(await said(L.fetchWmsLayers(`${AT}/mapserv?map=/maps/no.map`)), /no\.map/, "which map it could not find is worth reading");
});

test("#6069 the address check reads the whole address: this computer and private ones stay refused", async () => {
  guard = true;
  try {
    const n = got.length;
    for (const a of [`${AT}/mapserv?map=/maps/geology.map`, "http://10.0.0.8/wms?map=a", "http://localhost/wms?x=https://example.org/", "http://example.org@127.0.0.1/wms?map=a", "http://169.254.169.254/latest?x=1#example.org"]) assert.match(await said(L.fetchWmsLayers(a)), /local\/private address/, a);
    assert.match(await said(L.fetchWmsLayers("file:///c:/x?map=a")), /Unsupported URL scheme/); assert.equal(got.length, n, "nothing was asked");
  } finally { guard = false; }
});
