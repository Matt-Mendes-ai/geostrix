// TASKS.csv #1199 — a geophysics result belongs in the main area, at a size a section can be read: the sidebar kept it 320 px wide beside 1,100 empty ones.
// slot: the main area's element (null when the panel is embedded elsewhere, which keeps the result in place). The panel stays the owner: closing it clears the area.
import React from "react";
import { createPortal } from "react-dom";

// wide (#5779): the views on cards take the whole width
export default function InResultArea({ slot, wide = false, children }) {
  return slot ? createPortal(<div style={{ width: "100%", maxWidth: wide ? 1500 : 1000, boxSizing: "border-box", padding: wide ? "0 14px 12px" : "0 20px 16px" }}>{children}</div>, slot) : children;
}
