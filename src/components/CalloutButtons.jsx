// TASKS.csv #6063 — on the section window's Labels card: the call-outs taken off a Report figure come back, and so does its own wording
import React from "react";
import { Eye, RotateCcw } from "./icons.js";
import { t as tr } from "../lib/i18n.js";

export default function CalloutButtons({ labels, changeLabels }) {
  const typed = labels.texts?.length || Object.keys(labels.blockText || {}).length;
  return (
    <>
      <button type="button" data-restore-callouts="" onClick={() => changeLabels({ removed: [] })} disabled={!labels.removed?.length} className="gs-btn gs-btn--sm"><Eye size={14} />{" "}{tr("Restore call-outs")}</button>
      <button type="button" data-original-text="" onClick={() => changeLabels({ texts: [], blockText: {} })} disabled={!typed} className="gs-btn gs-btn--sm" title={tr("Double-click a text to edit it.")}><RotateCcw size={14} />{" "}{tr("Original text")}</button>
    </>
  );
}
