// The TEM line data pane over the real store, with made-up stations. TASKS.csv #5897: its File card while the gate times are typed; #5898: what was done with
// the stations on a mine grid; #5915: a press on the lit tab; #5916: a CRS question taken down.
import test from "node:test";
import assert from "node:assert/strict";
import { temPane, wait, words } from "./helpers/temPane.mjs";
import { CSV, mapUtm } from "./helpers/temText.mjs";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

test("#5897 the File card stays open while the last gate time is typed, until it is folded", async () => {
  const p = await temPane();
  await p.choose("line.csv", CSV);
  assert.equal(p.open("data"), true, "no gate times in the file: they are typed on it");
  for (const text of ["0.1 0.5 2", "0.1 0.5 2 ", "0.1 0.5 2 1", "0.1 0.5 2 10", "0.1 0.5 2 10.", "0.1 0.5 2 10.2"]) { await p.type(text); assert.equal(p.open("data"), true, `folded at "${text}"`); }
  assert.equal(p.button("Map the decay constant").props.disabled, false);
  p.head("data").props.onClick(); await wait();
  assert.equal(p.open("data"), false, "folded by its line");
  assert.match(words(p.head("data")), /0\.1–10\.2 ms/, "every digit was taken");
  await p.choose("timed.xyz", mapUtm());
  assert.equal(p.open("data"), false, "a file with its gate times opens folded, as before");
});

test("#5898 on a mine grid what was done with the stations is in the message at the top, as FDEM and MT say it", async () => {
  const tie = tieFromOrigin({ epsg: 32609, lx: 0, ly: 0, wx: 350000, wy: 6330000 });
  for (const [localGrid, re] of [[{ name: "Mine", tie }, /brought into the local grid/], [{ name: "" }, /kept their numbers/]]) {
    const p = await temPane({ project: { epsg: 3156, crsSet: false, localGrid } });
    await p.choose("utm.xyz", mapUtm());
    assert.equal(p.open("data"), false);
    assert.match(p.said(), re);
  }
  const p = await temPane({ project: { epsg: 26909, crsSet: true } });
  await p.choose("utm.xyz", mapUtm());
  assert.doesNotMatch(p.said(), /reprojected/, "in a project with a CRS it stays on the card");
});

test("#5915 a press on the tab already lit opens its card again", async () => {
  const p = await temPane();
  await p.choose("timed.xyz", mapUtm());
  p.head("data").props.onClick(); await wait();
  assert.deepEqual([p.open("data"), p.open("decays")], [true, false]);
  p.button("Decays").props.onClick(); await wait();
  assert.deepEqual([p.open("data"), p.open("decays")], [false, true]);
});

test("#5916 when the CRS question is taken down the pane can open a file again", async () => {
  const p = await temPane({ project: { epsg: 3156, crsSet: null }, projectIsEmpty: true });
  const host = globalThis.__geostrixConfirm.host;
  let asked = 0;
  globalThis.__geostrixConfirm.host = (r) => { asked++; r.resolve(null); };
  try { await p.choose("utm.xyz", mapUtm()); } finally { globalThis.__geostrixConfirm.host = host; }
  assert.equal(asked, 1);
  assert.doesNotMatch(p.said(), /Reading/);
  assert.equal(p.v.root.findAll((n) => n.type === "button" && /Open TEM line data/.test(words(n)))[0].props.disabled, false);
});
