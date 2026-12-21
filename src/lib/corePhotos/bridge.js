// TASKS.csv #5296 — the renderer's side of the photo door (electron/corePhotos.js, preload.js): each call returns { ok, error }, never throws. Kept out of lib/desktop.js, which every
// screen loads at startup: only the photo screens import this.
import { t as tr } from "../i18n.js";

const call = (name) => (opts) => { const d = typeof window !== "undefined" ? window.desktop : null; return d?.[name] ? d[name](opts) : Promise.resolve({ ok: false, error: tr("Core photos need the desktop app.") }); };
export const canUsePhotos = () => typeof window !== "undefined" && !!window.desktop?.photoRead;
export const photoPickFolder = call("photoPickFolder"), photoOpenRoot = call("photoOpenRoot"), photoScan = call("photoScan"), photoRead = call("photoRead");
export const photoCachePut = call("photoCachePut"), photoOpenOriginal = call("photoOpenOriginal"), photoClearCache = call("photoClearCache");
