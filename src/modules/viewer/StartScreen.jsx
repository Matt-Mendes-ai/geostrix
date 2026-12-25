// TASKS.csv #5706 — the start screen, two cards side by side (Matt's yes to the pictures, 2026-12-24): your own data on one, the samples on the
// other. It replaces the one wide card (#4094) whose table showed three samples at 1366 x 768, with the description cut by the button and the
// close button under the map button (#5716). The layout follows the width of the view, not of the window (app.css, .gs-start).
import React, { useId } from "react";
import { t as tr } from "../../lib/i18n.js";

export default function StartScreen({ headline, children, samples, footnote, onClose }) {
  const id = useId();
  return (
    <div className="gs-start" data-start-screen="">
      <div className="gs-start-row">
        <section className="ge-card gs-start-card gs-start-yours" aria-labelledby={`${id}y`}>
          <h2 id={`${id}y`} className="gs-start-title">{headline}</h2>
          {children}
          {footnote}
        </section>
        <section className="ge-card gs-start-card gs-start-samples" aria-labelledby={`${id}s`}>
          <h2 id={`${id}s`} className="gs-start-title">{tr("Samples")}</h2>
          {samples}
          {/* TASKS.csv #1327 — it can always be closed; last in the tab order, drawn in the corner */}
          <button data-btn-own="" type="button" className="gs-start-close" onClick={onClose} aria-label={tr("Close")} title={tr("Close")}>×</button>
        </section>
      </div>
    </div>
  );
}
