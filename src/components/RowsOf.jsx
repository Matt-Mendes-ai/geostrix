// TASKS.csv #6033 — an import window's row chip when the import leaves some out: "7 of 8 rows", else the window's own words
import React from "react";
import BoldValue from "./BoldValue.jsx";
import { t as tr } from "../lib/i18n.js";

export default function RowsOf({ coming, total, children }) {
  return coming < total ? <BoldValue text={tr("{n} of {m} rows", { n: "\u0001", m: total.toLocaleString() })} value={coming.toLocaleString()} /> : children;
}
