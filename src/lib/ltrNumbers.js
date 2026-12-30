// TASKS.csv #5857 — right to left turns numbers round: "20–45 m" read "45–20", "8 / 44" read "44 / 8", "-1" read "1-", a date and a location back to front.
// Loaded for Arabic only (lib/i18n.js). A pair, range, size, location, signed number or date is set left to right with U+2066 … U+2069 in the text ON THE PAGE, never in the
// strings: files, names, saved projects, keys and searches never hold a mark. One plain number, a hole id, a file name and a version already read right and are left alone.
import { noMarks } from "./pageText.js";

const UNIT = "(?:\\s?(?:°(?: ?[NSEW])?|[%‰]|[A-Za-zµ][A-Za-z²³/]{0,5}(?![A-Za-z])))?", NUM = "[<>≤≥≈~±]?[-−+]?\\d[\\d,.]*" + UNIT;
// #6042: a percentage or an angle after an Arabic word ("%84", "°60"), a limit there ("<0.005" had its sign turned round and at the other end), and a Latin name or list ending in % ("%Mt%, PY"): one run up to the %, unless Latin goes on after it, which reads right already
const AR = "\\u0600-\\u06FF", PERCENT = "(?<![A-Za-z][^" + AR + "]*)(?:[<>≤≥≈~±]\\s?[-−+]?\\d[\\d,.]*" + UNIT + "|\\d[\\d,.]*\\s?[%‰°])", NAME = "[A-Za-z](?:[\\w .,/+%-]|\\([^()" + AR + "]*\\)){0,120}(?<=[\\w)] ?)%(?!\\s*[,;/+-]?\\s*[(A-Za-z\\d])";
// #5952: Arabic parts a location's two halves (N or S, then E or W) with its own comma; anywhere else that comma parts two clauses. A lone "10.4°S" after an Arabic word turned round too.
const LTR = new RegExp(`(?<![\\w.,:/°×–—→-])(?<!\\u2066[^\\u2069]*)(?:${NUM}(?:(?:\\s?[–—/×→±]\\s?|\\s?-\\s?|(?<=°(?: ?[NSEW])?), ?|(?<=° ?[NS])، ?(?=\\d[\\d.,]*° ?[EW]))${NUM})+|[-−+]\\d[\\d,.]*(?:\\s?[°%‰])?|\\d[\\d,.]*° ?[NSEW]|${PERCENT}|${NAME})(?!\\w)`, "g");

export const ltrNumbers = (s) => markRun([s])[0];

// the texts of neighbouring text nodes, read as one ("{from}–{to}" is three nodes): the marks go into the nodes where a pair starts and ends
export function markRun(texts) {
  const all = texts.join(""), put = [];
  if (/[\d%]/.test(all)) for (const m of all.matchAll(LTR)) put.push([m.index, "\u2066"], [m.index + m[0].length, "\u2069"]);
  if (!put.length) return texts;
  let at = 0, k = 0;
  return texts.map((t) => {
    const start = at; let out = "", from = 0;
    at += t.length;
    // an opening mark belongs to the node its first character is in, a closing one to the node of its last
    for (; k < put.length && (put[k][1] === "\u2066" ? put[k][0] < at : put[k][0] <= at); k++) { const i = put[k][0] - start; out += t.slice(from, i) + put[k][1]; from = i; }
    return out + t.slice(from);
  });
}

// TASKS.csv #5867 — app.css gives a name cut with "…", and an option, the direction of its first letter. A text that goes on in Arabic after a Latin word ("Pearson على …") is
// an Arabic one, and an Arabic name in a <bdi> gives the box around it no letter: data-stays-rtl on the page keeps both right to left. The same places as in app.css.
export const CUT_NAMES = '[style*="ellipsis"], .ge-status-name, .ge-status-crs, .ge-credit, .tl-pick > span, .tl-chip > span, .tl-ticks label > span, .tl-head small, .cp-head b, .tl-in, .tl-lrow > input, .tl-item > button, .sp-row-name > span, .sp-two > small, .mc-name, .lg-name, .mg-cap, .gs-mapcard-row > span:nth-child(2)';
const CUT = "option, " + CUT_NAMES, LETTER = /\p{L}/u, ARABIC = /^[^\p{L}]*\p{Script=Arabic}/u, MIXED = /^[^\p{L}]*\p{Script=Latin}.*\p{Script=Arabic}/su;
export const staysRtl = (text, inBdi = false) => MIXED.test(text) || (inBdi && ARABIC.test(text));
function markStays(el) {
  const cut = el?.closest(CUT);
  if (!cut) return;
  const w = document.createTreeWalker(cut, 4 /* text */);
  let n = w.nextNode();
  while (n && !LETTER.test(n.data)) n = w.nextNode(); // the first text with a letter decides
  cut.toggleAttribute("data-stays-rtl", !!n && staysRtl(n.data, !!n.parentElement.closest("bdi")));
}

const NEVER = "svg, canvas, script, style, textarea, [contenteditable]", LIMIT = NEVER + ", [dir]";
const reads = (el) => { const s = el?.closest(LIMIT); return !!el && !(el.tagName === "OPTION" && !el.hasAttribute("value")) /* its text is its value */ && (!s || (!s.matches(NEVER) && s.getAttribute("dir") !== "ltr")); }; // a figure and a dir="ltr" part read left to right already
const wrote = new WeakMap(); // text node -> [what the app wrote, what the page shows]
const plain = (n) => { const w = wrote.get(n); return w && w[1] === n.data ? w[0] : n.data; };

function markIn(el) {
  let run = [];
  const flush = () => {
    if (run.length) { const texts = run.map(plain), shown = markRun(texts); run.forEach((n, i) => { if (n.data !== shown[i]) { n.data = shown[i]; } if (shown[i] !== texts[i]) wrote.set(n, [texts[i], shown[i]]); else wrote.delete(n); }); }
    run = [];
  };
  for (let n = el.firstChild; n; n = n.nextSibling) { if (n.nodeType === 3) run.push(n); else if (n.nodeType === 1) flush(); }
  flush();
}

function markUnder(root) {
  const seen = new Set();
  const add = (el) => { if (seen.has(el)) return; seen.add(el); if (reads(el)) markIn(el); };
  if (root.nodeType === 3) { add(root.parentElement); markStays(root.parentElement); return; }
  if (root.nodeType !== 1) return;
  add(root);
  const w = document.createTreeWalker(root, 4 /* text */);
  for (let n; (n = w.nextNode());) { if (/[\d%]/.test(n.data) || wrote.has(n)) add(n.parentElement); if (staysRtl(n.data, n.parentElement?.tagName === "BDI")) markStays(n.parentElement); }
}

// what is copied from the page is plain text again
function onCopy(e) {
  const s = window.getSelection();
  if (e.defaultPrevented || !e.clipboardData || noMarks(s) === String(s)) return;
  const box = document.createElement("div");
  for (let i = 0; i < s.rangeCount; i++) box.append(s.getRangeAt(i).cloneContents());
  e.clipboardData.setData("text/plain", noMarks(s));
  e.clipboardData.setData("text/html", noMarks(box.innerHTML));
  e.preventDefault();
}

// another language was chosen: the words the app wrote stand there again
function unmark() {
  const w = document.createTreeWalker(document.documentElement, 4 /* text */);
  for (let n; (n = w.nextNode());) { const s = plain(n); if (s !== n.data) n.data = s; wrote.delete(n); }
}

let watcher = null;
export function watchNumbers(on) {
  if (watcher) { watcher.disconnect(); watcher = null; document.removeEventListener("copy", onCopy); unmark(); }
  if (!on || typeof MutationObserver === "undefined") return;
  // before the next paint, so nothing is seen to jump
  watcher = new MutationObserver((records) => {
    const done = new Set();
    for (const r of records) {
      if (!done.has(r.target)) { done.add(r.target); if (r.type === "characterData") markUnder(r.target); else { if (reads(r.target)) markIn(r.target); markStays(r.target); } }
      for (const n of r.addedNodes) if (n.nodeType === 1 && n.isConnected && !done.has(n)) { done.add(n); markUnder(n); }
    }
    watcher?.takeRecords(); // our own
  });
  document.addEventListener("copy", onCopy);
  watcher.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  markUnder(document.body);
}
