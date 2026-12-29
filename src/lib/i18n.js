// TASKS.csv #786 — the interface in Spanish and Portuguese. The English text is the key: t("Data QC") looks it up in the
// chosen language's dictionary (src/locales/<lang>.json) and falls back to the English itself, so an untranslated string
// still reads correctly and the code stays readable. {name} placeholders are filled from `vars`.
// The dictionary is loaded once before the first render (its own small chunk, not in the startup bundle); a change of
// language re-mounts the app UI (setLanguage below). The choice is a per-computer preference (localStorage, like the
// sidebar widths), defaulting to the system language.
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "pt", name: "Português (Brasil)" },
  { code: "fr", name: "Français" }, // TASKS.csv #788
  { code: "ar", name: "العربية" }, // TASKS.csv #788 — right to left
];
const KEY = "geostrix.language";
let dict = null;
let current = "en";

export function systemLanguage(navLang) {
  const l = String(navLang || "").toLowerCase();
  return l.startsWith("es") ? "es" : l.startsWith("pt") ? "pt" : l.startsWith("fr") ? "fr" : l.startsWith("ar") ? "ar" : "en";
}

export function savedLanguage() {
  try { const v = localStorage.getItem(KEY); if (LANGUAGES.some((x) => x.code === v)) return v; } catch { /* storage unavailable */ }
  return systemLanguage(typeof navigator !== "undefined" ? navigator.language : "");
}

const loaders = { es: () => import("../locales/es.json"), pt: () => import("../locales/pt.json"), fr: () => import("../locales/fr.json"), ar: () => import("../locales/ar.json") };
export const RTL = new Set(["ar"]); // written right to left: the page gets dir="rtl"

// TASKS.csv #3625 (Fireweed rehearsal) — numbers in the interface language's format: a Brazilian or French reader read 'n 32,426' as 32.4. fmtNum(n, options) is the one explicit formatter for a number SHOWN
// to the user in the interface: es 32.426, pt-BR 32.426, fr 32 426, ar Western digits (the rehearsal read them as right); English keeps the system's format. It is never used by a file writer (CSV, KMZ,
// DXF, report, SQL, clipboard): those keep their fixed format, and a bare toLocaleString() is NOT changed (an earlier global wrap of it was withdrawn: it would have written '1.234,5' into files).
export const NUMBER_LOCALES = { es: "es", pt: "pt-BR", fr: "fr", ar: "ar-u-nu-latn" };
export function fmtNum(n, options) {
  const v = typeof n === "number" ? n : Number(n);
  return v.toLocaleString(NUMBER_LOCALES[current], options);
}

let numbers = null; // TASKS.csv #5857 — lib/ltrNumbers.js, once a right-to-left language was chosen
async function numbersLtr() {
  try { if (RTL.has(current)) numbers ??= await import("./ltrNumbers.js"); numbers?.watchNumbers(RTL.has(current)); } catch { /* the numbers stay as the browser orders them */ }
}

// Before the first render: load the dictionary of the saved (or system) language. Never throws: a language that does not load leaves the one on the screen, at the start English.
// TASKS.csv #6049 — language, words and page change together, once the words are there, and only for the last language asked for: two quick choices left English chosen with Arabic words.
let asked = 0;
export async function initLanguage(code = savedLanguage()) {
  const mine = ++asked, next = loaders[code] ? code : "en";
  let words = null, loaded = true;
  if (next !== "en") try { words = (await loaders[next]()).default; } catch { loaded = false; }
  if (mine !== asked) return current;
  if (loaded) { current = next; dict = words; }
  if (typeof document !== "undefined") { document.documentElement.lang = current === "pt" ? "pt-BR" : current; document.documentElement.dir = RTL.has(current) ? "rtl" : "ltr"; }
  await numbersLtr();
  return current;
}

export const currentLanguage = () => current;
export const currentDictionary = () => dict; // TASKS.csv #865 — handed to the explicit surface worker

// For tests (and the dictionary checks): use this dictionary directly.
export function useDictionary(code, d) { current = code; dict = d; }
// TASKS.csv #5760 — fn run with no dictionary, for text that goes into a file (English in every language). fn must be synchronous: the language is
// put back before anything else can read t()
export function inEnglish(fn) { const was = [current, dict]; current = "en"; dict = null; try { return fn(); } finally { [current, dict] = was; } }

// Dev builds only: every key the dictionary lacks is collected in window.__i18nMissing, so a walk through the app in
// Spanish lists the text that arrives at t() at run time (props, tables) and that no literal scan can find.
const missing = typeof window !== "undefined" && import.meta.env?.DEV ? (window.__i18nMissing = new Set()) : null;

export function t(text, vars) {
  let out = text;
  if (dict && typeof text === "string") { const tr = dict[text]; if (tr) out = tr; else if (missing && /[A-Za-z]{2}/.test(text)) missing.add(text); }
  if (vars && typeof out === "string") out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (vars[k] === false ? "" : String(vars[k])) : m) /* TASKS.csv #1290 — a `cond && text` placeholder printed "false" (#1165) */);
  return out;
}

// Switching: the new dictionary is loaded, then listeners (main.jsx's root) re-mount the app UI under a new key. The
// project lives in the store ABOVE that key, so nothing unsaved is lost (a window reload would have dropped it).
const listeners = new Set();
export function onLanguageChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export async function setLanguage(code) {
  const save = (l) => { try { localStorage.setItem(KEY, l); } catch { /* storage unavailable: the choice lasts this session only */ } };
  save(code);
  const mine = asked + 1; // initLanguage's number for this choice
  await initLanguage(code);
  if (mine !== asked) return; // #6049: another language was chosen meanwhile, and that one tells the app
  if (current !== code) save(current); // it did not load
  window.desktop?.setLanguage?.(current); // the native menu follows
  listeners.forEach((fn) => fn(current));
}
