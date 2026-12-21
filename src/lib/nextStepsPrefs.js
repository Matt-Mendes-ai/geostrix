// TASKS.csv #5216 (usability phase 5, design note section 5) — what a person has set aside, in two separate places:
//  - "Not now": this computer's memory (never the project file, never an edit of the project): a suggestion hidden for a project until the evidence it read
//    changes (a new import, an Undo, another table); keyed by the project's session key (store getProjectToken().key), so another project starts clean;
//  - "Don't suggest this": a personal preference kept in localStorage (the pattern of useSidebarWidth), the kind of check switched off everywhere.
// "Hidden (n) · Show" brings both back. storage: { get(key) -> string | null, set(key, string) } so a test needs no browser.
const OFF_KEY = "geostrix.nextOff";
const browserStorage = () => ({
  get: (k) => { try { return window.localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { window.localStorage.setItem(k, v); } catch { /* no storage: it lasts this session */ } },
});
export function createNextPrefs(storage = browserStorage()) {
  const memory = new Map(), shown = new Map(), subs = new Set(); // `${project}|${id}` -> signature (memory: set aside; shown: seen in the list, for the dot)
  let off = null;
  const readOff = () => { if (off) return off; try { const a = JSON.parse(storage.get(OFF_KEY) || "[]"); off = new Set(Array.isArray(a) ? a.filter((x) => typeof x === "string") : []); } catch { off = new Set(); } return off; };
  const tell = () => subs.forEach((f) => f());
  return {
    hidden: (project) => (id, sig) => memory.get(`${project}|${id}`) === sig,
    seen: (project) => (id, sig) => shown.get(`${project}|${id}`) === sig,
    markSeen(project, id, sig) { if (shown.get(`${project}|${id}`) === sig) return; shown.set(`${project}|${id}`, sig); tell(); }, // idempotent: no loop with the row that calls it
    notNow(project, id, sig) { memory.set(`${project}|${id}`, sig); tell(); },
    off: () => new Set(readOff()),
    setOff(id, on) { const o = readOff(); if (on) o.add(id); else o.delete(id); storage.set(OFF_KEY, JSON.stringify([...o])); tell(); },
    showAll(project) { for (const k of [...memory.keys()]) if (k.startsWith(`${project}|`)) memory.delete(k); off = new Set(); storage.set(OFF_KEY, "[]"); tell(); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}
export const nextPrefs = createNextPrefs();
