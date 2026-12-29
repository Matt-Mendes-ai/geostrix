// TASKS.csv #5992 — the block models read from another program's file (or a table): one list, for the card's label and for what waits until the user says what the values are.
// OMF was named by itself in each place, so geoh5 and GOCAD models were called "CSV" (#5991) and a geophysics model from them got a tonnage table (#1592).
const FILE_LABEL = { csv: "CSV", "blockmodel-csv": "CSV", omf: "OMF", geoh5: "geoh5", gocad: "GOCAD", ubc: "UBC", res3dinv: "Res3DInv" };
export const fileLabel = (source) => (Object.hasOwn(FILE_LABEL, source || "") ? FILE_LABEL[source] : null);
export const isFromFile = (m) => fileLabel(m?.source) != null;

// A GOCAD file names its property ("Au", "Density") and the import keeps the name; that is a column's name, as an OMF attribute's is, not what the values are: only its unit,
// or the user's own choice, says it. -> the model's property when it is one, else null
export const statedProperty = (m) => (m?.source === "gocad" && !m.propertyChosen && !m.unit ? null : m?.property || null);

// TASKS.csv #5995 — a GOCAD SGrid imported before its reader was corrected: too thick on a slope, by up to a cell's length above and below. Its file has to be read again
export const isOldSgrid = (m) => m?.source === "gocad" && m.params?.tool === "GOCAD SGrid import" && m.params.fill !== "cells";

// "Terrain from the model's top" (#1806): a mesh or a model whose uppermost blocks can be the ground. A geoh5 2D grid is a block model of one level at the grid's height: no ground
const TOP_TERRAIN = new Set(["ubc", "omf", "simpeg", "geoh5", "gocad"]);
export const offersTopTerrain = (m) => TOP_TERRAIN.has(m?.source) && !isOldSgrid(m) && (m.source !== "geoh5" || m.cells.some((c) => c.z !== m.cells[0].z));
// a rotated model of these gives no terrain, said before the work (a GOCAD one is put on east-north blocks at its import)
const ROTATED_REFUSED = new Set(["geoh5", "omf"]);
export const refusesRotated = (m) => ROTATED_REFUSED.has(m?.source);
