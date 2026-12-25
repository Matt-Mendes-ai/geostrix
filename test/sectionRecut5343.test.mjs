// TASKS.csv #5343 — a section whose line's start moves (Length, Auto) keeps every line on the ground it was drawn on: a point's l is worked out again from its x, y.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { emptyFields, payloadFromFields, fieldsFromPayload, relinkSection, relinkContacts, relinkDraft } from "../src/lib/projectFields.js";
import { withSectionExtent } from "../src/lib/sectionExtent.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
// a 200 m line due east; a point on it at x = 100, and one 3 m off it (snapped to a hole)
const contacts = () => [{ id: "c", unit: "U", points: [{ l: 100, z: 5, x: 100, y: 0 }, { l: 150, z: 6, x: 150, y: 3, hole_id: "H" }] }];
const section = () => ({ id: "s", name: "A", ax: 0, ay: 0, bx: 200, by: 0, contacts: contacts() });
const ls = (s) => s.contacts[0].points.map((p) => Math.round(p.l * 1000) / 1000);

test("longer, shorter and back to Auto: x, y, z stay and l follows the line's start", () => {
  const s = section();
  const longer = relinkSection(withSectionExtent(s, { lengthM: 400 })); // A at x = -100
  assert.deepEqual(ls(longer), [200, 250]);
  const shorter = relinkSection(withSectionExtent(longer, { lengthM: 100 })); // A at x = 50
  assert.deepEqual(ls(shorter), [50, 100]);
  const auto = relinkSection(withSectionExtent(shorter, { lengthM: null }));
  assert.deepEqual(ls(auto), [100, 150]);
  for (const t of [longer, shorter, auto]) assert.deepEqual(t.contacts[0].points.map(({ x, y, z, hole_id }) => ({ x, y, z, hole_id })), s.contacts[0].points.map(({ x, y, z, hole_id }) => ({ x, y, z, hole_id })));
});

test("nothing to do: the same objects; points without coordinates and lines without ends are left alone", () => {
  const s = section();
  assert.equal(relinkSection(s), s);
  const bare = { ...s, contacts: [{ id: "d", points: [{ l: 9, z: 1 }] }] };
  assert.equal(relinkSection(bare), bare);
  assert.equal(relinkContacts(s.contacts, { ax: NaN, ay: 0, bx: 1, by: 0 }), s.contacts);
});

test("a project saved after a Length change is repaired on open, its unsaved lines too", () => {
  const moved = { ...section(), ax: -100, bx: 300 }; // endpoints moved, l left as drawn
  const live = { ...emptyFields(), project: { name: "p", epsg: 32610, sectionDrafts: { s: { contacts: contacts(), drawPoints: [{ l: 100, z: 5, x: 100, y: 0 }] } } }, sections: [moved] };
  const back = fieldsFromPayload(JSON.parse(JSON.stringify(payloadFromFields(live))));
  assert.deepEqual(ls(back.sections[0]), [200, 250]);
  const d = back.project.sectionDrafts.s;
  assert.deepEqual([...d.contacts[0].points, ...d.drawPoints].map((p) => p.l), [200, 250, 200]);
});

test("the store moves them when the section is recut, and the section window when the new line reaches it", () => {
  assert.match(read("src/lib/store.jsx"), /relinkSection\(/);
  assert.match(read("src/components/SectionWindow.jsx"), /relinkContacts\(/);
});

test("Undo of a recut brings back the old line and its old l; unsaved lines, kept apart from Undo, are placed on whichever line the section has", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5343-")), out = path.join(dir, "s.mjs");
  const require = createRequire(import.meta.url);
  fs.writeFileSync(out, buildSync({ entryPoints: [fileURLToPath(new URL("../src/lib/store.jsx", import.meta.url))], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
    external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text
    .replace(/from "(react|react\/jsx-runtime|react-dom|lucide-react|papaparse)"/g, (_m, n) => `from ${JSON.stringify(pathToFileURL(require.resolve(n)).href)}`));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;
  const ref = { s: null };
  const Probe = () => { ref.s = useStore(); return null; };
  let tree;
  await act(async () => { tree = create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  const run = async (fn) => { await act(async () => { await fn(ref.s); await new Promise((r) => setTimeout(r, 700)); }); };
  try {
    await run((s) => s.upsertSection(section()));
    await run((s) => s.setSectionDraft("s", { contacts: contacts(), drawPoints: [] }));
    await run((s) => s.upsertSection(withSectionExtent(ref.s.sections[0], { lengthM: 400 })));
    assert.deepEqual(ls(ref.s.sections[0]), [200, 250]);
    await run((s) => s.undo());
    assert.equal(ref.s.sections[0].ax, 0);
    assert.deepEqual(ls(ref.s.sections[0]), [100, 150]);
    const draft = relinkDraft(ref.s.project.sectionDrafts.s, ref.s.sections[0]);
    assert.deepEqual(draft.contacts[0].points.map((p) => p.l), [100, 150]);
    // lines saved from a window still showing the longer line are put right on the way in
    await run((s) => s.setSectionContacts("s", [{ id: "c", unit: "U", points: [{ l: 200, z: 5, x: 100, y: 0 }] }]));
    assert.deepEqual(ls(ref.s.sections[0]), [100]);
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the unsaved lines are placed on the section's line when they are handed to its window", () => {
  assert.match(read("src/modules/ViewerModule.jsx"), /draft: relinkDraft\(store\.project\.sectionDrafts\?\.\[s\.id\], s\)/);
});

test("the window's saved copy moves with its lines: nothing unsaved stays so, unsaved stays unsaved, an empty section too", () => {
  const line = { ax: -100, ay: 0, bx: 300, by: 0 };
  for (const saved of [[], contacts()]) {
    const key = JSON.stringify(saved), now = structuredClone(saved);
    assert.equal(JSON.stringify(relinkContacts(now, line)), JSON.stringify(relinkContacts(JSON.parse(key), line)));
    const more = [...now, { id: "n", unit: "U", points: [{ l: 1, z: 1, x: 1, y: 0 }] }];
    assert.notEqual(JSON.stringify(relinkContacts(more, line)), JSON.stringify(relinkContacts(JSON.parse(key), line)));
  }
});
