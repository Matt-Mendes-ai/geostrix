// TASKS.csv #6001 — the project report's Models and Planned holes in words, for its Layout page and (through inEnglish) its CSV; the window (components/ProjectReportModels.jsx) uses the parts it
// shares and has its own longer sentences. The figures come from lib/projectReportModels.js and lib/plannedOrigin.js. Loaded with the report window, never at startup.
import { t as tr, fmtNum, inEnglish } from "./i18n.js";
import { ltr, pieces } from "./bidiText.js";
import { NAMES } from "./paramNames.js";
import { toolWord, storedWord } from "./paramRows.js";
import { fileLabel } from "./modelSource.js";
import { matchLines } from "./matchLines.js";
import { localDate } from "./localDate.js";

export const figure = (v, digits = 3) => fmtNum(v, { maximumSignificantDigits: digits });
const count = (v) => fmtNum(Math.round(v)), pct = (v) => `${fmtNum(Math.round(100 * v))} %`;
const cutOf = (c) => ltr(`≥ ${figure(c.v, 6)} ${c.unit}`);
const methodWord = (m) => (m === "idw2" ? "IDW²" : storedWord(m));
export const capital = (s) => s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase()); // the first word of a cell or a line; never on a name, a code or a file
const named = (key) => tr(NAMES.get(key).name); // the name the model's own card gives it

export const kindText = (m) => (m.kind === "unit" ? tr("Rock unit") : m.kind === "block" ? tr("Block model") : m.tool ? toolWord(m.tool) : tr("Surface"));
// what the model was made from, in pieces
export function madeFrom(m) {
  const d = m.made || {}, samples = d.n > 0 && (d.composited && d.lengthM != null ? tr("{n} composites of {m} m", { n: count(d.n), m: figure(d.lengthM) }) : tr("{n} samples", { n: count(d.n) }));
  const size = (v) => fmtNum(Math.round(v * 10) / 10, { maximumFractionDigits: v < 10 ? 1 : 0 });
  const from = [d.file, d.cut && `${d.element} ${cutOf(d.cut)}`, samples, d.layer && tr("{layer} log, code {code}", { layer: storedWord(d.layer), code: d.code }), !d.layer && d.code,
    d.intercepts > 0 && `${named("intercepts")}: ${count(d.intercepts)}`, d.points > 0 && `${named("sourcePoints")}: ${count(d.points)}`].filter(Boolean), how = [d.cap != null && tr("cap {v}", { v: ltr(`${figure(d.cap, 6)} ${d.unit}`) }), d.method && methodWord(d.method),
    d.searchM != null && tr("search {m} m", { m: size(d.searchM) }), d.cellM != null && tr("cells {m} m", { m: size(d.cellM) }), d.blockM != null && tr("blocks {m} m", { m: size(d.blockM) })].filter(Boolean);
  return from.length ? [...from, ...how] : how.map((s, i) => (i ? s : capital(s)));
}
export function limitText(m) {
  const l = m.limit;
  if (!l) return "";
  if (l.id === "within") return l.cut ? tr("Kept within {m} m of its composites {cut}", { m: figure(l.m), cut: cutOf(l.cut) }) : "";
  if (l.id === "stops") return tr("Stops {m} m from the logged {code}", { m: figure(l.m), code: l.code });
  return tr("The cap takes {p} % of the samples' metal", { p: fmtNum(Math.round(l.pct)) });
}
export const missText = (c) => (c.id === "fit" ? named("contactFit") : tr("Typical miss at a point left out (m)"));
// one model's checks as lines of a table -> [{ check, value, unit, result, of }]: result, the value with its unit; value and unit apart for the CSV
export function checkLines(m) {
  if (!m.checks) return [];
  if (!m.checks.length) return [{ check: tr("Not checked"), value: "", unit: "", result: "", of: "" }];
  return m.checks.flatMap((c) => {
    const share = { value: Math.round(100 * c.share), unit: "%", result: pct(c.share || 0) }, grade = { value: figure(c.value), unit: c.unit, result: `${figure(c.value)} ${c.unit}` };
    switch (c.id) {
      case "inside": { const of = tr("{n} composites {cut}", { n: count(c.of), cut: cutOf(c.cut) }); return [{ check: tr("Composites {cut} inside it", { cut: cutOf(c.cut) }), value: c.n, unit: tr("composites"), result: count(c.n), of }]; }
      case "sides": return [{ check: tr("Surface with samples on every side"), ...share, of: tr("Its surface") }];
      case "oneHole": return [{ check: tr("Volume that rests on one hole"), ...share, of: tr("Its volume") }];
      case "code": return [{ check: tr("{code} samples inside it", { code: c.code }), value: c.n, unit: tr("samples"), result: count(c.n), of: tr("{n} {code} samples", { n: count(c.of), code: c.code }) }];
      case "holeOut": return [{ check: tr("Hole-out check, typical error"), ...grade, of: scoredText(c.scored) }];
      case "average": return [{ check: tr("Plain average of the other holes"), ...grade, of: tr("The same composites") }];
      case "match": return matchLines(c).lines.map((l, i) => { const at = l.text.indexOf(": "); return { check: l.text.slice(0, at), value: l.share ?? "", unit: l.share == null ? "" : "%", result: l.share == null ? "" : pct(l.share / 100), of: `${count(c.match.reduce((n, u) => n + u[i ? "called" : "logged"], 0))} m` /* the metres themselves: cut from the sentence at its first comma, 1,450 m read "1" */ }; });
      default: return [{ check: missText(c).replace(/ \([^()]*\)$/, "") /* the unit once: it is with the value */, value: figure(c.m), unit: "m", result: `${figure(c.m)} m`, of: "" }];
    }
  });
}
export const scoredText = (s) => tr("{a} of {b} composites, {c} of {d} holes", { a: count(s.n), b: count(s.of), c: count(s.holes), d: count(s.ofHoles) });

const lower = (s) => s.slice(0, 1).toLocaleLowerCase() + s.slice(1), angle = (v) => fmtNum(v, { maximumFractionDigits: 1, useGrouping: false });
// where a hole came from on one line; t: PlannedHoleWhy's originText
export function originLine(t, kind) {
  if (kind === "undrilled") return pieces([t.line, ...t.sub.map(lower)], ", ");
  return pieces([t.line, ...(kind === "program" ? t.sub.filter((s) => s !== t.name) : t.sub)], "; ");
}
// The Layout page's three tables. holes: [{ hole, text, kind }] -> [{ title, columns, align, wrapCols, rows }], the empty ones left out
export function reportTables({ models, holes }) {
  const xyz = (v) => (Number.isFinite(Number(v)) && v !== "" && v != null ? fmtNum(Math.round(Number(v))) : "-");
  return [
    { title: tr("Models"), columns: [tr("Model"), tr("Made from"), tr("Limit")], align: ["left", "left", "left"], wrapCols: [0, 1, 2], rows: models.map((m) => [m.name, (madeFrom(m).length ? pieces(madeFrom(m), "; ") : "-"), limitText(m) || "-"]) },
    { title: tr("Their own checks"), columns: [tr("Model"), tr("Check"), tr("Result"), tr("Of")], align: ["left", "left", "left", "left"], wrapCols: [0, 1, 3], rows: models.flatMap((m) => checkLines(m).map((c) => [m.name, c.check, c.result || "-", c.of || "-"])) },
    { title: tr("Planned holes"), columns: [tr("Hole"), tr("Easting"), tr("Northing"), tr("Elevation"), tr("Azimuth"), tr("Dip"), tr("Length (m)"), tr("From"), tr("Geologist's reason")], align: ["left", "right", "right", "right", "right", "right", "right", "left", "left"], wrapCols: [7, 8],
      rows: holes.map(({ hole: h, text, kind }) => [String(h.name ?? ""), xyz(h.x), xyz(h.y), xyz(h.z), angle(h.azimuth), angle(h.dip), angle(h.length), originLine(text, kind), (h.reason || "").trim().replace(/\s*\n\s*/g, " ") || "-"]) },
  ].filter((t) => t.rows.length);
}

// ---- the CSV: English, plain characters, numbers without separators (projectReportRows stacks these after its own sections)
const plain = (s) => String(s).replace(/≥/g, ">=").replace(/²/g, "2").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[“”]/g, "");
const STATE = { gone: "model removed", rerun: "model run again", assays: "assays changed", moved: "hole moved" };
// holes: [{ hole, origin, states, text }], the text in English
export function reportCsvRows({ models, holes, earlier = 0 }) {
  return inEnglish(() => {
    const rows = [], kind = (m) => (m.kind === "imported" || (m.kind === "block" && fileLabel(m.source)) ? "Imported" : kindText(m));
    if (models.length) {
      rows.push([], ["[MODELS (not a resource estimate)]"], ["Model", "Kind", "Made from", "Limit", "Made on", "State"]);
      for (const m of models) rows.push([m.name, kind(m), plain(madeFrom(m).join("; ")), plain(limitText(m)), m.date ? localDate(new Date(m.date)) : "", m.stale == null ? "" : m.stale ? STATE.assays : "current"]);
      if (earlier) rows.push([`Earlier runs not listed: ${earlier}`]);
      rows.push([], ["[MODEL CHECKS]"], ["Model", "Check", "Result", "Unit", "Of"]);
      for (const m of models) for (const c of checkLines(m)) rows.push([m.name, plain(c.check).replace("Hole-out check, typical", "Hole-out typical"), c.value === "" ? "" : Number(plain(c.value)), c.unit, plain(c.of)]);
    }
    if (holes.length) {
      rows.push([], ["[PLANNED HOLES]"], ["hole_id", "x", "y", "z", "azimuth", "dip", "length", "Origin", "From", "State", "Reason"]);
      for (const { hole: h, origin: o, states, text } of holes) {
        const model = o?.kind && !["hand", "branch"].includes(o.kind) ? o.name || "" : "", rest = text.sub.filter((s) => s !== text.name);
        rows.push([h.name ?? "", h.x, h.y, h.z ?? "", h.azimuth, h.dip, h.length, plain(o?.kind === "undrilled" ? [text.line.replace(/ in “.*$/, ""), ...rest.map(lower)].join(" ") : [text.line, ...rest].join("; ")), model, states.length ? states.map((s) => STATE[s]).join("; ") : o?.modelId ? "current" : "", (h.reason || "").trim()]);
      }
    }
    return rows;
  });
}
