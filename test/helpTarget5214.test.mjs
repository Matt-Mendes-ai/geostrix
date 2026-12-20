// TASKS.csv #5214 step 1 (usability phase 3) — F1 helps with what is in front of you: the topmost open dialog first (its help page, or its "?" card, shown
// WITHOUT closing it: Help is a side panel), then the open tool pane's page, then the active tab's page, then the contents. The pick is a pure function of
// facts read from the page; the reader is thin and the key handler loads both on the first F1 (no startup bytes).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { helpTarget, readHelpFacts, TAB_HELP } from "../src/lib/helpTarget.js";
import { pageById } from "../src/help/content.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("order: dialog page, dialog's own button, dialog card, pane, tab page, contents", () => {
  assert.deepEqual(helpTarget({ dialog: { page: "qaqc" }, pane: true, tab: "viewer" }), { kind: "page", id: "qaqc" });
  assert.deepEqual(helpTarget({ dialog: { own: true }, pane: true, tab: "viewer" }), { kind: "own" });
  assert.deepEqual(helpTarget({ dialog: { card: true, open: false }, pane: true, tab: "viewer" }), { kind: "card" });
  assert.deepEqual(helpTarget({ dialog: { card: true, open: true }, pane: true, tab: "viewer" }), { kind: "pane" }, "an open card with no page has nothing more to give: the pane's page");
  assert.deepEqual(helpTarget({ dialog: {}, pane: true, tab: "viewer" }), { kind: "pane" });
  assert.deepEqual(helpTarget({ dialog: null, pane: true, tab: "maps" }), { kind: "pane" });
  assert.deepEqual(helpTarget({ pane: false, tab: "maps" }), { kind: "page", id: TAB_HELP.maps });
  assert.deepEqual(helpTarget({ pane: false, tab: "nope" }), { kind: "page", id: null });
  assert.deepEqual(helpTarget({}), { kind: "page", id: null });
});

test("every tab's fallback page exists", () => {
  for (const [tab, id] of Object.entries(TAB_HELP)) assert.ok(pageById(id), `${tab} -> ${id}`);
  for (const t of ["viewer", "maps", "layout", "surface", "modelling", "geochem", "geophysics", "targeting"]) assert.ok(TAB_HELP[t], t);
});

// a tiny stand-in for the document: elements with matches / querySelector over a list
const el = (o) => ({ offsetParent: {}, getAttribute: (k) => o.attrs?.[k] ?? null, dataset: {}, matches: (s) => (o.is || []).includes(s), querySelector: (s) => (o.inside?.[s]) ?? null, z: o.z ?? 0, ...o });
test("readHelpFacts: topmost visible dialog (highest z, later in the page on a tie), its link / own button / card", () => {
  const link = el({ attrs: { "data-dialog-help-page": "data-qc" } });
  const under = el({ z: 55, inside: {} }), top = el({ z: 60, inside: { "[data-dialog-help-page]": link } });
  const doc = { querySelectorAll: (s) => (s.includes("aria-modal") ? [top, under] : []), };
  assert.deepEqual(readHelpFacts(doc, "viewer").dialog, { page: "data-qc", own: false, card: false, open: false, el: top });
  const own = el({}), d2 = el({ z: 60, inside: { ".ge-pane-help": own } });
  assert.equal(readHelpFacts({ querySelectorAll: (s) => (s.includes("aria-modal") ? [d2] : []) }, "x").dialog.own, true);
  const card = el({ attrs: { "aria-pressed": "false" } }), d3 = el({ z: 1, inside: { "[data-dialog-help-btn]": card } });
  const f = readHelpFacts({ querySelectorAll: (s) => (s.includes("aria-modal") ? [d3] : []) }, "x").dialog;
  assert.equal(f.card, true); assert.equal(f.open, false);
  assert.equal(readHelpFacts({ querySelectorAll: () => [] }, "maps").dialog, null);
  const hidden = el({ offsetParent: null, z: 99 }); // a hidden dialog is not in front
  assert.equal(readHelpFacts({ querySelectorAll: (s) => (s.includes("aria-modal") ? [hidden] : []) }, "x").dialog, null);
});

test("wired: App's F1 loads the helper on demand (no eager import); StepDialog's ? and every in-dialog help button are findable", () => {
  const app = read("src/App.jsx");
  assert.ok(app.includes('import("./lib/helpTarget.js")'));
  assert.ok(!/^import .* from "\.\/lib\/helpTarget\.js"/m.test(app));
  assert.ok(read("src/components/StepDialog.jsx").includes("data-dialog-help-btn"));
  for (const [f, page] of [["BestIntercepts", null], ["BlockCalculatorModal", "block-calculator"], ["CompositingModal", "downhole-compositing"], ["DataQCModal", "data-qc"], ["GradeThicknessModal", "grade-thickness"], ["GradeTonnageModal", "grade-tonnage"], ["SurveyPlannerPanel", "survey-planner"]]) {
    const src = read(`src/components/${f}.jsx`);
    assert.ok(/data-dialog-help-page=/.test(src), `${f} marks its help button`);
    if (page) assert.ok(src.includes(page), `${f} names ${page}`);
  }
});
