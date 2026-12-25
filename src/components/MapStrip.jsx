// TASKS.csv #5706 — the square buttons of the Maps plan's strip, down the right side of the map: an icon over a short word, the whole name for a
// screen reader and in the tooltip.
import React from "react";

export default function StripButton({ icon: Icon, label, name = label, pressed, primary, ...props }) {
  return (
    <button type="button" data-btn-own="" className={primary ? "gs-mapstrip-btn gs-mapstrip-btn--primary" : "gs-mapstrip-btn"} aria-label={name} aria-pressed={pressed} {...props}>
      <Icon size={16} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
