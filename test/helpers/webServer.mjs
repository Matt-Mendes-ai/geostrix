// TASKS.csv #6069, #6071, #6072 — a made-up WMS / WFS server on this computer and the app's own way to it: the guarded fetch and the answer electron/main.js makes of it
// (netGuard's webLayerReply), with as much of the browser's XML reader and canvas as src/lib/webLayers.js needs. Import it before webLayers.js.
import test from "node:test";
import http from "node:http";
import { createRequire } from "node:module";
const { guardedFetch, webLayerReply } = createRequire(import.meta.url)("../../electron/netGuard.js");

export const guard = { on: false }; // on: the address check as in the app, which refuses this computer
export const got = []; // every request: { url, path, all: [[name, value]] in order, one(name) }
export async function webServer(handler) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://h"), all = [...u.searchParams], ask = { url: req.url, path: u.pathname, host: req.headers.host, all, one: (n) => all.filter(([k]) => k.toLowerCase() === n).map(([, v]) => v) };
    got.push(ask);
    handler(ask, (body, type = "text/xml", status = 200) => { res.statusCode = status; res.setHeader("content-type", type); res.end(typeof body === "string" ? body : JSON.stringify(body)); }, res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  test.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}
globalThis.window = { desktop: { netAbort() {}, fetchWebLayerUrl: async (url) => webLayerReply(await guardedFetch(String(url), { timeoutMs: 10000, ...(guard.on ? {} : { blocked: () => false }) })) } };

const unesc = (s) => s.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/).map((p) => (p.startsWith("<![CDATA[") ? p.slice(9, -3) : p.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))).join(""); // CDATA stays as written
globalThis.DOMParser = class { parseFromString(s) {
  const ok = /^\s*</.test(s) && !/<html/i.test(s), root = /<([A-Za-z][\w:]*)/.exec(s)?.[1] || "", el = (m) => m && { textContent: unesc(m[2]), getAttribute: (n) => new RegExp(`\\b${n}="([^"]*)"`).exec(m[1])?.[1] ?? null };
  const names = [...s.matchAll(/<Name>([^<]*)/g)].map((m) => ({ querySelector: (t) => (/Name$/.test(t) ? { textContent: m[1] } : null), parentElement: null }));
  return { documentElement: { tagName: root }, querySelector: (t) => (t === "parsererror" ? (ok ? null : {}) : /Exception/.test(t) ? el(/<(?:\w+:)?(?:Service)?Exception\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?(?:Service)?Exception>/.exec(s)) : null), querySelectorAll: (t) => (t === "Layer" || t === "FeatureType" ? names : []) };
} };
globalThis.createImageBitmap = async () => ({});
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.document = { createElement: () => ({ getContext() { const c = this; return { drawImage() {}, putImageData() {}, getImageData: () => ({ data: new Uint8ClampedArray(c.width * c.height * 4) }) }; }, toDataURL: () => "data:image/png;base64," }) };
