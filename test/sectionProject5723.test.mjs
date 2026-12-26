// TASKS.csv #5723 — a planned hole or snapshot from a section window said only which section it came from, so one in flight while another project was opened went into the new
// project. Each message carries its project's key; the main window refuses one from a project no longer shown and says so. A draft is left alone: it finds its own project (#5339).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { refusedText } from "../src/lib/sectionRefused.js";
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = read("../src/App.jsx"), viewer = read("../src/modules/ViewerModule.jsx"), bent = read("../src/modules/viewer/BentSections.jsx");

test("#5723 what a section window sends carries the key of the project it was opened from", async () => {
  const sent = [];
  globalThis.window = { desktop: { sendSectionSnapshot: async (p) => sent.push(p), sendSectionContacts: async (p) => sent.push(p) } };
  try {
    const d = await import("../src/lib/desktop.js?5723");
    d.setSectionProject("pA");
    await d.sendSectionSnapshot({ label: "S1" });
    await d.sendSectionContacts({ id: "s1", plannedHole: { hole_id: "P-1" } });
  } finally { delete globalThis.window; }
  assert.deepEqual(sent, [{ label: "S1", projectKey: "pA" }, { id: "s1", plannedHole: { hole_id: "P-1" }, projectKey: "pA" }]);
  assert.match(read("../src/components/SectionTabs.jsx"), /if \(!d\?\.id\) return;\n\s*setSectionProject\(d\.projectKey\);/);
  assert.match(read("../src/components/SectionWindow.jsx"), /JSON\.parse\(raw\); setSectionProject\(d\.projectKey\);/);
});

// the two listeners of App.jsx, run as they are written
function mainWindow(shownKey) {
  const did = [], said = [], answers = []; let broken = false;
  const guard = app.match(/const foreignSection = useCallback\((\(key, say, ask\) => \{[\s\S]*?\n  \}), \[\]\);/)[1].replace(/import\("\.\/lib\/sectionRefused\.js"\)/, "loaded");
  const snap = app.match(/onSectionSnapshot\((\(\{[\s\S]*?\n    \})\);/)[1], msg = app.match(/onSectionContacts\((\(\{[\s\S]*?\n    \})\);/)[1];
  const put = (name) => (...a) => { if (broken) throw new Error("the store"); did.push([name, ...a]); };
  const make = new Function("storeRef", "loaded", "addLayoutImage", "setActive", "window", "CustomEvent", "addPlannedHole", "setSectionLabels", "setSectionDraft", "setSectionContacts", "answerSection", "takenRef",
    `const foreignSection = ${guard}; return { snapshot: ${snap}, message: ${msg} };`);
  const on = make({ current: { isSameProject: (t) => t.key === shownKey } }, Promise.resolve({ sayRefused: (_s, key, ask) => { said.push(key); if (ask) answers.push([ask, "refused"]); } }), put("image"), put("tab"),
    { dispatchEvent: (e) => did.push([e.type, e.detail.id]) }, class { constructor(type, o) { this.type = type; this.detail = o.detail; } }, put("hole"), put("labels"), put("draft"), put("contacts"), (ask) => { if (ask) answers.push([ask, "in"]); }, { current: new Set() });
  return { ...on, did, said, answers, breaks: (v) => { broken = v; } };
}

test("#5723 the project shown takes its own section's messages", () => {
  const m = mainWindow("pA");
  m.message({ id: "s1", plannedHole: { hole_id: "P-1" }, projectKey: "pA" }); m.message({ id: "s1", contacts: [], projectKey: "pA" }); m.message({ id: "s1", step: 1, projectKey: "pA" });
  m.snapshot({ label: "S1", projectKey: "pA" });
  assert.deepEqual(m.did, [["hole", { hole_id: "P-1" }], ["contacts", "s1", []], ["geostrix-section-step", "s1"], ["image", { label: "S1" }], ["tab", "layout"]]); // the key stays out of the page
});

test("#5723 one from another project is refused: said for the person's work, silent for a redraw; a draft still finds its project", async () => {
  const m = mainWindow("pB");
  m.message({ id: "s1", plannedHole: { hole_id: "P-1" }, projectKey: "pA" }); m.message({ id: "s1", contacts: [], projectKey: "pA" }); m.message({ id: "s1", labels: {}, projectKey: "pA" });
  m.snapshot({ label: "S1", projectKey: "pA" });
  m.message({ id: "s1", step: 1, projectKey: "pA" }); m.message({ id: "s1", numberLabels: {}, projectKey: "pA" }); m.message({ id: "s1", refresh: true, projectKey: "pA" });
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(m.did, []);
  assert.equal(m.said.length, 4);
  m.message({ id: "s1", draft: null, projectKey: "pA" }); m.message({ id: "s1", draft: null });
  assert.deepEqual(m.did, [["draft", "s1", null], ["draft", "s1", null]]);
});

test("#5723 the words: the project by name while it is open in another tab", () => {
  const store = { tabIdOfProjectKey: (k) => (k === "pA" ? "t1" : null), workspaceTabs: [{ id: "t1", name: "North zone" }] };
  assert.equal(refusedText(store, "pA"), "Not done for \"North zone\": another project was opened meanwhile.");
  assert.equal(refusedText(store, "gone"), "Not added: the project it was for is no longer open.");
});

test("#5723 the key is taken before the section is built, and a section whose project has gone meanwhile is not opened", () => {
  const line = viewer.split("\n").find((l) => l.includes("const openSectionOrSay = async"));
  assert.match(line, /async \(sent, projectKey = getProjectToken\(\)\.key/);
  const at = line.indexOf("if (!isSameProject({ key: payload.projectKey = projectKey })) return");
  assert.ok(at > line.lastIndexOf("await ") && at < line.indexOf("return openSectionWindow("));
  assert.ok(bent.indexOf("const projectKey = store.getProjectToken().key;") < bent.indexOf("await Promise.all"));
  assert.match(bent, /if \(!store\.isSameProject\(\{ key: projectKey \}\)\) return null;\n\s*return openSectionWindow\(/);
});

// the section window said "Added 2 planned holes" and drew the second, which the main window had refused; "Saved" the same, and the unsaved lines were then given up
test("#5723 the main window answers what the section window waits for: in, or refused", async () => {
  const m = mainWindow("pA");
  m.message({ id: "s1", plannedHole: { hole_id: "P-1" }, projectKey: "pA", ask: 1 }); m.message({ id: "s1", contacts: [], projectKey: "pA", ask: 2 });
  m.message({ id: "s1", plannedHole: { hole_id: "P-2" }, projectKey: "pB", ask: 3 }); m.message({ id: "s1", contacts: [], projectKey: "pB", ask: 4 });
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(m.answers, [[1, "in"], [2, "in"], [3, "refused"], [4, "refused"]]);
  assert.equal(m.did.length, 2);
});

test("#5723 each question gets its own answer, whichever comes first; the section window goes on only then", async () => {
  const sent = [];
  globalThis.window = { desktop: { sendSectionContacts: async (p) => sent.push(p) } };
  try {
    const d = await import("../src/lib/desktop.js?5723b"), got = [];
    const a = d.askSectionContacts({ id: "s1", plannedHole: {} }).then((x) => got.push(["a", x.refused])), b = d.askSectionContacts({ id: "s1", contacts: [] }).then((x) => got.push(["b", x.refused]));
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(got, []);
    d.answerSection(sent[1].ask, "Not done"); await b;
    d.answerSection(sent[0].ask); await a;
    assert.deepEqual(got, [["b", "Not done"], ["a", null]]);
  } finally { delete globalThis.window; }
  const win = read("../src/components/SectionWindow.jsx");
  assert.ok(win.indexOf("if (!await accepted({ plannedHole: hole })) return;") < win.indexOf("setPlanAdded((p) =>"));
  assert.match(win, /if \(!data\?\.id \|\| !await accepted\(\{ contacts \}\)\) return;\n\s*setSavedKey\(contactsKey\(contacts\)\);/);
});

test("#5723 the main window says 'in' only once the store has it: a listener that throws answers nothing, and the same ask later is taken once", () => {
  const m = mainWindow("pA"), hole = { id: "s1", plannedHole: { hole_id: "P-1" }, projectKey: "pA", ask: 7 };
  m.breaks(true); assert.throws(() => m.message(hole), /the store/); assert.deepEqual([m.did, m.answers], [[], []]);
  m.breaks(false); m.message(hole); m.message(hole);
  assert.deepEqual([m.did, m.answers], [[["hole", { hole_id: "P-1" }]], [[7, "in"], [7, "in"]]]);
});

test("#5723 no answer: the wait ends, a late answer does nothing, and asked again it is the same question", async () => {
  const sent = [], reply = { now: undefined };
  globalThis.window = { desktop: { sendSectionContacts: async (p) => { sent.push(p); return reply.now; } } };
  try {
    const d = await import("../src/lib/desktop.js?5723c"), what = { id: "s1", plannedHole: { x: 1 } }, got = [];
    const first = d.askSectionContacts(what, 40).then((a) => { got.push(a); });
    await first; assert.deepEqual(got, [null]);
    d.answerSection(sent[0].ask); await new Promise((r) => setTimeout(r, 40)); assert.deepEqual(got, [null]); // late: its channel is closed
    const again = d.askSectionContacts(what, 5000); assert.equal(sent[1].ask, sent[0].ask);
    d.answerSection(sent[1].ask); assert.equal((await again).refused, null);
    const next = d.askSectionContacts(what, 40); assert.notEqual(sent[2].ask, sent[0].ask); await next; // taken: the same hole pressed anew is a new one
    reply.now = { ok: false }; const t0 = Date.now(); assert.equal(await d.askSectionContacts({ id: "s1", contacts: [] }, 5000), null); assert.ok(Date.now() - t0 < 2000); // the main window is gone
  } finally { delete globalThis.window; }
  const win = read("../src/components/SectionWindow.jsx");
  assert.match(win, /why = a \? a\.refused : `\$\{tr\("Not added\."\)\} \$\{tr\("Try again\."\)\}`; asking\.current = false;/);
});

// closing never saves: it asks while the lines are unsaved, and they stay so until the main window has answered
test("#5723 a section closed while its save waits still asks: unsaved until the answer", () => {
  const win = read("../src/components/SectionWindow.jsx"), tabs = read("../src/components/SectionTabs.jsx"), main = read("../electron/main.js");
  assert.equal(win.match(/setSavedKey\(contactsKey\(contacts\)\)/g).length, 1); // only after accepted()
  assert.match(tabs, /if \(unsaved\.current\.has\(id\) && !await askConfirm\(/);
  assert.match(main, /if \(!ids\.some\(\(id\) => sectionUnsaved\.has\(id\)\)\) return;/);
  assert.doesNotMatch(tabs, /contacts:/);
});
