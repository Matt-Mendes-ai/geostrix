// TASKS.csv #5393 — one line on a surface or block model built from drilling while the project was in feet (lib/drawnWrong.js)
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { inputsElsewhere, oldInputsLine } from "../lib/oldInputs.js";

const small = { fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", padding: "0 8px 4px" };

export default function DrawnWrongNote({ of }) {
  if (inputsElsewhere(of)) return <div role="note" data-old-inputs="" style={small}>{oldInputsLine()}</div>; // TASKS.csv #5401
  return of?.params?.holesDrawnWrong ? (
    <div role="note" data-drawn-wrong="" title={of.params.holesDrawnWrong === "may" ? tr("May be built from wrong hole paths: it records no source.") : tr("Built from wrong hole paths, while the project was in feet.")}
      style={small}>{tr("Built in feet. Run again.")}</div>
  ) : null;
}
