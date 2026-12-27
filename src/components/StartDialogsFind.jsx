// TASKS.csv #5214 (usability phase 3, step 2) — Find a tool: one box that finds a tool by its name, a plain task or a geological synonym (lib/startChecklistFind.js) and
// opens it. A lazy chunk: App.jsx loads it the first time the Find button, Ctrl+K or View > Find a tool… asks (seq counts the asks). A tool that needs data
// greys with what it needs, and Enter does the recovery (as the Tasks list does). It only opens tools; the mode (Basic / All tools) is never changed.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { useUiMode } from "../lib/uiMode.js";
import { t as tr, currentLanguage } from "../lib/i18n.js";
import { allCommands, rank, statusOf, runCommand, innerName, TAB_NAME } from "../lib/startChecklistFind.js";
import { suggestionFor } from "../lib/nextStepsNow.js"; // TASKS.csv #5216
import { openHelp } from "../lib/help.js";
import { sidePanelTrialOn } from "../lib/sidePanelTabs.js";
import { objective, setObjective, runAct } from "../lib/startChecklistTasks.js";

const back = () => document.querySelector("[data-find-btn]")?.focus?.();

export default function FindTool({ seq, tab }) {
  const store = useStore(), { mode } = useUiMode();
  const [open, setOpen] = useState(true), [q, setQ] = useState(""), [at, setAt] = useState(0), [say, setSay] = useState("");
  const title = tr("Find a tool");
  const box = useRef(null), input = useRef(null), list = useMemo(allCommands, []);
  useEffect(() => { setOpen(true); setQ(""); setAt(0); setSay(""); }, [seq]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const away = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.("[data-find-btn]")) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const trialOn = sidePanelTrialOn(); // TASKS.csv #5689 — read as the box draws: it stays mounted while closed
  const ranked = useMemo(() => rank(q, list, { lang: currentLanguage(), current: tab, trialOn }), [q, list, tab, trialOn]);
  // TASKS.csv #5216 — the project's one suggestion leads an empty box, and a search for "next" or "what now" (the same line as the Tasks list's Next row, not a new command)
  const asks = !q.trim() || /^(next|what now|what's next|suggest)/i.test(q.trim()) || (q.trim().length > 1 && tr("Next step").toLowerCase().startsWith(q.trim().toLowerCase()));
  const lead = useMemo(() => { if (!asks) return null; const s = suggestionFor(store, { objective: objective(), tab: tab === "maps" || tab === "layout" ? tab : null }).step; return s ? { id: `next:${s.id}`, kind: "next", name: tr("Next: {name}", { name: tr(s.label) }), step: s } : null; }, [asks, store, tab]);
  const found = useMemo(() => (lead ? [lead, ...ranked] : ranked), [lead, ranked]);
  const start = lead ? 1 : 0, sel = Math.max(0, Math.min(found.length - 1, at + start)); // the box opens on the first FOUND tool, as before: Enter does what it did; the suggestion is one ArrowUp away
  if (!open) return null;
  const go = async (c) => {
    if (!c) return;
    if (c.kind === "next") { setObjective(c.step.row); runAct(c.step.act, store); setOpen(false); return; } // the Tasks row's own route, as the Next row runs it
    const r = await runCommand(c, store);
    if (r.ok || (!r.reason && c.kind !== "tool") || statusOf(c, store)?.fix) setOpen(false);
    else if (r.reason) setSay(r.reason);
  };
  const key = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); back(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => (found.length ? ((i + start + 1) % found.length) - start : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => (found.length ? ((i + start + found.length - 1) % found.length) - start : 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (found.length) go(found[sel]); else if (q.trim()) { openHelp(null, q.trim()); setOpen(false); } }
  };
  return (
    <div ref={box} role="dialog" aria-label={title} data-find="" onKeyDown={key} className="ge-card"
      style={{ position: "fixed", top: 56, left: "50%", transform: "translateX(-50%)" /* #5441: left, not the start side — the shift does not flip in Arabic */, zIndex: 57, width: "min(460px, calc(100vw - 24px))", padding: 8, borderRadius: 10, boxShadow: "var(--shadow-pop)", display: "flex", flexDirection: "column", gap: 4 }}>
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); setSay(""); }} placeholder={title}
        role="combobox" aria-expanded="true" aria-controls="gs-find-list" aria-activedescendant={found[sel] ? `gs-find-${sel}` : undefined} autoComplete="off" spellCheck={false}
        style={{ font: "inherit", padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg)", color: "var(--color-text)" }} />
      <ul id="gs-find-list" role="listbox" style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: "50vh", overflow: "auto" }}>
        {found.map((c, i) => {
          const need = c.kind === "next" ? null : statusOf(c, store);
          return (
            <li key={c.id} id={`gs-find-${i}`} role="option" aria-selected={i === sel} aria-disabled={need && !need.fix ? true : undefined} data-find-row={c.name} onMouseEnter={() => setAt(i - start)} onClick={() => go(c)}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 6, cursor: "pointer", background: i === sel ? "var(--color-bg-subtle)" : "transparent", opacity: need ? 0.75 : 1 }}>
              <span style={{ flex: 1, fontWeight: i === sel ? 600 : 400 }}>{innerName(c)}</span>
              {need && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{need.reason}</span>}
              {!need && c.adv && mode === "simple" && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-tier-advanced)" }}>{tr("All tools")}</span>}
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{c.kind === "next" ? c.step.evidence : c.tab ? tr(TAB_NAME[c.tab]) : ""}</span>
            </li>
          );
        })}
      </ul>
      {q && !found.length && <div role="status" style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 8px", color: "var(--color-text-muted)" }}>{tr("No match")}
        <button type="button" className="gs-btn gs-btn--sm" data-find-help="" onClick={() => { openHelp(null, q.trim()); setOpen(false); }}>{tr("Search the help")}</button></div>}{/* #5654 */}
      {say && <div role="status" style={{ padding: "4px 8px", color: "var(--color-warn-text)" }}>{say}</div>}
    </div>
  );
}
