// TASKS.csv #5371 — Help names a dialog's or pane's fold as the screen does: "Advanced" where the fold is an AdvancedFold with its own label, "Fine-tune…" where it says so.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageById } from "../src/help/content.js";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const PAGES = { // Help page -> the file that draws its fold
  "model-settings": "modules/viewer/panes/SettingsPane.jsx", "implicit-surface": "modules/viewer/panes/ImplicitPane.jsx", "stratigraphic-stack": "modules/viewer/panes/StackPane.jsx",
  "vein-dyke": "modules/viewer/panes/VeinPane.jsx", "alteration-modelling": "modules/viewer/panes/AlterationPane.jsx", "grade-estimation": "components/GradeEstimationModal.jsx",
  variogram: "components/VariogramModal.jsx", "grade-statistics": "components/GradeStatistics.jsx", "downhole-compositing": "components/CompositingModal.jsx",
  "grade-shell": "modules/viewer/panes/GradeShellPane.jsx", geoml: "components/PredictivePanel.jsx", "undrilled-zones": "components/UndrilledZonesPane.jsx", "evidence-overlay": "components/EvidenceOverlayPane.jsx",
};
// the folds of the Estimation and Model settings panes, named from another page
const elsewhere = /[^.;"]*in (the Estimation pane|Model settings)[^.;"]*/g;

for (const [id, file] of Object.entries(PAGES)) test(`#5371 Help "${id}" calls the fold what the screen calls it`, () => {
  const src = read(file), page = pageById(id);
  assert.ok(page, `no Help page ${id}`);
  const fine = /summary=\{(?:changed\.length \? )?tr\("Fine-tune…"\)/.test(src), advanced = /<AdvancedFold(?![^\n]*summary=\{(?:changed\.length \? )?tr\()/.test(src);
  assert.notEqual(fine, advanced, `${file} should have one kind of fold`);
  const text = JSON.stringify(page).replace(elsewhere, "");
  if (advanced) assert.doesNotMatch(text, /Fine-tune/); else assert.doesNotMatch(text, /[Uu]nder Advanced|\(Advanced\)|[Oo]pen Advanced/);
});

test("#5371 a set of picks is chosen under Advanced in Model settings", () => assert.match(JSON.stringify(pageById("contact-picks")), /under Advanced in Model settings/));
