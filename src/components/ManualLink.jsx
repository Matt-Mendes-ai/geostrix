// TASKS.csv #4321 — "User manual": a link to the user manual on geostrix.com (website/help), in the interface language. Shown on the 3D View's start card; the Help
// menu has "User manual (online)" (electron/main.js, which cannot import this file: keep MANUAL_DIRS there in step, test/manual4321.test.mjs checks it).
// It opens in the system browser (the window's open handler passes https links to the OS; nothing is fetched here).
import React from "react";
import { t as tr, currentLanguage } from "../lib/i18n.js";

export const MANUAL_DIRS = { es: "es/", pt: "pt-br/", fr: "fr/", ar: "ar/" }; // the language's folder on the site; English is the root
export const manualUrl = (lang = currentLanguage()) => `https://geostrix.com/${MANUAL_DIRS[lang] || ""}help/`;

export default function ManualLink() {
  return <a href={manualUrl()} target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-info)" }}>{tr("User manual")}</a>;
}
