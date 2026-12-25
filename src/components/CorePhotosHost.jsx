// TASKS.csv #5296 — the one door ViewerModule mounts (lazy, always, and small: the viewer and the import dialog load only when shown). It owns what is shown: the viewer of a hole's
// photos with the import dialog on top of it ("Add photos…"), opened by the "core-photos-open" action (the ribbon, a hole's menu), by a click on a camera mark in the 3D view, or by a
// click in a section window (the main process relays it: photo-show). Phase 2: it tells the main process which photos exist (a section window asks for them there: photo-index-get),
// and draws the camera marks in the 3D view (modules/viewer/corePhotoMarks3d.js, loaded when the marks are turned on) with their hover thumbnail (PhotoTip).
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { lazyPart } from "../lib/lazyModal.jsx";
import PhotoTip from "./PhotoTip.jsx";
import { useStore } from "../lib/store.jsx";
import { useModuleAction } from "../lib/menuRequests.js";
import { onPhotoShow, photoIndexSet } from "../lib/corePhotos/bridge.js";
import { useMarksPref } from "../lib/corePhotos/marksPref.js";
import { holeView } from "../modules/viewer/useHoleHighlight.js";
import { useProjectDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436

const CorePhotoViewer = lazyPart(() => import("./CorePhotoViewer.jsx"));
const CorePhotosDialog = lazyPart(() => import("./CorePhotosDialog.jsx"));
const MineralLogDialog = lazyPart(() => import("./MineralLogDialog.jsx")); // TASKS.csv #5677 — the same door: data kept by hole and depth
const SpectraDialog = lazyPart(() => import("./SpectraDialog.jsx")); // TASKS.csv #5634 — the same door: data kept by hole and depth

export default function CorePhotosHost() {
  const { project } = useStore();
  const items = project?.corePhotos?.items, roots = project?.corePhotos?.roots;
  const [shown, setShown] = useState(null); // { holeId, initial, n }: n makes each request a new viewer
  const [add, setAdd] = useState(false);
  const [mineralFiles, setMineralFiles] = useState([]); // scanner tables, asked about one after the other
  const [tip, setTip] = useState(null);
  const [spectra, setSpectra] = useState(false);
  useModuleAction(["spectra-open"], () => setSpectra(true));
  const marksOn = useMarksPref();
  useModuleAction(["core-photos-open"], (_a, p) => { setShown({ holeId: p?.holeId || null, n: Date.now() }); setAdd(!items?.length); });
  useModuleAction(["mineral-log-open"], (_a, p) => { if (p?.file) setMineralFiles((list) => [...list, { file: p.file, n: Date.now() + list.length }]); });
  useEffect(() => onPhotoShow((p) => setShown({ holeId: p.hole_id, initial: (items || []).find((i) => i.hole_id === p.hole_id && i.root === p.root && i.rel === p.rel) || null, n: Date.now() })), [items]);
  useEffect(() => { photoIndexSet({ roots: roots || [], items: items || [] }); }, [items, roots]);
  useEffect(() => {
    if (!marksOn || !items?.length) return undefined;
    let dead = false, undo = null;
    import("../modules/viewer/corePhotoMarks3d.js").then((m) => {
      if (!dead) undo = m.showMarks(holeView, items, { hover: (mk, x, y) => setTip(mk ? { mk, x, y } : null), pick: (mk) => setShown({ holeId: mk.hole_id, initial: mk.photos[0], n: Date.now() }) });
    }).catch(() => {});
    return () => { dead = true; undo?.(); setTip(null); };
  }, [marksOn, items]);
  const close = () => { setShown(null); setAdd(false); setSpectra(false); };
  useProjectDraft(null, () => { close(); setMineralFiles([]); }); // TASKS.csv #5436 — photos of the project that is leaving
  return createPortal(
    <>
      {shown && <CorePhotoViewer key={shown.n} holeId={shown.holeId} initial={shown.initial || null} onClose={close} onAdd={() => setAdd(true)} />}
      {shown && add && <CorePhotosDialog onClose={() => { setAdd(false); if (!items?.length) close(); }} onAdded={(r) => { setAdd(false); if (!shown.holeId && r.holes?.[0]) setShown({ ...shown, holeId: r.holes[0], n: Date.now() }); }} />}
      {mineralFiles.length > 0 && <MineralLogDialog key={mineralFiles[0].n} file={mineralFiles[0].file} onClose={() => setMineralFiles((list) => list.slice(1))} />}
      {spectra && <SpectraDialog onClose={() => setSpectra(false)} onMinerals={(file) => { setSpectra(false); setMineralFiles((list) => [...list, { file, n: Date.now() }]); }} />}
      {tip && !shown && <PhotoTip mark={tip.mk} x={tip.x} y={tip.y} roots={roots} />}
    </>,
    document.body,
  );
}
