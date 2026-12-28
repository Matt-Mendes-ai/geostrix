// TASKS.csv #5232 phase 5 — the folder watch control (As-drilled tab): choose a folder; new survey files in it update the tracking. Loaded on demand (lib/surveyWatch.js does the work).
import React, { useEffect, useState } from "react";
import AdvancedFold from "./AdvancedFold.jsx"; // the words stay behind a fold (the page is busy enough)
import { Note } from "./plannedHoleFields.jsx"; // TASKS.csv #5946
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
    <div data-survey-watch="">
      <AdvancedFold summary={tr("Watch")} data-fine-tune="survey-watch" note="" open={s.running || !!s.problem || undefined} style={{ marginBottom: 0 }}><div className="sp-stack">
      <div className={s.running ? "tl-with-btn" : "tl-btns"}>
        {s.running ? (
          <>
            <NameInSentence text={tr("Watching {name}", { name: NAME_HERE })} name={s.name} title={s.name} />
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.stop()}>{tr("Stop")}</button>
          </>
        ) : (
          <>
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.choose(pk)}>{tr("Watch folder…")}</button>
            {last && <button type="button" className="gs-btn gs-btn--sm" onClick={() => W.resume(pk)}>{tr("Resume {name}", { name: baseName(last) })}</button>}
          </>
        )}
      </div>
      {s.running && s.file && !s.problem && <Note>{tr("Last: {file}", { file: s.file })}</Note>}
      {s.problem && <div className="tl-fails">{s.problem === "refused" ? s.error : `${({ gone: tr("No folder"), big: tr("Too big"), locked: tr("Locked"), view: tr("No 3D view") })[s.problem] || tr("Unreadable")}${s.file ? `: ${s.file}` : ""}`}</div>}
      </div></AdvancedFold>
    </div>
  );
}
