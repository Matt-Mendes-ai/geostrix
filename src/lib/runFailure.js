// TASKS.csv #5287 — a 3D Modelling run's failure, for lib/describeError.js (#5214): describeError(runFailure(tr("Vein model failed."), e)).
// The line is what failed, then how to go on, by the kind of failure; the raw words (the engine's or the code's) are behind More. The Python
// engine's failures have known texts (desktop.js sidecarJson, desktopJobs.js); a TypeError and its kin are a fault in GeoStrix; any other
// message is the run's own reason (too few contacts, a refusal of the engine), and it stays in the line: it is what the user acts on.
import { t as tr } from "./i18n.js";
import { plainEngineError } from "./gempyLimits.js";
import { describeError } from "./describeError.js"; // lazy-only (#5214)

const messageOf = (e) => String(plainEngineError(e?.message ?? e ?? "")).replace(/\s+/g, " ").trim();
export function failureKind(e) {
  const s = messageOf(e);
  if (/isn't reachable|SIDECAR_IDENTITY/i.test(s)) return "unreachable";
  if (/didn't answer within|Timed out after|Stopped after \d+ minutes|MemoryError|out of memory/i.test(s)) return "heavy";
  if (/Lost contact with the Python engine|older than the app/i.test(s)) return "restart";
  if ((e instanceof Error && e.name !== "Error") || /is not a function|Cannot read propert|is not defined|is not iterable/.test(s)) return "bug";
  return "reason";
}
// what: the translated "… failed." line; names: what the run was solving (behind More, before the message); also: more said after a reason
export function runFailure(what, e, { names = null, also = null } = {}) {
  const message = messageOf(e), kind = failureKind(e);
  const nextNote = kind === "unreachable" ? tr("Click Py in the status bar.") : kind === "heavy" ? tr("Try a coarser resolution.")
    : kind === "restart" ? tr("Restart GeoStrix and try again.") : kind === "bug" ? tr("If it repeats, use Help → Report a problem.") : null;
  const reason = kind === "reason" && message ? (/[.!?]$/.test(message) ? message : `${message}.`) : null;
  return { what, affected: [reason, also].filter(Boolean).join(" ") || null, next: nextNote, details: { message: message ? (names ? `${names}: ${message}` : message) : null } };
}

// TASKS.csv #5287 — a dialog's error: a message that is the dialog's own reason (a formula to enter, a name to give) as it is, since it says
// what to do; anything else in the standard shape, what failed and how to go on, the raw words behind More (ErrorDetails draws either)
export function dialogError(what, e) {
  return failureKind(e) === "reason" && messageOf(e) ? messageOf(e) : describeError(runFailure(what, e));
}
