// TASKS.csv #5232 phase 5 — the folder watch control (As-drilled tab): choose a folder; new survey files in it update the tracking. Loaded on demand (lib/surveyWatch.js does the work).
import React, { useEffect, useState } from "react";
import MoreFold from "./MoreFold.jsx"; // the words stay behind More (the tab is busy enough)
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import NameInSentence, { NAME_HERE } from "./NameInSentence.jsx"; // TASKS.csv #5867
import * as W from "../lib/surveyWatch.js";

const baseName = (p) => String(p || "").split(/[\\/]/).filter(Boolean).pop() || "";

export default function SurveyWatch() {
  const { project } = useStore();
  const pk = project?.name || "";
  const [s, setS] = useState(W.getState());
  useEffect(() => W.subscribe(setS), []);
  if (!W.available()) return null;
  const last = W.remembered(pk);
  return (
    <div data-survey-watch="" style={{ fontSize: "var(--font-size-xs)", margin: "6px 0" }}>
      <MoreFold summary={tr("Watch")} open={s.running || !!s.problem || undefined} style={{ marginBottom: 2 }}>
      <div style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
        {s.running ? (
          <>
            <NameInSentence style={{ flex: 1 }} text={tr("Watching {name}", { name: NAME_HERE })} name={s.name} />
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.stop()}>{tr("Stop")}</button>
          </>
        ) : (
          <>
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.choose(pk)}>{tr("Watch folder…")}</button>
            {last && <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.resume(pk)}>{tr("Resume {name}", { name: baseName(last) })}</button>}
          </>
        )}
      </div>
      {s.running && s.file && !s.problem && <div style={{ color: "var(--color-text-muted)" }}>{tr("Last: {file}", { file: s.file })}</div>}
      {s.problem && <div style={{ color: "var(--color-danger-fg)" }}>{s.problem === "refused" ? s.error : `${({ gone: tr("No folder"), big: tr("Too big"), locked: tr("Locked"), view: tr("No 3D view") })[s.problem] || tr("Unreadable")}${s.file ? `: ${s.file}` : ""}`}</div>}
      </MoreFold>
    </div>
  );
}
