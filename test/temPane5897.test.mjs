// The TEM line data pane over the real store, with made-up stations. TASKS.csv #5897: its File card while the gate times are typed.
import test from "node:test";
import assert from "node:assert/strict";
import { temPane, wait, words } from "./helpers/temPane.mjs";
import { CSV, mapUtm } from "./helpers/temText.mjs";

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
