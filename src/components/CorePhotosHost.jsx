// TASKS.csv #5296 — the one door ViewerModule opens: the viewer of a hole's photos, with the import dialog on top of it ("Add photos…"). A project with no photos yet opens
// the import first. Lazy: it costs the startup chunk one import line.
import React, { useState } from "react";
import CorePhotoViewer from "./CorePhotoViewer.jsx";
import CorePhotosDialog from "./CorePhotosDialog.jsx";
import { useStore } from "../lib/store.jsx";

export default function CorePhotosHost({ holeId = null, adding = false, onClose }) {
  const { project } = useStore();
  const [add, setAdd] = useState(adding || !project?.corePhotos?.items?.length);
  const [first, setFirst] = useState(holeId);
  return (
    <>
      <CorePhotoViewer holeId={first} onClose={onClose} onAdd={() => setAdd(true)} />
      {add && <CorePhotosDialog onClose={() => { setAdd(false); if (!project?.corePhotos?.items?.length) onClose(); }} onAdded={(r) => { setAdd(false); if (!first && r.holes?.[0]) setFirst(r.holes[0]); }} />}
    </>
  );
}
