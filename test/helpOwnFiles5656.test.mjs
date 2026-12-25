// TASKS.csv #5656 (usability review of v0.2.40) — Help for your own files went from File > New Project to Add data, past the window that
// opens in between. The page now follows the window, says what to do after closing it, and the window's ? opens it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pageById } from "../src/help/content.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the steps are the window's own, by its own words", () => {
  const p = pageById("your-own-files"), steps = p.howto.steps.join("\n"), win = read("src/components/StartDialogs.jsx");
  assert.match(p.howto.steps[0], /File > New Project/);
  for (const word of ["Skip for now", "Your drilling", "Done: show my project"]) {
    assert.ok(steps.includes(word), word);
    assert.ok(win.includes(`tr("${word}")`), `the window says ${word}`);
  }
  assert.match(`${p.summary} ${steps}`, /[Cc]los[^.]*Add data/, "one line for those who close the window");
});

test("the window's ? opens this page, and the tutorial closes the window it opens", () => {
  assert.match(read("src/components/StartDialogs.jsx"), /<DialogHelpCard page="your-own-files"/);
  assert.match(read("scripts/manual/tutorials.js"), /press New in the top bar for an empty project, and press Close on the window that opens\./);
});
