// TASKS.csv #5214 (usability phase 3, step 2) — Find a tool: one box that finds a tool by its name, a plain task or a geological synonym (lib/startChecklistFind.js) and
// opens it. A lazy chunk: App.jsx loads it the first time the Find button, Ctrl+K or View > Find a tool… asks (seq counts the asks). A tool that needs data
// greys with what it needs, and Enter does the recovery (as the Tasks list does). It only opens tools; the mode (Basic / All tools) is never changed.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { useUiMode } from "../lib/uiMode.js";
import { t as tr, currentLanguage } from "../lib/i18n.js";
import { allCommands, rank, statusOf, runCommand, TAB_NAME } from "../lib/startChecklistFind.js";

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
  const found = useMemo(() => rank(q, list, { lang: currentLanguage(), current: tab }), [q, list, tab]);
  if (!open) return null;
  const go = async (c) => {
    if (!c) return;
    const r = await runCommand(c, store);
    if (r.ok || (!r.reason && c.kind !== "tool") || statusOf(c, store)) setOpen(false);
    else if (r.reason) setSay(r.reason);
  };
  const key = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); back(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => (found.length ? (i + 1) % found.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => (found.length ? (i + found.length - 1) % found.length : 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(found[at]); }
  };
  return (
    <div ref={box} role="dialog" aria-label={title} data-find="" onKeyDown={key} className="ge-card"
      style={{ position: "fixed", top: 56, insetInlineStart: "50%", transform: "translateX(-50%)", zIndex: 57, width: "min(460px, calc(100vw - 24px))", padding: 8, borderRadius: 10, boxShadow: "var(--shadow-pop)", display: "flex", flexDirection: "column", gap: 4 }}>
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); setSay(""); }} placeholder={title}
        role="combobox" aria-expanded="true" aria-controls="gs-find-list" aria-activedescendant={found[at] ? `gs-find-${at}` : undefined} autoComplete="off" spellCheck={false}
        style={{ font: "inherit", padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg)", color: "var(--color-text)" }} />
      <ul id="gs-find-list" role="listbox" style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: "50vh", overflow: "auto" }}>
        {found.map((c, i) => {
          const need = statusOf(c, store);
          return (
            <li key={c.id} id={`gs-find-${i}`} role="option" aria-selected={i === at} aria-disabled={need ? true : undefined} data-find-row={c.name} onMouseEnter={() => setAt(i)} onClick={() => go(c)}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 6, cursor: "pointer", background: i === at ? "var(--color-bg-subtle)" : "transparent", opacity: need ? 0.75 : 1 }}>
              <span style={{ flex: 1, fontWeight: i === at ? 600 : 400 }}>{tr(c.name)}</span>
              {need && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{need.reason}</span>}
              {!need && c.adv && mode === "simple" && <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-tier-advanced)" }}>{tr("All tools")}</span>}
              <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{c.tab ? tr(TAB_NAME[c.tab]) : ""}</span>
            </li>
          );
        })}
      </ul>
      {q && !found.length && <div role="status" style={{ padding: "4px 8px", color: "var(--color-text-muted)" }}>{tr("No match")}</div>}
      {say && <div role="status" style={{ padding: "4px 8px", color: "var(--color-warn-text)" }}>{say}</div>}
    </div>
  );
}
