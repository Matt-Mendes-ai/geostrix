// TASKS.csv #5947 — "Profile of a line…" wrote the lowest value at the top of its value axis and the highest at the bottom, so a low read as a high. Synthetic values only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-line5947-")), out = path.join(dir, "box.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/LineProfileBox.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), Box = (await import(pathToFileURL(out).href)).default;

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
