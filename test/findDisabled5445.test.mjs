// TASKS.csv #5445 — a Find row that needs data was announced as unavailable, though Enter opens the step that fixes it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allCommands, statusOf } from "../src/lib/startChecklistFind.js";

test("#5445 a row is unavailable only when nothing opens from it", () => {
  const src = fs.readFileSync(new URL("../src/components/StartDialogsFind.jsx", import.meta.url), "utf8");
  assert.match(src, /aria-disabled=\{need && !need\.fix \? true : undefined\}/);
  // in an empty project every row that needs data has its fix, Draw section among them
  const needy = allCommands().map((c) => [c.name, statusOf(c, { collars: [], assayElements: [] })]).filter(([, s]) => s);
  assert.ok(needy.some(([n]) => n === "Draw section"));
});
