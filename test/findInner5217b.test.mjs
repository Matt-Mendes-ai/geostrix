// TASKS.csv #5217 (usability phase 6, B2) — Find reaches INSIDE a pane: 'stream sites', 'faults' (the stack's step), 'flat-lying' or 'drill program' used to find nothing, because Find listed ribbon
// buttons and a handful of module actions only. Now ~30 controls inside panes are listed as 'Tool › Control' (the tool's and the control's own translated labels: no new words); running one
// opens the tool as a click does, then presses the step tab / opens the fold / focuses the button or choice. Pure logic here; the live walk is scripts/walkthroughs/find-inner.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allCommands, rank, innerName, statusOf, INNER_COMMANDS, focusInner } from "../src/lib/startChecklistFind.js";
import { RIBBON_COMMANDS } from "../src/lib/commandList.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const inner = allCommands().filter((c) => c.kind === "inner");
const loc = Object.fromEntries(["es", "pt", "fr", "ar"].map((l) => [l, JSON.parse(read(`src/locales/${l}.json`))]));

test("about thirty controls inside panes are listed, each under a real ribbon tool of its tab", () => {
  assert.ok(inner.length >= 28 && inner.length <= 34, `${inner.length} inner commands`);
  const tools = new Set(RIBBON_COMMANDS.map(([n, t]) => `${t}:${n}`));
  for (const c of inner) assert.ok(tools.has(`${c.tab}:${c.tool}`), `${c.tab}: ${c.tool} is a ribbon button`);
  assert.equal(new Set(inner.map((c) => c.id)).size, inner.length, "ids are unique");
});

test("every tool and control name is already a translated label in es, pt, fr and ar: no new words", () => {
  for (const [tool, , label] of INNER_COMMANDS) for (const [l, d] of Object.entries(loc)) for (const k of [tool, label]) assert.ok(typeof d[k] === "string" && d[k].length, `${l}: ${k}`);
});

test("a row's name is the tool and the control in the language on screen", () => {
  const c = inner.find((x) => x.label === "Stream sites");
  assert.equal(innerName(c), "Plan survey › Stream sites");
  const T = (k) => loc.es[k] || k;
  assert.equal(innerName(c, T), `${loc.es["Plan survey"]} › ${loc.es["Stream sites"]}`);
  assert.equal(innerName({ name: "Terrain" }, T), loc.es.Terrain);
});

test("typing what a person wants finds the control, best first (it found nothing before)", () => {
  const list = allCommands();
  const first = (q, lang = "en", T) => rank(q, list, { lang, tr: T })[0];
  assert.equal(first("stream sites").label, "Stream sites");
  assert.equal(first("flat-lying").label, "Flat-lying");
  assert.equal(first("conformable").label, "Conformable");
  assert.equal(first("drill program").label, "Drill program");
  assert.equal(first("mine grid").label, "Mine grid beside this CRS…");
  assert.equal(first("occurrences").label, "Occurrences");
  assert.equal(first("model settings trend").label, "Trend", "the full name typed beats a longer neighbour ('I know my trend')");
  assert.equal(first("Model settings › Trend").label, "Trend");
  const es = (k) => loc.es[k] || k;
  assert.equal(first(es("Stream sites").toLowerCase(), "es", es)?.label, "Stream sites", "in Spanish, by the translated label");
  assert.ok(rank("faults", list).some((c) => c.kind === "inner" && c.label === "Faults"), "a step of the stack is found too");
  assert.ok(rank("faults", list).some((c) => c.kind === "tool" && c.name === "Faults"), "and the Faults tool itself stays");
});

test("a control needs what its tool needs: with no holes, the stack's steps say so", () => {
  const c = inner.find((x) => x.tool === "Strat. stack" && x.label === "Faults");
  assert.ok(statusOf(c, { collars: [], assayElements: [] })?.reason, "no holes: the same reason as the tool");
  assert.equal(statusOf(c, { collars: [{}], assayElements: [] }), null);
});

test("focusInner takes the control by its own text, outside the ribbon, and only presses a tab or a fold", async () => {
  const mk = (tag, text, o = {}) => ({ tagName: tag, textContent: text, disabled: !!o.disabled, parentElement: o.parent || null, tabIndex: 0, clicked: 0, focused: 0, closest: (sel) => (o.ribbon && /ge-ribbon/.test(sel) ? {} : null),
    getAttribute: (a) => (a === "role" ? o.role || null : null), scrollIntoView() {}, click() { this.clicked++; }, focus() { this.focused++; } });
  const ribbonBtn = mk("BUTTON", "Faults", { ribbon: true }), tab = mk("BUTTON", "2. Faults", { role: "tab" }), btn = mk("BUTTON", "To Layout"), fold = mk("SUMMARY", "Other fault tools…", { parent: { open: false } });
  const root = { querySelectorAll: () => [ribbonBtn, tab, btn, fold] };
  assert.equal(await focusInner("Faults", root), tab);
  assert.equal(ribbonBtn.clicked, 0, "the ribbon's own Faults button is not the control");
  assert.deepEqual([tab.clicked, tab.focused], [1, 1], "a step tab is pressed");
  assert.equal(await focusInner("To Layout", root), btn);
  assert.deepEqual([btn.clicked, btn.focused], [0, 1], "a button is focused, never pressed");
  assert.equal(await focusInner("Other fault tools…", root), fold);
  assert.deepEqual([fold.clicked, fold.focused], [1, 1], "a closed fold is opened");
});

test("the list lives in the Find chunk: nothing new in the startup files", () => {
  for (const f of ["src/App.jsx", "src/main.jsx"]) assert.doesNotMatch(read(f), /INNER_COMMANDS|startChecklistFind/, f);
  assert.match(read("src/components/StartDialogsFind.jsx"), /\{innerName\(c\)\}/);
});

test("a dialog's focus trap that lands late does not take the focus from the control Find placed (until a key or click)", async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const listeners = {}; const other = { id: "first control" };
  globalThis.window = { addEventListener: (t, f) => { (listeners[t] ||= []).push(f); }, removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter((x) => x !== f); } };
  globalThis.document = { activeElement: null };
  const mk = () => ({ tagName: "BUTTON", textContent: "Load image", disabled: false, isConnected: true, parentElement: null, closest: () => null, getAttribute: () => null, scrollIntoView() {}, click() {}, focus() { globalThis.document.activeElement = this; } });
  try {
    const a = mk(); const rootA = { querySelectorAll: () => [a] };
    assert.equal(await focusInner("Load image", rootA), a); assert.equal(globalThis.document.activeElement, a);
    globalThis.document.activeElement = other; // the trap lands late
    await sleep(260); assert.equal(globalThis.document.activeElement, a, "focus is put back");
    const b = mk(); await focusInner("Load image", { querySelectorAll: () => [b] });
    for (const f of listeners.keydown || []) f({}); // the person presses a key
    globalThis.document.activeElement = other; await sleep(260);
    assert.equal(globalThis.document.activeElement, other, "after a key press the person's focus is left alone");
    assert.deepEqual([(listeners.keydown || []).length, (listeners.pointerdown || []).length].map((n) => n <= 1), [true, true]);
  } finally { delete globalThis.window; delete globalThis.document; }
});

// Main's review of B2: a radio is a SETTING (stack method, contact rule, shell shape; the Survey planner's mode is saved too), so Find must never press one
test("#5779: a named group of choices (Shape, Cut-off) is reached at the choice in use, and the folded choices open for it", async () => {
  const used = { focused: 0, clicked: 0, focus() { this.focused++; }, click() { this.clicked++; } }, fold = { open: false, parentElement: null };
  const group = { tagName: "DIV", textContent: "Shape Tight Smooth", parentElement: { closest: () => (fold.open ? null : fold) }, closest: () => null, getAttribute: (a) => (a === "role" ? "group" : a === "aria-label" ? "Shape" : null), scrollIntoView() {}, querySelector: () => used };
  assert.equal(await focusInner("Shape", { querySelectorAll: () => [group] }), group);
  assert.deepEqual([used.focused > 0, used.clicked, fold.open], [true, 0, true]);
});

test("#5779: a door is pressed to reach what is behind it: Probable grade opens on its own name, Drill program goes one further, to its half", async () => {
  const page = { list: [] };
  const mk = (text, door, then) => ({ tagName: "BUTTON", textContent: text, disabled: false, parentElement: null, clicked: 0, focused: 0, closest: () => null, getAttribute: (a) => (a === "data-find-door" ? door : null), scrollIntoView() {}, click() { this.clicked++; then?.(); }, focus() { this.focused++; } });
  const half = mk("New program", "Drill program"), door = mk("Probable grade", "Probable grade|Drill program", () => { page.list = [half]; }), root = { querySelectorAll: () => page.list };
  page.list = [door]; assert.equal(await focusInner("Probable grade", root), door); assert.deepEqual([door.clicked, half.clicked], [1, 0]);
  page.list = [door]; assert.equal(await focusInner("Drill program", root), half); assert.deepEqual([door.clicked, half.clicked, half.focused > 0], [2, 1, true]);
});

test("#5779: what Find names in the Targeting panels is there to be reached", () => {
  const e = read("src/components/EvidenceOverlayPane.jsx"), u = read("src/components/UndrilledZonesPane.jsx"), p = read("src/components/PlannedHoleParts.jsx"), g = read("src/components/ProbableGradePanel.jsx");
  assert.match(e, /key: "occurrences", label: tr\("Occurrences"\), named: true/); assert.match(u, /key: "cover", label: tr\("Coverage"\), named: true/);
  assert.ok(p.includes('data-find-door={`${tr("Probable grade")}|${tr("Drill program")}`}')); assert.ok(g.includes('data-find-door={tr("Drill program")}'));
});

test("no control Find reaches that is a radio gets pressed: the stack and shell settings stay as they were", async () => {
  // the options, read from the panes' own StepChoices and (#5779) Segmented
  const radios = new Set();
  for (const f of ["src/modules/viewer/panes/StackPane.jsx", "src/modules/viewer/panes/GradeShellPane.jsx", "src/components/SurveyPlannerPanel.jsx"]) {
    const src = read(f);
    for (const [, options] of src.matchAll(/<StepChoices[\s\S]*?options=\{\[([\s\S]*?)\]\}/g)) for (const m of options.matchAll(/label: tr\("([^"]+)"\)/g)) radios.add(m[1]);
    for (const [, options] of src.matchAll(/<Segmented[^\n]*options=\{\[\r?\n([\s\S]*?)\r?\n\s+\]\}/g)) for (const m of options.matchAll(/^\s+\["\w+", tr\("([^"]+)"\)/gm)) radios.add(m[1]);
    for (const [, options] of src.matchAll(/<Segmented[\s\S]*?options=\{\[([\s\S]*?)\]\}/g)) for (const m of options.matchAll(/, tr\("([^"]+)"\)\]/g)) radios.add(m[1]); // #5779: the planner's Plan choice
  }
  const rows = INNER_COMMANDS.filter(([, , label]) => radios.has(label));
  assert.deepEqual(rows.map((r) => r[2]).sort(), ["Conformable", "Erode", "Flat-lying", "Folded or steep", "Soil grid", "Stream sites"]);
  const settings = { method: "gempy", relation: "erode", shape: "tight", plannerMode: "soil" };
  const before = { ...settings };
  for (const role of ["radio", null]) for (const [, , label] of rows) { // null: a Segmented choice is a plain button (aria-pressed)
    let pressed = 0, focused = 0;
    const el = { tagName: "BUTTON", textContent: label, disabled: false, parentElement: null, tabIndex: 0, closest: () => null, getAttribute: (a) => (a === "role" ? role : null), scrollIntoView() {},
      click() { pressed++; settings.method = settings.relation = settings.shape = settings.plannerMode = label; }, focus() { focused++; } };
    assert.equal(await focusInner(label, { querySelectorAll: () => [el] }), el, label);
    assert.deepEqual([pressed, focused > 0], [0, true], `${label}: focused, not pressed`);
  }
  assert.deepEqual(settings, before);
});
