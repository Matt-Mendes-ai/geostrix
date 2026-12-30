// TASKS.csv #6037 — an exported column of an element kept as its oxide ("% SiO2") is named for the oxide, which comes first: the import reads the oxide
// from a column's first word ("Si_% SiO2" was read as silicon). oxideColumn("Si", "% SiO2", "avg") -> "SiO2_avg_%"; null for any other unit.
import { unitBasis } from "./geochemColumns.js";
export function oxideColumn(symbol, unit, part = "") {
  const b = unitBasis(unit), eq = /.Eq$/.test(symbol) ? "Eq" : ""; // SiEq: the metal equivalent, in the oxide's unit
  return b.oxide && b.symbol === (eq ? symbol.slice(0, -2) : symbol) ? `${b.oxide}${eq}${part && `_${part}`}_${b.base}` : null;
}
export const avgColumn = (symbol, unit) => oxideColumn(symbol, unit, "avg") || `avg_${symbol}_${unit}`;
// the files that write "%" as "pct": Cu_pct, SiO2_pct
export const pctColumn = (symbol, unit) => (oxideColumn(symbol, unit) || `${symbol}_${unit || "ppm"}`).replace("%", "pct");
// a unit inside a column's name (mean_ppm, mean_SiO2_pct)
export const unitInName = (unit) => { const b = unitBasis(unit); return b.oxide ? `${b.oxide}_${b.base.replace("%", "pct")}` : String(unit || "ppm").replace(/[^\w]+/g, "_"); };
