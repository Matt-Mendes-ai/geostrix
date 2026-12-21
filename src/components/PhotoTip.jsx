// TASKS.csv #5296 phase 2 — the small box shown beside the pointer over a camera mark (3D view and section window): the photo's thumbnail when its folder is open, and always the
// caption. Drawn in the page's own document at a fixed position, never takes the pointer. No words of its own: the caption is data (hole, depths, label).
import React, { useEffect, useState } from "react";
import { loadThumb, peekThumb } from "../lib/corePhotos/thumbs.js";
import { useRootAccess } from "../lib/corePhotos/rootAccess.js";
import { markCaption } from "../lib/corePhotos/marks.js";

export default function PhotoTip({ mark, x, y, roots = [] }) {
  const state = useRootAccess();
  const item = mark.photos[0], open = state(item.root) === "ok", rotate = roots.find((r) => r.id === item.root)?.rotate || 0;
  const [pic, setPic] = useState(null);
  useEffect(() => {
    if (!open) { setPic(null); return undefined; }
    let live = true; setPic(peekThumb(item, "thumb", rotate));
    loadThumb(item, "thumb", rotate).then((v) => { if (live) setPic(v); });
    return () => { live = false; };
  }, [open, item.root, item.rel, rotate]);
  const left = Math.min(x + 16, (typeof window !== "undefined" ? window.innerWidth : 1200) - 190), top = Math.min(y + 16, (typeof window !== "undefined" ? window.innerHeight : 800) - 160);
  return (
    <div role="tooltip" data-photo-tip="" style={{ position: "fixed", left, top, zIndex: 95, width: 170, pointerEvents: "none", background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-border)", borderRadius: 6, padding: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.3)", fontSize: "var(--font-size-sm)" }}>
      {pic?.url && <img src={pic.url} alt="" style={{ display: "block", width: "100%", maxHeight: 110, objectFit: "contain", background: "#111", borderRadius: 3, marginBottom: 4 }} />}
      <div>{markCaption(mark)}</div>
    </div>
  );
}
