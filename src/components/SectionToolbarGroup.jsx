// TASKS.csv #4070 (Sections tab) — one group of the Section window's controls, folded: a small button that opens a card of that group's less-used controls and closes when you click
// anywhere else. The card is absolutely positioned, so opening it never changes the controls' height (SectionWindow holds that height while a line is being drawn, #1230).
// #5950: drawn as the app's folds, moved sideways when it would pass the window's edge, and never taller than the room under it.
import React, { useEffect, useRef } from "react";
import { DownMark } from "./foldMarks.jsx";

export default function SectionToolbarGroup({ id, summary, title, align = "left", children, ...rest }) {
  const ref = useRef(null), card = useRef(null);
  useEffect(() => {
    const down = (e) => { const el = ref.current; if (el?.open && !el.contains(e.target)) el.open = false; };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, []);
  const place = () => {
    const el = card.current;
    if (!el || !ref.current.open) return;
    el.style.transform = ""; el.style.maxHeight = "";
    const r = el.getBoundingClientRect(), over = r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : r.left < 8 ? 8 - r.left : 0;
    if (over) el.style.transform = `translateX(${over}px)`;
    el.style.maxHeight = `${Math.max(160, window.innerHeight - r.top - 12)}px`;
  };
  return (
    <details ref={ref} data-section-group={id} className="sw-group" onToggle={place} {...rest}>
      <summary className="gs-btn gs-btn--sm" title={title}>{summary}<DownMark /></summary>
      <div ref={card} className="sw-pop" style={{ position: "absolute", [align === "right" ? "insetInlineEnd" : "insetInlineStart"]: 0 }}>{children}</div>
    </details>
  );
}
