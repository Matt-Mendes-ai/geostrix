// TASKS.csv #5216 (usability phase 5, slice 3; Matt 2026-12-20: yes to the dot) — a small dot on the Tasks button when a suggestion is waiting that the person has not been shown. It
// has no text, never moves, never opens the list and takes no focus; opening the Tasks list is seeing the suggestion (StartDialogsNext marks it), and a seen one stays quiet until its
// evidence changes. A lazy chunk, asked for once after the first render at idle time (App.jsx), so it is not startup JavaScript. Rules: lib/nextStepsNow.js (dotFor).
import React, { useSyncExternalStore } from "react";
import { useStore } from "../lib/store.jsx";
import { useHoleVisibility } from "../lib/holeVisibilityShare.js";
import { t as tr } from "../lib/i18n.js";
import { nextPrefs } from "../lib/nextStepsPrefs.js";
import { dotFor } from "../lib/nextStepsNow.js";

let version = 0;
nextPrefs.subscribe(() => { version++; });
const watch = (f) => nextPrefs.subscribe(f);

export default function NextDot({ tab = null }) {
  const store = useStore();
  useHoleVisibility(); // the 3D view's checked holes are a session value outside the store: a change redraws this
  useSyncExternalStore(watch, () => version, () => version);
  const step = dotFor(store, { tab: tab === "maps" || tab === "layout" ? tab : null });
  if (!step) return null;
  return <span data-next-dot="" role="img" aria-label={tr("Next step")} style={{ position: "absolute", top: 2, insetInlineEnd: 2, width: 6, height: 6, borderRadius: "50%", background: "var(--color-primary)", pointerEvents: "none" }} />;
}
