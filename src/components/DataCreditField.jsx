// TASKS.csv #4155 — the project's data credit, typed once where the project's details live (Maps > Project CRS, Layout > Project title).
// Before this the only way to set it was a data_credit column in a collar file (#3659) or a sample's own. It is project.dataCredit: shown in the status bar,
// printed in Layout's {credits} and written into exports (#3496 / #3527 / #3591). Blank removes it (setProjectDataCredit does).
import React from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";

export default function DataCreditField({ style, inputStyle, className, inputClass }) {
  const { project, setProjectDataCredit } = useStore();
  return (
    <label className={className} style={className ? style : { display: "block", ...style }}>
      <span>{tr("Data credit")}</span>
      <input type="text" className={inputClass} data-data-credit="" value={project?.dataCredit ?? ""} onChange={(e) => setProjectDataCredit?.(e.target.value)} style={inputStyle} />
    </label>
  );
}
