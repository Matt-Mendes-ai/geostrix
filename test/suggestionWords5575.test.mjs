// TASKS.csv #5575 — the guided suggestions write their texts with say() / because(), which call tr() for them, so the word counter never saw them
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collect, surfaces, suggestionStringsOf, wordsOf, LONG_WORDS } from "../scripts/word-count.mjs";

test("#5575 the text key of say() and because() is read, under any local name", () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-words-"));
  const file = path.join(dir, "autoMade.js");
  fs.writeFileSync(file, 'import { say, because as why } from "./autoCommon.js";\nexport const f = (n) => [say("One made-up note."), why("cell", n ? "Cells {c} m." : "No cells.", { c: 1 }), other("Not this one.")];\n');
  assert.deepEqual(suggestionStringsOf(file), ["One made-up note.", "Cells {c} m.", "No cells."]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("#5575 the suggestions are their own surface, and none is over the long limit", async () => {
  const r = await collect();
  assert.equal(surfaces(r).suggestions, r.suggestions.words);
  assert.ok(r.suggestions.count >= 40, String(r.suggestions.count));
  assert.deepEqual(r.suggestions.strings.filter((s) => wordsOf(s.text) > LONG_WORDS).map((s) => s.text), []);
});
