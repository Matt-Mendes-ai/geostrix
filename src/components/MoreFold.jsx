// TASKS.csv #3939 — detail kept behind a closed "More" on an empty card or a pane's intro, as the Help pane does (#3899): the words stay, out of
// the way until asked for.
import React from "react";
import { t as tr } from "../lib/i18n.js";

// TASKS.csv #5214 — changes: the names of the choices inside that differ from the usual (AdvancedFold's changedOf): the closed fold then reads "Fine-tune… · 2 changed: A, B"
export default function MoreFold({ children, style, summary, changes, ...rest }) { // summary: a heading in place of "More"
  const n = changes?.length || 0;
  return (
    <details data-more-fold="" {...(n ? { "data-changed": n } : null)} {...rest} style={{ marginBottom: 8, ...style }}>
      <summary style={{ cursor: "pointer", color: "var(--color-info)", fontSize: "var(--font-size-sm)" }}>{summary || tr("More")}{n ? ` · ${tr("{n} changed", { n })}: ${changes.join(", ")}` : null}</summary>
      <div style={{ marginTop: 4 }}>{children}</div>
    </details>
  );
}
