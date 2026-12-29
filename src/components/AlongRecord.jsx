// TASKS.csv #5990 — what a shell's or an estimate's search followed (its params.searchAlong): a row of its card in Model, with the word when that surface has changed or is gone, and
// "not for tonnes" beside the volume and the density. Nothing for a search along the samples' plane, a trend or a sphere.
import React from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { alongStale } from "../lib/alongSurface.js";
import { alongName, goneText, notForTonnes, staleText } from "../lib/alongText.js";

const amber = { fontSize: "var(--font-size-xs)", lineHeight: 1.4, color: "var(--color-warn-text)" };
export const NotForTonnes = ({ style }) => <div data-not-for-tonnes="" style={{ ...amber, ...style }}>{notForTonnes()}</div>;

export default function AlongRecord({ params, tag = false, line = false, tonnes = false /* only the word beside the density */ }) {
  const { generatedSurfaces } = useStore() || {}, rec = params?.searchAlong;
  if (!rec) return null;
  if (tonnes) return <NotForTonnes />;
  const old = alongStale(rec, generatedSurfaces);
  if (tag) return old ? <span style={{ ...amber, flexShrink: 0, border: "1px solid var(--color-border)", borderRadius: 4, padding: "1px 4px" }} title={old === "gone" ? goneText() : staleText(rec, old)}>{old === "gone" ? tr("surface gone") : tr("surface changed")}</span> : null;
  if (line) return <div data-along-record="" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.45, color: "var(--color-warn-text)" }}>{[alongName(rec) + ".", old && (old === "gone" ? goneText() : staleText(rec, old)), notForTonnes()].filter(Boolean).join(" ")}</div>;
  return <><div className="sp-kv" data-along-record=""><span>{tr("Along")}</span><b dir="auto">{rec.name}</b></div>{old && <div className="sp-warn" data-along-stale={old}>{old === "gone" ? goneText() : tr("Surface changed: run again.")}</div>}</>;
}
