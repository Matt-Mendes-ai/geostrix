// TASKS.csv #5209 (figure standard, pilot: Draw a section) — "Draw my first section": what it needs before it arms the tool, where it is offered from, and
// that it keeps the task and the expert path (Draw section, Ctrl+Shift+C) as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionGuideCheck, guidePending, setGuidePending } from "../src/lib/sectionGuide.js";
import { FIRST_STEPS } from "../src/help/guide.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#5209 the check tells absent data, bad coordinates, untraceable and hidden holes apart (none of it blocks the tool: each has Draw anyway)", () => {
  const ok = { collars: [{ hole_id: "A", x: 1, y: 2 }, { hole_id: "B", x: 3, y: 4 }], traces: [{ hole_id: "A" }, { hole_id: "B" }] };
  assert.deepEqual(sectionGuideCheck({ collars: [], traces: [] }), { ok: false, kind: "empty" });
  assert.deepEqual(sectionGuideCheck({}), { ok: false, kind: "empty" });
  assert.deepEqual(sectionGuideCheck({ ...ok, collars: [ok.collars[0], { hole_id: "B", x: "", y: 4 }, { hole_id: "C", x: NaN, y: 1 }] }), { ok: false, kind: "coords", n: 2 });
  assert.deepEqual(sectionGuideCheck({ collars: ok.collars, traces: [] }), { ok: false, kind: "untraceable" });
  assert.deepEqual(sectionGuideCheck({ ...ok, visibleHoles: { A: false, B: false } }), { ok: false, kind: "hidden" });
  assert.deepEqual(sectionGuideCheck({ ...ok, visibleHoles: { A: false } }), { ok: true }, "one shown hole is enough");
  assert.deepEqual(sectionGuideCheck(ok), { ok: true }, "no terrain, assays or survey needed");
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
  for (const k of ["data-guide-sample", "data-guide-add", "data-guide-qc", "data-guide-show", "data-guide-anyway", "data-guide-continue", "data-guide-snapshot", "data-guide-another"]) assert.ok(c.includes(k), k);
  assert.match(c, /e\.key === "Escape"/);
  assert.match(c, /MACPASS_CREDIT/, "the example's own credit line shows with it");
  const v = read("../src/modules/ViewerModule.jsx");
  assert.match(v, /data-section-cancel=""[^>]*onClick=\{cancelSection\}/, "a visible Cancel beside the prompt, as Esc");
  assert.match(v, /setSectionGuide\(\(g\) => \(g\?\.phase === "drawing" \? \{ phase: "done", id \} : g\)\)/, "a section drawn while guided moves the card on");
  assert.match(v, /sendSectionResnap\(\{ tabId: sectionGuide\.id/, "Snapshot to Layout goes through the section window's own snapshot");
});

test("#5209 a project tab switch drops an armed section and the guide card", () => {
  const src = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(src, /sectionTabRef\.current = store\.activeTabId;\s*cancelSection\(\); setSectionGuide\(null\);/);
});

// TASKS.csv #5391 (Codex audit 2, A2-001) — Number("  ") is 0, so spaces passed as a coordinate
test("a coordinate that is only spaces, tabs or a non-breaking space is not a coordinate", () => {
  const traces = [{ hole_id: "A" }];
  for (const blank of ["  ", "\t", "\u00a0"]) {
    for (const collar of [{ hole_id: "A", x: blank, y: 4 }, { hole_id: "A", x: 3, y: blank }]) assert.deepEqual(sectionGuideCheck({ collars: [collar], traces, visibleHoles: {} }), { ok: false, kind: "coords", n: 1 }, JSON.stringify(blank));
  }
  assert.deepEqual(sectionGuideCheck({ collars: [{ hole_id: "A", x: " 3 ", y: "4" }], traces, visibleHoles: {} }), { ok: true });
});
