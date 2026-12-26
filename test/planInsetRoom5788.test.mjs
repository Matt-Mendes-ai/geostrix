// TASKS.csv #5788 — a new plan sheet's close-up is large, and the map stands to one side to leave it room. Made-up holes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { centreForInset } from "../src/lib/planInset.js";
import { planSheet } from "../src/lib/layoutSheets.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs5788-")), out = path.join(dir, "plan.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src", "components", "DrillPlanElement.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { planDrawingOf } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

// a north-south string of single holes, 1.8 km long, with a crowd of 70 at its south end
const hole = (hole_id, x, y) => ({ hole_id, x, y, z: 300, azimuth: 270, dip: -60, length: 120 });
const string = [...Array.from({ length: 12 }, (_, i) => hole(`ST-${100 + i}`, 5000 + (i % 3) * 30, 9000 - i * 120)), ...Array.from({ length: 70 }, (_, i) => hole(`CR-${100 + i}`, 5000 + (i % 7) * 22, 7500 - Math.floor(i / 7) * 20))];
const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000];
const sheet = (collars) => planSheet({ format: { size: "a4", orientation: "landscape" }, collars, presets, framed: 2 }).elements.find((e) => e.type === "drillplan");
const drawn = (el, collars) => planDrawingOf(el, collars);

test("#5788 a narrow, crowded string of holes stands to the left, every hole on the map and none under the close-up", () => {
  const el = sheet(string), g = drawn(el, string);
  const xs = g.holes.flatMap((h) => [h.ax, h.bx]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  assert.ok(mid < el.w * 0.4, `the holes' middle at ${Math.round(mid)} of ${el.w}`);
  assert.ok(Math.min(...xs) > 40, "room for the grid's numbers and the names on the left");
  assert.equal(g.holes.filter((h) => h.inside).length, string.length);
  assert.equal(g.insets.length, 1);
  const { rect, scale } = g.insets[0];
  assert.ok(rect.w * rect.h > 0.22 * el.w * el.h, `${rect.w} x ${rect.h} of ${el.w} x ${el.h}`);
  assert.ok(scale <= el.scale / 4, `1:${scale} beside 1:${el.scale}`);
  for (const h of g.holes) assert.ok(!(h.ax > rect.x && h.ax < rect.x + rect.w && h.ay > rect.y && h.ay < rect.y + rect.h), `${h.id} is not covered`);
});

test("#5788 holes that can be named where they stand stay in the middle, and so does drilling that fills the map", () => {
  const few = string.slice(0, 12), el = sheet(few);
  assert.ok(Math.abs(el.centre.x - 5000) < 40, `centre ${el.centre.x}`);
  const wide = Array.from({ length: 300 }, (_, i) => hole(`W-${1000 + i}`, 5000 + (i % 20) * 90, 9000 - Math.floor(i / 20) * 110)), at = { x: 1, y: 2 };
  const args = (collars, ppm) => ({ points: collars.map((c) => [c.x, c.y]), collars: collars.map((c) => [c.x, c.y]), names: collars.map((c) => c.hole_id), w: 800, h: 740, ppm, centre: at, fontPx: 9, gutter: 60 });
  assert.equal(centreForInset(args(wide, 0.4)), at);
  assert.equal(centreForInset({ ...args([], 1) }), at);
});
