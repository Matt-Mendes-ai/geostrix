// TASKS.csv #6087 — the stamp of the assays now, for what says "assays changed": null while a big table's is worked out (lib/pacedStamp.js), and never the
// stamp of the assays before. Until it is known nothing may say or imply that a model is up to date: <CheckingAssays /> stands where the answer will.
import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { assayStamps } from "../lib/assayStamp.js";
import { t as tr } from "../lib/i18n.js";

export function useAssayStamp(assays) {
  const watch = useCallback((done) => assayStamps.watch(assays, done), [assays]), read = () => assayStamps.soon(assays);
  return useSyncExternalStore(watch, read, read);
}
export const CHECKING_AFTER_MS = 250; // a shorter wait shows nothing: no flicker
export function CheckingAssays({ style = null }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), CHECKING_AFTER_MS); return () => clearTimeout(t); }, []);
  return shown ? <span role="status" data-checking-assays="" style={{ flexShrink: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", ...(style || {}) }}>{tr("Checking assays")}</span> : null;
}
