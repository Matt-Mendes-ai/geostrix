// TASKS.csv #5288 (usability phase 3 sweep, after #5214) — the error a tool shows when a run, a read or an export threw: what happened (the caller's one sentence), how to go
// on (one shared sentence, so the words are paid once, not at every site), and what the person needs to look into behind More: the raw message, the file, the rows, the
// sample ids. It is describeError (lib/notices.js) with the `next` and the message filled in, for a `catch (e)` that used to show `e.message` alone.
//   setMsg(failedNotice(tr("The pit run failed."), e));                     // a pane that keeps a message
//   setNotices((p) => [...p, failedNotice(tr("Couldn't read {f}.", { f }), e, { file: f })]);
// Never call it at module scope (tr() would freeze the first language). It is loaded by the tools, not at startup.
import { t as tr } from "./i18n.js";
import { describeError } from "./describeError.js"; // its own file, used only by the lazy tools (startup +0)

export const failedNotice = (what, err, { file, rows, ids, affected } = {}) => {
  const message = String(err?.message ?? err ?? "").trim() || null;
  if (err?.said && message) return describeError({ what: message }); // TASKS.csv #5902 — a reason written for the user, with what to do: said itself, not behind More
  return describeError({ what, affected, next: tr("Check the input and try again."), details: file || rows?.length || ids?.length || message ? { file, rows, ids, message } : null });
};
