// TASKS.csv #5215 (usability phase 4) — the state of a learning path: which path, which step, seen steps. A lazy chunk loaded with the Tasks / Find host the first time a
// "Guide me" asks (menu action "learn" after requestModuleAction("learn-start", { id })). The path itself is data (src/lib/learn); what each step opens is the app's own route.
// Only the path and the step are kept, in memory: a project switch ends the guide, and nothing here touches the project or the Basic / All tools mode.
import React, { useEffect, useRef, useState } from "react";
import LearnBar from "./LearnBar.jsx";
import { useStore } from "../lib/store.jsx";
import { useModuleAction } from "../lib/menuRequests.js";
import { openHelp } from "../lib/help.js";
import { learnPath, learnStatus, needsSample } from "../lib/learn/paths.js";
import { runSteps } from "../lib/startChecklistTasks.js";
import { runCommand } from "../lib/startChecklistFind.js";
import { creditOf } from "../lib/learn/lazy.js";

const gesture = (a) => { try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: a })); } catch { /* no window */ } };
export function runStep(step, store) {
  if (Array.isArray(step.act)) runSteps(step.act);
  else if (step.act?.tool) runCommand({ kind: "tool", tab: step.act.tool[0], name: step.act.tool[1] }, store);
}

export default function LearnHost() {
  const store = useStore();
  const [st, setSt] = useState(null); // { id, pin (a step the user chose, else the first not done), ask }
  const seen = useRef(new Set()), tab = useRef(store.activeTabId), box = useRef(null);
  useModuleAction(["learn-start"], (a, p) => { const path = learnPath(p?.id); if (path) { seen.current = new Set(); setSt({ id: path.id, pin: null, ask: needsSample(store, path) }); } });
  useEffect(() => { if (tab.current !== store.activeTabId) { tab.current = store.activeTabId; setSt(null); } }, [store.activeTabId]); // a guide belongs to its project
  useEffect(() => { if (st) box.current?.querySelector("[data-learn]")?.focus?.(); }, [st?.id]);
  const path = st && learnPath(st.id);
  if (!path) return null;
  const status = learnStatus(path, store, seen.current), at = st.pin ?? status.at, step = path.steps[at];
  const pass = () => seen.current.add(step.id);
  const go = (i) => setSt({ ...st, pin: Math.max(0, Math.min(path.steps.length - 1, i)) });
  return (
    <div ref={box}>
      <LearnBar path={path} credit={creditOf(path.sample.id)} status={status} at={at} ask={st.ask} onGo={go} onBack={() => go(at - 1)} onNext={() => { pass(); go(at + 1); }} onClose={() => setSt(null)} onHelp={() => openHelp(step.help)}
        onOpen={() => { if (st.ask) setSt({ ...st, ask: false }); pass(); runStep(path.steps[st.ask ? 0 : at], store); }}
        onSample={() => { gesture(`sample:${path.sample.id}`); setSt({ ...st, ask: false }); }} />
    </div>
  );
}
