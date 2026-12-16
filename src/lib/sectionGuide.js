// TASKS.csv #5209 (figure standard, pilot: Draw a section) — "Draw my first section": what the guide needs before it arms the tool, and the one fact it keeps
// between visits (the task is pending, so coming back from an import or Data QC carries on). Pure apart from localStorage, which is optional.

// -> { ok: true } | { ok: false, missing: "collars" | "traces", empty: boolean }. empty: no data at all (offer the example or Add data)
export function sectionGuideCheck({ collars, traces }) {
  const nC = (collars || []).length, nT = (traces || []).length;
  if (nC === 0) return { ok: false, missing: "collars", empty: true };
  if (nT === 0) return { ok: false, missing: "traces", empty: false };
  return { ok: true };
}

const KEY = "geostrix.sectionGuide";
export function guidePending() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } }
export function setGuidePending(on) { try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* no storage */ } }
