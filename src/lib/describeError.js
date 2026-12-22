// TASKS.csv #5214 — an error in the standard shape, kept OUT of notices.js (which every start loads): the flows that use it are lazy chunks, so it costs startup nothing.
import { retryLazy } from "./lazyRetry.js";
import { createElement, Suspense } from "react";
import { errorNotice } from "./notices.js";
import { t as tr } from "./i18n.js";

// The shape: what happened and what it touched, then how to go on (all one translated line, from translated parts), and the
// details behind More: details { file, rows, ids, message } (formatted in noticeDetails.js, loaded only when a notice with details is drawn: startup +0).
const Details = retryLazy(() => import("./noticeDetails.js"));
export const describeError = ({ what, affected, next, details }) => errorNotice([what, affected, next].filter(Boolean).join(" "), details ? createElement(Suspense, { fallback: null }, createElement(Details, { details })) : null);
// TASKS.csv #5217 B4 — a part of a sample that didn't load: what, open it again, the raw words behind More
export const sampleFailed = (what, e) => describeError({ what, next: tr("Open the sample again."), details: { message: String(e?.message || e) } });
// ...and an export that could not be written. saveError keeps the main process's code; lockedSave says what to do when the file is held by another program
// or the folder refuses it, else null (the caller's plain line)
const LOCKED = new Set(["EBUSY", "EPERM", "EACCES"]);
export const saveError = (res) => Object.assign(new Error(res.error), { code: res.code, file: res.filePath });
export const lockedSave = (err) => (LOCKED.has(err?.code) ? describeError({ what: tr("Couldn't save {name}.", { name: String(err.file || "").split(/[\\/]/).pop() }), next: tr("Close the file in other programs, or save under another name."), details: { file: err.file, message: err.message } }) : null);

// TASKS.csv #5287 — a run's failure in this shape: describeError(runFailure(tr("Vein model failed."), e)). The line is what failed, then how to go on,
// by the kind of failure; the raw words (the engine's or the code's) are behind More. The Python engine's failures have known texts (desktop.js
// sidecarJson, desktopJobs.js); a TypeError and its kin are a fault in GeoStrix; any other message is the run's own reason (too few contacts, a
// refusal of the engine), and it stays in the line: it is what the user acts on. Here rather than in a file of its own, so no new chunk is listed
// in the startup script (#5287).
// word: a rewording of the raw message, e.g. gempyLimits.js plainEngineError for the engine's list-length refusal (#3162; passed by the modelling runs, so
// this file needs no GemPy code)
const messageOf = (e, word = (m) => m) => String(word(String(e?.message ?? e ?? ""))).replace(/\s+/g, " ").trim();
export function failureKind(e, word) {
  const s = messageOf(e, word);
  if (/isn't reachable|SIDECAR_IDENTITY/i.test(s)) return "unreachable";
  if (/didn't answer within|Timed out after|Stopped after \d+ minutes|MemoryError|out of memory/i.test(s)) return "heavy";
  if (/Lost contact with the Python engine|older than the app/i.test(s)) return "restart";
  if ((e instanceof Error && e.name !== "Error") || /is not a function|Cannot read propert|is not defined|is not iterable/.test(s)) return "bug";
  return "reason";
}
// what: the translated "… failed." line; names: what the run was solving (behind More, before the message); also: more said after a reason
export function runFailure(what, e, { names = null, also = null, word } = {}) {
  const message = messageOf(e, word), kind = failureKind(e, word);
  const nextNote = kind === "unreachable" ? tr("Click Py in the status bar.") : kind === "heavy" ? tr("Try a coarser resolution.")
    : kind === "restart" ? tr("Restart GeoStrix.") : kind === "bug" ? tr("Use Help → Report a problem.") : null;
  const reason = kind === "reason" && message ? (/[.!?]$/.test(message) ? message : `${message}.`) : null;
  return { what, affected: [reason, also].filter(Boolean).join(" ") || null, next: nextNote, details: { message: message ? (names ? `${names}: ${message}` : message) : null } };
}

// TASKS.csv #5287 — a dialog's error: a message that is the dialog's own reason (a formula to enter, a name to give) as it is, since it says
// what to do; anything else in the standard shape, what failed and how to go on, the raw words behind More (ErrorDetails draws either)
export function dialogError(what, e) {
  return failureKind(e) === "reason" && messageOf(e) ? messageOf(e) : describeError(runFailure(what, e));
}
