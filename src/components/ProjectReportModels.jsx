// TASKS.csv #6001 (Matt, 2026-12-29: "as drawn", with "Not a resource estimate" at the top) — the project report's Models and Planned holes: a card per model with what it was made from, its own
// checks and its limit; a card per planned hole with where it came from and the geologist's reason. TASKS.csv #6077 to #6079 (Matt, 2026-12-30: "Build as drawn") — what is read first in words under
// the name, and where a hole is and how sure that is. Loaded with the report window.
import React from "react";
import { t as tr, fmtNum } from "../lib/i18n.js";
import { ltr, pieces } from "../lib/bidiText.js";
import { TabBody } from "./CardPane.jsx";
import { OriginLine, ReasonLine, originText } from "./PlannedHoleWhy.jsx";
import { CheckingAssays } from "./useAssayStamp.jsx"; // TASKS.csv #6087
import { kindText, madeFrom, limitText, warningTexts, factLines, oneHoleText, dayText, scoredText, missText, figure } from "../lib/projectReportText.js";
import { coordsText, aimOf, placeOf, elevFrom, holeNotes } from "../lib/reportPlace.js"; // TASKS.csv #6078, #6079
import { matchLines } from "../lib/matchLines.js";

const sm = { fontSize: "var(--font-size-sm)", lineHeight: 1.4 }, quiet = { ...sm, color: "var(--color-text-secondary)" }, column = { display: "flex", flexDirection: "column", gap: 9 };
const card = { border: "1px solid var(--color-border)" };
const count = (v) => fmtNum(Math.round(v)), pct = (v) => `${fmtNum(Math.round(100 * v))} %`, cutOf = (c) => ltr(`≥ ${figure(c.v, 6)} ${c.unit}`);
// one figure: its name, its value and, for a share, its bar. tone: "warn" (amber) | "grey" (a length to compare, not a share)
const Figure = ({ children, value, share = null, tone = null }) => (
  <div><div className="tl-line" style={{ fontSize: "var(--font-size-sm)" }}><span>{children}</span><b dir="auto" style={tone === "warn" ? { color: "var(--color-warn-text)" } : undefined}>{value}</b></div>
    {share != null && <div className="tl-bar"><i style={{ width: `${Math.round(Math.min(1, share) * 100)}%`, ...(tone ? { background: tone === "warn" ? "var(--color-warn-text)" : "var(--color-text-muted)" } : {}) }} /></div>}</div>
);
const Checks = ({ checks }) => checks.map((c) => {
  if (c.id === "inside") return <Figure key={c.id} value={tr("{n} of {m}", { n: count(c.n), m: count(c.of) })} share={c.share}>{tr("Composites {cut} that are inside it", { cut: cutOf(c.cut) })}</Figure>;
  if (c.id === "sides") return <Figure key={c.id} value={pct(c.share)} share={c.share}>{tr("Its surface with samples on every side")}</Figure>;
  if (c.id === "oneHole") return <Figure key={c.id} value={pct(c.share)} share={c.share} tone={c.warn ? "warn" : null}>{oneHoleText()}</Figure>;
  if (c.id === "code") return <Figure key={c.id} value={tr("{n} of {m}", { n: count(c.n), m: count(c.of) })} share={c.share}>{tr("{code} samples that are inside it", { code: c.code })}</Figure>;
  if (c.id === "holeOut") return <React.Fragment key={c.id}><div style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, marginBottom: -4 }}>{tr("Hole-out check: typical error")}</div><Figure value={`${figure(c.value)} ${c.unit}`} share={c.share} tone="grey">{tr("This model")}</Figure></React.Fragment>;
  if (c.id === "average") return <Figure key={c.id} value={`${figure(c.value)} ${c.unit}`} share={c.share} tone="grey">{tr("Plain average of the other holes")}</Figure>;
  if (c.id === "match") return matchLines(c).lines.map((l) => <div key={l.text} style={sm}>{l.text.replace(`${l.share}%`, `${l.share} %`) /* as the report's other figures */}{l.share != null && <div className="tl-bar"><i style={{ width: `${l.share}%` }} /></div>}</div>);
  return <Figure key={c.id} value={figure(c.m)}>{missText(c)}</Figure>;
});
const swatch = (color) => ({ width: 11, height: 11, borderRadius: 3, flexShrink: 0, border: "1px solid rgba(0,0,0,.25)", background: color === "blocks" ? "linear-gradient(135deg,#b9c6e8 50%,#69a35f 50%)" : color || "var(--color-bg-subtle)" });
// what is read first: amber, with the sign, under the name
const First = ({ children, ...rest }) => (
  <div {...rest} style={{ display: "flex", gap: 7, ...sm, fontWeight: 600, color: "var(--color-warn-text)" }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}><path d="M12 3 2 20h20z" /><path d="M12 10v5M12 17.6v.1" /></svg><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{children}</span></div>
);
const lower = (s) => s.slice(0, 1).toLocaleLowerCase() + s.slice(1), capital = (s) => s.slice(0, 1).toLocaleUpperCase() + s.slice(1);
const ModelCard = ({ m }) => {
  const scored = m.checks?.find((c) => c.scored)?.scored, limit = limitText(m), first = warningTexts(m)[0], facts = factLines(m), said = m.warnings?.[0], missing = facts.filter((f) => !f.value);
  return (
    <div className="tl-card" data-report-model={m.id} style={{ ...card, gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><i style={swatch(m.color)} /><b style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><bdi>{m.name}</bdi></b>
        {m.stale == null && <CheckingAssays />}{m.stale && <span className="sp-badge" style={{ color: "var(--color-warn-text)", borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)", cursor: "default" }}>{tr("Assays changed since")}</span>}<small>{kindText(m)}{m.date ? `, ${dayText(m.date)}` : ""}</small></div>
      {first && <First data-first="">{first}</First>}
      <div style={quiet}>{pieces([...(m.names?.length > 1 ? [m.names.join(", ")] : []), ...madeFrom(m)], " · ")}</div>
      {facts.filter((f) => f.value && f.id !== said).map((f) => <Figure key={f.id} value={f.value} tone={f.warn ? "warn" : null}>{f.label}</Figure>)}
      {m.checks?.length > 0 && <Checks checks={m.checks} />}
      {m.checks?.length === 0 && <div style={{ ...sm, color: "var(--color-text-muted)" }}>{m.facts ? tr("Hole-out check: not done") : tr("Not checked")}</div>}
      {scored && <div style={{ ...quiet, marginTop: -4 }}>{tr("Scored on {of}.", { of: scoredText(scored) })}</div>}
      {missing.length > 0 && <div style={{ ...sm, color: "var(--color-text-muted)" }}>{tr("Not recorded: {list}.", { list: missing.map((f) => lower(f.label)).join(", ") })}</div>}
      {limit && <div style={quiet}>{limit}.</div>}
    </div>
  );
};
const HoleCard = ({ hole: h, ctx }) => {
  const one = (v) => fmtNum(v, { maximumFractionDigits: 1 }).replace("-", "−"), notes = holeNotes(h), aim = aimOf(h), at = (p) => `${placeOf(p.x)} E, ${placeOf(p.y)} N, ${placeOf(p.z)} m`;
  const row = (name, value, dir = "ltr") => <><span style={{ color: "var(--color-text-secondary)" }}>{name}</span><span dir={dir} style={{ minWidth: 0, overflowWrap: "anywhere", textAlign: "start" }}>{value}</span></>;
  return (
    <div className="tl-card" data-report-hole={h.id} style={{ ...card, gap: 6 }}>
      <div className="tl-line"><b style={{ flex: 1, textAlign: "start" }}><bdi>{h.name}</bdi></b><small dir="ltr">{one(h.azimuth)}° / {one(h.dip)}° / {one(h.length)} m</small></div>
      {[...originText(h, ctx).states.map((s) => s.replace(/[.]$/, "")), ...notes.warn].map((w) => <First key={w}>{w}</First>)}
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 10, rowGap: 2, ...sm, paddingInlineStart: 22 }}>
        {row(tr("Collar"), at(h))}{row(tr("Elevation"), elevFrom(h), "auto")}{aim ? row(tr("Target"), at(aim)) : row(tr("Target"), <span style={{ color: "var(--color-text-muted)" }}>{tr("No target")}</span>, "auto")}
      </div>
      <OriginLine hole={h} ctx={ctx} more={notes.facts} said />
      {h.reason?.trim() ? <ReasonLine text={h.reason.trim()} /> : <div style={{ ...sm, color: "var(--color-text-muted)", paddingInlineStart: 22 }}>{tr("No reason typed")}</div>}
    </div>
  );
};

// facts: components/reportFacts.js reportFacts
export default function ReportTab({ tab, facts: { project, collars, models, earlier, inversions, ctx } }) {
  const holes = ctx.holes;
  if (tab === "models") return (
    <TabBody><div style={column}>
      <div style={quiet}>{tr("Not a resource estimate: no volumes, tonnes or mean grades here.")}</div>
      {models.map((m) => <ModelCard key={m.id} m={m} />)}
      {earlier > 0 && <div style={quiet}>{tr("Earlier runs not listed: {n}.", { n: earlier })}</div>}
      {inversions > 0 && <div style={quiet}>{tr("Geophysical inversions not listed: {n}.", { n: inversions })}</div>}
    </div></TabBody>
  );
  const metres = fmtNum(Math.round(holes.reduce((n, h) => n + (Number(h.length) || 0), 0)));
  return (
    <TabBody><div style={column}>
      <div style={quiet}>{holes.length === 1 ? tr("1 hole, {m} m.", { m: metres }) : tr("{n} holes, {m} m in all.", { n: holes.length, m: metres })}<br />{capital(coordsText(project, collars))}.</div>
      {holes.map((h) => <HoleCard key={h.id} hole={h} ctx={ctx} />)}
    </div></TabBody>
  );
}
