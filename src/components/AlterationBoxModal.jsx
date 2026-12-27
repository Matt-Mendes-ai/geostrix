// TASKS.csv #503 — set up the AI / CCPI alteration classification: where each sample's protolith comes from
import { iconAction } from "../lib/a11y.js"; // TASKS.csv #687
// (its logged lithology, mapped code by code, or one protolith for every sample) and the least-altered box of
// each protolith. The box limits ship as PROVISIONAL defaults (not yet checked against Large et al. 2001
// fig. 6) and are edited here; they are saved with the project. The classification itself is
// lib/geochem.js classifyAlterationBox (tested).
import React, { useMemo, useState } from "react";
import { PROTOLITHS, PROVISIONAL_ALTERATION_BOXES, guessProtolith, FITTED_PROTOLITH, guessTrendRole } from "../lib/geochemDiagrams.js"; // fitted: #2028; trend: #2145
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import { sel } from "../lib/modalStyles.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function AlterationBoxModal({ saved, lithoCodes, altCodes = [], meaningOf = null, onCancel, onRun }) { // altCodes: #2028; meaningOf(layerKey, code): the project's own name for a logged code (#3482)
  const [boxes, setBoxes] = useState(() => saved?.boxes || PROVISIONAL_ALTERATION_BOXES);
  const [source, setSource] = useState(saved?.source || "logged");
  const [map, setMap] = useState(() => Object.fromEntries(lithoCodes.map((c) => [c, saved?.map && c in saved.map ? saved.map[c] : guessProtolith(c)])));
  const provisional = useMemo(() => same(boxes, PROVISIONAL_ALTERATION_BOXES), [boxes]);
  // TASKS.csv #2028 — the codes of the project's own least-altered rock (Unalt, Propy…): the box is fitted to those samples
  const [fitCodes, setFitCodes] = useState(() => (saved?.fitCodes || altCodes.filter((c) => /^(unalt|fresh|least|lalt|none|na)$/i.test(c))).filter((c) => altCodes.includes(c)));
  const fittedMode = source === FITTED_PROTOLITH;
  // TASKS.csv #2145 — which logged alteration codes are potassic / phyllic: suggested from the code names, the user's to confirm
  const [trendRoles, setTrendRoles] = useState(() => Object.fromEntries(altCodes.map((c) => [c, saved?.trendRoles && c in saved.trendRoles ? saved.trendRoles[c] : guessTrendRole(c)])));
  const setLimit = (p, axis, i, v) => setBoxes((b) => ({ ...b, [p]: { ...b[p], [axis]: b[p][axis].map((x, k) => (k === i ? Number(v) : x)) } }));
  const valid = PROTOLITHS.every((p) => boxes[p] && boxes[p].ai[0] < boxes[p].ai[1] && boxes[p].ccpi[0] < boxes[p].ccpi[1]);
  const num = { width: 52, padding: "2px 4px", border: "1px solid var(--color-border)", borderRadius: 4, fontSize: "var(--font-size-sm)", background: "var(--color-bg)", color: "var(--color-text)" };
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  // TASKS.csv #4073 — the explanations are in the Help card; the two cautions (screening only; provisional limits) stay seen, one line each
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Alteration from AI / CCPI (box plot)")}</summary>
      <div style={small}>{tr("Samples inside their protolith's least-altered box are least altered; outside, they are named by direction: sericite (AI up), chlorite-pyrite (up-right), chlorite-carbonate (right), epidote-calcite (down-right), albite (down). Screening only: the protolith is assumed, not measured; samples with none are not classified.")}</div>
      <div style={{ ...small, marginTop: 6 }}>{tr("Tick the logged alteration codes of the least-altered rock: their samples' AI and CCPI (5th–95th percentile) make the box. For intrusive or other hosts the volcanic boxes do not describe.")}</div>
      <div style={{ ...small, marginTop: 6 }}>{tr("Whole-rock chemistry cannot reliably tell potassic (K-feldspar, biotite) from phyllic (sericite) on the AI-up trend. Samples in a logged code marked below are named from the log; others keep the joint name (see the Molar K/Al vs Na/Al diagram). The marks are suggested from the code names: check them.")}</div>
      <div style={{ ...small, marginTop: 6 }}>{tr("These box limits are")}{" "}<b>{tr("provisional")}</b>{" "}{tr("— within the published range (AI 10–65, CCPI 15–85), not yet checked against Large et al. (2001) fig. 6. Edit them below; they are saved with the project.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 15, Matt's yes) — one screen instead of three steps: where the protolith comes from and its codes on the left, the boxes and (with an alteration log)
  // the AI-up trend on the right. The caution stands beside the choice it is about; the reason Classify waits stands beside Classify.
  const pick = { ...num, width: "auto", flex: "1 1 0", minWidth: 0, height: "max(29px, 2.1em)", padding: "2px 6px" };
  const codes = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px 14px" };
  const named = (layer, c) => meaningOf?.(layer, c) || "";
  const head = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
  const col = { minWidth: 300, display: "flex", flexDirection: "column", gap: 10 };
  const th = { textAlign: "end", padding: "5px 6px", fontWeight: 600, color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };
  const screen = () => (
    <div data-alteration-box="" style={{ flex: 1, minWidth: 0, display: "flex", gap: 20, flexWrap: "wrap", alignItems: "stretch", fontSize: "var(--font-size-sm)" }}>
      <div style={{ ...col, flex: "1.15 1 0" }}>
        <Field label={tr("Protolith")}><select value={source} onChange={(e) => setSource(e.target.value)} aria-label={tr("Protolith source")} style={{ ...sel, width: "100%" }}>
          <option value="logged">{tr("From the logged lithology at the sample (map the codes below)")}</option>
          {PROTOLITHS.map((p) => <option key={p} value={p}>{tr("Every sample is {p}", { p })}</option>)}
          <option value={FITTED_PROTOLITH} disabled={!altCodes.length}>{tr("One box fitted to my least-altered samples (by their logged alteration)")}</option>{/* #2028 */}
        </select></Field>
        <div style={{ color: "var(--color-warn-text)", lineHeight: 1.45 }}>{tr("Screening only: the protolith is assumed, not measured.")}</div>
        {fittedMode && (
          <div data-fit-codes="" style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px" }}>
            {altCodes.map((c) => (
              <label key={c} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={fitCodes.includes(c)} onChange={(e) => setFitCodes((f) => (e.target.checked ? [...f, c] : f.filter((x) => x !== c)))} />{c}{meaningOf?.("alt", c) ? <span style={{ color: "var(--color-text-muted)" }} title={meaningOf("alt", c)}>{` — ${meaningOf("alt", c)}`}</span> : null}{/* #3482 */}
              </label>
            ))}
          </div>
        )}
        {source === "logged" && ( /* the code-by-code protolith map; many codes scroll by themselves, the boxes stay in view */
          <div data-litho-codes="" style={{ ...codes, maxHeight: "max(200px, calc(92vh - 300px))", overflowY: "auto" }}>
            {lithoCodes.map((c) => (
              <label key={c} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ flex: meaningOf?.("litho", c) ? "1.2 1 0" : "0 0 46px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={named("litho", c) ? `${c} — ${named("litho", c)}` : c}><bdi>{c}</bdi>{named("litho", c) ? ` — ${named("litho", c)}` : ""}</span>{/* #3482 — the project's own name for the code */}
                <select value={map[c] || ""} onChange={(e) => setMap((m) => ({ ...m, [c]: e.target.value || null }))} aria-label={tr("Protolith of {c}", { c })} style={pick}>
                  <option value="">{tr("— not classified")}</option>
                  {PROTOLITHS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
      </div>
      <div style={{ ...col, flex: "1 1 0", gap: 9, borderInlineStart: "1px solid var(--color-border-subtle)", paddingInlineStart: 20 }}>
        <div style={{ ...head, display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 18 }}>
          <span>{tr("Least-altered boxes")}</span>
          {!provisional && <span style={{ cursor: "pointer", color: "var(--color-accent-dark)" }} {...iconAction(() => setBoxes(PROVISIONAL_ALTERATION_BOXES), tr("Reset to provisional boxes"))}>{tr("Reset to provisional")}</span>}
        </div>
        {provisional && <div role="note" style={{ padding: "6px 10px", borderRadius: 6, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>{tr("Provisional limits: not yet checked against Large et al. (2001).")}</div>}
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th aria-label={tr("Protolith")} style={{ ...th, textAlign: "start" }} /><th style={th}>{tr("AI min")}</th><th style={th}>{tr("AI max")}</th><th style={th}>{tr("CCPI min")}</th><th style={th}>{tr("CCPI max")}</th></tr></thead>
          <tbody>
            {PROTOLITHS.map((p) => (
              <tr key={p}>
                <td style={{ paddingInlineEnd: 6 }}>{p}</td>
                {[["ai", 0], ["ai", 1], ["ccpi", 0], ["ccpi", 1]].map(([axis, i]) => (
                  <td key={`${axis}${i}`} style={{ padding: "3px 4px", textAlign: "end" }}>
                    <NumberInput min={0} max={100} value={boxes[p][axis][i]} onChange={(v) => setLimit(p, axis, i, v)} aria-label={`${p} ${axis.toUpperCase()} ${i ? "max" : "min"}`} style={{ ...sel, width: "4.6em", minWidth: 0, boxSizing: "border-box", padding: "4px 8px" }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {altCodes.length > 0 && (
          <div data-trend-codes="" style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: 9, display: "flex", flexDirection: "column", gap: 8 }}>{/* #2145 */}
            <div style={head}>{tr("AI-up trend")}</div>
            <div style={{ color: "var(--color-text-secondary)", lineHeight: 1.45 }}>{tr("Mark the potassic and phyllic codes (suggested from their names).")}</div>
            <div style={{ ...codes, maxHeight: 200, overflowY: "auto" }}>
              {altCodes.map((c) => (
                <label key={c} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <span style={{ flex: "0 0 46px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={named("alt", c) ? `${c} — ${named("alt", c)}` : c}><bdi>{c}</bdi></span>
                  <select value={trendRoles[c] || ""} onChange={(e) => setTrendRoles((m) => ({ ...m, [c]: e.target.value || null }))} aria-label={tr("AI-up trend name for {c}", { c })} style={pick}>
                    <option value="">{tr("— neither")}</option>
                    <option value="potassic">{tr("potassic")}</option>
                    <option value="phyllic">{tr("phyllic")}</option>
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
  // with nothing to classify a run wrote an empty layer over the one there: Classify waits, and says for what
  const why = !valid ? tr("Each box needs min below max.") : source === "logged" && !lithoCodes.length ? tr("No lithology logged on the assayed holes — choose one protolith above.")
    : source === "logged" && !lithoCodes.some((c) => map[c]) ? tr("Map at least one code.") : fittedMode && !fitCodes.length ? tr("Tick at least one code.") : "";
  const steps = [{ key: "setup", label: tr("Protolith"), primary: { label: tr("Classify"), onClick: () => onRun({ boxes, map, source, fitCodes, trendRoles }), disabled: !!why }, hint: why, render: screen }];
  const heading = tr("Alteration from AI / CCPI (box plot)"); // the dialog's name, seen (not a tooltip)
  return <StepDialog asks title={heading} onClose={onCancel} steps={steps} at={0} onAt={() => {}} inlineHint help={help} width="min(980px, 95vw)" />;
}
