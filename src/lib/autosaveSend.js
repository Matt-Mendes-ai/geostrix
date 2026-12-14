// TASKS.csv #1975 / #3619 / #4646 — hands a built recovery copy to be written and says how it went. Loaded on use (#476).
// sentRef: the parts the main process holds; sigRef: what the last write was of. A failed write is tried again at the next tick.
import { autosaveWrite, autosaveWriteParts } from "./desktop.js";
import { joinParts } from "./projectFields.js";

// the status bar says when the copy was written, or that it was not
const say = (detail) => { try { window.dispatchEvent(new CustomEvent("geostrix:autosaved", { detail })); } catch { /* no window */ } };
const resend = (sentRef, sigRef) => { sentRef.current = new Map(); sigRef.current = []; };
export function autosaveFailed(error, sentRef, sigRef) { resend(sentRef, sigRef); say({ at: null, failed: true, error: String(error || "") }); }

// sent: sentRef's map when the build started. A save or a discard that dropped the copy since puts a new one there (#4683): a copy
// built from before it is not written, and one already on its way (the clear follows it, #4641) is not reported
export async function sendAutosave(parts, sentRef, sigRef, sent) {
  const dropped = () => sentRef.current !== sent;
  if (dropped()) return;
  // only the parts whose text changed cross to the main process, which keeps the rest and writes the file (#1975)
  const changed = {};
  for (const [k, j] of parts) if (sent.get(k) !== j) changed[k] = j;
  const r = await autosaveWriteParts({ order: parts.map((p) => p[0]), changed, reset: sent.size === 0 });
  if (dropped()) return;
  if (r?.ok) { sentRef.current = new Map(parts); say({ at: Date.now() }); return; }
  if (r?.unsupported) { const w = await autosaveWrite(joinParts(parts)); if (dropped()) return; if (w?.ok) say({ at: Date.now() }); else autosaveFailed(w?.error, sentRef, sigRef); return; } // the browser build: one write
  if (r?.missing) resend(sentRef, sigRef); // the main process no longer holds a part: everything next tick
  else autosaveFailed(r?.error, sentRef, sigRef);
}
