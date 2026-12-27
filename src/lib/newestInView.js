import { useLayoutEffect, useRef } from "react";

// TASKS.csv #5873 — a message box with its own scroll bar kept its place when a message came, so the newest one (last in the box) could lie below its edge.
// The box is scrolled to it: whole when it fits, from its first line when it is taller than the box. A pure step for the test.
export function showNewest(box) {
  const newest = box?.lastElementChild;
  if (!newest) return;
  const edge = box.getBoundingClientRect().top + (box.clientTop || 0);
  const from = newest.getBoundingClientRect().top - edge + box.scrollTop; // where the message starts inside the box's content
  box.scrollTop = Math.max(0, Math.min(from, box.scrollHeight - box.clientHeight));
}
// Only when the messages change: someone who scrolls back to an older one, or opens its More, is left there.
export function useNewestInView(messages) {
  const box = useRef(null);
  useLayoutEffect(() => { showNewest(box.current); }, [messages]);
  return box;
}
