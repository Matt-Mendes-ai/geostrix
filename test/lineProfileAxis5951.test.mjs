// TASKS.csv #5951 — "Profile of a line…" wrote the lowest value at the top of its value axis and the highest at the bottom, so a low read as a high. Synthetic values only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-line5947-")), out = path.join(dir, "box.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./src/components/LineProfileBox.jsx"; export { setUnitsProject } from "./src/lib/metreUnits.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js";', resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), L = await import(pathToFileURL(out).href), Box = L.default;

test("the value axis carries the highest value at the top, where the curve's highest reading is", () => {
  const rows = [48900, 50200, 49500, 48800].map((value, i) => ({ x: i * 10, y: 6000000, value, line: "L1", _src: "mag" }));
  const page = renderToStaticMarkup(React.createElement(Box, { survey: "mag", rows, units: "nT" }));
  const labels = [...page.matchAll(/<text x="40" y="([\d.]+)"[^>]*>([^<]+)<\/text>/g)].map((m) => ({ y: Number(m[1]), v: Number(m[2].replace(/[^\d.-]/g, "")) })).sort((a, b) => a.y - b.y);
  assert.equal(labels.length, 2, "two labels on the value axis");
  assert.ok(labels[0].v > labels[1].v, `the top label (${labels[0].v}) is the larger one (${labels[1].v})`);
  // the curve itself: 50,200 (the second reading) is its highest point on the page
  const line = page.match(/<path d="([^"]+)" fill="none" stroke="var\(--color-primary\)"/)[1], ys = line.match(/,[\d.]+/g).map((t) => Number(t.slice(1)));
  assert.equal(ys.indexOf(Math.min(...ys)), 1);
});

test("a project in feet: the distances along the line say ft (they are the coordinates' own unit), and m in a metre project", () => {
  const rows = [0, 500, 1000, 1500].map((x) => ({ x, y: 6000000, value: 50000 + x, line: "L1", _src: "mag" })), draw = () => renderToStaticMarkup(React.createElement(Box, { survey: "mag", rows, units: "nT" }));
  L.installEpsgRegistry(JSON.parse(readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));
  assert.match(draw(), /1,500 m<\/text>/); assert.match(draw(), /4 readings, 1,500 m long, nT\./);
  L.setUnitsProject({ epsg: 2285, crsSet: true });
  assert.match(draw(), /1,500 ft<\/text>/); assert.match(draw(), /4 readings, 1,500 ft long, nT\./); assert.doesNotMatch(draw(), /\d m\b/);
});
