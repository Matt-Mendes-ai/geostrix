// TASKS.csv #5216 (usability phase 5, slice 4; design note section 7) — where a value came from, in one vocabulary wherever a value comes with a reason:
//   Default   what the app uses until told otherwise (plain, muted)
//   Suggested computed from this project; the reason is the tooltip (info colour)
//   Yours     typed or chosen by the person (plain)
// A tag says where a value came from, never that it is right. It is text: no action, no focus stop. A small component loaded with the dialogs that use it (never startup JavaScript).
import React from "react";
import { t as tr } from "../lib/i18n.js";

const LOOK = { default: "var(--color-text-muted)", suggested: "var(--color-info)", yours: "var(--color-text)" };
export default function ValueSource({ source, reason = undefined }) {
  const word = source === "default" ? tr("Default") : source === "suggested" ? tr("Suggested") : source === "yours" ? tr("Yours") : null;
  if (!word) return null;
  return <span data-value-source={source} title={reason} style={{ marginInlineStart: 8, marginInlineEnd: 4, fontWeight: 400, fontSize: "var(--font-size-sm)", color: LOOK[source] }}>{word}</span>;
}
