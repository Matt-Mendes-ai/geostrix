// TASKS.csv #5215 (usability phase 4) — the state of a learning path: which path, which step, seen steps. A lazy chunk loaded with the Tasks / Find host the first time a
// "Guide me" asks (menu action "learn" after requestModuleAction("learn-start", { id })). The path itself is data (src/lib/learn); what each step opens is the app's own route.
// Only the path and the step are kept, in memory: a project switch ends the guide, and nothing here touches the project or the Basic / All tools mode.
import React, { useEffect, useRef, useState } from "react";
import LearnBar from "./LearnBar.jsx";
import { useStore } from "../lib/store.jsx";
import { useModuleAction } from "../lib/menuRequests.js";
import { openHelp } from "../lib/help.js";
import { learnPath, learnStatus, needsSample, guideSurvives } from "../lib/learn/paths.js";
import { runSteps } from "../lib/startChecklistTasks.js";
import { runCommand, toolCommand } from "../lib/startChecklistFind.js";
import { creditOf } from "../lib/learn/lazy.js";

const gesture = (a) => { try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: a })); } catch { /* no window */ } };
export function runStep(step, store) {
  if (Array.isArray(step.act)) runSteps(step.act);
  else if (step.act?.tool) runCommand(toolCommand(step.act.tool), store);
}

export default function LearnHost() {
  const store = useStore();
  const [st, setSt] = useState(null); // { id, pin (a step the user chose, else the first not done), ask }
  const seen = useRef(new Set()), tab = useRef(store.activeTabId), box = useRef(null);
  const asked = useRef(false); // the example was asked for: its new tab keeps the guide (#5217)
  useModuleAction(["learn-start"], (a, p) => { const path = learnPath(p?.id); if (path) { seen.current = new Set(); setSt({ id: path.id, pin: null, ask: needsSample(store, path) }); } });
  useEffect(() => { if (tab.current !== store.activeTabId) { tab.current = store.activeTabId; if (!guideSurvives(asked.current, store, st && learnPath(st.id))) setSt(null); asked.current = false; } }, [store.activeTabId]); // a guide belongs to its project
  useEffect(() => { if (st) box.current?.querySelector("[data-learn]")?.focus?.(); }, [st?.id]);
  const path = st && learnPath(st.id);
  if (asked.current && path && !needsSample(store, path)) asked.current = false; // the example loaded into this tab
  if (!path) return null;
  const status = learnStatus(path, store, seen.current), at = st.pin ?? status.at, step = path.steps[at];
  const pass = () => seen.current.add(step.id);
  const go = (i) => setSt({ ...st, pin: Math.max(0, Math.min(path.steps.length - 1, i)) });
  return (
    <div ref={box}>
      <LearnBar path={path} credit={creditOf(path.sample.id)} status={status} at={at} ask={st.ask} onGo={go} onBack={() => go(at - 1)} onNext={() => { pass(); go(at + 1); }} onClose={() => setSt(null)} onHelp={(id) => openHelp(id || step.help)}
        onOpen={() => { pass(); setSt({ ...st, ask: false }); runStep(path.steps[st.ask ? 0 : at], store); }}
        onSample={() => { asked.current = true; gesture(`sample:${path.sample.id}`); setSt({ ...st, ask: false }); }} />
    </div>
  );
}
