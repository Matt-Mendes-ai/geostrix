// TASKS.csv #5287 — the 3D Modelling panes' Fine-tune folds that hold choices changing a run are Advanced folds (#5214): closed, they say how many
// differ from the usual (the defaults in ViewerModule.jsx) and which, by a short label. A fold of tools or notes stays a plain fold.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const pane = (n) => src(`modules/viewer/panes/${n}.jsx`);
const viewer = viewerWithSidebar();

test("#5287 the usual values are the defaults the app starts with", () => {
  for (const d of ["useState(0); ", "const [veinDip, setVeinDip] = useState(\"\");", "const [veinDipDir, setVeinDipDir] = useState(\"\");", "const [veinCellSize, setVeinCellSize] = useState(0);",
    "const [veinSearchRadius, setVeinSearchRadius] = useState(0);", "const [alterationCellSize, setAlterationCellSize] = useState(0);", "const [alterationSearchRadius, setAlterationSearchRadius] = useState(0);",
    "const [activeInterceptSetId, setActiveInterceptSetId] = useState(\"\");", "const [clipToDomainBoundary, setClipToDomainBoundary] = useState(false);", "const [clipToTopo, setClipToTopo] = useState(true);",
    "const [limitToContacts, setLimitToContacts] = useState(true);", "const [contactReachM, setContactReachM] = useState(0);", "const [orientTypesSel, setOrientTypesSel] = useState(null);",
    "const [rangeMultiplier, setRangeMultiplier] = useState(0);", "const [thinPicks, setThinPicks] = useState(true);", "const [thinWindowM, setThinWindowM] = useState(50);",
    "const [orientationReachM, setOrientationReachM] = useState(0);", "const [smoothClusters, setSmoothClusters] = useState(false);", "const [searchEllipsoid, setSearchEllipsoid] = useState({ enabled: false,",
    "const [includeSectionContacts, setIncludeSectionContacts] = useState(true);"]) assert.ok(viewer.includes(d), d);
});

test("#5287 Vein, Alteration and Implicit count their run-changing choices", () => {
  assert.match(pane("VeinPane"), /changed = changedOf\(\[\[tr\("Search"\), veinSearchRadius, 0\], \[tr\("Cell size"\), veinCellSize, 0\]\]\)/); // #5779: the dip is in view
  assert.match(pane("VeinPane"), /<AdvancedFold changes=\{changed\}[^\n]*data-fine-tune="vein">/);
  assert.match(pane("AlterationPane"), /fineTune=\{<AdvancedFold changes=\{changedOf\(\[\[tr\("Cell size"\), alterationCellSize, 0\], \[tr\("Search"\), alterationSearchRadius, 0\]\]\)\} data-fine-tune="alteration">/);
  // the sensitivity inputs feed only their own button (Build with spread), so the drawn contacts are the one choice of the run
  assert.match(pane("ImplicitPane"), /changed = changedOf\(\[\[tr\("Drawn contacts"\), includeSectionContacts, true\]\]\)/);
  assert.match(pane("ImplicitPane"), /fineTune=\{<AdvancedFold changes=\{changed\}[^\n]*data-fine-tune="implicit">/);
});

test("#5287 Model settings counts every choice its fold holds", () => {
  const s = pane("SettingsPane");
  assert.match(s, /const changed = changedOf\(\[/); assert.match(s, /fineTune=\{<AdvancedFold changes=\{changed\} [^\n]*data-fine-tune="settings">/);
  for (const p of ['[tr("Intercept set"), activeInterceptSetId, ""]', '[tr("Domain clip"), clipToDomainBoundary, false]', '[tr("Ground"), clipToTopo, true]',
    '[tr("Contact reach"), limitToContacts ? contactReachM : -1, 0]', '[tr("Contact orientations"), orientTypesSel, null]', '[tr("Surface stiffness"), rangeMultiplier, 0]',
    '[tr("Pick averaging"), thinPicks ? thinWindowM : 0, 50]', '[tr("Pick reach"), orientationReachM, 0]', '[tr("Smooth clustered contacts"), smoothClusters, false]',
    '[tr("Search ellipsoid"), searchEllipsoid.enabled, false]']) assert.ok(s.includes(p), p);
  assert.ok(!s.includes('<MoreFold summary={tr("Fine-tune…")} data-fine-tune="settings">'));
});

test("#5779 Grade shell counts every choice its fold holds, but the budget of this computer and the cap the data proposed", () => {
  const s = pane("GradeShellPane"), c = s.slice(s.indexOf("const changed = changedOf("), s.indexOf("return (", s.indexOf("const changed = changedOf(")));
  for (const p of ["numericPadding", "numericCellHeight", "numericFlatReach", "numericCompositeLength", "numericMinCoverage", "numericCapValue", "shellCapAuto", "numericMinHoles", "numericIncludeQAQC", "numericMethod", "shellEnvIso", "numericCloseShell", "clipToTopo"]) assert.ok(c.includes(p), p);
});

test("#5287 folds of tools or notes stay plain", () => {
  assert.ok(pane("EstimationPane").includes('<MoreFold summary={tr("Fine-tune…")} data-fine-tune="estimation">'));
});
