// TASKS.csv #3762 (Scottie Gold review: four DXF isosurfaces dropped on the 3D View were drawn there but had no row, no legend entry and one shared
// grey; show / hide, zoom and remove lived only in the 3D Modelling tab) — the imported surfaces (generatedSurfaces of type 'imported') as rows of the
// 3D View sidebar's 'Boundaries and models': an eye, the colour it is drawn in, its name, zoom to it and remove. The same functions the Modelling
// tab's rows call. Colours come from the drawn meshes (implicitMeshesRef), as the legend's do.
import React from "react";
import { Trash2, ZoomIn } from "../../components/icons.js";
import { Count, ListRow } from "../../components/listParts.jsx";
import { Squares } from "../../components/tileParts.jsx";
import { t as tr } from "../../lib/i18n.js";

export const isImportedSurface = (s) => s?.type === "imported";
export const surfaceHex = (mesh) => (mesh?.material?.color ? `#${mesh.material.color.getHexString()}` : null);

export default function ImportedSurfaceRows({ surfaces, meshesRef, labels, toggle, zoom, remove, confirmRemove, isOpen, flip }) {
  const list = (surfaces || []).filter(isImportedSurface);
  if (!list.length) return null;
  return list.map((s) => {
    const name = labels?.get?.(s.id) ?? s.name, hex = surfaceHex(meshesRef?.current?.[s.id]);
    return (
      <ListRow key={s.id} id={`surface:${s.id}`} name={name} title={tr("{vertexCount} vertices, {faceCount} faces", { vertexCount: s.vertexCount, faceCount: s.faceCount })} mark={<i className="sp-swatch" style={{ background: hex || "var(--color-text-muted)" }} />}
        extra={<Count>{tr("imported surface")}</Count>} eye={{ on: !!s.visible, onClick: () => toggle(s.id) }} open={isOpen(`surface:${s.id}`)} onOpen={flip(`surface:${s.id}`)}>
        <Squares items={[
          { id: "zoom", Icon: ZoomIn, label: tr("Zoom"), title: tr("Zoom to surface \"{name}\"", { name: s.name }), onClick: () => zoom(s.id) },
          { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Remove surface \"{name}\"", { name: s.name }), onClick: async () => { if (await confirmRemove(s)) remove(s.id); } /* TASKS.csv #5453 — confirmRemove asks: not awaited, the surface was gone before any answer */ },
        ]} />
      </ListRow>
    );
  });
}
