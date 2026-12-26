// TASKS.csv #5783 — Snapshot to Layout: the "On the map" box is not in the picture, so no hole id is kept clear of it while the picture is taken.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drawCallouts } from "../src/lib/collarCallouts.js";

const ctx = () => new Proxy({ written: [] }, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? (s) => ({ width: String(s).length * 6 }) : k === "fillText" || k === "strokeText" ? (s) => t.written.push(s) : () => {}), set: () => true });
const written = (keepClear) => {
  const c = ctx();
  drawCallouts(c, [{ hole_id: "SYN-09", x: 40, y: 40 }], (x) => x, (y) => y, { w: 800, h: 600 }, { keepClear });
  return c.written.includes("SYN-09");
};

test("a kept-clear rectangle over a hole leaves its id out, so the picture must not have one there", () => {
  assert.equal(written([]), true);
  assert.equal(written([{ x0: 0, y0: 0, x1: 200, y1: 200 }]), false);
});

test("the plan keeps clear of the on-screen box only on screen", () => {
  const plan = readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8");
  assert.match(plan, /if \(cr && !captureDpr\) keepClear\.push\(/);
});
