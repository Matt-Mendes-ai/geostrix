// TASKS.csv #6001 — the project report's Models and Planned holes in words, for its Layout page and (through inEnglish) its CSV; the window (components/ProjectReportModels.jsx) uses the parts it
// shares and has its own longer sentences. The figures come from lib/projectReportModels.js and lib/plannedOrigin.js. Loaded with the report window, never at startup.
import { t as tr, fmtNum, inEnglish, currentLanguage, NUMBER_LOCALES } from "./i18n.js";
import { ltr, pieces } from "./bidiText.js";
import { NAMES } from "./paramNames.js";
import { toolWord, storedWord } from "./paramRows.js";
import { fileLabel } from "./modelSource.js";
import { matchLines } from "./matchLines.js";
import { localDate } from "./localDate.js";
import { sheetText } from "./sheetText.js"; // the page's own words
import { coordsText, aimOf, placeOf, elevFrom, holeNotes } from "./reportPlace.js"; // TASKS.csv #6078, #6079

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
  return "";
}
// TASKS.csv #6077 — an estimate's facts, in one order -> [{ id, label, value: text | null (not recorded), warn }]
const signed = (p) => `${p > 0 ? "+" : p < 0 ? "−" : ""}${fmtNum(Math.abs(Math.round(p * 10) / 10))} %`, NB = "\u00a0";
export function factLines(m) {
  const f = m.facts, of = (v) => v && tr("{n} of {m}", { n: count(v.n), m: count(v.of) });
  return !f ? [] : [
    { id: "between", label: tr("Blocks between holes"), value: of(f.between) },
    { id: "mean", label: tr("Mean against nearest neighbour"), value: f.mean && signed(f.mean.pct) },
    { id: "far", label: tr("Blocks far from samples"), value: f.far && tr("{p} over {m} m", { p: pct(f.far.share), m: figure(f.far.m) }) },
    { id: "empty", label: tr("Holes with no block along them"), value: of(f.empty) },
    { id: "cap", label: tr("Metal the cap takes"), value: f.cap?.none ? tr("No cap") : f.cap && pct(f.cap.pct / 100) },
  ].map((l) => ({ ...l, warn: m.warnings.includes(l.id) }));
}
// what is read first, strongest first: warnings only, never a plain limit
export const oneHoleText = () => tr("Its volume that rests on one hole");
export const warningTexts = (m) => {
  const one = m.checks?.find((c) => c.id === "oneHole" && c.warn);
  return [...factLines(m).filter((l) => l.warn).map((l) => `${l.label}: ${l.value}`), ...(one ? [`${oneHoleText()}: ${pct(one.share)}`] : [])];
};
const together = (s) => s.replace(/(\d) (?=%|m\b|g\/t\b)/g, `$1${NB}`); // a number and its unit on one line of a cell
const day = (d, month) => new Date(d).toLocaleDateString(NUMBER_LOCALES[currentLanguage()] || "en", { day: "numeric", month, year: "numeric" });
export const dayText = (d) => day(d, "short"), longDay = (d) => day(d, "long");
// TASKS.csv #6091 — when it was made and whether its assays are still those: "Dec 20, 2026; assays changed". Without a stamp of its assays that is said; a model made from logs has only its date
export const madeText = (m) => [m.date ? dayText(m.date) : sheetText("Not recorded"), m.stale ? sheetText("assays changed") : m.stamped ? sheetText("current") : m.grades ? sheetText("state not recorded") : ""].filter(Boolean).join("; ");
export const missText = (c) => (c.id === "fit" ? named("contactFit") : tr("Typical miss at a point left out (m)"));
// one model's checks as lines of a table -> [{ check, value, unit, result, of }]: result, the value with its unit; value and unit apart for the CSV
export function checkLines(m) {
  if (!m.checks) return [];
  if (!m.checks.length) return [{ check: m.facts ? sheetText("Hole-out check: not done") /* an estimate has other checks of its own (#6077) */ : sheetText("Not checked"), value: "", unit: "", result: "", of: "" }];
  return m.checks.flatMap((c) => {
    const share = { value: Math.round(100 * c.share), unit: "%", result: pct(c.share || 0) }, grade = { value: figure(c.value), unit: c.unit, result: `${figure(c.value)} ${c.unit}` };
    switch (c.id) {
      case "inside": { const of = sheetText("{n} composites {cut}", { n: count(c.of), cut: cutOf(c.cut) }); return [{ check: sheetText("Composites {cut} inside it", { cut: cutOf(c.cut) }), value: c.n, unit: sheetText("composites"), result: count(c.n), of }]; }
      case "sides": return [{ check: sheetText("Surface with samples on every side"), ...share, of: sheetText("Its surface") }];
      case "oneHole": return [{ check: sheetText("Volume that rests on one hole"), ...share, of: sheetText("Its volume") }];
      case "code": return [{ check: sheetText("{code} samples inside it", { code: c.code }), value: c.n, unit: sheetText("samples"), result: count(c.n), of: sheetText("{n} {code} samples", { n: count(c.of), code: c.code }) }];
      case "holeOut": return [{ check: sheetText("Hole-out check, typical error"), ...grade, of: scoredText(c.scored) }];
      case "average": return [{ check: sheetText("Plain average of the other holes"), ...grade, of: sheetText("The same composites") }];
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
  return pieces([t.line, ...(kind === "program" && !t.states?.length /* #6091: a model that is gone or changed is named */ ? t.sub.filter((s) => s !== t.name) : t.sub)], "; ");
}
// The Layout page's tables. holes: [{ hole, text, kind }] -> [{ part, title, columns, align, wrapCols, wrapHead, rows }], the empty ones left out. part: which one it is, whatever its title says later (#6091)
export function reportTables({ models, holes, project, collars }) {
  const no = sheetText("Not recorded"), L = "left", R = "right", at = (v) => placeOf(v) || "-", place = coordsText(project, collars), one = (s) => s.replace(/\s*\n\s*/g, " ");
  const nameOf = (m) => (m.stale ? sheetText("{name} (assays changed)", { name: m.name }) : m.name), sentence = (list) => list.map((s, i) => (i ? lower(s) : s)).join("; ");
  const estimate = (m) => {
    const f = m.facts, s = f.scored, err = (id) => { const c = m.checks?.find((x) => x.id === id); return c && `${figure(c.value)} ${c.unit}`; }, line = Object.fromEntries(factLines(m).map((l) => [l.id, l.value || no]));
    return [nameOf(m), f.between ? count(f.between.n) : no, f.between ? count(f.between.of - f.between.n) : no, line.far, line.mean, line.empty, err("holeOut") || sheetText("Not checked"), err("average") || "-", s ? sheetText("{n} of {m}", { n: count(s.ofHoles - s.holes), m: count(s.ofHoles) }) : "-", line.cap].map((v, j) => (j ? together(v) : v));
  };
  const target = ({ hole: h, text, kind }) => {
    const t = aimOf(h), said = holeNotes(h);
    return [String(h.name ?? ""), ...(t ? [at(t.x), at(t.y), at(t.z)] : [sheetText("No target"), "-", "-"]), sentence([...text.states.map((s) => s.replace(/[.]$/, "")), ...said.warn]) || "-", together([originLine(text, kind), ...said.facts].join("; ")), one((h.reason || "").trim()) || "-"];
  };
  return [
    { part: "models", title: sheetText("Models"), columns: [sheetText("Model"), sheetText("Read first"), sheetText("Made on"), sheetText("Made from")], align: [L, L, L, L], wrapCols: [0, 1, 2, 3],
      rows: models.map((m) => [m.name, together(sentence([...warningTexts(m), limitText(m)].filter(Boolean))) || (m.facts && !m.facts.between ? no : "-"), madeText(m), madeFrom(m).length ? together(pieces(madeFrom(m), "; ")) : "-"]) },
    { part: "estimates", title: sheetText("Block estimates"), columns: [sheetText("Model"), sheetText("Blocks between holes"), sheetText("Blocks beyond"), sheetText("Far from samples"), sheetText("Mean against nearest neighbour"), sheetText("Holes with no block"), sheetText("Hole-out error"), sheetText("Plain average"), sheetText("Holes not scored"), sheetText("Metal the cap takes")],
      align: [L, R, R, R, R, R, R, R, R, R], wrapCols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], wrapHead: true, rows: models.filter((m) => m.facts).map(estimate) },
    { part: "checks", title: sheetText("Their own checks"), columns: [sheetText("Model"), sheetText("Check"), sheetText("Result"), sheetText("Of")], align: [L, L, L, L], wrapCols: [0, 1, 3], rows: models.filter((m) => !m.facts).flatMap((m) => checkLines(m).map((c) => [nameOf(m), c.check, c.result || "-", c.of || "-"])) },
    { part: "holes", title: `${sheetText("Planned holes")}: ${place}`, columns: [sheetText("Hole"), sheetText("Easting"), sheetText("Northing"), sheetText("Elevation"), sheetText("Elevation from"), sheetText("Azimuth"), sheetText("Dip"), sheetText("Length (m)")], align: [L, R, R, R, L, R, R, R], wrapCols: [4],
      rows: holes.map(({ hole: h }) => [String(h.name ?? ""), at(h.x), at(h.y), at(h.z), elevFrom(h), angle(h.azimuth), angle(h.dip), angle(h.length)]) },
    { part: "targets", title: `${sheetText("Targets and reasons")}: ${place}`, columns: [sheetText("Hole"), sheetText("Target easting"), sheetText("Northing"), sheetText("Elevation"), sheetText("Read first"), sheetText("From"), sheetText("Geologist's reason")], align: [L, R, R, R, L, L, L], wrapCols: [4, 5, 6], rows: holes.map(target) },
  ].filter((t) => t.rows.length);
}

// ---- the CSV: English, plain characters, numbers without separators (projectReportRows stacks these after its own sections)
const plain = (s) => String(s).replace(/≥/g, ">=").replace(/²/g, "2").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[“”]/g, "");
const STATE = { gone: "model removed", rerun: "model run again", assays: "assays changed", moved: "hole moved" };
// TASKS.csv #6077 — an estimate's facts as [MODEL CHECKS] rows, the figures as recorded; one that was not recorded has an empty result
function factRows(m) {
  const f = m.facts; if (!f) return [];
  const n = (check, v, unit, of) => ({ check, value: v ?? "", unit, of: of == null ? "not recorded" : of === "" ? "" : `${of} ${unit}` }), b = f.between;
  return [n("Blocks between holes", b?.n, "blocks", b?.of), n("Blocks beyond the holes", b && b.of - b.n, "blocks", b?.of), { check: `Blocks${f.far ? ` over ${figure(f.far.m)} m` : " far"} from samples`, value: f.far ? +(100 * f.far.share).toPrecision(4) : "", unit: "%", of: f.far ? "all blocks, by volume" : "not recorded" },
    n("Mean against nearest neighbour", f.mean?.pct, "%", f.mean && ""), n("Holes with no block along them", f.empty?.n, "holes", f.empty?.of), ...(f.scored ? [n("Holes the hole-out check did not score", f.scored.ofHoles - f.scored.holes, "holes", f.scored.ofHoles)] : []), ...(f.cap?.none ? [] : [n("Metal the cap takes", f.cap ? +f.cap.pct.toFixed(1) : undefined, "%", f.cap && "")])];
}
// holes: [{ hole, origin, states, text }], the text in English
export function reportCsvRows({ models, holes, earlier = 0, inversions = 0 }) {
  return inEnglish(() => {
    const rows = [], kind = (m) => (m.kind === "imported" || (m.kind === "block" && fileLabel(m.source)) ? "Imported" : kindText(m));
    if (models.length) {
      rows.push([], ["[MODELS (not a resource estimate)]"], ["Model", "Kind", "Made from", "Limit", "Made on", "State"]);
      for (const m of models) rows.push([m.name, kind(m), plain(madeFrom(m).join("; ")), plain(limitText(m)), m.date ? localDate(new Date(m.date)) : "", m.stale == null ? "" : m.stale ? STATE.assays : m.stamped ? "current" : m.grades ? "not recorded" : ""]);
      if (earlier) rows.push([`Earlier runs not listed: ${earlier}`]);
      if (inversions) rows.push([`Geophysical inversions not listed: ${inversions}`]); // #6093
      rows.push([], ["[MODEL CHECKS]"], ["Model", "Check", "Result", "Unit", "Of"]);
      for (const m of models) for (const c of [...factRows(m), ...checkLines(m).map((l) => ({ ...l, value: l.value === "" ? "" : Number(plain(l.value)) }))]) rows.push([m.name, plain(c.check).replace("Hole-out check, typical", "Hole-out typical"), c.value, c.unit, plain(c.of)]);
    }
    if (holes.length) {
      rows.push([], ["[PLANNED HOLES]"], ["hole_id", "x", "y", "z", "azimuth", "dip", "length", "Origin", "From", "State", "Reason", "z_source", "target_x", "target_y", "target_z", "past_target_m", "tied_with_places", "evidences_backing", "area_scored_pct", "scored_within_m_of_holes"]);
      for (const { hole: h, origin: o, states, text } of holes) {
        const t = aimOf(h), at = o?.kind === "overlay" ? o : {};
        const model = o?.kind && !["hand", "branch"].includes(o.kind) ? o.name || "" : "", rest = text.sub.filter((s) => s !== text.name);
        rows.push([h.name ?? "", h.x, h.y, h.z ?? "", h.azimuth, h.dip, h.length, plain(o?.kind === "undrilled" ? [text.line.replace(/ in “.*$/, ""), ...rest.map(lower)].join(" ") : [text.line, ...rest].join("; ")), model, states.length ? states.map((s) => STATE[s]).join("; ") : o?.modelId ? "current" : "", (h.reason || "").trim(), h.zSource || "", ...(t ? [t.x, t.y, t.z] : ["", "", ""]), h.pastTargetM ?? "", (at.tied || []).join(" "), at.backed || "", at.scoredShare != null ? +(100 * at.scoredShare).toPrecision(3) : "", at.drilledM ?? ""]);
      }
    }
    return rows;
  });
}
