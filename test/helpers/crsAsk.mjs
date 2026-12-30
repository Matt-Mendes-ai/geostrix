// TASKS.csv #6051 — the real panes over the real store, each given a made-up file: is the project's CRS asked, how often, and what was in the project when it was.
// open(t, (store, B) => element, { answer: an EPSG code | null (Decide later), setup: (store) => … }) -> { v, asked, pick(/accept/, files), store() }
import React from "react";
import { buildStore, mount, wait, until } from "./twoTabStore.mjs";

const C = "./src/components", P = { Dcip: `${C}/DcipPanel.jsx`, Tem: `${C}/TemPane.jsx`, Fdem: `${C}/FdemPane.jsx`, Mt: `${C}/MtSoundingsPane.jsx`, Array3d: `${C}/Dcip3dArrayPanel.jsx`, Maps: `${C}/SurfaceMappingPanel.jsx`, Strings: `${C}/DesignStringsPane.jsx`,
  Explicit: `${C}/ExplicitSurfacePanel.jsx`, Geophysics: "./src/modules/GeophysicsModule.jsx", Raster: "./src/modules/RasterModule.jsx" };
const built = new Map(); // one build for each set of panes: a test file names what it uses
export const panes = (...names) => { const k = names.join(); if (!built.has(k)) built.set(k, buildStore([...names.map((n) => `export { default as ${n} } from "${P[n]}";`), `export { PlannedHoleAddForm } from "${C}/PlannedHoleParts.jsx";`].join("\n"))); return built.get(k); };
export { wait, until };

const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
const bare = (tag) => ({ tagName: tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, children: [], appendChild() {}, removeChild() {}, append() {}, remove() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, removeEventListener() {}, focus() {}, querySelector: () => null, querySelectorAll: () => [], contains: () => false, getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }),
  getContext: () => new Proxy({}, { get: (_, k) => (k === "getImageData" || k === "createImageData" ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; } : k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true }), toDataURL: () => "data:image/png;base64,AA==" });
const { document: _d, ...doc } = { ...bare("document"), activeElement: null, body: bare("body"), head: bare("head"), documentElement: bare("html"), createElement: bare, createElementNS: (_, t) => bare(t), getElementById: () => null };
Object.defineProperty(globalThis, "document", { configurable: true, value: doc });
globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 5); globalThis.cancelAnimationFrame ??= clearTimeout;
for (const k of ["ResizeObserver", "IntersectionObserver", "MutationObserver"]) globalThis[k] ??= class { observe() {} unobserve() {} disconnect() {} };
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.getComputedStyle ??= () => ({ getPropertyValue: () => "" });

export const textOf = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(textOf).join("") : (n?.children || []).map(textOf).join(""));
export const file = (name, body) => new File([body], name);
const counts = (s) => ({ boundaries: s.boundaries?.length || 0, rasters: s.rasters?.length || 0, terrain: s.terrain ? 1 : 0, mapLayers: s.mapLayers?.length || 0, dcipLines: s.dcipLines?.length || 0, points: s.layers?.geophys_pts?.length || 0, strings: s.designStrings?.length || 0, planned: s.plannedHoles?.length || 0 });
let answering = null; // one pane answers at a time
export async function open(t, B, make, { answer = null, setup = null } = {}) {
  const asked = [], v = await mount(B);
  const on = (e) => { asked.push({ ...e.detail, had: counts(v.s) }); if (answer) v.s.setEpsg(answer); e.detail.resolve(answer); };
  if (answering) window.removeEventListener("geostrix-request-project-crs", answering);
  window.addEventListener("geostrix-request-project-crs", answering = on); t.after(() => window.removeEventListener("geostrix-request-project-crs", on));
  if (setup) { await setup(v.s, v); await wait(); }
  v.put((s) => make(s, B, React.createElement));
  const inputs = (re) => v.root.findAll((n) => n.type === "input" && n.props.type === "file" && re.test(n.props.accept || ""));
  const pick = async (re, files, ms = 400) => { const el = (await until(() => inputs(re)[0], `the file input ${re}`)); el.props.onChange({ target: { files, value: "" } }); await wait(ms); };
  return { v, asked, pick, inputs, had: () => counts(v.s), text: () => textOf(v.root.findAll((n) => typeof n.type === "string")[0]) };
}
export const X = 500000, Y = 6000000;
export const dxf = (pts, layer = "OUTLINE") => ["0", "SECTION", "2", "ENTITIES", "0", "POLYLINE", "8", layer, "66", "1", "70", "8", ...pts.flatMap(([x, y, z = 10]) => ["0", "VERTEX", "8", layer, "10", x, "20", y, "30", z, "70", "32"]), "0", "SEQEND", "0", "ENDSEC", "0", "EOF"].join("\n");
export const square = (x = X, y = Y, d = 100) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
export const plySurvey = (pts) => `/# title=made up\npoly 1\n${pts.map(([x, y]) => `${x} ${y}`).join("\n")}\n`;
export const plyCloud = (pts) => `ply\nformat ascii 1.0\nelement vertex ${pts.length}\nproperty double x\nproperty double y\nproperty double z\nend_header\n${pts.map((p) => [p[0], p[1], p[2] ?? 5].join(" ")).join("\n")}\n`;
