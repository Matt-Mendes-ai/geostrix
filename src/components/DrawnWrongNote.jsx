// TASKS.csv #5393 — one line on a surface or block model built from drilling while the project was in feet (lib/drawnWrong.js)
import React from "react";
import { t as tr } from "../lib/i18n.js";

export default function DrawnWrongNote({ of }) {
  return of?.params?.holesDrawnWrong ? (
    <div role="note" data-drawn-wrong="" title={of.params.holesDrawnWrong === "may" ? tr("The project was in feet when this was built, so the hole paths were wrong. It records no source and may have been built from them: build it again from the moved holes.") : tr("The project was in feet when this was built, so the hole paths it was built from were wrong. Build it again from the moved holes.")}
      style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", padding: "0 8px 4px" }}>{tr("Built while holes were drawn wrong. Run again.")}</div>
  ) : null;
}
