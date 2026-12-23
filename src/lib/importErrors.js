// TASKS.csv #5285 (usability phase 3 sweep, #5214) — a file that could not be read, in the standard error shape (describeError): what happened, what was affected,
// what to do next, and the file and the raw message behind More. Used by the import code, which is itself loaded on use, so this adds nothing to startup.
import { describeError } from "./describeError.js"; // its own file, used by lazy flows only (startup +0)
import { t as tr } from "./i18n.js";
import { createElement, Fragment } from "react";

const nameOf = (f) => (typeof f === "string" ? f : f?.name || "");
const textOf = (e) => (typeof e === "string" ? e : e?.message || String(e ?? ""));
const cutNames = (a, k = 3) => (a.length > k ? `${a.slice(0, k).join(", ")} … +${a.length - k}` : a.join(", "));

// reads: [{ file (a File or its name), error }]. affected: the line for what the failure left undone (null to say nothing: other files may have gone in).
export function readFailure(reads, { affected } = {}) { // affected: undefined says "Nothing was imported.", null says nothing
  const names = reads.map((r) => nameOf(r.file));
  return describeError({
    what: tr("Couldn't read {name}.", { name: cutNames(names) }), affected: affected === undefined ? tr("Nothing was imported.") : affected, next: tr("Check the file and try again."),
    details: reads.length === 1 ? { file: names[0], message: textOf(reads[0].error) } : { file: names.join(", "), message: reads.map((r, i) => `${names[i]}: ${textOf(r.error)}`).join("\n") },
  });
}

// What sits behind a More, from several sources: text lines, and readFailure's details, which are a React element (kept one, never made text)
export function joinMore(parts) {
  const kept = parts.filter(Boolean);
  if (kept.every((p) => typeof p === "string")) return kept.join("\n");
  return kept.length === 1 ? kept[0] : createElement(Fragment, null, ...kept.flatMap((p, i) => (i ? ["\n", p] : [p])));
}

// A pane's message with the files it could not read. more: text said besides (damaged parts, #5418). readFailure's details are a React element,
// so the two sit beside each other behind More: joined as strings they read "[object Object]" (#5447).
export function withFailures(msg, bad, info, more = "") {
  if (!bad.length) return { info, text: msg, more };
  const n = readFailure(bad, { affected: null });
  return { info: false, text: [msg, n.text].filter(Boolean).join(" "), more: joinMore([n.more, more]) };
}
