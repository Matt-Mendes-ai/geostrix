// TASKS.csv #3619 (Fireweed rehearsal) — autosave ran and survived a kill, but nothing on screen said so: the time of the last autosave beside the project name in the status bar, gone when nothing is unsaved.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const loc = (lang) => JSON.parse(fs.readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));

test("the store announces each autosave (and the clearing of it) and the status bar shows the time", () => {
  const s = read("../src/lib/store.jsx");
  assert.match(read("../src/lib/autosaveSend.js"), /if \(r\?\.ok\) \{ sentRef\.current = new Map\(parts\); say\(\{ at: Date\.now\(\) \}\); return; \}/); // #476: the send step, loaded on use
  assert.match(s, /const there = lastAutosaveSigRef\.current = \[\]; autosaveSentRef\.current = new Map\(\); sayAutosave\(\{ at: null \}\);/);
  assert.match(s, /autosaveClear\(\)\.then\(\(r\) => \{ if \(r\?\.ok !== false && lastAutosaveSigRef\.current === there\) lastAutosaveSigRef\.current = null;/); // #5385
  assert.match(s, /const sayAutosave = \(detail\) => \{ try \{ window\.dispatchEvent\(new CustomEvent\("geostrix:autosaved", \{ detail \}\)\)/);
  const a = read("../src/App.jsx");
  assert.match(a, /const h = \(e\) => \{ setAutosaveError\(e\.detail\?\.failed \? e\.detail\.error \|\| "" : null\); setAutosavedAt\(e\.detail && "at" in e\.detail \? e\.detail\.at : Date\.now\(\)\); \};/);
  assert.match(a, /\{autosavedAt && <span title=\{tr\("Save the project to keep it: the work was copied for recovery at \{time\}/); // #3899: shorter, the action first
  assert.match(a, /tr\("Autosaved \{time\}", \{ time: new Date\(autosavedAt\)\.toLocaleTimeString\(\[\], \{ hour: "2-digit", minute: "2-digit" \}\) \}\)/);
  for (const lang of ["es", "pt", "fr", "ar"]) { const d = loc(lang); for (const k of ["Autosaved {time}", "Save the project to keep it: the work was copied for recovery at {time}, offered back after a crash."]) assert.ok(d[k], `${lang}: ${k.slice(0, 30)}`); }
});
