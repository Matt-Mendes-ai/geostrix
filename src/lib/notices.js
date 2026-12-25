// TASKS.csv #390 — notice severity. Notices used to be plain strings in caption grey, with severity only
// regex-guessed for aria-live, so a failed export looked exactly like "Loaded 37 holes" and vanished after
// 5 s. A notice may now be { text, level: "error" | "info" }; plain strings still work (the ~150 existing
// call sites), and for those the old wording test decides — explicit levels win.
import { t } from "./i18n.js"; // TASKS.csv #786

const ERROR_RE = /couldn'?t|can'?t|cannot|failed|error|unable|invalid|unsupported|only \./i;

// TASKS.csv #739 — a thrown Error pushed as it is is an error whatever its wording: 84 % of the app's thrown messages
// contain none of ERROR_RE's words. The layering: IPC wrappers (desktop.js) return { ok, error }; src/lib throws; the UI
// turns a caught error into errorNotice(...) (or pushes the Error itself).
export const noticeText = (n) => (typeof n === "string" ? n : n instanceof Error ? n.message : n?.text ?? "");
export const noticeLevel = (n) => (n instanceof Error ? "error" : (n && typeof n === "object" && n.level) || (ERROR_RE.test(noticeText(n)) ? "error" : "info"));
export const errorNotice = (text, more = null) => (more ? { text, level: "error", more } : { text, level: "error" }); // more: TASKS.csv #3986 — the details behind More
// TASKS.csv #5351 — a notice() whose words the pattern does not know, saying something asked for did not happen (or is missing from it)
export const asFailure = (n) => ({ ...n, level: "error" });
export const infoNotice = (text) => ({ text, level: "info" });

// TASKS.csv #5707 — what the box over the 3D view shows of a long message (the rest on Details): the run's own short line (`brief`), else the first sentence,
// cut at a word when that is long too. null: show it all (it is short, or an error, which says what to do).
export const BRIEF_MAX = 140;
const SHORT_WORD = /(?:^|[\s("])(?:e\.g|i\.e|etc|vs|approx|ca|no|cf|p\. ?ej|ex|\p{Lu})$/u;
export function noticeBrief(n) {
  const text = String(noticeText(n));
  if (text.length <= BRIEF_MAX || noticeLevel(n) === "error") return null;
  if (n?.brief) return n.brief;
  for (const m of text.matchAll(/[.!?؟]["”»)]?(?=\s)|(?=\n)/gu)) {
    const end = m.index + m[0].length;
    if (end > BRIEF_MAX) break;
    if (end > 0 && !SHORT_WORD.test(text.slice(0, m.index))) return text.slice(0, end);
  }
  return `${text.slice(0, text.lastIndexOf(" ", BRIEF_MAX - 1)).replace(/[\s,;:—-]+$/u, "")}…`;
}
// TASKS.csv #5351 — which message the pop-up over the view shows, as `list` replaces `prev` (null: the view has just opened). Within one batch
// (no click, key or drop since, and within BATCH_MS) an error wins over an info, whichever came last: '2 collars skipped' is not replaced by
// 'Loaded 3 collars'. A later, separate success replaces it as before. `shown` is what is up now ({ level, at, actions }); null returns: keep it.
export const BATCH_MS = 10000;
export function pickToast(prev, list, shown, now, actions) {
  if (!list.length) return null;
  const left = new Map();
  for (const n of prev || []) left.set(n, (left.get(n) || 0) + 1);
  let fresh = prev ? list.filter((n) => !(left.get(n) > 0 && left.set(n, left.get(n) - 1))) : [];
  if (!fresh.length) fresh = list.slice(-1);
  const n = [...fresh].reverse().find((x) => noticeLevel(x) === "error") ?? fresh[fresh.length - 1];
  const held = shown?.level === "error" && shown.actions === actions && now - shown.at < BATCH_MS;
  return held && noticeLevel(n) !== "error" ? null : n;
}
// TASKS.csv #4229 — the lines of a long notice: all of them when together they are no more than `max` words, else the first lines up to `keep` words
// (at least one) and the rest, for the notice's More fold
export function splitNoticeLines(lines, max = 60, keep = 40) {
  const words = (s) => String(s).split(/\s+/).filter(Boolean).length;
  if (lines.reduce((n, s) => n + words(s), 0) <= max) return { head: lines, tail: [] };
  let n = 0, k = 0;
  while (k < lines.length && (k === 0 || n + words(lines[k]) <= keep)) { n += words(lines[k]); k++; }
  return { head: lines.slice(0, k), tail: lines.slice(k) };
}
// TASKS.csv #786 — a notice in the interface language: the text is translated (English key, {name} placeholders, see
// lib/i18n.js), but its severity is judged on the ENGLISH wording, which is what ERROR_RE knows ("couldn't", "failed"…).
export const notice = (text, vars) => {
  const english = vars ? String(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : String(text);
  return { text: t(text, vars), level: ERROR_RE.test(english) ? "error" : "info" };
};
// TASKS.csv #821 — more (already translated) text after a notice: notice() returns an object, so `notice(...) + "..."`
// would print "[object Object]..." (it did, in the #817 "Model from the map" summary)
export const appendNotice = (n, extra) => (extra ? { ...n, text: n.text + extra } : n);
// TASKS.csv #4034 (#4015 guided modelling) — a failure notice tagged with its cause, its text untouched: the guide reads `code` and `detail`
// and offers the Next buttons for it (lib/guide/guideFailures.js nextFor). A string is turned into a notice object so it can carry them.
export const withCode = (n, code, detail = null) => ({ ...(typeof n === "string" ? { text: n, level: noticeLevel(n) } : n), code, ...(detail ? { detail } : {}) });
// TASKS.csv #3114 — a notice that stands for the latest result of one check: the list without the earlier notices of that tag, then the new
// one(s), tagged. A topology check's 'found 3 violation(s)' stayed on screen after a later check passed. Generic: any handler whose result
// replaces its last one can use a tag of its own. Strings and Errors are turned into notice objects so they can carry the tag.
export function replaceNotices(list, tag, next) {
  const kept = (list || []).filter((n) => !(n && typeof n === "object" && !(n instanceof Error) && n.tag === tag));
  const add = (Array.isArray(next) ? next : [next]).filter((n) => n != null).map((n) => (typeof n === "string" ? { text: n, level: noticeLevel(n), tag } : n instanceof Error ? { text: n.message, level: "error", tag } : { ...n, tag }));
  return [...kept, ...add];
}
