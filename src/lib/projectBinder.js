// TASKS.csv #4656 (Matt, 2026-12-13) — a sample project's late parts went to whichever tab was in front when they arrived: open Woodjam,
// open another project in a new tab while it is still loading, and Woodjam's ZTEM block model, assays, IP lines and notices landed in
// the other project. A loader binds its writes to the project that started it (the store's getProjectToken()): a write made while
// that project is shown goes straight through; one made while another tab is in front waits, and is applied when the project is shown
// again (flush, on each tab switch); a closed tab's writes are dropped. untilShown() lets a loader wait before it reads the project.
const WRITE = /^(set|add|save|update|remove)[A-Z]/;

// isSameProject(token) -> the token's project is the one shown; isOpen(token) -> it is still open in some tab
export function createProjectBinder(isSameProject, isOpen) {
  const queue = [], waiters = [];
  const bind = (tok, fn) => (typeof fn !== "function" ? fn : (...args) => {
    if (isSameProject(tok)) return fn(...args);
    if (isOpen(tok)) queue.push({ tok, fn, args });
    return undefined;
  });
  // the store's write functions (set*, add*, save*, update*, remove*) bound; everything else read through as it is
  const bindStore = (tok, store) => new Proxy(store, { get: (t, k) => (typeof k === "string" && WRITE.test(k) ? bind(tok, t[k]) : t[k]) });
  const untilShown = (tok) => (isSameProject(tok) ? Promise.resolve(true) : !isOpen(tok) ? Promise.resolve(false) : new Promise((resolve) => waiters.push({ tok, resolve })));
  const flush = () => {
    for (let i = 0; i < queue.length;) {
      const q = queue[i];
      if (isSameProject(q.tok)) { queue.splice(i, 1); q.fn(...q.args); } else if (!isOpen(q.tok)) queue.splice(i, 1); else i++;
    }
    for (let i = 0; i < waiters.length;) {
      const w = waiters[i];
      if (isSameProject(w.tok)) { waiters.splice(i, 1); w.resolve(true); } else if (!isOpen(w.tok)) { waiters.splice(i, 1); w.resolve(false); } else i++;
    }
  };
  return { bind, bindStore, untilShown, flush, pending: () => queue.length + waiters.length };
}
