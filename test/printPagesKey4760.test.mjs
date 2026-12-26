// TASKS.csv #4760 — an atlas copies the template's element ids onto every page: each page's print image is its own. The real store, rendered. Made-up values.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { printPassItems, pagesWithPrintSrcs } from "../src/lib/layoutPrintPass.js";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-print4760-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const entry = path.join(dir, "entry.jsx"), out = path.join(dir, "bundle.mjs");
writeFileSync(entry, `export { StoreProvider, useStore } from ${JSON.stringify(path.join(here, "..", "src/lib/store.jsx").replace(/\\/g, "/"))};\n`);
writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;

const frame = (x) => ({ id: "map", type: "viewport", src: `data:page-${x}`, trueScale: true, capturedFixedScale: 5000, w: 600, h: 400, capW: 600, capH: 400, worldHeightAtTarget: 529, targetWorld: { x, y: 0 } });
const pages = () => [{ id: "A", elements: [frame(0)] }, { id: "B", elements: [frame(500)] }, { id: "C", elements: [frame(900)] }];

test("#4760 two pages with the same element id print their own images", async () => {
  const ref = { store: null };
  const Probe = () => { ref.store = useStore(); return null; };
  let tree;
  await act(async () => { tree = create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  try {
  const tick = () => act(() => new Promise((r) => setTimeout(r, 30)));
  await act(async () => { ref.store.addLayoutPages(pages()); });
  await act(async () => { ref.store.requestViewportBatch(printPassItems(ref.store.layoutPages.slice(1, 3))); });
  for (let i = 0; i < 2; i++) {
    const req = ref.store.viewportRenderRequest;
    await act(async () => { ref.store.resolveViewportRender({ requestId: req.requestId, src: `data:print-${req.centreWorld.x}` }); });
    await tick(); await tick();
  }
  const printed = pagesWithPrintSrcs(ref.store.layoutPages, ref.store.printSrcs).slice(1).map((pg) => pg.elements[0].src);
  // C was not rendered: its own page image, not another page's
  assert.deepEqual(printed, ["data:print-0", "data:print-500", "data:page-900"]);
  } finally { await act(async () => tree.unmount()); }
});
