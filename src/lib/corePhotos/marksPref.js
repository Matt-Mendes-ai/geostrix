// TASKS.csv #5296 phase 2 — whether the 3D view draws a camera mark for each photo: a personal view choice, so a stored value on this computer (not the project file, not the
// store), off until the person turns it on from the photo viewer. Same pattern as useBrowserPanelPrefs.js.
import { useSyncExternalStore } from "react";

const KEY = "geostrix.corePhotoMarks";
const subs = new Set();
let kept = false; // when storage is unavailable the choice lasts until the window closes
export const marksOn = () => { try { return window.localStorage.getItem(KEY) === "1"; } catch (_) { return kept; } };
export function setMarksOn(on) {
  kept = !!on;
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch (_) { /* kept above */ }
  subs.forEach((f) => f());
}
export const useMarksPref = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, marksOn);
