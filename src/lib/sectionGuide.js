// TASKS.csv #5209 (usability pilot, PR1 Entry and recovery) — "Draw my first section": what the guide finds before it arms the tool, and the one fact it
// keeps between visits (the task is pending, so coming back from an import, Data QC or the sample carries on). The real section tool enforces none of
// this (it draws on any view), so nothing here blocks: every finding has a specific action and "Draw anyway". Pure apart from localStorage (optional).
//   empty: no collars at all   coords: collars with no usable easting / northing   untraceable: collars but no trace (no depth, no survey)
//   hidden: every hole with a trace is unchecked in the Holes list
// -> { ok: true } | { ok: false, kind, n? }
export function sectionGuideCheck({ collars, traces, visibleHoles }) {
  const C = collars || [], T = traces || [];
  if (!C.length) return { ok: false, kind: "empty" };
  const none = (v) => v === null || String(v).trim() === ""; // TASKS.csv #5391: +"  " is 0
  const bad = C.filter((c) => !(Number.isFinite(+c?.x) && Number.isFinite(+c?.y)) || none(c?.x) || none(c?.y)).length;
  if (bad) return { ok: false, kind: "coords", n: bad };
  if (!T.length) return { ok: false, kind: "untraceable" };
  if (!T.some((t) => (visibleHoles || {})[t.hole_id] !== false)) return { ok: false, kind: "hidden" };
  return { ok: true };
}

const KEY = "geostrix.sectionGuide";
export function guidePending() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } }
export function setGuidePending(on) { try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* no storage */ } }

// TASKS.csv #5212: the section picture that just landed on a Layout page (a strip log has a depth scale: not one)
export function landedSection(additions, page) {
  const a = (additions || []).find((x) => x.type === "image" && x.sectionTabId && !(x.depthHeightAtCaptureM > 0));
  return a ? { id: a.sectionTabId, page } : null;
}
