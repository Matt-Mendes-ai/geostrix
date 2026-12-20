// TASKS.csv #5214 — the Advanced choices of a dialog, folded, but never hidden: closed, the summary says how many differ from the usual and which ("Advanced · 2 changed:
// Weight, Short end piece"), so a choice that changes the result is always in view. Built on MoreFold. changes: the translated names of the changed choices (changedOf).
import React from "react";
import MoreFold from "./MoreFold.jsx";
import { t as tr } from "../lib/i18n.js";

// pairs: [label, value, usual] -> the labels whose value is not the usual one
export const changedOf = (pairs) => pairs.filter(([, v, d]) => v !== d).map(([l]) => l);

export default function AdvancedFold({ changes = [], children, ...rest }) {
  const n = changes.length;
  return (
    <MoreFold data-advanced-fold="" data-advanced-changed={n} {...rest}
      summary={n ? `${tr("Advanced")} · ${tr("{n} changed", { n })}: ${changes.join(", ")}` : tr("Advanced")}>
      {children}
    </MoreFold>
  );
}
