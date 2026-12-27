// TASKS.csv #5922 — Windows signing out waits for a half-drawn outline (#5875), as it does for unsaved work (#5328). Runs main.js's own listener.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { holdSessionEnd } = createRequire(import.meta.url)("../electron/fileSafety.js");
const line = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").match(/mainWindow\.on\("query-session-end", .*\);/)[0];
const signOut = (rendererDirty, unfinished, sections = 0) => {
  const sent = [], on = {}; let held = false;
  const mainWindow = { on: (name, f) => { on[name] = f; }, webContents: { send: (m) => sent.push(m) } };
  new Function("mainWindow", "holdSessionEnd", "rendererDirty", "unfinished", "sectionUnsaved", line)(mainWindow, holdSessionEnd, rendererDirty, unfinished, { size: sections });
  on["query-session-end"]({ preventDefault() { held = true; } });
  return { held, sent };
};

test("signing out is held for a half-drawn outline, for unsaved work and for a section; with none of them it goes on", () => {
  assert.equal(signOut(false, "Unit polygons: not finished, and not saved.").held, true);
  assert.deepEqual(signOut(true, ""), { held: true, sent: ["session-ending"] });
  assert.equal(signOut(false, "", 1).held, true);
  assert.deepEqual(signOut(false, ""), { held: false, sent: [] });
});
