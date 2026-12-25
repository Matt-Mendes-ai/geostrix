// TASKS.csv #5774 — a 3D export refused in a project in feet names the banner's button. With nothing loaded that says where the project is, the banner has
// no "Move to", only "Choose another": the refusal named a button that was not there.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bannerMoves, moveWay } from "../src/lib/metresBlock.js";
import { useDictionary } from "../src/lib/i18n.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { saveFile } from "../src/lib/desktop.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const refused = async () => (await saveFile({ threeD: true, quiet: true, suggestedName: "a.obj", content: "v 0 0 0" })).error;

test("the refusal names Move to where the banner offers it, Choose another where it does not", async (t) => {
  t.after(() => { bannerMoves(true); setUnitsProject(null); });
  setUnitsProject({ epsg: 2285, crsSet: true });
  assert.equal(await refused(), "Needs a CRS in metres. Use “Move to” at the top.");
  bannerMoves(false);
  assert.equal(await refused(), "Needs a CRS in metres. Use “Choose another” at the top.");
  assert.doesNotMatch(moveWay(), /Move to/);
});

test("the banner says which button it shows, from the same target that shows it", () => {
  const banner = readFileSync(path.join(root, "src/components/DegreesProjectBanner.jsx"), "utf8");
  assert.match(banner, /useEffect\(\(\) => \{ bannerMoves\(!!target\); return \(\) => bannerMoves\(true\); \}, \[target\]\)/);
  assert.match(banner, /\{target && <button[^\n]*tr\("Move to \{name\}"/);
  assert.match(banner, /tr\("Choose another…"\)/);
});

test("in every language the sentence quotes the button as it is labelled", async (t) => {
  t.after(() => { bannerMoves(true); useDictionary("en", null); });
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(path.join(root, `src/locales/${l}.json`), "utf8"));
    useDictionary(l, d);
    bannerMoves(true); assert.ok(moveWay().includes(d["Move to {name}"].replace("{name}", "").trim()) && !moveWay().includes("{"), `${l}: ${moveWay()}`);
    bannerMoves(false); assert.ok(moveWay().includes(d["Choose another…"].replace("…", "")) && !moveWay().includes("{"), `${l}: ${moveWay()}`);
  }
});
