// TASKS.csv #5213 (usability phase 2) — the Tasks list and the chip that keeps the chosen task across module changes. A lazy chunk: App.jsx loads it
// the first time the Tasks button, View > Tasks… or the start card asks (seq counts the asks). Rows and routes: lib/startChecklistTasks.js. Nothing here changes
// the Basic / All tools mode; a row's button runs an existing route and closes the list.
import { retryLazy } from "../lib/lazyRetry.js";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { X } from "./icons.js";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { pathForTask, startLearn, learnWanted, learnDone, GUIDE_ME } from "../lib/learn/paths.js"; // TASKS.csv #5215
import NextRow from "./StartDialogsNext.jsx"; // TASKS.csv #5216 — the one next-step suggestion, at the top of the list
import { taskRows, exportChoices, runSteps, runExport, objective, setObjective, clearObjective, onObjective } from "../lib/startChecklistTasks.js";

const link = { background: "none", border: "none", padding: 0, color: "var(--color-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline" };
const where = () => { const r = document.querySelector("[data-tasks-btn]")?.getBoundingClientRect(); if (!r) return { top: 96, right: 12 }; const top = r.bottom + 4; return r.left < window.innerWidth / 2 ? { top, left: Math.max(8, r.left) } : { top, right: Math.max(8, window.innerWidth - r.right) }; }; // under the button, on its side (right-to-left puts it at the left)
const back = () => document.querySelector("[data-tasks-btn]")?.focus?.();
const guideBarOpen = () => !!document.querySelector("[data-learn]"); // #5216 — one voice: while a guide bar is open it is the suggestion, so the Next row stays quiet

const Learn = retryLazy(() => import("./LearnHost.jsx")); // TASKS.csv #5215 — the guide bar of a learning path, mounted when Guide me asked

export default function TasksHost({ seq }) {
  const store = useStore();
  const [asked] = useState(learnWanted), init = useRef(false); // asked: the host was loaded by a Guide me, so the list stays closed
  const [open, setOpen] = useState(!asked), [obj, setObj] = useState(objective), [exp, setExp] = useState(false), [learn, setLearn] = useState(asked);
  const box = useRef(null), tab = useRef(store.activeTabId);
  const [at, setAt] = useState(where);
  useEffect(() => { if (!init.current) { init.current = true; learnDone(); return; } if (learnWanted()) { learnDone(); setLearn(true); } else setOpen(true); setExp(false); setAt(where()); }, [seq]);
  useEffect(() => onObjective(setObj), []);
  useEffect(() => { if (tab.current !== store.activeTabId) { tab.current = store.activeTabId; clearObjective(); } }, [store.activeTabId]); // a task belongs to its project
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector("[data-task] button")?.focus(); // the first Tasks row, as before the Next row (#5216): Enter does what it did; the suggestion is one Tab away
    const away = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.("[data-tasks-btn]")) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const rows = taskRows(store), mine = rows.find((r) => r.id === obj);
  const go = (r) => { setObjective(r.id); runSteps(r.act); setOpen(false); };
  const close = () => { setOpen(false); back(); };
  return (
    <>
      {learn && <Suspense fallback={null}><Learn /></Suspense>}
      {open && (
        <div ref={box} role="dialog" aria-label={tr("Tasks")} data-tasks="" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
          className="ge-card" style={{ position: "fixed", top: at.top, left: at.left, right: at.right, zIndex: 56, width: "min(340px, calc(100vw - 24px))", padding: "8px 10px", borderRadius: 10, boxShadow: "var(--shadow-pop)", display: "flex", flexDirection: "column", gap: 4 }}>
          <NextRow store={store} objective={obj} guideOpen={guideBarOpen()} onDone={() => setOpen(false)} />
          {rows.map((r) => (
            <div key={r.id} data-task={r.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ flex: 1 }}>{tr(r.label)}</span>
              <span style={{ fontSize: "var(--font-size-sm)", color: r.ok ? "var(--color-text-muted)" : "var(--color-warn-text)" }}>{r.status}</span>
              <button className="gs-btn" type="button" style={{ minWidth: 56 }} aria-expanded={r.id === "export" && r.ok ? exp : undefined} onClick={() => (r.id === "export" && r.ok ? setExp(!exp) : go(r))}>{tr(r.btn)}</button>
            </div>
          ))}
          {exp && (
            <div data-task-exports="" style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
              {exportChoices().map((c) => <button key={c.act} className="gs-btn" type="button" onClick={() => { setObjective("export"); runExport(c.act); setOpen(false); }}>{c.label}</button>)}
            </div>
          )}
        </div>
      )}
      {!open && mine && (
        <div role="status" data-task-chip="" className="ge-card" style={{ position: "fixed", left: 12, bottom: 64, zIndex: 55, display: "flex", alignItems: "center", gap: 8, padding: "4px 10px", borderRadius: 16, boxShadow: "var(--shadow-pop)" }}>
          <span>{tr("Task: {name}", { name: tr(mine.label) })}</span>
          {!mine.ok && <span style={{ color: "var(--color-warn-text)" }}>{mine.status}</span>}
          {pathForTask(mine.id) && <button data-btn-own="" data-task-guide="" type="button" style={link} onClick={() => startLearn(pathForTask(mine.id).id)}>{tr(GUIDE_ME)}</button>}
          <button data-btn-own="" type="button" style={link} onClick={() => runSteps(mine.act)}>{tr("Back")}</button>
          <button data-btn-own="" type="button" aria-label={tr("Close")} style={{ ...link, textDecoration: "none" }} onClick={clearObjective}><X size={14} aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
}
