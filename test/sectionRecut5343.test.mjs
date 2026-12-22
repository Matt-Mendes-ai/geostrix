// TASKS.csv #5343 — a section whose line's start moves (Length, Auto) keeps every line on the ground it was drawn on: a point's l is worked out again from its x, y.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { emptyFields, payloadFromFields, fieldsFromPayload, relinkSection, relinkContacts } from "../src/lib/projectFields.js";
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
