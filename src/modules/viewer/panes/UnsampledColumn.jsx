// TASKS.csv #5779 — the Unsampled metres choice (components/UnsampledChoice.jsx, whose rows and store it uses) in the Grade shell pane's column: the choice
// and its value side by side, the log and its factor only when a log is chosen, the share sampled in one line with the full sentence in its tooltip
import NumberInput from "../../../components/NumberInput.jsx";
import { Field } from "../../../components/toolParts.jsx";
import { gradeUnitLabel } from "../../../lib/geochemColumns.js";
import { t as tr } from "../../../lib/i18n.js";
import { sourceLabel } from "../../../lib/numericSources.js"; // TASKS.csv #5891
import { ASK_BELOW_SHARE, logFactorOffer, unsampledReady } from "../../../lib/unsampledFill.js";
import { Pair, Tick, amber, box, muted, num } from "./paneParts.jsx";

export default function UnsampledColumn({ u }) {
  const { info, mode, value, byDefault = false, lowest = null, set, symbol, unit, logChoices = [], logKey = "", logFactor = "", logSource = null, unassayed = [], alsoUnassayed = false } = u;
  if (!info.holes) return null;
  const offer = mode === "log" && logSource ? logFactorOffer(logSource.label, symbol, unit) : null, low = info.share < ASK_BELOW_SHARE, m = (v) => Math.round(v).toLocaleString();
  return <>
    <Pair>
      <Field label={tr("Unsampled metres")} title={tr("Core left unsampled inside a sampled hole. Not known: left out, so nearby grades carry into it. Barren: read at a value.")}>
        <select aria-label={tr("Unsampled metres inside a sampled hole")} value={mode} onChange={(e) => set({ mode: e.target.value })} style={box}>
          {mode === "" && <option value="">{tr("— choose —")}</option>}
          <option value="unknown">{tr("Not known")}</option>
          <option value="barren">{tr("Barren")}</option>
          {logChoices.length > 0 && <option value="log">{tr("From a log")}</option>}
        </select>
      </Field>
      {mode === "barren" && <Field label={<>{tr("Value ({unit})", { unit: gradeUnitLabel(symbol, unit) })}{byDefault && lowest != null && <> <span style={{ color: "var(--color-success-fg)", whiteSpace: "nowrap" }}>{tr("½ lowest")}</span></>}</>}
        title={!byDefault ? undefined : lowest != null ? tr("By default half the lowest grade, {low} {unit}", { low: lowest, unit: gradeUnitLabel(symbol, unit) }) : tr("By default 0: no positive {symbol} grade", { symbol })}>
        <NumberInput allowEmpty suggested={byDefault} min="0" aria-label={tr("Value of the unsampled metres ({unit})", { unit })} placeholder={unit} value={value} onChange={(v) => set({ value: v == null ? "" : String(v) })} style={box} /></Field>}
    </Pair>
    {mode === "log" && <Pair>
      <Field label={tr("Log")} title={tr("One that reads the same metal")}>
        <select aria-label={tr("Downhole log that fills the unsampled metres")} value={logKey} onChange={(e) => set({ logKey: e.target.value, factor: "" })} style={box}>
          <option value="">{tr("— pick a log —")}</option>
          {logChoices.map((c) => <option key={c.key} value={c.key}>{String(c.label).endsWith(`(${c.unit})`) ? sourceLabel(c) : `${sourceLabel(c)} (${c.unitLabel || c.unit})`}</option>)}
        </select>
      </Field>
      {logSource && <Field label={tr("{symbol} ({unit}) = reading ×", { symbol, unit: gradeUnitLabel(symbol, unit) })} title={tr("1 when it already reads {symbol}", { symbol })}>
        <NumberInput allowEmpty min="0" aria-label={tr("Factor from the log to {symbol}", { symbol })} value={logFactor} onChange={(v) => set({ factor: v == null ? "" : String(v) })} style={box} /></Field>}
    </Pair>}
    {offer && Number(logFactor) !== offer.factor && <button className="gs-btn gs-btn--sm" type="button" style={{ alignSelf: "flex-start" }} onClick={() => set({ factor: String(offer.factor) })}>{offer.ratio ? tr("Use × {f} ({from} to {to}: U3O8 = U × {r})", { f: offer.factor, from: offer.from, to: offer.to, r: offer.ratio }) : tr("Use × {f} ({from} read as {to})", { f: offer.factor, from: offer.from, to: offer.to })}</button>}
    {mode === "barren" && !unsampledReady(mode, value) && <div style={amber}>{tr("Type the value they take (a detection limit, a background or 0).")}</div>}
    <div style={low ? amber : muted} title={tr("{s} of the {d} m drilled in the {n} hole(s) that carry {symbol} are sampled ({p} %).", { s: m(info.sampledM), d: m(info.drilledM), n: info.holes, symbol, p: Math.round(info.share * 100) })}>{num(`${m(info.sampledM)} / ${m(info.drilledM)} m`)} {tr("sampled")}</div>
    {mode === "barren" && unassayed.length > 0 && <Tick checked={alsoUnassayed} onChange={(on) => set({ alsoUnassayed: on })} title={tr("To their collar length, or else their deepest logged interval")}>{tr("Also the {n} hole(s) never assayed for {symbol}", { n: unassayed.length, symbol })}</Tick>}
  </>;
}
