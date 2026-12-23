// TASKS.csv #5441 — in Arabic, Find a tool opened partly off the left edge: insetInlineStart 50% is measured from the right there, while
// translateX(-50%) still moves left. A centred box says left: 50%.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const src = new URL("../src/", import.meta.url);
const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(jsx?|css)$/.test(f));

test("#5441 nothing centres itself with a side that flips and a shift that doesn't", () => {
  const mixed = [];
  for (const f of files) {
    readFileSync(new URL(f.replace(/\\/g, "/"), src), "utf8").split("\n").forEach((line, i) => {
      if (/(insetInlineStart|insetInlineEnd|inset-inline-start|inset-inline-end)\s*:\s*"?50%/.test(line) && /translate(X)?\(-50%/.test(line)) mixed.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(mixed, []);
});
