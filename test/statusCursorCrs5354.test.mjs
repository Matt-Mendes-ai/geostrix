// TASKS.csv #5354 — after a CRS change the status bar kept the old easting / northing beside the new EPSG, and worked out a latitude / longitude from the mix
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");

test("the position read before a CRS change is dropped in the same draw, and the next one is shown", () => {
  const bar = app.slice(app.indexOf("function StatusBar("), app.indexOf("const taskProgress = useTaskProgressValue()"));
  const code = bar.slice(bar.indexOf("const [before, setBefore]"), bar.indexOf("const cursor =")) + /const cursor = [^\n]*;/.exec(bar)[0].replace("const cursor =", "return") ;
  // the lines themselves, drawn as React draws them: a state set while drawing draws again before anything reaches the screen
  let state;
  const draw = (project, liveCursor, worldCursor = true) => {
    for (;;) {
      let again = false;
      const useState = (first) => [state ??= first, (v) => { state = v; again = true; }];
      const out = new Function("useState", "project", "liveCursor", "worldCursor", code)(useState, project, liveCursor, worldCursor);
      if (!again) return out;
    }
  };
  const none = { x: null, y: null, z: null }, a = { x: 500000, y: 5350000, z: 400 }, b = { x: 640000, y: 1200000, z: 400 };
  assert.deepEqual(draw({ epsg: 26910 }, a), a);
  assert.deepEqual(draw({ epsg: 3005 }, a), none); // the new code, the old position: not together, not once
  assert.deepEqual(draw({ epsg: 3005 }, a), none);
  assert.deepEqual(draw({ epsg: 3005 }, b), b); // the mouse moved
  assert.deepEqual(draw({ epsg: 3005 }, b, false), none);
  assert.deepEqual(draw({ epsg: 26910 }, b), none); // moved back again
});
