// TASKS.csv #3164 (part 2) — the block calculator dialog: pick block models on one lattice (the first fixes it), name each in the formula,
// write the formula (calcExpr's language, no eval), state the new value's name and unit, calculate, add. The maths is lib/blockCalc.js.
// No default formula, price, factor or penalty (#264): the formula field starts empty and the help's examples are letters, not numbers.
// Lazy-loaded from GradeTonnageLauncher, so the startup JavaScript does not grow.
import React, { useMemo, useRef, useState } from "react";
import { decimalCommaFormula } from "../lib/blockCalc.js"; // TASKS.csv #4225
import { X } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { Figures, Range } from "./toolParts.jsx"; // TASKS.csv #5779
import { sel } from "../lib/modalStyles.js";
import { useStore } from "../lib/store.jsx";
import { openHelp } from "../lib/help.js"; // TASKS.csv #3597
import { blockModelLattice } from "../lib/estimationMeta.js";
import { visibleOnLattice } from "../lib/viewer/modelLegendOnAdd.js"; // TASKS.csv #3596
import { sameLattice } from "../lib/densityFromModel.js"; // TASKS.csv #3596
import { blockCalc, calcModelRecord, calcMean, calcVarFor, isCalcVar, joinRefusal, MAX_CALC_INPUTS } from "../lib/blockCalc.js";
import { setMembersOf } from "../lib/estimateSet.js";
import { budgetPause } from "../lib/compactTable.js";
import { gradeStops } from "../lib/inversion.js";
import { measuredModel } from "../lib/viewer/geomath.js"; // TASKS.csv #5863
import { t as tr } from "../lib/i18n.js";
import { groundCounted, groundLeftOut } from "../lib/unmeasuredText.js"; // TASKS.csv #5863
import { dialogError } from "../lib/describeError.js"; // TASKS.csv #5287
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #4125

const REST = "\u0000rest"; // the list's first line: the rest of the first model's set
const keyOf = (m) => String(m.id ?? m.name);
const fmt = (v) => (Number.isFinite(v) ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(4))) : "—");
const rampOf = (cells) => {
  let lo = Infinity, hi = -Infinity;
  for (const c of cells) { if (c.value < lo) lo = c.value; if (c.value > hi) hi = c.value; }
  return lo <= hi ? { min: lo, max: hi, colorMode: "continuous", stops: gradeStops(lo, hi) } : {};
};

export default function BlockCalculatorModal({ onClose }) {
  const { voxelModels = [], addVoxelModel, updateVoxelModel } = useStore(); // updateVoxelModel: #3596
  const models = useMemo(() => voxelModels.filter((m) => m.cells?.length), [voxelModels]);
  const [inputs, setInputs] = useState([]); // [{ key, var }]
  const [formula, setFormula] = useState("");
  const [ownName, setName] = useState(null), name = ownName ?? formula.trim(); // #5779: the formula is the name until another is typed
  const [unit, setUnit] = useState("");
  const [result, setResult] = useState(null);
  const [stale, setStale] = useState(false); // #5779: a model, a name or the formula changed since the result, which stays, greyed
  const [error, setError] = useState(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null); // TASKS.csv #3521 — the share done, 0-1
  const [likeFirst, setLikeFirst] = useState(false); // TASKS.csv #3522
  const [added, setAdded] = useState(null);
  const acRef = useRef(null);
  const picked = inputs.map((x) => ({ ...x, model: models.find((m) => keyOf(m) === x.key) })).filter((x) => x.model);
  const lattice = picked.length ? blockModelLattice(picked[0].model) : null;
  const choices = models.filter((m) => !picked.some((x) => x.model === m)).map((m) => ({ m, why: joinRefusal(lattice, m, { first: !picked.length, firstIrregular: picked.length > 0 && !lattice }) })); // first / firstIrregular: #3852 (#3809)
  const set = picked.length ? setMembersOf(picked[0].model, models).filter((m) => !picked.some((x) => x.model === m)) : [];
  const changed = () => { setStale(true); setAdded(null); setError(null); };
  const add = (list) => { setInputs((cur) => { const out = [...cur]; for (const m of list) { if (out.length >= MAX_CALC_INPUTS || out.some((x) => x.key === keyOf(m))) continue; out.push({ key: keyOf(m), var: calcVarFor(m, out.map((x) => x.var)) }); } return out; }); changed(); };
  const varError = (x, i) => (!isCalcVar(x.var) ? tr("Letters, digits and _, starting with a letter") : picked.some((y, j) => j !== i && y.var.toLowerCase() === x.var.toLowerCase()) ? tr("Used twice") : null);
  const namesOk = picked.length > 0 && picked.every((x, i) => !varError(x, i));
  const ready = namesOk && formula.trim() && !running;
  const run = async () => {
    setError(null); setAdded(null); setRunning(true); setProgress(null);
    const ac = new AbortController(); acRef.current = ac;
    try { const got = await blockCalc(picked.map((x) => ({ var: x.var, model: measuredModel(x.model) } /* #5863 */)), decimalCommaFormula(formula) /* #4225 */, { pause: budgetPause(), signal: ac.signal, onProgress: setProgress /* #3521 */ }); setResult({ ...got, ground: picked.filter((x) => x.model.unmeasured).map((x) => [x.var, groundCounted(x.model), x.model.cells.length - measuredModel(x.model).cells.length]) /* #5863 */ }); setStale(false); }
    catch (err) { if (!err.cancelled) setError(dialogError(tr("Calculation failed."), err)); }
    finally { setRunning(false); acRef.current = null; }
  };
  const mean = result?.cells.length ? calcMean(result.cells) : NaN; // by filled volume: #5667
  const fresh = !!result && !stale && !running, canAdd = fresh && result.cells.length && name.trim() && unit.trim() && !added;
  // TASKS.csv #3522 — colour the new model as its first input (its ramp, range and stops) when the new value is in the same unit: a calcined Fe
  // in % beside the Fe estimate in %. Offered only then; otherwise the grade ramp over its own values
  const first = picked[0]?.model, sameUnit = !!(first?.stops?.length && first.params?.unit && unit.trim() && [first.params.unit, gradeUnitLabel(first.params.element || first.params.symbol || "", first.params.unit)].includes(unit.trim())); // #5779: g/t, as the list says it, is Au's ppm
  const rampLike = sameUnit && likeFirst ? { min: first.min, max: first.max, colorMode: first.colorMode, stops: first.stops } : null;
  const inUnit = (label) => (unit.trim() ? `${label} (${unit.trim()})` : label); // TASKS.csv #3607 (7) — the summary's numbers in the new model's unit
  const addModel = () => {
    try {
      const rec = calcModelRecord({ name, unit, formula, inputs: picked, result });
      for (const m of visibleOnLattice(voxelModels, rec.cells, { latticeOf: (m) => blockModelLattice(m.cells === rec.cells ? rec : m) /* #6083 */, sameLattice })) updateVoxelModel?.(m.id, { visible: false }); // #3596: one model of a grid shown
      addVoxelModel({ ...rec, ...(rampLike || rampOf(rec.cells)) }); // #3522: the first input's colours when asked
      setAdded(rec.name);
    } catch (err) { setError(dialogError(tr("Not added."), err)); }
  };
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  // TASKS.csv #5779 (Matt's yes, 2026-12-26) — one window, no steps: the models, the formula, then the figures with the new model's name, unit and colours under
  // them. One gold button: Calculate, then Add block model with "Calculate again" beside it, then Done. How to write a formula is behind its own line.
  const heading = tr("Block calculator"); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={{ ...small, lineHeight: 1.5 }}>{tr("A new block model from a formula over block models on the same blocks. A block that lacks a value in any model the formula reads is left out, not set to zero.")}</div>
      <button type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 8 }} data-dialog-help-page="block-calculator" onClick={() => openHelp("block-calculator")}>{tr("Help: {name}", { name: heading })}</button>{/* TASKS.csv #3597 — the help page of this tool */}
    </details>
  );
  const howTo = (
    <details style={{ ...small, marginTop: 6 }}>
      <summary style={{ cursor: "pointer", color: "var(--color-link)" }}>{tr("How to write a formula")}</summary>
      <div style={{ lineHeight: 1.5, marginTop: 4 }}>
        <div>{tr("Use the names above, numbers, + - * / ^ ( ), comparisons (< <= > >= = !=), and / or / not, if(condition, value if true, value if false), and min, max, abs, sqrt, log, log10, exp, round, floor, ceil.")}</div>
        <div style={{ marginTop: 4 }}>{tr("Examples, with letters where your own numbers go:")}</div>
        <ul style={{ margin: "2px 0 0", paddingInlineStart: 18, fontFamily: "monospace" }}>
          <li>Fe / (1 - LOI / 100)</li>
          <li>Cu + Au * k</li>
          <li>Fe * p - max(0, SiO2 - s) * q</li>
        </ul>
        <div style={{ marginTop: 4 }}>{tr("Replace k, p, q and s with your own factor, price, penalty and threshold: GeoStrix proposes no price, recovery or penalty.")}</div>
      </div>
    </details>
  );
  const left = result ? result.missing + result.blank : 0, range = result?.cells.length ? rampOf(result.cells) : null;
  const why = result && [[result.missing, tr("no value in a model")], [result.blank, tr("no number there (e.g. division by zero)")]].filter(([n]) => n > 0);
  const calculating = progress != null ? tr("Calculating… {p} %", { p: Math.round(progress * 100) }) : tr("Calculating…");
  const calculate = { label: running ? calculating : result ? tr("Calculate again") : tr("Calculate"), onClick: run, disabled: !ready };
  const steps = [
    { key: "calculator", label: heading,
      primary: added && fresh ? { label: tr("Done"), onClick: onClose } : fresh ? { label: tr("Add block model"), onClick: addModel, disabled: !canAdd } : calculate,
      secondary: running ? { label: tr("Cancel"), onClick: () => acRef.current?.abort() } : fresh ? calculate : null,
      hint: fresh && result.cells.length && !unit.trim() ? tr("State the unit of the new value first") : "", render: () => (
      <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)" }}>
        <div style={{ ...small, marginBottom: 6 }}>{tr("Block models, with the name each has in the formula")}</div>
        {picked.length > 0 && (
          <table style={{ borderCollapse: "collapse", marginBottom: 6, width: "100%" }}>
            <tbody>
              {picked.map((x, i) => (
                <tr key={x.key}>
                  <td style={{ padding: "2px 0", paddingInlineEnd: 8, width: 100 }}>
                    <input value={x.var} onChange={(e) => { const v = e.target.value; setInputs((cur) => cur.map((y) => (y.key === x.key ? { ...y, var: v } : y))); changed(); }} aria-label={tr("Name in the formula for {model}", { model: x.model.name })} style={{ ...sel, width: 100, fontFamily: "monospace" }} />
                    {varError(x, i) && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-fg)" }}>{varError(x, i)}</div>}
                  </td>
                  <td style={{ padding: "2px 8px", color: "var(--color-text)" }}>{x.model.name}{x.model.params?.unit ? ` (${gradeUnitLabel(x.model.params.element || x.model.params.symbol || "", x.model.params.unit)})` : ""}{/* #4125: g/t, not ppm, for Au */}{i === 0 && <span style={{ ...small, marginInlineStart: 6 }}>{tr("(sets the blocks)")}</span>}</td>
                  <td style={{ padding: "2px 0", textAlign: "end" }}><button data-btn-own="" type="button" onClick={() => { setInputs((cur) => cur.filter((y) => y.key !== x.key)); changed(); }} aria-label={tr("Remove {model}", { model: x.model.name })} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <select value="" onChange={(e) => { const m = models.find((q) => keyOf(q) === e.target.value); if (e.target.value === REST) add(set); else if (m) add([m]); }} aria-label={tr("Add a block model")} style={{ ...sel, maxWidth: "100%", fontWeight: 600 }} disabled={picked.length >= MAX_CALC_INPUTS}>
          <option value="">{picked.length ? tr("Add a block model on the same blocks…") : tr("Pick the first block model…")}</option>
          {set.length > 0 && <option value={REST}>{tr("Add the rest of its set ({n})", { n: set.length })}</option>}
          {choices.filter((c) => !c.why).map(({ m }) => <option key={keyOf(m)} value={keyOf(m)}>{m.name}</option>)}
        </select>
        {choices.some((c) => c.why) && ( /* TASKS.csv #3809 — said before the first pick too: four models in the project and an empty list, with no word why (a UBC mesh with two cell heights) */
          <details style={{ ...small, marginTop: 6 }}>
            <summary style={{ cursor: "pointer" }}>{tr(choices.filter((c) => c.why).length === 1 ? "1 block model can't be added" : "{n} block models can't be added", { n: choices.filter((c) => c.why).length })}</summary>
            <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>{choices.filter((c) => c.why).map(({ m, why }) => <li key={keyOf(m)}>{m.name}: {why}</li>)}</ul>
          </details>
        )}
        <label style={{ display: "block", ...small, margin: "14px 0 4px" }} htmlFor="blockcalc-formula">{tr("Formula")}</label>
        <textarea id="blockcalc-formula" value={formula} placeholder={picked.length > 1 ? `${picked[0].var} + ${picked[1].var}` : picked[0]?.var || ""} /* #4225 — the names it takes, no number (#264) */ onChange={(e) => { setFormula(e.target.value); changed(); }} rows={2} spellCheck={false} style={{ ...sel, width: "100%", boxSizing: "border-box", fontFamily: "monospace", resize: "vertical" }} />
        {howTo}
        {result && (
          <div data-calc-result="" style={{ borderTop: "1px solid var(--color-border)", marginTop: 12, paddingTop: 12 }}>
            {stale && <div role="status" style={{ color: "var(--color-warn-text)", marginBottom: 8 }}>{tr("Settings changed since this run. Run again.")}</div>}
            <div style={stale ? { opacity: 0.5 } : undefined}>
              <Figures role="status" across={4} tiles={[
                [tr("Blocks calculated"), result.blocks.toLocaleString()],
                left > 0 && [tr("Left out"), left.toLocaleString(), why.map(([n, t]) => (why.length > 1 ? `${n.toLocaleString()}: ${t}` : t)).join("; "), "some"],
                range && [inUnit(tr("Mean")), fmt(mean)],
                range && [inUnit(tr("Lowest to highest")), <Range key="r" from={fmt(range.min)} to={fmt(range.max)} />],
              ]} />
              {!result.cells.length && <div style={{ marginTop: 6 }}>{tr("No block got a value.")}</div>}
              {result.ground.map(([v, t, n]) => <div key={v} style={{ ...small, marginTop: 6 }}>{v}: {t} {n > 0 && groundLeftOut(n)}</div>)}{/* #5863 */}
              {result.repeated > 0 && <div style={{ ...small, marginTop: 6 }}>{tr("{n} repeated block(s) counted once.", { n: result.repeated.toLocaleString() })}</div>}{/* #5549 */}
              {result.sharesDiffer > 0 && <div style={{ ...small, marginTop: 6 }}>{tr("{n} blocks: smallest filled share used.", { n: result.sharesDiffer.toLocaleString() })}</div>}{/* #5667 */}
            </div>
            {result.cells.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: "8px 12px", marginTop: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 3, flex: "2 1 220px", ...small }}>{tr("Name")}
                  <input value={name} onChange={(e) => { setName(e.target.value); setAdded(null); }} style={sel} /></label>
                <label style={{ display: "flex", flexDirection: "column", gap: 3, flex: "0 1 130px", ...small }}>{tr("Unit")} *
                  <input value={unit} onChange={(e) => { setUnit(e.target.value); setAdded(null); }} placeholder={tr("e.g. %, g/t, $/t")} style={sel} /></label>
                {sameUnit && (
                  <label title={tr("Colour it as {model} (the same ramp and range)", { model: first.name })} style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 200px", minHeight: 32, ...small }}>{/* TASKS.csv #3522 */}
                    <input type="checkbox" checked={likeFirst} onChange={(e) => { setLikeFirst(e.target.checked); setAdded(null); }} />
                    {tr("Colour as {model}", { model: picked[0].var })}
                  </label>
                )}
              </div>
            )}
            {added && <div role="status" style={{ color: "var(--color-success-fg)", marginTop: 8 }}>{tr("Added \"{name}\". It is a snapshot: it does not change when its inputs do.", { name: added })}</div>}
          </div>
        )}
      </div>
    ) },
  ];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} help={help} error={error} inlineHint cancelLabel={tr("Close")} width="min(820px, 94vw)" />;
}
