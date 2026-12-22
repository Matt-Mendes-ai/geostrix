import { median } from "./arrayStats.js"; // TASKS.csv #1114
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { decimal } from "./decimal.js";
// TASKS.csv #610 — diurnal correction of ground magnetics from base-station recordings.
//
// Found testing ARIS 40958Z (Lawyers, #600): the GEM GSM-19 walk-mag rover files carry "cormag" = 0 on every
// reading (the correction was never applied in the field file) and the survey ships the base-station recordings
// beside them (RAW/<year>/TBL/<yyyymmdd>_BaseN.tbl). Without a correction only "rawmag" could be imported, which
// carries the day's magnetic drift (tens of nT over a field day) on top of the geology.
//
// A GEM base file looks like:
//   /Gem Systems GSM-19 4021347 v7.0 ...
//   /ID 1 file 01survey.b   19 VI 21          <- day, Roman month, 2-digit year
//   /datum  54000.00                           <- the instrument's display datum, NOT a base level
//   /= time:time:ID
//   /= diurnal:real
//   /= signal:real
//   07:55:05.0  57117.85 99                    <- time, total field (nT), signal quality (0-99)
//
// The correction: corrected = raw − (base(t) − datum), base(t) interpolated linearly between the two base readings
// around the rover's time. The datum defaults to each base's MEDIAN reading for the day (the usual choice when the
// contractor's datum isn't known), so the corrected values stay in the same nT range as the raw ones. With more
// than one base station (Lawyers ran Base3 and Base4 the same day at different places, ~20 nT apart), each base's
// DEVIATION from its own median is used and the deviations are averaged where both cover — the diurnal variation
// is regional, the base levels are not.
// A rover reading outside every base's coverage, or inside a gap longer than `maxGapSec`, is NOT corrected — it is
// reported, not guessed.

const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
// TASKS.csv #1584 (review #1497, Lawyers) — GEM writes the date spaced ("19 VI 21", "16 XI 2021") or compact ("01VIII22":
// 46 of Lawyers' 52 2022 base files), and the rover header can carry an older date on another line ("/BL50 16 XI 2021",
// which the spaced-only regex took for the survey date). The longest Roman numeral is tried first so "VIII" is not "V".
const GEM_DATE = /(?:^|[\s/])(\d{1,2})\s*(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)\s*(\d{4}|\d{2})\s*$/;
const pad2 = (n) => String(n).padStart(2, "0");
export function gemDateOf(line) {
  const d = GEM_DATE.exec(String(line ?? "").trim());
  if (!d) return null;
  const day = +d[1], y = d[3].length === 2 ? 2000 + +d[3] : +d[3];
  return day >= 1 && day <= 31 ? `${y}-${pad2(ROMAN[d[2]])}-${pad2(day)}` : null;
}
// The yyyymmdd that Lawyers' files start with (20220801_Base4.tbl, 20220801_RedGreen_WalkMAG.xyz): the fallback when
// the header has no readable date, and a cross-check when it has.
export function fileNameDate(name) {
  const m = /(?:^|\D)((?:19|20)\d{2})(\d{2})(\d{2})(?!\d)/.exec(String(name ?? ""));
  if (!m) return null;
  const mo = +m[2], d = +m[3];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// "10:46:26.0" -> seconds of the day; null when the token isn't a clock time
export function parseClock(tok) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/.exec(String(tok ?? "").trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2], s = m[3] ? +m[3] : 0;
  return h < 48 && mi < 60 && s < 61 ? h * 3600 + mi * 60 + s : null;
}
export function formatClock(sec) {
  if (!Number.isFinite(sec)) return "—";
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

// #5383 — hours and minutes with the sign on both ("+05:30", "-0330", "+9.5"): India's +05:30 read as +5, the base half an hour off. null when
// the line states no offset that can be read, never the part of it that can
function utcOffsetOf(line) {
  const m = /^\/\s*UTC\s*([+-])(\d{1,4})(?::(\d\d)|[.,](\d+))?(?![\d:]|[.,]\d)/i.exec(line);
  if (!m) return null;
  let h = Number(m[2]), min = m[3] ? Number(m[3]) : m[4] ? Number(`0.${m[4]}`) * 60 : 0;
  if (m[2].length > 2) { if (m[3] || m[4]) return null; min = h % 100; h = Math.floor(h / 100); }
  const v = h + min / 60;
  return min < 60 && v <= 14 ? (m[1] === "-" && v ? -v : v) : null;
}

// GEM header facts both file kinds share: the survey date ("/ID 1 file 01survey.b 19 VI 21") and a stated UTC
// offset ("/UTC-07", written by the GPS-equipped rover). Either may be missing.
export function gemHeaderInfo(text) {
  const head = String(text).split(/\r\n|\r|\n/, 40).filter((l) => l.trim().startsWith("/"));
  let idDate = null, otherDate = null, utcOffsetH = null, instrument = null;
  for (const l of head) {
    const dt = gemDateOf(l); // #1584 — the "/ID ... file ..." line is the survey's own date; any other dated line is a fallback
    if (dt) { if (/^\/\s*ID\b/i.test(l.trim())) idDate = idDate || dt; else otherDate = otherDate || dt; }
    const u = utcOffsetOf(l.trim());
    if (u != null) utcOffsetH = u;
    if (!instrument && /gem systems|gsm-?\d+/i.test(l)) instrument = l.replace(/^\/+/, "").trim();
  }
  return { date: idDate || otherDate, dateFrom: idDate ? "id" : otherDate ? "header" : null, utcOffsetH, instrument };
}

// Reads a base-station recording: GEM .tbl / .b ("time nT sq" rows under "/" headers), or any plain text whose rows
// are "<time> <nT> [quality]" (also "<date> <time> <nT>", the date token skipped). Readings whose GEM signal quality
// is below `minQuality` are dropped (a 49 at the end of a Lawyers base file is a 3 nT dip as the sensor was packed).
export function parseBaseStation(text, { minQuality = 50, name = "" } = {}) {
  const info = gemHeaderInfo(text);
  const nameDate = fileNameDate(name); // #1584
  const samples = [];
  let lowQuality = 0, unreadable = 0;
  for (const raw of String(text).split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("/") || line.startsWith("#")) continue;
    const toks = line.split(/[\s,;]+/);
    let k = toks.findIndex((t) => parseClock(t) != null);
    if (k < 0) { unreadable++; continue; }
    const t = parseClock(toks[k]), nT = decimal(toks[k + 1]); // #5389
    if (!Number.isFinite(nT) || nT < 15000 || nT > 80000) { unreadable++; continue; } // not an Earth's-field reading
    const q = toks[k + 2] != null && /^\d+$/.test(toks[k + 2]) ? Number(toks[k + 2]) : null;
    if (q != null && q <= 99 && q < minQuality) { lowQuality++; continue; }
    samples.push({ t, nT });
  }
  if (samples.length < 2) throw new Error(tr("{v} has no base-station readings GeoStrix can read (expected rows of \"time  nT\" such as \"07:55:05.0  57117.85 99\").", { v: name || tr("This file") }));
  samples.sort((a, b) => a.t - b.t);
  return { name, ...info, date: info.date || nameDate, dateFrom: info.date ? info.dateFrom : nameDate ? "filename" : null, nameDate, samples, median: median(samples.map((s) => s.nT)), start: samples[0].t, end: samples[samples.length - 1].t, lowQuality, unreadable };
}

// Base value at time t by linear interpolation; null outside coverage or inside a gap longer than maxGapSec.
// `cursor` is an object carrying the last index, so a time-ordered walk is O(n + m).
function baseAt(base, t, maxGapSec, cursor) {
  const s = base.samples;
  if (t < s[0].t || t > s[s.length - 1].t) return null;
  let i = cursor.i;
  if (i >= s.length - 1 || s[i].t > t) i = 0;
  while (i < s.length - 2 && s[i + 1].t < t) i++;
  cursor.i = i;
  const a = s[i], b = s[i + 1];
  if (t === a.t) return a.nT;
  if (t === b.t) return b.nT;
  if (b.t - a.t > maxGapSec) return null;
  return a.nT + ((b.nT - a.nT) * (t - a.t)) / (b.t - a.t);
}

// TASKS.csv #4929 (Codex audit 29, GS-281) — clock times were matched as written, so a rover on UTC+1 read a UTC base an hour late (51,000 nT
// at 11:00 became 50,990, not 51,030) and, both times being covered, no shift was suggested. With both offsets stated ("/UTC+01"), the seconds
// to add to a rover time to read base b's clock; else 0. -> seconds
const offsetShiftSec = (roverOffH, b) => (Number.isFinite(roverOffH) && Number.isFinite(b?.utcOffsetH) ? (b.utcOffsetH - roverOffH) * 3600 : 0);
// only one of the two states an offset: the clocks may differ by it, and nothing says by how much
const offsetUnknown = (roverOffH, b) => Number.isFinite(roverOffH) !== Number.isFinite(b?.utcOffsetH);

// Applies the correction to rover rows. `times[i]` is the rover reading's time (seconds of day), `raw[i]` its raw
// total field. Returns { corrected: (number|null)[], datum, used, outside, gaps, maxDev, bases }.
//   datum: the level corrected values are referred to; default = mean of the bases' medians.
//   timeShiftSec: added to every rover time before the lookup (a rover clock in UTC against a base in local time).
//   roverUtcOffsetH: the rover file's stated UTC offset (#4929): with a base's own, the rover time is read on that base's clock, before
//   timeShiftSec (which is then the user's correction on top, never the offset twice). offsetsAligned / offsetsUnknown: the bases moved by
//   their offsets, and those where only one file states one.
export function diurnalCorrect(times, raw, bases, { datum = null, maxGapSec = 60, timeShiftSec = 0, roverUtcOffsetH = null } = {}) {
  if (!bases.length) throw new Error(tr("Load at least one base-station file."));
  const level = Number.isFinite(datum) ? datum : bases.reduce((s, b) => s + b.median, 0) / bases.length;
  const order = times.map((_, i) => i).filter((i) => Number.isFinite(times[i])).sort((a, b) => times[a] - times[b]);
  const cursors = bases.map(() => ({ i: 0 }));
  const shifts = bases.map((b) => offsetShiftSec(roverUtcOffsetH, b)); // #4929
  const corrected = new Array(times.length).fill(null);
  let used = 0, outside = 0, gaps = 0, maxDev = 0;
  for (const i of order) {
    if (!Number.isFinite(raw[i])) continue;
    let sum = 0, n = 0, covered = false;
    bases.forEach((b, k) => {
      const t = times[i] + timeShiftSec + shifts[k]; // #4929 — on this base's clock
      if (t >= b.start && t <= b.end) covered = true;
      const v = baseAt(b, t, maxGapSec, cursors[k]);
      if (v != null) { sum += v - b.median; n++; }
    });
    if (!n) { if (covered) gaps++; else outside++; continue; }
    const dev = sum / n;
    if (Math.abs(dev) > Math.abs(maxDev)) maxDev = dev;
    corrected[i] = Math.round((raw[i] - dev - (bases.reduce((s, b) => s + b.median, 0) / bases.length - level)) * 100) / 100;
    used++;
  }
  const noTime = times.filter((t) => !Number.isFinite(t)).length;
  return { corrected, datum: level, used, outside, gaps, noTime, maxDev, offsetsAligned: shifts.filter((s) => s !== 0).length, offsetsUnknown: bases.filter((b) => offsetUnknown(roverUtcOffsetH, b)).length, bases: bases.map((b) => ({ name: b.name, date: b.date, start: b.start, end: b.end, n: b.samples.length, median: b.median })) };
}

// When NO rover time falls inside the base coverage, the usual cause is a clock difference (a GPS rover logging UTC,
// a base set to local time). Returns the whole-hour shift (−12..+12) that would cover the most rover readings, or
// null when none helps — offered to the user as a suggestion, never applied silently. roverUtcOffsetH (#4929): on the clocks the stated offsets
// already align, so an hour they account for is not suggested again. TASKS.csv #4937 (Codex audit 29, GS-289) — a time counts only where the
// correction can use it (baseAt: inside a base's recording AND not in a gap over maxGapSec): a 09:10 reading was offered +1 h onto 10:10, inside
// a 59-minute gap, where the correction then gives nothing.
export function suggestClockShift(times, bases, roverUtcOffsetH = null, maxGapSec = 60) {
  const ts = times.filter(Number.isFinite);
  if (!ts.length) return null;
  const coveredAt = (h) => ts.filter((t) => bases.some((b) => baseAt(b, t + h * 3600 + offsetShiftSec(roverUtcOffsetH, b), maxGapSec, { i: 0 }) != null)).length;
  let best = { h: 0, n: coveredAt(0) };
  for (const h of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8, 9, -9, 10, -10, 11, -11, 12, -12]) { // smallest shift wins a tie
    const n = coveredAt(h);
    if (n > best.n) best = { h, n };
  }
  return best.h !== 0 && best.n > 0 ? { hours: best.h, covered: best.n, of: ts.length } : null;
}

// TASKS.csv #1585 (review #1497, Lawyers) — a season of daily walk-mag files imported at once: which days the loaded base
// files cover, and which rover files (by their yyyymmdd name) have no base for their day. The import itself matches each
// file by its header date, else its name (gemHeaderInfo / fileNameDate), so a plan from the names is a preview.
// TASKS.csv #4938 (Codex audit 29, GS-290) — the preview went by the file name and the import by the header first, so 20250601.xyz dated 2 June in
// its header was previewed without its 2 June base and then corrected (or, the other way round, previewed as matched and imported raw). A rover
// file's day is resolved once, the import's rule: its GEM header's date, else its name's. -> { date, from, nameDate, conflict }
export function roverDate(headerText, name) {
  const h = gemHeaderInfo(headerText || ""), nameDate = fileNameDate(name);
  return { date: h.date || nameDate, from: h.date ? h.dateFrom : nameDate ? "filename" : null, nameDate, conflict: !!(h.date && nameDate && h.date !== nameDate) };
}
// dates (#4938): { [fileName]: roverDate(...) }, read when the files were dropped; a file without one goes by its name. conflicts: the files whose
// header and name disagree.
export function batchDiurnalPlan(fileNames, bases, dates = null) {
  const days = new Map();
  for (const b of bases || []) { if (!b.date) continue; days.set(b.date, (days.get(b.date) || 0) + 1); }
  const files = (fileNames || []).map((name) => { const r = dates?.[name], date = r ? r.date : fileNameDate(name); return { name, date, nameDate: r ? r.nameDate : date, conflict: !!r?.conflict, bases: date ? days.get(date) || 0 : 0 }; });
  return { days: [...days.keys()].sort(), files, withoutBase: files.filter((f) => !f.bases), basesWithoutDay: (bases || []).filter((b) => !b.date).map((b) => b.name), conflicts: files.filter((f) => f.conflict) };
}

// TASKS.csv #4936 (Codex audit 29, GS-288) — the column picker's diurnal step took every column ending in "_dc" for its own: applying a base
// removed a file's own other_dc, and would have overwritten its rawmag_dc. The step's column is recorded (dcCol) and named to collide with
// nothing; only that one is removed. p: the picker's pending ({ columns, rows, valueCol, dcCol?, diurnalNote? }); raw: the raw reading column.
export function withoutDiurnalColumn(p, raw) {
  if (!p.dcCol) return p;
  const { dcCol, diurnalNote: _note, ...rest } = p;
  return { ...rest, columns: p.columns.filter((c) => c !== dcCol), rows: p.rows.map((r) => { const { [dcCol]: _v, ...o } = r; return o; }), valueCol: p.valueCol === dcCol ? raw : p.valueCol };
}
export function withDiurnalColumn(p, raw, corrected, note) {
  const s = withoutDiurnalColumn(p, raw);
  let out = `${raw}_dc`;
  for (let n = 2; s.columns.includes(out); n++) out = `${raw}_dc${n}`;
  return { ...s, columns: [...s.columns, out], rows: s.rows.map((r, i) => ({ ...r, [out]: corrected[i] })), valueCol: out, dcCol: out, diurnalNote: note };
}

// One-line report for the import notice.
export function diurnalSummaryText(res, roverCount) {
  const b = res.bases.map((x) => `${x.name || "base"} ${formatClock(x.start)}–${formatClock(x.end)}`).join(", ");
  const left = [
    res.outside ? `${res.outside.toLocaleString("en-US")} outside the base coverage` : "",
    res.gaps ? `${res.gaps.toLocaleString("en-US")} in a base gap over a minute` : "",
    res.noTime ? `${res.noTime.toLocaleString("en-US")} without a time` : "",
  ].filter(Boolean).join(", ");
  return tr("Diurnal-corrected {used} of {roverCount} reading(s) against {b}; datum {datum} nT, largest correction {v} nT.{v2}", { used: res.used.toLocaleString("en-US"), roverCount: roverCount.toLocaleString("en-US"), b, datum: res.datum.toFixed(1), v: (-res.maxDev).toFixed(1), v2: left ? tr(" Not corrected (left out of the corrected channel): {left}.", { left }) : "" });
}
