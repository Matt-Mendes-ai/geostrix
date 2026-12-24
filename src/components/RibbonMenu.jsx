// TASKS.csv #3928 — a ribbon button's drop-down menu (StrixViewer's Model, Layout's Add), keyboard-usable: when it opens, focus moves to its first item;
// the arrow keys (and Home / End) move between the items; Escape closes it and gives focus back to the button that opened it. The caller keeps the
// open / closed state (onClose) and its own outside-click handling.
import React, { useEffect, useRef } from "react";

export default function RibbonMenu({ label, onClose, style, children, ...rest }) {
  const ref = useRef(null), opener = useRef(null);
  useEffect(() => {
    opener.current = document.activeElement;
    // TASKS.csv #5657 — ribbon tools shown in a menu (the More menu) are its items: a switch as a checkbox
    ref.current?.querySelectorAll(".ge-ribbon-btn").forEach((b) => { const on = b.getAttribute("aria-pressed"); b.setAttribute("role", on ? "menuitemcheckbox" : "menuitem"); if (on) b.setAttribute("aria-checked", on); });
    ref.current?.querySelector('[role^="menuitem"]:not([disabled])')?.focus();
  }, []);
  const onKeyDown = (e) => {
    const items = [...(ref.current?.querySelectorAll('[role^="menuitem"]:not([disabled])') || [])];
    const i = items.indexOf(document.activeElement);
    const go = (k) => { e.preventDefault(); items[(k + items.length) % items.length]?.focus(); };
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose?.(); opener.current?.focus?.(); }
    else if (i < 0 && e.target !== ref.current) return; // keys in a tool's own popover are its own
    else if (e.key === "Tab") { onClose?.(); opener.current?.focus?.(); } // Tab leaves from the button that opened it
    else if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? items.length - 1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
  };
  return <div ref={ref} role="menu" aria-label={label} style={style} onKeyDown={onKeyDown} {...rest}>{children}</div>;
}
