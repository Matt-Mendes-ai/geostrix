// TASKS.csv #5216 (usability phase 5, slice 1) — the one next-step suggestion, drawn as a line at the top of the Tasks list (the Tasks host mounts it; a lazy chunk with it).
// What it shows: "Next: <the Tasks row's label>", the evidence (the Tasks words), the row's own button (Add / Open / Draw), Not now, and a Why fold (what was read, what the check
// assumes, what it cannot know, and Don't suggest this). It only POINTS: the button runs the Tasks row's existing route, so nothing changes until the person confirms in that
// tool. No block, no motion, no focus taken. Silence (nothing is pending) draws nothing at all, not even "nothing to suggest". Rules and checks: lib/startChecklistNext.js.
import React, { useMemo, useSyncExternalStore } from "react";
import { t as tr } from "../lib/i18n.js";
import MoreFold from "./MoreFold.jsx";
import { nextSteps } from "../lib/startChecklistNext.js";
import { nextPrefs } from "../lib/nextStepsPrefs.js";
import { holeVisibilityNow } from "../lib/holeVisibilityShare.js";
import { runSteps, setObjective } from "../lib/startChecklistTasks.js";

const link = { background: "none", border: "none", padding: 0, color: "var(--color-primary)", cursor: "pointer", font: "inherit", textDecoration: "underline" };
const line = { display: "flex", flexDirection: "column", gap: 2 };

// the preferences change the answer: a plain version counter keeps the list in step with Not now / Don't suggest / Show
let version = 0;
nextPrefs.subscribe(() => { version++; });
const watch = (f) => nextPrefs.subscribe(f);
// where the person is: the active module tab's own words (the Hidden holes line is about Maps and Layout, which draw only the checked holes)
const tabNow = () => { const on = typeof document !== "undefined" ? document.querySelector('.ge-tool-btn[aria-current="page"]')?.textContent?.trim() : ""; return on && on === tr("Maps") ? "maps" : on && on === tr("Layout") ? "layout" : null; };

export default function NextRow({ store, objective, guideOpen = false, onDone }) {
  useSyncExternalStore(watch, () => version, () => version);
  const key = store.getProjectToken?.().key ?? store.activeTabId ?? "";
  const r = useMemo(() => nextSteps({ ...store, holeVisibility: holeVisibilityNow() }, { objective, guideOpen, tab: tabNow(), hidden: nextPrefs.hidden(key), off: nextPrefs.off() }), [store, objective, guideOpen, key, version]);
  const step = r.step;
  if (!step && !r.hidden.length) return null;
  const w = step?.why();
  return (
    <div data-next="" role="group" aria-label={tr("Next step")} style={{ ...line, paddingBottom: 6, borderBottom: "1px solid var(--color-border)" }}>
      {step && (
        <>
          <div style={{ fontWeight: 600 }}>{tr("Next: {name}", { name: tr(step.label) })}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ flex: 1, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{step.evidence}</span>
            <button className="gs-btn" type="button" data-next-go="" onClick={() => { setObjective(step.row); runSteps(step.act); onDone?.(); }}>{tr(step.btn)}</button>
            <button data-btn-own="" type="button" style={link} data-next-later="" onClick={() => nextPrefs.notNow(key, step.id, step.sig)}>{tr("Not now")}</button>
          </div>
          <MoreFold key={step.id} summary={tr("Why")} style={{ marginBottom: 0 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-sm)" }}>
              <span><b>{tr("Based on")}</b> {tr(w.based)}</span>
              <span><b>{tr("Assumes")}</b> {tr(w.assumes)}</span>
              <span><b>{tr("Doesn't cover")}</b> {tr(w.doesnt)}</span>
              <button data-btn-own="" type="button" style={{ ...link, alignSelf: "flex-start" }} data-next-off="" onClick={() => nextPrefs.setOff(step.id, true)}>{tr("Don't suggest this")}</button>
            </div>
          </MoreFold>
        </>
      )}
      {r.hidden.length > 0 && (
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
          {tr("Hidden ({n})", { n: r.hidden.length })} <button data-btn-own="" type="button" style={link} data-next-show="" onClick={() => nextPrefs.showAll(key)}>{tr("Show")}</button>
        </div>
      )}
    </div>
  );
}
