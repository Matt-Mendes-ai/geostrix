// TASKS.csv #5349 — a lazy part that says when its file could not be loaded and can be asked again (React.lazy alone keeps the failure and takes the tab down with it)
import React, { Suspense, useState } from "react";
import { t as tr } from "./i18n.js";

export function lazyRetry(loader) {
  let again;
  const make = () => React.lazy(() => loader().catch((e) => ({
    default: () => (
      <div role="alert" style={{ margin: "8px 0", fontSize: "var(--font-size-sm)", color: "var(--color-danger-solid)", lineHeight: 1.5, wordBreak: "break-word" }}>
        {tr("Load failed: {message}", { message: String(e?.message || e) })}
        <button type="button" className="gs-btn" style={{ display: "block", marginTop: 6 }} onClick={() => again()}>{tr("Try again")}</button>
      </div>
    ),
  })));
  let Inner = make();
  return function LazyRetry(props) {
    const [, redraw] = useState(0);
    again = () => { Inner = make(); redraw((n) => n + 1); };
    return <Suspense fallback={null}><Inner {...props} /></Suspense>;
  };
}
