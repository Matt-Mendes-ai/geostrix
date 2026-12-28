// TASKS.csv #5422 — Find a tool: the plain words a geologist types reach a tool, and the project commands are listed. Running one sends the menu's own action.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allCommands, rank, runCommand, statusOf } from "../src/lib/startChecklistFind.js";

const ALL = allCommands();
const top = (q, lang = "en", T) => rank(q, ALL, { lang, tr: T }).slice(0, 3).map((c) => c.name);
const es = (l) => { const j = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); return (k) => j[k] || k; };

// [what is typed, a row that must be among the first three]
const EN = [
  ["drillholes", "Import drilling"], ["drillholes", "View holes"], ["drill holes", "View holes"], ["boreholes", "View holes"], ["load drillholes", "Import drilling"],
  ["import collars", "Import drilling"], ["import survey", "Import drilling"], ["import lithology", "Import drilling"], ["import assays", "Import assays"],
  ["grade tonnage", "Block models"], ["grade-tonnage curve", "Block models"],
  ["save project", "Save project"], ["save", "Save project"], ["save as", "Save as a new file…"], ["open project", "Open project"], ["new project", "New project"],
  ["make a section", "Make sections"], ["strip log", "Hole log"], ["3d view", "View holes"], ["new holes", "Planned holes"], ["scatter plot", "Plot data"],
  ["outliers", "Anomaly score"], ["anomalies", "Anomaly score"], ["change projection", "Project CRS"], ["print map", "Export PDF"], ["vein model", "Veins / dykes"],
  ["isosurface", "Grade shell"], ["sample database", "Database"], ["soil samples", "Surface samples"], ["export to excel", "Assays CSV"],
  ["georeference a map", "Georeference"], ["claim boundaries", "Claims"], ["wireframe", "Explicit surface"], ["google earth", "Export"], ["rock types", "Litho groups"],
  ["measure distance", "Measure"], ["resource estimate", "Estimate grade"], ["coordinate system", "Project CRS"], ["cross section", "Cross-section"], ["quality control", "QAQC"],
];
for (const [q, want] of EN) test(`"${q}" reaches ${want}`, () => assert.ok(top(q).includes(want), `${q} -> ${top(q).join(" | ") || "nothing"}`));

test("the translated phrases", () => {
  for (const [lang, q, want] of [
    ["es", "guardar proyecto", "Save project"], ["es", "abrir proyecto", "Open project"], ["es", "sondajes", "Import drilling"], ["es", "importar ensayos", "Import assays"], ["es", "tonelaje", "Block models"],
    ["pt", "salvar projeto", "Save project"], ["pt", "abrir projeto", "Open project"], ["pt", "furos", "Import drilling"], ["pt", "importar ensaios", "Import assays"], ["pt", "tonelagem", "Block models"],
    ["fr", "enregistrer le projet", "Save project"], ["fr", "ouvrir un projet", "Open project"], ["fr", "forages", "Import drilling"], ["fr", "importer les analyses", "Import assays"], ["fr", "tonnage", "Block models"],
    ["ar", "حفظ المشروع", "Save project"], ["ar", "فتح مشروع", "Open project"], ["ar", "حفر", "Import drilling"],
  ]) {
    const got = rank(q, ALL, { lang, tr: es(lang) }).slice(0, 5).map((c) => c.name); // names that start with the word ("Sondajes planificados") rank ahead
    assert.ok(got.includes(want), `${lang} ${q} -> ${got.join(" | ") || "nothing"}`);
  }
});

// TASKS.csv #5955 — Targeting's Voxel ranges is gone: its name, in each language, leads to the panel that has the range now
test("the old name Voxel ranges, whole or in part, leads to Block models in five languages", () => {
  for (const [lang, qs] of Object.entries({
    en: ["voxel", "vox", "voxels", "voxel ra", "voxel range", "Voxel ranges", "Voxel value ranges", "voxel model"], es: ["voxel", "vóxeles", "Rangos de vóxeles", "Rangos de valores de vóxeles"], pt: ["voxel", "voxels", "Intervalos de voxels", "Faixas de valores de voxels"],
    fr: ["voxel", "voxels", "Plages de voxels", "Plages de valeurs des voxels"], ar: ["voxel", "فوكسل", "الفوكسل", "نطاقات الفوكسل", "نطاقات قيم الفوكسل"] })) for (const q of qs) {
    const c = rank(q, ALL, { lang, tr: lang === "en" ? undefined : es(lang) })[0];
    assert.equal(c && `${c.tab}: ${c.name}`, "modelling: Block models", `${lang} ${q}`);
  }
});
test("a range alone is still the variogram's, and an interval an intercept's", () => {
  assert.deepEqual(top("range"), ["Variogram"]); assert.deepEqual(top("ranges"), ["Variogram"]);
  assert.equal(top("intervalos", "pt", es("pt"))[0], "Best intercepts"); assert.ok(!top("valeurs", "fr", es("fr")).includes("Block models"));
});

test("a project command sends the File menu's own action and needs nothing", async () => {
  const sent = [];
  globalThis.window = { dispatchEvent: (e) => sent.push(e.detail) };
  try {
    for (const [name, action] of [["New project", "new-project"], ["Open project", "open-project"], ["Save project", "save-project"], ["Save as a new file…", "save-project-as"], ["Import assays", "import-assays"], ["GeoStrix Help", "help"], ["Undo", "undo"]]) {
      const c = ALL.find((x) => x.name === name && x.kind === "menu");
      assert.equal(statusOf(c, { collars: [], assayElements: [] }), null, name);
      assert.deepEqual(await runCommand(c, {}), { ok: true });
      assert.equal(sent.at(-1), action);
    }
  } finally { delete globalThis.window; }
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  for (const a of ["new-project", "open-project", "save-project", "save-project-as", "import-assays", "help", "undo"]) assert.ok(app.includes(`"${a}"`), a);
});

test("no new words on screen: every command name is already translated", () => {
  for (const l of ["es", "pt", "fr", "ar"]) { const T = es(l); for (const c of ALL.filter((x) => x.kind === "menu")) assert.notEqual(T(c.name), c.name, `${l}: ${c.name}`); }
});

test("density, help and undo are found; language has no menu command and stays out", () => {
  for (const q of ["density", "specific gravity", "sg", "bulk density"]) {
    const got = rank(q, ALL, { lang: "en" }).map((c) => c.name);
    for (const want of ["Add data", "Best intercepts", "Compositing"]) assert.ok(got.includes(want), `${q} -> ${got.join(" | ") || "nothing"}`);
  }
  for (const q of ["help", "manual", "tutorial"]) assert.ok(top(q).includes("GeoStrix Help"), `${q} -> ${top(q).join(" | ") || "nothing"}`);
  assert.equal(top("undo")[0], "Undo");
  assert.ok(!ALL.some((c) => c.name === "Language"));
  assert.ok(rank("densidad", ALL, { lang: "es", tr: es("es") }).some((c) => c.name === "Add data"));
  assert.ok(rank("ayuda", ALL, { lang: "es", tr: es("es") }).slice(0, 3).some((c) => c.name === "GeoStrix Help"));
});

test("the hole words put Import drilling first, and outliers the anomaly score", () => {
  for (const [lang, q] of [["en", "drillholes"], ["es", "sondajes"], ["es", "sondaje"], ["pt", "furos"], ["pt", "furo"], ["fr", "forages"], ["ar", "حفر"]]) {
    const got = rank(q, ALL, { lang, tr: lang === "en" ? undefined : es(lang) }).map((c) => c.name);
    assert.equal(got[0], "Import drilling", `${lang} ${q} -> ${got.slice(0, 4).join(" | ")}`);
  }
  for (const q of ["outliers", "outlier", "anomalies"]) assert.equal(top(q)[0], "Anomaly score", `${q} -> ${top(q).join(" | ")}`);
});

// TASKS.csv #5446 — the words that still found nothing: what draws contours, the marks of a page, and two plain phrases
const MORE = [["contours", ["Terrain", "GeoTIFF / GXF"]], ["north arrow", ["Add"]], ["scale bar", ["Add"]], ["legend", ["Add"]], ["create a cross section", ["Draw section"]], ["composite assays", ["Compositing"]]];
test("#5446 contours, the page's marks and the two phrases", () => {
  for (const [q, wants] of [...MORE, ["contour", ["Terrain", "GeoTIFF / GXF"]]]) {
    const got = rank(q, ALL, { lang: "en" }).slice(0, 5).map((c) => c.name);
    for (const want of wants) assert.ok(got.includes(want), `${q} -> ${got.join(" | ") || "nothing"}`);
  }
});

test("#5446 the same in the other four languages", () => {
  const typed = {
    es: ["curvas de nivel", "flecha norte", "barra de escala", "leyenda", "crear una sección", "compositar ensayos"],
    pt: ["curvas de nível", "seta norte", "barra de escala", "legenda", "criar uma seção", "compositar análises"],
    fr: ["courbes de niveau", "flèche nord", "barre d'échelle", "légende", "créer une coupe", "composites des analyses"],
    ar: ["خطوط الكنتور", "سهم الشمال", "مقياس الرسم", "مفتاح الخريطة", "إنشاء مقطع", "تركيب التحاليل"],
  };
  for (const [lang, queries] of Object.entries(typed)) {
    queries.forEach((q, i) => {
      const got = rank(q, ALL, { lang, tr: es(lang) }).slice(0, 8).map((c) => c.name);
      assert.ok(MORE[i][1].some((want) => got.includes(want)), `${lang} ${q} -> ${got.join(" | ") || "nothing"}`);
    });
  }
});
