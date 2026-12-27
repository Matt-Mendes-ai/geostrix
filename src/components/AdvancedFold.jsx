// TASKS.csv #5214 — the Advanced choices of a dialog, folded, but never hidden: closed, the summary says how many differ from the usual and which ("Advanced · 2 changed:
// Weight, Short end piece"), so a choice that changes the result is always in view. Built on MoreFold. changes: the translated names of the changed choices (changedOf).
import React, { useRef } from "react";
import MoreFold from "./MoreFold.jsx";
import { RightMark, SlidersMark } from "./foldMarks.jsx";
import { t as tr } from "../lib/i18n.js";

// pairs: [label (the English key: it is the label already on screen, so it is translated here), value, usual] -> the translated labels whose value is not the usual one
export const changedOf = (pairs) => pairs.filter(([, v, d]) => v !== d).map(([l]) => tr(l));

// summary: a heading in place of "Advanced" (the panes keep "Fine-tune…"); the closed fold adds " · N changed: A, B" to it
// note (#5853): a side panel's: what matters of the closed settings ("Cap 4.76 g/t"), in place of the list in brackets
export default function AdvancedFold({ changes = [], summary, open, children, note = null, ...rest }) {
  const n = changes.length, at = !n && typeof summary === "string" ? summary.indexOf(" (") : -1;
  // TASKS.csv #5820 — `open` opens the fold and never shuts it: the setting that asked (a mine grid, an elevation shift) is taken back inside the fold
  const asked = useRef(false);
  if (open) asked.current = true;
  // TASKS.csv #5779 — "Fine-tune… (what it holds)": the list in brackets goes once the fold is open and what it holds is in sight (app.css)
  if (note != null) return <MoreFold data-advanced-fold="" data-advanced-changed={n} {...rest} open={asked.current || undefined} summary={<><SlidersMark /><span>{(summary || tr("Advanced")).replace(/\s*…$/, "")}</span><small>{[note, n && `${tr("{n} changed", { n })}: ${changes.join(", ")}`].filter(Boolean).map((x, i) => <React.Fragment key={i}>{i > 0 && " · "}{x}</React.Fragment>)}</small><RightMark /></>}>{children}</MoreFold>;
  if (at > 0) return <MoreFold data-advanced-fold="" data-advanced-changed={0} {...rest} open={asked.current || undefined} summary={<>{summary.slice(0, at)}<span className="gs-fold-holds">{summary.slice(at)}</span></>}>{children}</MoreFold>;
  return <MoreFold data-advanced-fold="" data-advanced-changed={n} {...rest} open={asked.current || undefined} summary={`${summary || tr("Advanced")}${n ? ` · ${tr("{n} changed", { n })}: ${changes.join(", ")}` : ""}`}>{children}</MoreFold>;
}
