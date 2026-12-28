// TASKS.csv #5217 B1 (O2: an action does nothing, or says nothing) — the findings of the live sweep (scripts/walkthroughs/silentButtons.mjs, on Macpass and WA lode gold): 0 clicks that
// changed nothing, and 8 buttons that were disabled with no reason a person or a screen reader could get. Each now says why; the sweep itself stays under scripts/walkthroughs for the release loop.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a step dialog's disabled primary is tied to the hint that says why (title + described by)", () => {
  const s = src("src/components/StepDialog.jsx");
  assert.match(s, /id=\{hintId\}/); assert.match(s, /aria-describedby=\{p\.disabled && step\.hint \? hintId : undefined\}/); assert.match(s, /title=\{p\.disabled && step\.hint \? step\.hint : p\.title\}/);
});
test("the Section image / Georeferencer image step, and both Isocon steps, say what is missing", () => {
  assert.match(src("src/components/GeoreferencerModal.jsx"), /const hint = !img \? tr\("Load an image\."\) : usablePoints\.length < 3 \? tr\("Need at least 3 points/);
  assert.match(src("src/components/SectionGeorefModal.jsx"), /hint: points\.length > 0 \? hintText \|\| /); // #5779: what a point still needs stands beside Place in 3D
  const i = src("src/components/IsoconTool.jsx");
  assert.match(i, /const why = !precursorIds\.size \|\| !alteredIds\.size \? tr\("Pick both groups\."\) : !immobile\.size \? tr\("Pick an immobile element\."\) : "";/); assert.match(i, /hint: why, hintIn: true,/); assert.match(i, /id="step-hint-0" role="status"/); // one page (#5949): the reason stands where the result comes
});
test("Reproject, Theme view and Reload from database give their reason when disabled", () => {
  assert.match(src("src/modules/CartographyModule.jsx"), /title=\{[^}]*tr\("Choose a layer…"\)/);
  assert.match(src("src/modules/CartographyModule.jsx"), /!objFrom \? tr\("No CRS chosen"\) : [^?]*project\.epsg\) \? tr\("Already the project CRS"\)/, "the two CRS cases say their own reason, not the picker's label");
  assert.match(src("src/modules/LayoutModule.jsx"), /label="Theme view"[^\n]*disabledReason=/);
  assert.match(src("src/modules/viewer/ViewerParts.jsx"), /aria-description=\{reloadDbCount \? undefined : tr\("Nothing to reload yet"\)\}/);
});
test("the walkthrough is kept for the release loop and says how it passes", () => {
  assert.ok(existsSync(new URL("../scripts/walkthroughs/silentButtons.mjs", import.meta.url)));
  const w = src("scripts/walkthroughs/silentButtons.mjs");
  assert.match(w, /setInterceptFileChooserDialog/); assert.match(w, /Input\.dispatchMouseEvent/); assert.match(w, /process\.exit\(findings\.length \? 1 : 0\)/);
});
