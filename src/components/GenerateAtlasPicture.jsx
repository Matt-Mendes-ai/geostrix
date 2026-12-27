// TASKS.csv #5779 (group 18) — the atlas window's picture of the first page it will make: the sheet itself, small, drawn by the elements' own drawing (LayoutModule's SheetElements), the template already
// narrowed as the page will have it (lib/atlas.js atlasPagePicture), the strip log's box in gold. Never mirrored: it is a sheet of paper. It is worked out a moment after a tick, so ticking never waits for it.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { atlasPagePicture } from "../lib/atlas.js";
import { t as tr } from "../lib/i18n.js";

const WAIT_MS = 90;
export default function AtlasPagePicture({ ask, page, drawElements }) { // ask: atlasPagePicture's argument, a new object when something in it changed; null: nothing is ticked
  const [pic, setPic] = useState(null);
  useEffect(() => {
    if (!ask) { setPic(null); return undefined; }
    const id = setTimeout(() => { try { setPic(atlasPagePicture(ask)); } catch { setPic(null); } }, WAIT_MS);
    return () => clearTimeout(id);
  }, [ask]);
  const box = useRef(null), [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = box.current, fit = () => setScale(Math.max(0, Math.min((el.clientWidth - 2) / page.w, (el.clientHeight - 2) / page.h) /* its outline inside */));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [page.w, page.h]);
  const sheet = useMemo(() => pic && drawElements(pic.elements, pic.name), [pic]);  
  const log = pic?.log, said = pic?.noHeading ? tr("No room for the hole id") : pic?.noStripLog ? tr("This hole has no log to show") : null;
  return (
    <div className="tl-card" data-atlas-picture={pic?.name ?? ""} style={{ flex: "1 1 150px", minHeight: 120 }}>
      <div ref={box} style={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center", overflow: "hidden" }}>
        {scale > 0 && (
          <div dir="ltr" role="img" aria-label={pic ? tr("The page of {name}", { name: pic.name }) : tr("The page")} title={pic?.name} style={{ width: page.w * scale, height: page.h * scale, position: "relative", overflow: "hidden", background: "#fff", boxShadow: "0 0 0 1px var(--color-border-light)" }}>
            <div aria-hidden="true" inert="" style={{ position: "absolute", left: 0, top: 0, width: page.w, height: page.h, transform: `scale(${scale})`, transformOrigin: "0 0", color: "#1a2028", contain: "strict" }}>{sheet}</div>
            {log && <div dir="auto" data-atlas-log="" style={{ position: "absolute", left: log.x * scale, top: log.y * scale, width: log.w * scale, height: log.h * scale, boxSizing: "border-box", display: "grid", placeItems: "center", textAlign: "center", overflow: "hidden", border: "1.5px solid #e0a339", borderRadius: 4, background: "rgba(224,163,57,0.3)", color: "#1a2028", fontSize: "var(--font-size-xs)", lineHeight: 1.2, fontWeight: 600 }}>{log.w * scale >= 36 && tr("Strip log")}</div>}
          </div>
        )}
      </div>
      {said && <div role="status" style={{ textAlign: "center", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{said}</div>}
    </div>
  );
}
