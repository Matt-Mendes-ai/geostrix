// TASKS.csv #5779 — what a file's dialog leaves out, in one line with every reason in view (spectra, mineral log). reasons: [[text, count, names?]], a count of 0 is skipped;
// names: what to look for in the file (the hole names not found). children: a tick that belongs to the line.
import React from "react";
import { stepDialogStyles as S } from "./StepDialog.jsx";
import { t as tr } from "../lib/i18n.js";

export default function LeftOut({ reasons, children, ...rest }) {
  const some = reasons.filter(([, n]) => n > 0), total = some.reduce((s, [, n]) => s + n, 0);
  if (!total) return null;
  const list = some.map(([text, n, names = []]) => `${text}${some.length > 1 ? ` ${n.toLocaleString()}` : ""}${names.length ? ` (${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""})` : ""}`).join(" · ");
  return <div {...rest} style={S.warn} title={some.flatMap(([, , names = []]) => names.slice(0, 8)).join(", ") || undefined}>{tr("Left out {n}: {list}", { n: total.toLocaleString(), list })}{children}</div>;
}
