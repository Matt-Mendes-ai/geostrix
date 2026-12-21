// TASKS.csv #5296 phase 2 — the camera marks of the core photos on a section window's hole traces: one at the middle of each photo interval inside the corridor, a mark nearer than
// 14 px to the last one on its hole left out (lib/corePhotos/marks.js). Hover shows the thumbnail (PhotoTip); a click asks the main window to open the viewer on that photo, through the
// main process (photo-show), because this window has no viewer of its own. A folder the main window has not opened this session shows the caption without a thumbnail: no question is asked here.
// Lazy, and it draws nothing for holes without photos. Not drawn in an export (SectionWindow leaves it out then).
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import PhotoTip from "./PhotoTip.jsx";
import { sectionMarks, markCaption } from "../lib/corePhotos/marks.js";
import { photoOpenRoot, photoShow, photoIndexGet } from "../lib/corePhotos/bridge.js";
import { markRoot } from "../lib/corePhotos/rootAccess.js";
import { activateOnKey } from "../lib/a11y.js";

export default function CorePhotoSectionMarks({ holes, toPx, inPlot }) {
  const [tip, setTip] = useState(null), [photos, setPhotos] = useState(null);
  const ids = useMemo(() => holes.map((h) => h.hole_id), [holes]), key = ids.join("|");
  useEffect(() => { // the photos of the holes drawn here, from the main process (the main window keeps it told: photo-index-set)
    let live = true;
    photoIndexGet(ids).then((r) => { if (live && r?.ok) setPhotos(r.items.length ? r : null); });
    return () => { live = false; };
  }, [key]);
  useEffect(() => {
    let live = true;
    for (const r of photos?.roots || []) photoOpenRoot({ id: r.id, abs: r.abs, rel: r.rel }).then((res) => { if (live && res?.ok && res.granted) markRoot(r.id, "ok"); });
    return () => { live = false; };
  }, [photos]);
  if (!photos) return null;
  const marks = sectionMarks(photos.items, holes, toPx).filter((m) => inPlot([m.px, m.py]));
  const open = (m) => photoShow({ hole_id: m.hole_id, root: m.photos[0].root, rel: m.photos[0].rel });
  return (
    <g data-photo-marks="">
      {marks.map((m) => (
        <g key={`${m.hole_id}|${m.from}|${m.to}`} transform={`translate(${m.px} ${m.py})`} data-photo-mark="" role="button" tabIndex={0} aria-label={markCaption(m)} style={{ cursor: "pointer" }}
          onMouseEnter={(e) => setTip({ mk: m, x: e.clientX, y: e.clientY })} onMouseMove={(e) => setTip({ mk: m, x: e.clientX, y: e.clientY })} onMouseLeave={() => setTip(null)}
          onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); open(m); }} onKeyDown={activateOnKey}>
          <circle r="9" fill="transparent" />
          <rect x="-6" y="-4" width="12" height="8" rx="1.6" fill="#141a22" stroke="#ffffff" strokeWidth="0.8" />
          <rect x="-2.6" y="-6" width="5.2" height="2.6" rx="1" fill="#141a22" />
          <circle r="2.5" fill="#ffd24a" />
        </g>
      ))}
      {tip && createPortal(<PhotoTip mark={tip.mk} x={tip.x} y={tip.y} roots={photos.roots} />, document.body)}
    </g>
  );
}
