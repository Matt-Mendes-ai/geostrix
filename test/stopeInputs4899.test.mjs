// TASKS.csv #4899 (Codex audit 26, GS-251) — a blank cut-off passed as zero (null >= 0); a level range below sea level could not be typed
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near } from "./helpers/stopeRef.mjs";

const pane = fs.readFileSync(new URL("../src/components/StopesPane.jsx", import.meta.url), "utf8");

test("#4899 a blank cut-off keeps Outline the stopes off", () => {
  assert.match(pane, /const missing = !model \|\| cutV == null \|\|/);
});

test("#4899 From RL and To RL take levels below zero", () => {
  assert.match(pane, /field\("zMin", tr\("From RL \(m\)"\), \{ min: null,/);
  assert.match(pane, /field\("zMax", tr\("To RL \(m\)"\), \{ min: null,/);
  const r = stopeOutlines({ cells: [block({ z: -99.5 })] }, { ...opts, zMin: -100, zMax: -99 });
  assert.ok(near(r.totals.tonnes, 2));
});
