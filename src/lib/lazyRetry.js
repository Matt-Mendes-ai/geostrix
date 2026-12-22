// TASKS.csv #5349 — a lazy part that says when its file could not be loaded and can be asked again (React.lazy alone keeps the failure and takes the tab down with it).
// Every lazy component is made here; `adapt` turns the module into { default } (a named export, the metres-only guard): a retry has to apply it too.
import React, { Suspense, createContext, createElement as h, useContext, useState } from "react";
import { t as tr } from "./i18n.js";

const Retry = createContext(null);
const boxStyle = { margin: "8px 0", fontSize: "var(--font-size-sm)", color: "var(--color-danger-solid)", lineHeight: 1.5, wordBreak: "break-word" };
// a dialog that failed (it was given onClose) is drawn over the view, where it would have opened, and can be closed
const dialogStyle = { ...boxStyle, position: "fixed", zIndex: 2000, top: "10vh", left: "50%", transform: "translateX(-50%)", maxWidth: 560, padding: 16, background: "var(--color-bg)", border: "1px solid var(--color-danger-border-strong)", borderRadius: 8 };

// `inSvg`: the part is drawn inside an SVG, where a <div> shows nothing
export function retryLazy(loader, adapt, inSvg) {
  let url = null, failed = false;
  // Chromium keeps a failed import() for the life of the window: asking for the same file again fails at once, so the retry asks under a new address
  const load = () => (url ? import(/* @vite-ignore */ url) : loader());
  const make = () => React.lazy(() => load().then(adapt).catch((e) => {
    failed = true;
    const m = /((?:app|https?|file):\/\/\S+?\.m?js)(\?retry=(\d+))?$/.exec(String(e?.message));
    if (m) url = `${m[1]}?retry=${(Number(m[3]) || 0) + 1}`;
    return { default: function LoadFailed({ onClose }) {
      const again = useContext(Retry);
      const said = tr("Load failed: {message}", { message: String(e?.message || e) });
      // in an SVG, a click on the message asks again
      if (inSvg) return h("text", { className: "ge-lazy-failed", role: "alert", x: 8, y: 16, fill: "var(--color-danger-solid)", fontSize: 12, style: { cursor: "pointer" }, onClick: again }, `${said} ↻`);
      return h("div", { role: "alert", style: onClose ? dialogStyle : boxStyle },
        said,
        h("div", { style: { display: "flex", gap: 8, marginTop: 6 } },
          h("button", { type: "button", className: "gs-btn", onClick: again }, tr("Try again")),
          onClose && h("button", { type: "button", className: "gs-btn", onClick: onClose }, tr("Close"))));
    } };
  }));
  let Inner = make();
  return function RetryLazy(props) {
    const [, redraw] = useState(0);
    // one new attempt however many copies are showing the error: after it, the others only need drawing again
    const again = () => { if (failed) { failed = false; Inner = make(); } redraw((n) => n + 1); };
    return h(Retry.Provider, { value: again }, h(Inner, props));
  };
}

export function lazyRetry(loader) {
  const Inner = retryLazy(loader);
  return function LazyRetry(props) { return h(Suspense, { fallback: null }, h(Inner, props)); };
}
