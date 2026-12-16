// TASKS.csv #5209 (figure standard, pilot: Draw a section) — "Draw my first section": what it needs before it arms the tool, where it is offered from, and
// that it keeps the task and the expert path (Draw section, Ctrl+Shift+C) as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionGuideCheck, guidePending, setGuidePending } from "../src/lib/sectionGuide.js";
import { FIRST_STEPS } from "../src/help/guide.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#5209 the check names what is missing: no collars (empty project), or collars with no trace", () => {
  assert.deepEqual(sectionGuideCheck({ collars: [], traces: [] }), { ok: false, missing: "collars", empty: true });
  assert.deepEqual(sectionGuideCheck({ collars: [{ hole_id: "A" }], traces: [] }), { ok: false, missing: "traces", empty: false });
  assert.deepEqual(sectionGuideCheck({ collars: [{ hole_id: "A" }], traces: [{ hole_id: "A" }] }), { ok: true });
  assert.deepEqual(sectionGuideCheck({}), { ok: false, missing: "collars", empty: true });
});

test("#5209 the pending task survives a visit elsewhere (no storage: quietly off)", () => {
  assert.equal(guidePending(), false);
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  try { setGuidePending(true); assert.equal(guidePending(), true); setGuidePending(false); assert.equal(guidePending(), false); } finally { delete globalThis.localStorage; }
});

test("#5209 offered from the First steps screen and the start card; the expert Draw section path is unchanged", () => {
  const s = FIRST_STEPS.find((x) => x.title === "Sections and logs");
  assert.deepEqual(s.button, { label: "Draw my first section", act: "section-guide" });
  assert.match(read("../src/components/StartDialogs.jsx"), /requestModuleAction\("section-guide"\)/);
  const app = read("../src/App.jsx");
  assert.match(app, /action === "section-guide"\) \{ setActive\("viewer"\); requestModuleAction\("section-guide"\)/);
  assert.match(app, /action === "cross-section"\) \{ setActive\("viewer"\); requestModuleAction\("draw-section"\)/);
  assert.match(read("../src/modules/ViewerModule.jsx"), /useModuleAction\(\["import-collars", "draw-section"\]/);
});

test("#5209 the card: example or Add data when empty, Data QC when no traces, Continue when ready, Snapshot / Draw another when done; Esc and Close leave", () => {
  const c = read("../src/modules/viewer/ViewerPartsSectionGuide.jsx");
  for (const k of ["data-guide-sample", "data-guide-add", "data-guide-qc", "data-guide-continue", "data-guide-snapshot", "data-guide-another"]) assert.ok(c.includes(k), k);
  assert.match(c, /e\.key === "Escape"/);
  assert.match(c, /MACPASS_CREDIT/, "the example's own credit line shows with it");
  const v = read("../src/modules/ViewerModule.jsx");
  assert.match(v, /setSectionGuide\(\(g\) => \(g\?\.phase === "drawing" \? \{ phase: "done", id \} : g\)\)/, "a section drawn while guided moves the card on");
  assert.match(v, /sendSectionResnap\(\{ tabId: sectionGuide\.id/, "Snapshot to Layout goes through the section window's own snapshot");
});
