// TASKS.csv #5779 (group 13, as Matt approved) — Add photos, the Core orientation calculator, Mineral log, Spectra and Contact picks, each on one screen: mounted for real, with made-up data
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";

const h = React.createElement;
globalThis.Worker = undefined; // the readers run on this thread
const load = async (f) => (await loadWindow(`${f}.jsx`)).default;
const [Photos] = [await load("CorePhotosDialog")];
afterEach(closeWindows);
const file = (name, text) => ({ name, arrayBuffer: async () => new TextEncoder().encode(text).buffer, text: async () => text });
const give = async (w, f, k = 0) => { await w.act(() => w.host((n) => n.type === "input" && n.props.type === "file")[k].props.onChange({ target: { files: [f], value: "" } })); await wait(200); };
const gold = (w) => w.host((n) => /gs-btn--primary/.test(n.props.className || ""))[0];
const oneScreen = (w) => assert.doesNotMatch(w.text(), /Next|Back/);

// ---- Add photos
const photos = async (rels, o = {}) => {
  globalThis.desktop = { photoRead() {}, photoPickFolder: async () => ({ ok: true, abs: "C:/OneDrive/p", rel: "p", name: "p" }), photoScan: async () => ({ ok: true, files: rels.map((rel, i) => ({ rel, size: 100 + i, mtime: 5 })), others: o.others || 0, truncated: !!o.truncated }), photoOpenRoot: async () => ({ ok: true, found: true }) };
  const w = await openWindow(h(Photos, { onClose() {}, onAdded() {} }), { collars: [{ hole_id: "DH-01", length: 100 }, { hole_id: "DH-02", length: 60 }], project: {}, workspaceTabs: [], projectCorePhotos: { roots: [], items: [] } });
  await w.click("Choose folder…"); await wait(60);
  return w;
};
const named = [0, 5, 10, 15].map((d) => `DH-01_${d}-${d + 5}.jpg`);

test("Add photos: folder, checks and the gold button on one screen; the counts are the filters, problems first", async () => {
  const w = await photos([...named, "DH-09_0-5.jpg", "DH-02_70-74.jpg"], { others: 3, truncated: true });
  oneScreen(w);
  const chip = (s) => w.has("data-photo-status", s)[0];
  assert.equal(chip("ok").props["aria-pressed"], false, "problems are shown first");
  assert.equal(chip("unknownHole").props["aria-pressed"], true);
  assert.match(w.text(), /DH-09_0-5\.jpg/);
  assert.doesNotMatch(w.text(), /DH-01_0-5\.jpg/);
  await w.act(() => chip("ok").props.onClick());
  assert.match(w.text(), /DH-01_0-5\.jpg/);
  assert.match(w.text(), /50,000/, "the first 50,000 files are said");
  assert.match(w.text(), /Other files\s*3/);
  assert.equal(gold(w).props.disabled, false);
});

test("Add photos: with no problem the ready ones are shown, and a folder without photos says so", async () => {
  const w = await photos(named);
  assert.match(w.text(), /DH-01_0-5\.jpg/);
  closeWindows();
  const none = await photos([]);
  assert.match(none.text(), /No photos/);
  assert.equal(gold(none).props.disabled, true);
});

test("Add photos: depths from a table, on the same screen; its rows that no file answers are counted", async () => {
  const w = await photos(["a.jpg", "b.jpg", "c.jpg"]);
  await w.set("Depths from", "table");
  await give(w, file("t.csv", "Hole,From,To,File\nDH-01,0,5,a.jpg\nDH-01,5,10,b.jpg"));
  assert.match(w.text(), /Not in the table\s*1/);
  await w.act(() => gold(w).props.onClick({})); await wait(120);
  assert.deepEqual(w.store().projectCorePhotos.items.map((i) => [i.hole_id, i.from, i.to]), [["DH-01", 0, 5], ["DH-01", 5, 10]]);
});
