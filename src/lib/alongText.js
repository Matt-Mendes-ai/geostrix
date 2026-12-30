// TASKS.csv #5990 — the sentences about a search along a surface, once for every place that says them.
import { t as tr } from "./i18n.js";

export const alongName = (rec) => tr("Along \"{name}\"", { name: rec.name });
export const alongInText = (rec) => tr("along \"{name}\"", { name: rec.name }); // in the middle of a line
export const alongReachText = (alongM, acrossM) => tr("{a} m along it, {b} m across", { a: Math.round(alongM), b: Math.round(acrossM) });
export const notForTonnes = () => tr("Thin lodes come out too thick: not for tonnes.");
export const goneText = () => tr("That surface is gone.");
// old: alongStale's answer; block: a block model, not a shell
export const staleText = (rec, old, block = false) => (old !== "gone" ? tr("\"{name}\" has changed: run again.", { name: rec.name }) : block ? tr("\"{name}\" is gone. This model stays as it was.", { name: rec.name }) : tr("\"{name}\" is gone. This shell stays as it was.", { name: rec.name }));
