// TASKS.csv #3923 — the metal-equivalent form of the Calculated element panel: the base metal, the metals added to it, and the price and recovery the user types for
// each. Nothing is filled in. lib/equivalentElement.js turns the inputs into the formula the panel stores.
import React from "react";
import { PRECIOUS_METALS, TRADED_OXIDE } from "../lib/geochem.js";
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { Field } from "./toolParts.jsx";
import { Head, Pair, amber, box, muted } from "../modules/viewer/panes/paneParts.jsx";

// TASKS.csv #5949 (style A) — a metal's price and recovery are boxes side by side under its name, each with its unit; the traded-oxide tick under them
const Num = ({ label, unit, ...rest }) => <label className="tl-field"><span>{label}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty {...rest} /><i>{unit}</i></div></label>;

export default function EquivalentBuilder({ elements, eq, onChange, result }) {
  const real = (elements || []).filter((e) => !e.calculated);
  const set = (patch) => onChange({ ...eq, ...patch });
  const row = (s, patch) => set({ rows: { ...eq.rows, [s]: { ...eq.rows?.[s], ...patch } } });
  const priceUnit = (s) => (PRECIOUS_METALS.has(s) ? "$/oz" : "$/lb");
  // #5314 — Best intercepts' tick (#2731): the price is of the traded oxide unless unticked
  const asOxide = (s) => !!TRADED_OXIDE[s] && eq.rows?.[s]?.oxide !== false;
  const oxideTick = (s) => {
    const o = TRADED_OXIDE[s];
    if (!o) return null;
    const title = o.per === "t" ? tr("{oxide} is how {s} is sold: the price per tonne of {oxide} becomes one per tonne of {s} ({f}).", { oxide: o.oxide, s, f: o.factor })
      : tr("{oxide} is how {s} is sold: the price per pound of {oxide} becomes one per pound of {s} ({f}).", { oxide: o.oxide, s, f: o.factor });
    return <label style={{ display: "flex", alignItems: "center", gap: 5 }} title={title}><input type="checkbox" checked={asOxide(s)} onChange={(e) => row(s, { oxide: e.target.checked })} />{`$/${o.per || "lb"} ${o.oxide}`}</label>;
  };
  const metalRow = (s) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <Pair>
        <Num label={tr("Price")} unit={asOxide(s) ? `$/${TRADED_OXIDE[s].per || "lb"}` : priceUnit(s)} min="0" value={eq.rows?.[s]?.price ?? ""} onChange={(v) => row(s, { price: v == null ? "" : String(v) })} aria-label={tr("{s} price", { s })} />
        <Num label={tr("Recovery")} unit="%" min="1" max="100" value={eq.rows?.[s]?.recovery ?? ""} onChange={(v) => row(s, { recovery: v == null ? "" : String(v) })} aria-label={tr("{s} recovery %", { s })} />
      </Pair>
      {oxideTick(s)}
    </div>
  );
  const problem = result?.problem;
  return (
    <div data-equivalent="" style={{ display: "flex", flexDirection: "column", gap: 9, padding: "9px 10px", borderRadius: 10, background: "var(--color-bg-subtle)" }}>
      <div style={muted}>{tr("Prices and recoveries are the ones you type: nothing is filled in. A sample missing any of the metals gets no equivalent.")}</div>
      <Field label={tr("Base metal (the equivalent is in its unit)")}>
        <select value={eq.base || ""} onChange={(e) => set({ base: e.target.value })} style={box} aria-label={tr("Base metal")}>
          {real.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol}</option>)}
        </select>
      </Field>
      {eq.base && metalRow(eq.base)}
      <Head>{tr("Metals added to it")}</Head>
      <div style={{ display: "flex", flexDirection: "column", gap: 7, maxHeight: 240, overflowY: "auto" }}>
        {real.filter((e) => e.symbol !== eq.base).map((e) => (
          <div key={e.symbol} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontWeight: eq.rows?.[e.symbol]?.on ? 600 : 400 }}>
              <input type="checkbox" checked={!!eq.rows?.[e.symbol]?.on} onChange={(ev) => row(e.symbol, { on: ev.target.checked })} aria-label={tr("Add {s} to the equivalent", { s: e.symbol })} />{e.symbol}
            </label>
            {eq.rows?.[e.symbol]?.on && metalRow(e.symbol)}
          </div>
        ))}
      </div>
      {result?.ready
        ? <div style={{ ...muted, fontSize: "var(--font-size-sm)" }}>{result.text}</div>
        : <div style={amber}>{problem === "others" ? tr("Tick at least one metal to add to the base metal.") : problem === "inputs" ? tr("Enter a price and recovery for every metal ticked: no equivalent is made until all are entered.") : tr("Pick the base metal.")}</div>}
    </div>
  );
}
