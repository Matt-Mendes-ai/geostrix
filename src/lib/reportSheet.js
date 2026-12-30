// TASKS.csv #6001 — the project report's Layout pages: a title, one line and Layout's own tables, one under the other above the data credit; a table that does not fit goes on on the next page.
// TASKS.csv #6094 — every page after the first has a line of its own: project, date, page, "Not a resource estimate". TASKS.csv #6091 — reportAgain() puts the report of today into the pages an
// older one is on, and keeps what the person changed or added there. Pure apart from the text measure (lib/collarTable.js measureTableText), which is given.
import { pagePx, pageFormatOf } from "./pageFormats.js";
import { CREDIT_TEXT, creditsElement, PAGE_MARGIN, textLines, withCreditPages } from "./creditLine.js";
import { wrappedTable } from "./collarTable.js";
import { printPx } from "./theme.js";
import { own } from "./bidiText.js";

const PT = 9, GAP = 20, TITLE_H = 34, HEAD_Y = 26, HEAD_PX = 11;
// one table's heights at its width w and text size pt -> { fs, head, rows: [px] }: head, the title, the column names and the frame. The column is measured 5 % narrower than it is: the page wraps by itself
export function tableHeights(t, w, measure, pt = PT) {
  const { fs, widths } = wrappedTable({ ...t, fsPx: printPx(pt), widthPx: w - 14, measure }), pad = Math.round(fs * 0.5), v = 2 * Math.round(fs * 0.25) + 1;
  const lines = (s, j, bold) => textLines(s, 0.95 * widths[j] - 2 * pad, fs, (x) => measure(x, fs, bold)), most = (r, bold) => t.wrapCols.reduce((n, j) => Math.max(n, lines(r[j], j, bold)), 1);
  return { fs, head: Math.ceil(printPx(pt + 2) * 1.35 + 4 + 14 + 1.2 * fs * (t.wrapHead ? most(t.columns, true) : 1) + v), rows: t.rows.map((r) => Math.ceil(most(r, false) * 1.2 * fs + v)) };
}
const noteHeight = (note, w, pt) => (String(note || "").trim() ? 4 + 1.35 * printPx(Math.max(5, pt - 1)) * textLines(note, 0.95 * (w - 14), printPx(Math.max(5, pt - 1))) : 0);
const sum = (a) => a.reduce((n, v) => n + v, 0);
// how many rows from i on go into `room` px; never one row alone on the page after
function rowsIn(heights, i, room) {
  let used = heights.head, n = i;
  while (n < heights.rows.length && used + heights.rows[n] <= room) used += heights.rows[n++];
  if (n === heights.rows.length - 1 && n - i > 2) used -= heights.rows[--n];
  return { n, used };
}
const at = (el) => [el.x, el.y, el.w, el.fontPt ?? el.fontSize];
const placed = (el) => ({ ...el, at: at(el) }); // where GeoStrix put it: moved or made larger since, it is the person's (#6091)
const words = (id, y, w, fontSize, text, part, run) => placed({ id, type: "text", x: PAGE_MARGIN, y, w, fontSize, text: own(text) /* in Arabic its full stop stood in front of it: the page is laid out from the left */, made: own(text), part, run });
const tableOf = (t, from, n, rest) => ({ type: "table", source: "static", report: true, part: t.part, title: t.title, made: t.title, columns: t.columns, align: t.align, wrapCols: t.wrapCols, wrapHead: t.wrapHead || undefined, rows: t.rows.slice(from, n), fitRows: from > 0 || n < t.rows.length ? t.rows : undefined, ...rest });
const footOf = (format, credit) => (credit ? creditsElement(format, credit).y : pagePx(format).h - PAGE_MARGIN) - 12;

// tables: reportTables(…); line(n, of), head(n, of): the sentence under the title and the line of every later page; credit: the data credit as it prints; from: what the tables are a copy of;
// basis: what the report was made from (components/reportFacts.js) -> [{ elements }], one per page. pageOne: how many pages stand before these (a report made again that needs more)
export function reportPages({ tables, line, head, format, credit = "", from, stamp = 0, basis, measure, pageOne = 0 }) {
  const w = pagePx(format).w - 2 * PAGE_MARGIN, foot = footOf(format, credit), pages = [], later = HEAD_Y + textLines(head?.(88, 88), w, HEAD_PX) * 15 + 8, parts = tables.map((t) => t.part), measureOf = (t) => t.measure || measure;
  let els, y;
  const start = () => { els = []; y = pages.length || pageOne ? (head ? later : PAGE_MARGIN) : 30 + TITLE_H + textLines(line(88, 88), w, 12) * 16 + 12; pages.push({ elements: els }); };
  start();
  tables.forEach((t, k) => {
    const pt = t.pt || PT, h = tableHeights(t, w, measureOf(t), pt), noteH = (piece) => noteHeight(t.notes?.[piece], w, pt), all = h.head + sum(h.rows) + noteH(0);
    if (els.length && y + all > foot && later + all <= foot) start(); // a table that fits on one page stays on one page
    for (let i = 0, piece = 0; i < t.rows.length; piece++) {
      let { n, used } = rowsIn(h, i, foot - y - noteH(piece));
      if (n === i && els.length) { start(); piece--; continue; } // no room for a single row here
      if (n === i) used += h.rows[n++];
      els.push(placed(tableOf(t, i, n, { id: `table_${stamp}_${t.part || k}_${piece}`, from, run: stamp, piece, parts, basis, x: PAGE_MARGIN, y: Math.round(y), w, fontPt: pt, frameWidth: 1 })));
      y += used + noteH(piece) + GAP; i = n;
      if (i < t.rows.length) start();
    }
  });
  if (!pageOne) pages[0].elements.unshift({ id: "title", type: "title", x: PAGE_MARGIN, y: 30, text: "{project}", w }, words(`text_${stamp}`, 30 + TITLE_H, w, 12, line(1, pages.length), "line", stamp));
  if (head) pages.forEach((p, i) => { if (i + pageOne) p.elements.unshift(words(`head_${stamp}_${i + pageOne}`, HEAD_Y, w, HEAD_PX, head(i + 1 + pageOne, pages.length + pageOne), "head", stamp)); });
  return pages;
}

// ---- the report made again (TASKS.csv #6091; Matt, 2026-12-30: "Build as drawn")
// a report table -> { run, part, piece }. One made before #6091 has them in its id and in how many columns it has: Models 3, Their own checks 4, Planned holes 9
const OLD = { 3: "models", 4: "checks", 9: "holes" };
export function reportKey(el) {
  if (el?.type !== "table" || !el.report) return null;
  if (el.part && el.run != null) return { run: String(el.run), part: el.part, piece: el.piece || 0 };
  const [, run, , piece] = /^table_(\d+)_(\d+)_(\d+)$/.exec(String(el.id)) || [];
  return run && OLD[el.columns?.length] ? { run, part: OLD[el.columns.length], piece: Number(piece) } : null;
}
// the reports on these pages -> [{ run, basis (null: made before it was kept), pages: [page id] }]
export function reportsOn(pages) {
  const runs = new Map();
  for (const pg of pages || []) for (const el of pg.elements || []) {
    const k = reportKey(el); if (!k) continue;
    const r = runs.get(k.run) || { run: k.run, basis: el.basis || null, pages: [] };
    if (!r.pages.includes(pg.id)) r.pages.push(pg.id);
    runs.set(k.run, r);
  }
  return [...runs.values()];
}
const madeWords = (el, run) => el?.type === "text" && (el.part === "line" || el.part === "head" ? String(el.run) === run : String(el.id) === `text_${run}`);
const same = (a, b) => a?.length === b?.length && a.every((v, i) => Math.abs((v ?? 0) - (b[i] ?? 0)) < 0.5);
const inPlace = (el) => !!el.at && same(at(el), el.at);
const isCredit = (el) => el?.type === "text" && CREDIT_TEXT.test(String(el.text || ""));
// a title or a text the person typed stays. One saved before it was marked (made) is GeoStrix's when it still reads as GeoStrix writes it, but for the date
const retitled = (old, now) => (old.made != null ? old.title === old.made : now === old.title || now.startsWith(`${old.title}:`)) ? now : old.title;
const unedited = (old, now) => (old.made != null ? old.text === old.made : now.startsWith(String(old.text).slice(0, 15)) && now.includes(String(old.text).split(/\d{4}/)[1] ?? "?"));
const reworded = (old, text) => { const t = own(text); return unedited(old, t) ? { ...old, text: t, made: t } : old; };

// pages: all of the project's; run: which report; now: { tables, line, head, basis, from } of today; credit; measureOf(font family) -> a text measure; stamp: for new ids
// -> { pages, first: the page the report begins on } | null when that report is not there. A cell cannot be typed in on the page, so new rows take nothing of the person's away
export function reportAgain(pages, run, { tables, line, head, basis, from, credit = "", measureOf, stamp = Date.now() }) {
  const mine = pages.filter((pg) => (pg.elements || []).some((el) => reportKey(el)?.run === run)); if (!mine.length) return null;
  const old = new Map(), parts = tables.map((t) => t.part); let wasMade = null; // old: part -> its pieces in order [{ piece, el, page, copies: the ones the person made of it }]
  for (const pg of mine) for (const el of pg.elements) {
    const k = reportKey(el); if (k?.run !== run) continue;
    wasMade ||= el.parts;
    const l = old.get(k.part) || [], x = l.find((p) => p.piece === k.piece);
    if (x) x.copies.push({ el, page: pg }); else l.push({ piece: k.piece, el, page: pg, copies: [] });
    old.set(k.part, l);
  }
  for (const l of old.values()) l.sort((a, b) => a.piece - b.piece);
  const isReport = (el) => reportKey(el)?.run === run || madeWords(el, run), format = pageFormatOf(mine[0]);
  const others = (pg) => pg.elements.filter((el) => !isReport(el) && el.id !== "title" && !isCredit(el));
  const complete = (l) => l && l.every((x, i) => x.piece === i && !x.copies.length) && sum(l.map((x) => x.el.rows.length)) === (l[0].el.fitRows || l[0].el.rows).length;
  const asMade = !!wasMade && wasMade.every((p) => complete(old.get(p))) && mine.every((pg) => !others(pg).length && JSON.stringify(pageFormatOf(pg)) === JSON.stringify(format) && pg.elements.every((el) => !isReport(el) || inPlace(el)));
  const keep = (was, el) => ({ ...was, ...el, frameWidth: was.frameWidth ?? el.frameWidth, title: retitled(was, el.title) }), pageId = (i) => `page_${stamp}_r${i}`, base = mine[0].name || "", named = (i) => `${base} (${i + 1})`;
  const newPage = (elements, i) => withCreditPages([{ ...(mine.at(-1).batch ? { batch: mine.at(-1).batch } : mine[0].batch ? { batch: mine[0].batch } : {}), id: pageId(i), name: named(i), format: mine[0].format, elements }], credit, format)[0];
  const place = (made, gone = []) => { const lastId = mine.at(-1).id, by = new Map(made.map((pg) => [pg.id, pg])), added = made.filter((pg) => !mine.some((m) => m.id === pg.id)); return { pages: pages.flatMap((pg) => [...(gone.includes(pg.id) ? [] : [by.get(pg.id) || pg]), ...(pg.id === lastId ? added : [])]), first: made[0].id }; };

  if (asMade) { // nothing was moved or added: laid out from the start, in the same pages, with the titles, notes and looks as they are now
    const laid = reportPages({ tables: tables.map((t) => { const l = old.get(t.part); return !l ? t : { ...t, measure: measureOf(l[0].el.fontFamily), notes: Object.fromEntries(l.map((x) => [x.piece, x.el.note])) }; }), line, head, format, credit, from, stamp: Number(run), basis, measure: measureOf() });
    const made = laid.map((pg, i) => {
      const was = mine[i], elements = pg.elements.flatMap((el) => {
        if (el.type === "table") { const l = old.get(el.part), x = l?.find((o) => o.piece === el.piece); if (x) return [keep(x.el, el)]; if (!l) return [el]; const { note: _note, locked: _locked, ...look } = l[0].el; return [keep(look, el)]; }
        const has = was?.elements.find((o) => (el.type === "title" ? o.id === "title" : madeWords(o, run)));
        return has ? [el.type === "title" ? has : reworded({ ...has, id: el.id }, el.text)] : was ? [] /* deleted on the page: it stays so */ : [el];
      });
      return was ? { ...was, elements: [...elements, ...was.elements.filter(isCredit)] } : newPage(elements, i);
    });
    return place(made, mine.slice(made.length).map((pg) => pg.id));
  }

  // moved, resized or with something of the person's beside it: every table stays where it is and as wide as it is; what no longer fits there goes on on a page after
  const over = (el) => { const k = reportKey(el); return k?.run === run && !parts.includes(k.part); }; // the last planned hole is gone: so is its table
  const next = new Map(mine.map((pg) => [pg.id, pg.elements.filter((el) => !over(el))])), rest = [], w = pagePx(format).w - 2 * PAGE_MARGIN;
  for (const t of tables) {
    const slots = old.get(t.part);
    if (!slots) { if (!wasMade?.includes(t.part)) rest.push(t); continue; } // deleted by the person: it stays deleted
    let i = 0;
    slots.forEach(({ el, page, copies }, k) => {
      const pt = el.fontPt || PT, box = el.w || w, heights = (table) => tableHeights(table, box, measureOf(el.fontFamily), pt), h = heights(t), was = heights({ ...el, wrapCols: el.wrapCols || [] });
      const noteH = noteHeight(el.note, box, pt), bottom = el.y + was.head + sum(was.rows), below = page.elements.filter((e) => e !== el && !isCredit(e) && Number.isFinite(e.y) && e.y >= bottom - 6 && (e.x ?? 0) < el.x + box && (e.x ?? 0) + (e.w || 40) > el.x).map((e) => Math.max(e.y - GAP / 2, bottom + noteH + 1)) /* never less than it takes now */;
      let { n } = rowsIn(h, i, below.reduce((a, b) => (b < a ? b : a), footOf(pageFormatOf(page), credit)) - el.y - noteH);
      if (n === i && i < t.rows.length) n = i + 1;
      const now = i < n ? tableOf(t, i, n, { from, run, piece: k, parts, basis }) : null;
      for (const x of [{ el, page }, ...copies]) next.set(x.page.id, next.get(x.page.id).flatMap((e) => (e !== x.el ? [e] : now ? [keep(e, now)] : [])));
      i = n;
    });
    if (i < t.rows.length) { const { note: _note, locked: _locked, x: _x, y: _y, w: _w, at: _at, ...look } = slots.at(-1).el; rest.push({ ...t, rows: t.rows.slice(i), all: t.rows, look, pt: slots.at(-1).el.fontPt, first: slots.length }); }
  }
  const empty = (pg) => pg !== mine[0] && !next.get(pg.id).some((el) => reportKey(el)) && !next.get(pg.id).some((el) => (isReport(el) ? el.made != null && el.text !== el.made : !isCredit(el)));
  const gone = mine.filter(empty).map((pg) => pg.id), kept = mine.filter((pg) => !gone.includes(pg.id));
  const more = !rest.length ? [] : reportPages({ tables: rest, line, head, format, credit, from, stamp, basis, measure: measureOf(), pageOne: kept.length }).map((pg, i) => newPage(pg.elements.map((el) => {
    if (el.type !== "table") return { ...el, run };
    const r = rest.find((x) => x.part === el.part), now = { ...el, run, piece: (r.first || 0) + el.piece, parts, ...(r.all ? { fitRows: r.all } : {}) };
    return r.look ? keep(r.look, now) : now;
  }), kept.length + i));
  if (!wasMade && head) for (const pg of kept.slice(1)) if (next.get(pg.id).every((el) => (el.y ?? 0) >= PAGE_MARGIN)) next.get(pg.id).unshift(words(`head_${stamp}_${pg.id}`, HEAD_Y, w, HEAD_PX, head(2, 2), "head", run)); // made before the later pages had a line of their own
  const of = kept.length + more.length, made = [...kept.map((pg, i) => ({ ...pg, elements: next.get(pg.id).map((el) => (madeWords(el, run) ? reworded(el, el.part === "head" ? head(i + 1, of) : line(1, of)) : el)) })), ...more];
  return place(made, gone);
}
