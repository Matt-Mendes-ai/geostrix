// A narrow (tall) section stacks its two end coordinates: neither may print over the axis title under them (#5377).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { endRows } from "../src/lib/sectionHeader.js";

test("end labels and axis title keep their own rows at every text size", () => {
  for (const s of [1, 1.25, 1.5, 2]) {
    const fs = (n) => n * s, H = 800, PAD = Math.round(60 * s);
    for (const stack of [false, true]) {
      const r = endRows(stack, H, PAD, fs);
      const lower = stack ? r.right : r.left;
      assert.ok(r.title - fs(11) * 0.75 >= lower + fs(10) * 0.22, `title over the end label (${stack}, ${s})`);
      if (stack) assert.ok(r.right - fs(10) * 0.75 >= r.left + fs(10) * 0.22, `B over A (${s})`);
      assert.ok(r.title + fs(11) * 0.25 <= H, "title inside the figure");
    }
  }
});

test("the section window draws from those rows", () => {
  const src = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(src, /endRows\(stack, H, PAD, fs\)/);
  assert.equal((src.match(/Distance along section \(\{u\}\)/g) || []).length, 1);
});
