// TASKS.csv #3957 — the one confirm / alert of the app. window.confirm / window.alert are native OS message boxes in Electron: blocking (a dropped terrain's
// "use this CRS?" froze the page), unstyled, with buttons in the system's language, outside the text-size setting and the app's dialogs. These two are
// promise-based and drawn by components/ConfirmHost.jsx (mounted once in App.jsx, and in the section window's root):
//   const ok = await askConfirm(message, { okLabel, cancelLabel, destructive })   -> true (OK) | false (Cancel, Escape, a click outside) | null (taken down, #5435)
//   askAlert(message)                                                              -> a notice with one button; not awaited unless the code must wait
//   askChoice(message, [{ label, value, primary? }])                              -> the clicked button's value | null (Escape, a click outside): three answers, TASKS.csv #3994
// message is shown as written (callers pass tr()'d text; a newline is a line break). With no host mounted (Node tests, a window that has no App) a confirm
// answers false and an alert is dropped: nothing destructive runs by default. Several asks at once queue and are answered in turn.
// the registry lives on globalThis: one host answers every copy of this module (a test bundle, a lazy chunk that carried its own)
const S = (globalThis.__geostrixConfirm ||= { host: null, waiting: [], started: false, expired: false });
// TASKS.csv #5435 — a question is about the project on screen when it was asked. When another is shown, every one still up is taken down unanswered:
// askConfirm then answers null (falsy, so 'if (!ok) return' stops as on Cancel; a caller whose Cancel DOES something must stop on null), askChoice
// null. Notices stay. A prompt box of its own registers its Cancel here.
const pending = (S.pending ||= new Set());
export function onTakeDown(cancel) { pending.add(cancel); return () => pending.delete(cancel); }
export function takeDownQuestions() { for (const cancel of [...pending]) { pending.delete(cancel); cancel(); } }
// post a question that can be taken down: by the project changing, or by its own signal
function question(req, resolve, signal) {
  let off = null, done = false;
  const settle = (v) => { if (done) return; done = true; off?.(); resolve(v); };
  req.resolve = settle;
  const gone = () => { const i = S.waiting.indexOf(req); if (i >= 0) S.waiting.splice(i, 1); req.onGone?.(); settle(null); };
  if (signal?.aborted) return gone();
  off = onTakeDown(gone);
  if (signal) signal.addEventListener("abort", gone, { once: true });
  post(req);
}
export function registerConfirmHost(fn) {
  S.host = fn; S.expired = false;
  while (S.host && S.waiting.length) S.host(S.waiting.shift());
  return () => { if (S.host === fn) S.host = null; };
}
const nothing = (req) => (req.kind === "confirm" ? false : req.kind === "choice" ? null : undefined); // no host: nothing happens by default
const post = (req) => { if (S.host) S.host(req); else if (S.expired) req.resolve(nothing(req)); else S.waiting.push(req); };

export function askConfirm(message, { okLabel = "OK", cancelLabel = "Cancel", destructive = false } = {}) {
  if (typeof window === "undefined") return Promise.resolve(false);
  hostMayAppear();
  return new Promise((resolve) => question({ kind: "confirm", message: String(message ?? ""), okLabel, cancelLabel, destructive }, resolve));
}
// TASKS.csv #3994 — a question with more than two answers (the stack's order: Use the holes' order / Run as it is / Cancel). choices: [{ label, value, primary? }] in the order drawn,
// left to right; the primary one has the focus. -> the value of the button clicked, or null for Escape / a click outside (the caller treats null as Cancel)
// signal (an AbortSignal, TASKS.csv #3995): aborted, the question is taken down and answers null (the main process asked natively instead)
export function askChoice(message, choices, { signal } = {}) {
  if (typeof window === "undefined") return Promise.resolve(null);
  hostMayAppear();
  return new Promise((resolve) => question({ kind: "choice", message: String(message ?? ""), choices: (choices || []).map((c) => ({ label: String(c.label), value: c.value, primary: !!c.primary })) }, resolve, signal));
}
export function askAlert(message) {
  if (typeof window === "undefined") return Promise.resolve();
  hostMayAppear();
  return new Promise((resolve) => post({ kind: "alert", message: String(message ?? ""), okLabel: "OK", resolve }));
}
// the host mounts with the first render of App; an ask made before it (a startup effect) waits for it, up to a moment, then is answered "no"
function hostMayAppear() {
  if (S.started) return;
  S.started = true;
  const t = setTimeout(() => { if (!S.host) S.expired = true; while (!S.host && S.waiting.length) { const r = S.waiting.shift(); r.resolve(nothing(r)); } }, 3000);
  t.unref?.();
}
