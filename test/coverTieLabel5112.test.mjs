// TASKS.csv #5112 (follow-up to #5087) — with OB and TILL tied the Cover card opened on 'Choose…' with a plain list, nothing saying why: the tie sentence
// is hidden by the card's rule (a reason shows only for a kept suggestion, #4226). The tied codes are now marked in the list itself, ' (tie)', and no
// sentence is added (Main 2026-12-14: less UI text). Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COVER } from "../src/modules/viewer/guided/guidedTools.js";

const log = (hole_id, top) => [{ hole_id, from: 0, to: 5, value: top }, { hole_id, from: 5, to: 60, value: "AND" }];
const tied = [...log("DH-23-001", "OB"), ...log("DH-23-002", "OB"), ...log("DH-23-003", "TILL"), ...log("DH-23-004", "TILL")];
const ctxOf = (rows) => ({ rows, describe: () => "" });

test("tied cover codes are marked in the list; the others and a clear lead are not", () => {
  const ctx = ctxOf(tied);
  assert.deepEqual(COVER.choices(ctx).map((u) => COVER.label(u, ctx)).sort(), ["AND", "OB (tie)", "TILL (tie)"]);
  const lead = ctxOf([...tied, ...log("DH-23-005", "OB")]);
  assert.deepEqual(COVER.choices(lead).map((u) => COVER.label(u, lead)).sort(), ["AND", "OB", "TILL"]);
  assert.equal(COVER.label("OB"), "OB"); // no context: the code
  assert.match(readFileSync(new URL("../src/modules/viewer/guided/GuidedTool.jsx", import.meta.url), "utf8"), /tool\.label \? tool\.label\(u, ctx\) : u/);
});
