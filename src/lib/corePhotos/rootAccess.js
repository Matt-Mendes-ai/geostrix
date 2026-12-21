// TASKS.csv #5296 — which of the project's photo folders GeoStrix may read in this session. A folder named by a project file (maybe one a colleague sent) is NOT opened on its
// own: the first time the person asks for its photos they are asked "Use this folder" once per session (Main's call, 2026-12-20); a folder picked in this session is granted at once.
// The grant itself lives in the main process (electron/corePhotos.js); this keeps the answer for the screen. Pure bookkeeping + the IPC wrappers.
import { useSyncExternalStore } from "react";
import { photoOpenRoot, photoPickFolder } from "./bridge.js";

const state = new Map(); // root id -> "ok" | "missing"
const subs = new Set();
let version = 0;
const bump = () => { version++; subs.forEach((f) => f()); };
export const rootState = (id) => state.get(id) || "ask";
export const markRoot = (id, v) => { if (state.get(id) !== v) { state.set(id, v); bump(); } };
export function useRootAccess() {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
  return rootState;
}
// "Use this folder": the stored path, then the path beside the project file; { ok, found }
export async function grantFolder(root, projectPath) {
  const r = await photoOpenRoot({ id: root.id, abs: root.abs, rel: root.rel, projectPath, confirm: true });
  if (r?.ok && r.found) { markRoot(root.id, "ok"); return r; }
  if (r?.ok) markRoot(root.id, "missing");
  return r;
}
// "Locate folder": the person picks it again; { ok, abs, rel, name } and the root is granted under its old id
export async function locateFolder(root, projectPath) {
  const r = await photoPickFolder({ id: root.id, projectPath });
  if (r?.ok) markRoot(root.id, "ok");
  return r;
}
