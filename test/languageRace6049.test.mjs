// TASKS.csv #6049 — two languages chosen in quick succession: the last choice wins, its words and the setting together, whichever dictionary loads first and also when one does not load. Choosing Arabic
// and then English at once left English chosen with Arabic words, and the figures of a page out of order. lib/i18n.js itself, with dictionaries this test lets through one by one.
import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, stop } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), WORDS = { es: "Modelos", pt: "Modelos (pt)", fr: "Modèles", ar: "النماذج" };
const { outputFiles: [{ text: code }] } = await build({ entryPoints: [path.join(root, "src/lib/i18n.js")], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{ name: "slow", setup(b) { b.onResolve({ filter: /locales\/\w+\.json$/ }, (a) => ({ path: `./${path.basename(a.path, ".json")}.mjs`, external: true })); } }] });
await stop();
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 3)); };

// a fresh app: load(lang) and fail(lang) end the wait of a dictionary
async function app(saved) {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-lang-")), gates = (globalThis.__gates = {}), store = saved ? { "geostrix.language": saved } : {}, menu = [], told = [];
  writeFileSync(path.join(dir, "i18n.mjs"), code);
  for (const [l, w] of Object.entries(WORDS)) { gates[l] = {}; gates[l].wait = new Promise((ok, no) => { gates[l].ok = ok; gates[l].no = no; }); gates[l].wait.catch(() => {}); writeFileSync(path.join(dir, `${l}.mjs`), `await globalThis.__gates.${l}.wait; export default { Models: ${JSON.stringify(w)} };`); }
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }; globalThis.window = { desktop: { setLanguage: (l) => menu.push(l) } }; globalThis.document = { documentElement: {} };
  const I = await import(pathToFileURL(path.join(dir, "i18n.mjs")).href); I.onLanguageChange((l) => told.push([l, I.t("Models")]));
  const now = () => ({ language: I.currentLanguage(), words: I.t("Models"), page: `${globalThis.document.documentElement.lang} ${globalThis.document.documentElement.dir}` });
  const is = (l, note) => { assert.deepEqual(now(), { language: l, words: WORDS[l] ?? "Models", page: `${l === "pt" ? "pt-BR" : l} ${l === "ar" ? "rtl" : "ltr"}` }, note); assert.equal(store["geostrix.language"], l, `${note ?? ""}: the setting`); };
  return { I, menu, told, store, now, is, load: async (l) => { gates[l].ok(); await settle(); }, fail: async (l) => { gates[l].no(new Error("offline")); await settle(); } };
}
test.after(() => { for (const k of ["localStorage", "window", "document", "__gates"]) delete globalThis[k]; });

test("Arabic, then English at once: English, in words, page, setting and menu, also once the Arabic words arrive", async () => {
  const a = await app(); await a.I.initLanguage("en"); const first = a.I.setLanguage("ar"), second = a.I.setLanguage("en"); await second; a.is("en");
  await a.load("ar"); await first; a.is("en", "after the late dictionary"); assert.equal(a.menu.at(-1), "en"); assert.deepEqual(a.told, [["en", "Models"]], "the page is drawn again once, for the last choice");
});

test("two languages with words: the last wins whichever loads first", async () => {
  for (const order of [["es", "fr"], ["fr", "es"], ["ar", "pt"], ["pt", "ar"]]) for (const loads of [order, [...order].reverse()]) {
    const a = await app(), [one, two] = order; await a.I.initLanguage("en"); const all = [a.I.setLanguage(one), a.I.setLanguage(two)]; for (const l of loads) await a.load(l); await Promise.all(all);
    a.is(two, `${one}, ${two}; ${loads[0]} loads first`); assert.deepEqual(a.menu, [two]); assert.deepEqual(a.told, [[two, WORDS[two]]]);
  }
});

test("while words load the page stays whole in the language it is in", async () => {
  const a = await app("fr"); const start = a.I.initLanguage(); await a.load("fr"); await start; a.is("fr");
  const next = a.I.setLanguage("ar"); await settle(); const { language, words, page } = a.now(); assert.deepEqual([language, words, page], ["fr", "Modèles", "fr ltr"]); await a.load("ar"); await next; a.is("ar");
});

test("a first choice that does not load changes nothing of the last one", async () => {
  const a = await app(); await a.I.initLanguage("en"); const all = [a.I.setLanguage("ar"), a.I.setLanguage("es")]; await a.load("es"); await a.fail("ar"); await Promise.all(all); a.is("es"); assert.equal(a.menu.at(-1), "es");
});

test("a last choice that does not load leaves the language on the screen, and the setting says that one", async () => {
  const a = await app("fr"); const start = a.I.initLanguage(); await a.load("fr"); await start;
  const all = [a.I.setLanguage("es"), a.I.setLanguage("ar")]; await a.fail("ar"); await a.load("es"); await Promise.all(all); a.is("fr"); assert.equal(a.menu.at(-1), "fr"); assert.deepEqual(a.told, [["fr", "Modèles"]]);
  const back = a.I.setLanguage("en"); await back; a.is("en", "and the next choice works");
});

test("a dictionary that does not load at the start: English, and the choice is kept for the next start", async () => {
  const a = await app("pt"); const start = a.I.initLanguage(); await a.fail("pt"); assert.equal(await start, "en"); assert.deepEqual(a.now(), { language: "en", words: "Models", page: "en ltr" }); assert.equal(a.store["geostrix.language"], "pt");
});
