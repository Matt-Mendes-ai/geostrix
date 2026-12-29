// TASKS.csv #6041 — a survey that replaces a hole's stations said so only under Details: the short message over the view read "Loaded 9 survey stations" while 119 old ones went
import test from "node:test";
import assert from "node:assert/strict";
import { drop, said } from "./helpers/importPipeline.mjs";
import { noticeBrief, noticeLevel } from "../src/lib/notices.js";
import { replaceNote } from "../src/lib/layersImport.js";
import { useDictionary } from "../src/lib/i18n.js";
import { readFileSync } from "node:fs";

const collars = ["DH-1", "DH-2"].map((h, i) => ({ hole_id: h, x: 500000 + 50 * i, y: 6000000, z: 1000, length: 300, azimuth: 90, dip: -60 }));
const old = Array.from({ length: 119 }, (_, i) => ({ hole_id: "DH-1", depth: i * 2.5, azimuth: 90, dip: 60, _src: "gyro.csv" }));
const file = (h, n) => `HoleID,Depth,Azimuth,Dip\n${Array.from({ length: n }, (_, i) => `${h},${i * 30},${91 + i},-60`).join("\n")}\n`;
const loaded = (S) => S.notices.find((n) => /Loaded \d+ survey stations/.test(typeof n === "string" ? n : n.text));

test("the short message says that old stations were replaced, how many, and how to go back", async () => {
  const S = await drop({ "survey_new.csv": file("DH-1", 9) }, { collars, survey: old }, loaded, () => ({}));
  assert.equal(S.survey.length, 9);
  const n = loaded(S); assert.ok(n, said(S));
  assert.equal(noticeBrief(n) ?? n.text, "Loaded 9 survey stations from survey_new.csv. Replaced the earlier survey of 1 hole(s) (DH-1); rows removed: 119 — Ctrl+Z to undo.");
  assert.equal(noticeLevel(n), "info");
  assert.match(n.text, /^Loaded 9 survey stations from survey_new\.csv\..*rows removed: 119/s, "the whole text stays under Details");
});
test("nothing replaced: the message is as it was", async () => {
  const S = await drop({ "survey_new.csv": file("DH-2", 9) }, { collars, survey: old }, loaded, () => ({}));
  assert.equal(S.survey.length, 128);
  const n = loaded(S); assert.equal(typeof n, "string"); assert.doesNotMatch(n, /Replaced/);
});
test("in the reader's language, with no English word left in it", (t) => {
  t.after(() => useDictionary("en", null));
  const res = { replacedHoles: ["DH-1"], removedRows: 119 };
  for (const [l, survey, holes] of [["es", "levantamiento", "1 sondaje(s) (DH-1)"], ["pt", "levantamento", "1 furo(s) (DH-1)"], ["fr", "levé", "1 sondage(s) (DH-1)"], ["ar", "المسح", "1 ثقب (DH-1)"]]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); useDictionary(l, d);
    const s = replaceNote(res, d.survey); assert.ok(s.includes(survey) && s.includes(holes) && s.includes("119"), s); assert.doesNotMatch(s, /survey|hole/);
  }
});
