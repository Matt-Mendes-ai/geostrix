// TASKS.csv #5181 (Codex audit 42, GS-516) — renaming H to K changed an atlas page's text to K while its page name and the viewport's markHole id (printed beside the collar on the map)
// stayed H. The page name and the structured markHole id follow the rename now, and a strip-log picture that still shows the old id is flagged (renamedFrom). Synthetic pages only.
import test from "node:test";
import assert from "node:assert/strict";
import { renameInLayoutPages } from "../src/lib/holeEdit.js";

const page = (id) => ({ id: `pg_${id}`, name: id, elements: [
  { id: "t", type: "text", text: id },
  { id: "v", type: "viewport", markHole: { id, x: 1, y: 2 } },
  { id: "s", type: "image", label: `Strip log — ${id}`, src: "data:image/png;base64,AA" },
] });
test("#5181 an atlas page: the name, the map's marked hole and the strip log label follow a rename", () => {
  const pages = [page("H"), page("H2")];
  const out = renameInLayoutPages(pages, "H", "K");
  assert.equal(out[0].name, "K");
  assert.equal(out[0].elements[0].text, "K");
  assert.equal(out[0].elements[1].markHole.id, "K");
  assert.deepEqual([out[0].elements[1].markHole.x, out[0].elements[1].markHole.y], [1, 2], "the map position is the collar's, unchanged");
  assert.equal(out[0].elements[2].label, "Strip log — K");
  assert.equal(out[0].elements[2].renamedFrom, "H", "its picture still shows the old id: regenerate it");
  assert.equal(out[1], pages[1], "another hole's page is the same object");
  assert.equal(renameInLayoutPages(pages, "ZZ", "K"), pages);
});
test("#5181 a numeric hole id and a page of the same name", () => {
  const pages = [page("1"), { id: "x", name: "Page 1", elements: [{ id: "t", type: "text", text: "Page 1" }] }];
  const out = renameInLayoutPages(pages, "1", "A");
  assert.equal(out[0].name, "A", "an atlas page (its map marks the hole): renamed");
  assert.equal(out[0].elements[1].markHole.id, "A");
  assert.equal(out[1], pages[1], "a page called 'Page 1' is not a hole's");
});
test("#5181 a page named for other things keeps the bounded text rule", () => {
  const pages = [{ id: "p", name: "Overview of TU009", elements: [{ id: "t", type: "text", text: "x" }] }];
  assert.equal(renameInLayoutPages(pages, "TU009", "B1")[0].name, "Overview of B1");
});
