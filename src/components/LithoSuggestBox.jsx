import React, { useMemo, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { suggestGroups, groupingPlan } from "../lib/lithoHarmonize.js";
import { muted } from "../modules/viewer/panes/paneParts.jsx";
import { Lightbulb } from "lucide-react"; // its own chunk, not at startup (vite.config.js)

// TASKS.csv #2004 (design docs/ideas/litho-code-harmonization.md) — "Suggest groups" in the Lithology groups pane: the ungrouped codes whose
// meaning (the project's code dictionary, the code read as a rock word, a common abbreviation) names the same rock, listed by proposed group
// with a tick each. Nothing is written until Apply; a close spelling or a code whose descriptions name different rocks starts unticked.
// Lazy: the thesaurus and the matching load when the button is first clicked.
const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const SHOWN_GROUPS = 40;

function sourceText(p) {
  if (p.qualifiers?.length) return tr("its meaning in the code dictionary: {meaning} — {q}: a different unit from its host rock, so unticked", { meaning: p.meaning, q: p.qualifiers.join(" ") }); // #3770
  if (p.how === "fuzzy") return tr("a close spelling of \"{word}\" ({d} letter(s) off)", { word: p.word, d: p.distance });
  if (p.source === "dictionary") return tr("its meaning in the code dictionary: {meaning}", { meaning: p.meaning });
  if (p.source === "abbreviation") return tr("a common abbreviation");
  return tr("the code read as a rock name");
}

// noneYet: "No groups yet." (#5779: with no group the button stands in one card with it)
export default function LithoSuggestBox({ noneYet = null }) {
  const { layers, lithoGroups, codeDictionary, addLithoGroup, updateLithoGroup } = useStore();
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState({}); // code -> true: the user's change to the default tick
  const [done, setDone] = useState(null);
  const sug = useMemo(() => (open ? suggestGroups(layers?.litho || [], lithoGroups || [], codeDictionary?.litho || null) : null), [open, layers?.litho, lithoGroups, codeDictionary]);
  const ticked = (p) => (off[p.code] === undefined ? p.tick : !off[p.code]);
  const picks = sug ? sug.proposals.filter(ticked) : [];
  const byGroup = useMemo(() => {
    const m = new Map();
    for (const p of sug?.proposals || []) (m.get(p.groupName + "|" + (p.groupId || "")) || m.set(p.groupName + "|" + (p.groupId || ""), { name: p.groupName, id: p.groupId, list: [] }).get(p.groupName + "|" + (p.groupId || ""))).list.push(p);
    return [...m.values()];
  }, [sug]);
  const apply = () => {
    const plan = groupingPlan(picks);
    for (const a of plan.adds) addLithoGroup({ name: a.name, codes: a.codes });
    for (const e of plan.extends) { const g = (lithoGroups || []).find((x) => x.id === e.id); if (g) updateLithoGroup(e.id, { codes: [...new Set([...(g.codes || []), ...e.codes])] }); }
    setDone({ codes: picks.length, adds: plan.adds.length, ext: plan.extends.length });
    setOpen(false); setOff({});
  };
  if (!(layers?.litho || []).length) return noneYet && <div className="tl-card">{noneYet}</div>;
  if (!open) {
    const button = (<>
      <button type="button" onClick={() => { setOpen(true); setDone(null); }} className="gs-btn gs-btn--sm" style={{ alignSelf: "flex-start" }} title={tr("Propose groups for the ungrouped codes that name the same rock (BAS, Bslt and Basalt), from what each code means. Nothing changes until you apply it.")}><Lightbulb size={13} />{tr("Suggest from rock names")}</button>
      {done && <div role="status" style={muted}>{tr("Grouped {n} codes: {adds} new group(s), {ext} existing group(s) extended.", { n: done.codes.toLocaleString(), adds: done.adds, ext: done.ext })}</div>}
    </>);
    return noneYet ? <div className="tl-card" style={{ gap: 8 }}>{noneYet}{button}</div> : button;
  }
  return (
    <div role="group" aria-label={tr("Suggested groups")} className="tl-card" style={{ ...small, gap: 7 }}>
      <div style={{ fontWeight: 600 }}>{tr("Suggested groups")}</div>
      {!byGroup.length && <div>{tr("Nothing to suggest: no ungrouped code names a rock that another code names too, or that a group already holds.")}</div>}
      {byGroup.slice(0, SHOWN_GROUPS).map((g) => (
        <div key={g.name + (g.id || "")}>
          <div style={{ fontWeight: 600, color: "var(--color-text)" }}>{g.id ? tr("{name} (existing group)", { name: g.name }) : tr("{name} (new group)", { name: g.name })}</div>
          {g.list.map((p) => (
            <label key={p.code} style={{ display: "flex", gap: 6, alignItems: "flex-start", cursor: "pointer" }}>
              <input type="checkbox" checked={ticked(p)} onChange={(e) => setOff((o) => ({ ...o, [p.code]: !e.target.checked }))} style={{ marginTop: 2 }} />
              <span>
                <b>{p.code}</b> ({p.total.toLocaleString()}) — {sourceText(p)}
                {p.others.length > 0 && <span style={{ color: "var(--color-warn-text)" }}> {tr("Its descriptions also name: {rocks}.", { rocks: p.others.join(", ") })}</span>}
              </span>
            </label>
          ))}
        </div>
      ))}
      {byGroup.length > SHOWN_GROUPS && <div>{tr("({n} more not listed)", { n: byGroup.length - SHOWN_GROUPS })}</div>}
      {sug.unrecognized.length > 0 && <div>{tr("{n} code(s) were not recognized and are left alone: {codes}", { n: sug.unrecognized.length, codes: sug.unrecognized.slice(0, 12).map((u) => u.code).join(", ") + (sug.unrecognized.length > 12 ? ", …" : "") })}</div>}
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" onClick={apply} disabled={!picks.length} className="gs-btn gs-btn--primary gs-btn--sm" style={{ minHeight: 0, fontSize: "var(--font-size-sm)" }}>{tr("Apply {n} ticked", { n: picks.length.toLocaleString() })}</button>
        <button type="button" onClick={() => { setOpen(false); setOff({}); }} className="gs-btn gs-btn--sm">{tr("Close")}</button>
      </div>
    </div>
  );
}
