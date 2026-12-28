// TASKS.csv #5779 (group 6) — the cards of Geochem's side panel: a name, what is loaded, and the tools that belong to it. A form (Grid to raster, Calculated element) has the same
// head with its "?" (short lines, and the Help page) and an × that closes it.
import React, { useState } from "react";
import { X } from "./icons.js";
import DialogHelpCard from "./DialogHelpCard.jsx";
import { t as tr } from "../lib/i18n.js";

const iconBtn = { background: "none", border: "none", padding: "0 3px", cursor: "pointer", color: "var(--color-text-secondary)", font: "inherit", fontSize: "var(--font-size-base)", lineHeight: 1.2 };

export function CardHead({ title, lines = null, page = null, onClose = null, children }) {
  const [help, setHelp] = useState(false);
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", fontWeight: 700, color: "var(--color-text)" }}>{title}</span>
        {children}
        {(lines || page) && <button data-btn-own="" type="button" data-card-help={page || ""} aria-label={`? ${title}`} aria-expanded={help} onClick={() => setHelp((h) => !h)} style={iconBtn}>?</button>}
        {onClose && <button data-btn-own="" type="button" aria-label={tr("Close")} onClick={onClose} style={{ ...iconBtn, display: "inline-flex" }}><X size={14} /></button>}
      </div>
      {help && <div role="note"><DialogHelpCard lines={lines || []} page={page} /></div>}
    </>
  );
}

export default function SideCard({ children, style, ...rest }) {
  return <div {...rest} style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", marginTop: 10, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.4, ...style }}>{children}</div>;
}
