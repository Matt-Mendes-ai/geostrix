// TASKS.csv #6045 — what the window shows of an update, from the events electron/updateChecks.js sends. Two places: the status bar always (#37), and the
// dialog in the middle (#915). An update found while the app is in use (quiet: a timed check) stays on the status bar, to the end of its install: the
// dialog takes the keyboard from someone who types or draws, and covers what a job has just finished. The next start opens the dialog as before.
// n: { updater: the last event, shown: the same with the version (progress events carry none), later: Set "version|stage" answered with Later, quiet: Set of versions }
export const freshNotice = () => ({ updater: { event: "idle" }, shown: { event: "idle" }, later: new Set(), quiet: new Set() });

const stageOf = ({ event }) => (event === "available" || event === "downloading" ? "get" : event === "downloaded" ? "install" : null);

export const promptFor = ({ shown, later: said, quiet }) => {
  const stage = stageOf(shown);
  return !!stage && !quiet.has(shown.version) && !said.has(`${shown.version || ""}|${stage}`);
};

export function nextNotice(n, updater) {
  const shown = { ...updater, version: updater.version || n.shown.version };
  const quiet = new Set(n.quiet);
  if (updater.event === "available") {
    if (!updater.quiet) quiet.delete(updater.version); // asked for in Help, or found at the start
    else if (!promptFor(n) && updater.version !== n.loud) quiet.add(updater.version); // a dialog still open stays open
  }
  return { ...n, updater, shown, quiet, loud: updater.event === "available" && !quiet.has(updater.version) ? updater.version : n.loud };
}

export const later = (n) => ({ ...n, later: new Set(n.later).add(`${n.shown.version || ""}|${stageOf(n.shown)}`) });
