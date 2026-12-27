// TASKS.csv #5879 — the question before recovered work is deleted had " autosaved ..." and " and N other unsaved tab(s)" in English inside the translated sentence.
// SYNTHETIC names only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as text from "../src/lib/SaveRecoveredText.js";
import { timeAgo } from "../src/lib/timeAgo.js";
import { useDictionary } from "../src/lib/i18n.js";

const load = (l) => (l === "en" ? null : JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")));
const now = Date.UTC(2026, 11, 27, 12), MIN = 60000, ago = (ms) => timeAgo(ms, now);
const ask = (l, tabs, min, name = "North zone") => { useDictionary(l, load(l)); try { return text.discardQuestion({ projectName: name, otherTabs: Array(tabs).fill("x"), autosavedAt: min == null ? null : now - min * MIN }, ago); } finally { useDictionary("en", null); } };
const said = (l, min) => { useDictionary(l, load(l)); try { return ago(now - min * MIN); } finally { useDictionary("en", null); } };

test("English: with and without a time, no / one / several other tabs", () => {
  assert.equal(ask("en", 0, null), "Permanently delete the recovered work for \"North zone\"? This can't be undone.");
  assert.equal(ask("en", 0, 5), "Permanently delete the recovered work for \"North zone\"? Autosaved 5 minutes ago. This can't be undone.");
  assert.equal(ask("en", 1, 1), "Permanently delete the recovered work for \"North zone\" and 1 other unsaved tab? Autosaved 1 minute ago. This can't be undone.");
  for (const n of [2, 3, 12]) assert.equal(ask("en", n, null), `Permanently delete the recovered work for "North zone" and ${n} other unsaved tabs? This can't be undone.`);
});
test("every other language: no English word in any version, the count and the time are in it, one has its own form", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    for (const n of [0, 1, 2, 3, 10, 11, 25]) for (const min of [null, 0, 1, 2, 5, 45, 60, 120, 47 * 60, 5000]) {
      const q = ask(l, n, min);
      assert.doesNotMatch(q, /\b(autosaved|other|unsaved|tabs?|hours|ago|delete|undone)\b|[{}]|undefined/i, `${l} ${n} ${min}: ${q}`);
      if (n > 2) assert.ok(q.includes(String(n)), `${l}: ${q}`);
      if (min != null) assert.ok(q.includes(said(l, min)), `${l}: ${q}`);
    }
    assert.notEqual(ask(l, 1, null), ask(l, 2, null).replace("2", "1"), `${l}: one tab and two tabs differ by more than the number`);
  }
});
test("Arabic: its forms for two, 3 to 10, and 11 and more, for the tabs and for the time", () => {
  assert.match(ask("ar", 1, null), /وتبويب آخر غير محفوظ/); assert.match(ask("ar", 2, null), /وتبويبين آخرين غير محفوظين/); assert.match(ask("ar", 3, null), /و3 تبويبات أخرى غير محفوظة/); assert.match(ask("ar", 11, null), /و11 تبويبًا آخر غير محفوظ/);
  assert.deepEqual([1, 2, 5, 11, 60, 120, 300].map((m) => said("ar", m)), ["قبل دقيقة واحدة", "قبل دقيقتين", "قبل 5 دقائق", "قبل 11 دقيقة", "قبل ساعة واحدة", "قبل ساعتين", "قبل 5 ساعات"]);
  assert.deepEqual(["es", "pt", "fr"].map((l) => [said(l, 1), said(l, 5), said(l, 120)]), [["hace 1 minuto", "hace 5 minutos", "hace 2 horas"], ["há 1 minuto", "há 5 minutos", "há 2 horas"], ["il y a 1 minute", "il y a 5 minutes", "il y a 2 heures"]]);
});
test("a project name in Latin letters keeps its own order in the Arabic question and in the Arabic banner", () => {
  const name = "North zone (rev. 2)", ar = load("ar");
  for (const n of [0, 1, 2, 3, 11]) assert.ok(ask("ar", n, 5, name).includes(`«\u2068${name}\u2069»`), String(n));
  assert.ok(ar["Recovered unsaved work from a previous session — \"{name}\""].includes("«\u2068{name}\u2069»"));
  assert.equal(load("pt")[" (autosaved {when})"], " (salvamento automático: {when})", "the banner read \"em há 5 minutos\"");
});
