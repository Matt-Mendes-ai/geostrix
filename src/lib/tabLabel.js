// TASKS.csv #5935 — what a project not yet named is called on screen: its first imported file and its hole count, else its tab's number. The tab, the close and quit
// questions and the recovery banner read it here, so they say the same. A label only: never the project's name, a title block or a file name.
import { t as tr } from "./i18n.js";
import { holeCount } from "./collarAttrs.js";

export const unnamed = (name) => !name || /^(?:Recovered: )*Untitled project$/.test(name);

// tab: { name, no (the tab's number, 1 up), project: { firstFile }, collars }
export function tabLabel({ name, no, project, collars }) {
  if (!unnamed(name)) return name;
  const n = Array.isArray(collars) ? holeCount(collars) : 0, base = project?.firstFile || `${tr("Untitled project")}${no > 1 ? ` ${no}` : ""}`;
  return `${/^Recovered: /.exec(name || "")?.[0] || ""}${base}${n ? ` · ${n === 1 ? tr("{n} hole", { n }) : tr("{n} holes", { n: n.toLocaleString() })}` : ""}`;
}
// a list of them; of unnamed ones that read the same (one file imported twice), the later tabs add their number
export function tabLabels(tabs) {
  const seen = new Set();
  return tabs.map((t) => { const l = tabLabel(t), again = unnamed(t.name) && seen.has(l); seen.add(l); return again && t.no ? `${l} (${t.no})` : l; });
}
// the open tabs: the shown one's data is live, the others' is in their payload
export const openTabLabels = (tabs, activeId, project, collars) =>
  tabLabels(tabs.map((t) => (t.id === activeId ? { name: project?.name, no: t.no, project, collars } : payloadTab(t))));
export const payloadTab = (t) => ({ name: t.name, no: t.no, project: t.payload?.project, collars: t.payload?.collars });

export const freeTabNo = (tabs) => { let n = 1; while (tabs.some((t) => t.no === n)) n++; return n; };
// recovered tabs keep the numbers they had, where no open tab has them; a copy without any (an older one) is counted from 1
export function numberTabs(tabs, open = []) {
  const all = [...open];
  return tabs.map((t, i) => { const want = Number(t.no) || i + 1, no = all.some((o) => o.no === want) ? freeTabNo(all) : want; all.push({ no }); return { ...t, no }; });
}
