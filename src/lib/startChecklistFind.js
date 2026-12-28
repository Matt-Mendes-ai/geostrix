// TASKS.csv #5214 (usability phase 3, step 2) — the command search. A command is a tool the app already has: a ribbon button (src/lib/commandList.js, written from the
// source) or one of the ten tasks (phase 2, startChecklistTasks.js). Running one only OPENS the tool: switch to its tab, then press the tool's own ribbon button
// (so it is exactly what a click does, in Basic tools or All tools, and the mode is never changed). Nothing that deletes, removes, clears or resets is listed.
// Words people use are found through SYNONYMS: English for every tool, and the top geological terms in es / pt / fr / ar (plain data, not interface strings).
// Loaded only with the Find panel (a lazy chunk).
import { t as tr } from "./i18n.js";
import { RIBBON_COMMANDS } from "./commandList.js";
import { TASKS, taskRows, runSteps, setObjective, SETTLE_MS, ADD, ASSAYS, noAssays, noHoles } from "./startChecklistTasks.js";
import { HIDDEN_TABS } from "./features.js";
import { LEARN_PATHS, startLearn } from "./learn/paths.js"; // TASKS.csv #5215
import { requestModuleAction } from "./menuRequests.js"; // TASKS.csv #5298
import { metresBlock } from "./metresBlock.js"; // TASKS.csv #5881
import { noMarks } from "./pageText.js"; // TASKS.csv #5857
import { PANEL_ACTION, oldSidePanel } from "./sidePanelTabs.js"; // TASKS.csv #5689

export const TAB_NAME = { viewer: "StrixViewer", maps: "Maps", layout: "Layout", surface: "Geological Mapping", modelling: "3D Modelling", geochem: "Geochem", geophysics: "Geophysics", targeting: "Targeting", minedesign: "Mine Design" };
export const DENY = /delete|remove|clear|reset|discard|erase|wipe/i;

// TASKS.csv #5298 — tools with no ribbon button of their own: [name, tab, the module action that starts it (lib/menuRequests.js)]
export const ACTION_COMMANDS = [["Measure a plane", "viewer", "measure-plane"], ["Zoom to the holes", "viewer", "zoom-holes"], ["Old side panel", "modelling", PANEL_ACTION, "old"], ["New side panel", "modelling", PANEL_ACTION, "new"]]; // zoom: #5654; #5689 — the one not in use is listed: see rank
// TASKS.csv #5422 — File menu commands: [name (already translated), the menu action (App.jsx), rank among equals]
export const MENU_COMMANDS = [["Save project", "save-project", 8], ["Open project", "open-project", 7], ["Save as a new file…", "save-project-as", 6], ["New project", "new-project", 6], ["Import assays", "import-assays", 0], ["GeoStrix Help", "help", 0], ["Undo", "undo", 0], ["Redo", "redo", 0], ["Try an example", "samples", 0], ["All tools", "tools-all", 0], ["Basic tools", "tools-basic", 0]]; // the last four: #5654
// TASKS.csv #5217 (usability phase 6, B2) — controls INSIDE a pane: [the ribbon tool, its tab, the control's own label]. Find opens the tool as a click does, then takes the control: a step
// tab is pressed (it only picks what the pane shows), a fold opened; a button or a choice is focused, never pressed (a choice is a setting: the stack's
// method and contact rule, the shell's shape, the planner's saved mode). Names are the tool's and the control's own translated labels, so no new words.
// A control the pane does not show yet (it needs data) leaves the tool open. Nothing is added to the bundle: this file is the Find chunk.
export const INNER_COMMANDS = [
  ["Plan survey", "geochem", "Soil grid"], ["Plan survey", "geochem", "Stream sites"],
  ["QAQC", "geochem", "How QC samples are found"], ["Best intercepts", "geochem", "To Layout"], ["Best intercepts", "geochem", "Export report (CSV)"],
  ["Strat. stack", "modelling", "Faults"], ["Strat. stack", "modelling", "Method"], ["Strat. stack", "modelling", "Flat-lying"], ["Strat. stack", "modelling", "Folded or steep"],
  ["Strat. stack", "modelling", "Erode"], ["Strat. stack", "modelling", "Conformable"],
  ["Grade shell", "modelling", "Cut-off"], ["Grade shell", "modelling", "Shape"], ["Grade shell", "modelling", "Trend"],
  ["Model settings", "modelling", "Area"], ["Model settings", "modelling", "Detail"], ["Model settings", "modelling", "Trend"], ["Model settings", "modelling", "I know my trend"],
  ["Faults", "modelling", "Other fault tools…"], ["Block models", "modelling", "Cell budget"], // #5956
  ["Evidence overlay", "targeting", "Occurrences"], ["Evidence overlay", "targeting", "Holes that stopped in ore"], ["Undrilled zones", "targeting", "Coverage"],
  ["Planned holes", "targeting", "Probable grade"], ["Planned holes", "targeting", "Drill program"],
  ["Project CRS", "maps", "Mine grid beside this CRS"], ["Georeference", "maps", "Load image (PNG / JPG / TIFF)…"],
  ["Spectral index", "maps", "Hyperspectral (EMIT)"], ["Spectral index", "maps", "Find scenes"], ["Satellite", "maps", "Draw area"],
];
export const innerName = (c, T = tr) => (c.parts ? `${T(c.parts[0])} › ${T(c.parts[1])}` : T(c.name)); // the row's name in the language on screen
export function allCommands() {
  const tasks = TASKS.map((t) => ({ id: `task:${t.id}`, name: t.label, kind: "task", tab: null, taskId: t.id, adv: false }));
  const tools = RIBBON_COMMANDS.filter(([n, tab]) => !HIDDEN_TABS.includes(tab) && !DENY.test(n) && !(n === "Block models" && tab === "geophysics") /* #5944: a shortcut, listed once */).map(([name, tab, f]) => ({ id: `${tab}:${name}`, name, kind: "tool", tab, adv: f === "a" }));
  const guides = LEARN_PATHS.map((p) => ({ id: `learn:${p.id}`, name: p.title, kind: "guide", tab: null, learnId: p.id, adv: false })); // TASKS.csv #5215 — the guided examples
  const actions = ACTION_COMMANDS.filter(([, tab]) => !HIDDEN_TABS.includes(tab)).map(([name, tab, action, panel]) => ({ id: `${tab}:${name}`, name, kind: "action", tab, action, adv: false, ...(panel ? { panel } : null) })); // #5298; panel: #5689
  const adv = new Map(RIBBON_COMMANDS.map(([n, t, f]) => [`${t}:${n}`, f === "a"]));
  const inner = INNER_COMMANDS.filter(([tool, tab]) => !HIDDEN_TABS.includes(tab) && !DENY.test(tool)).map(([tool, tab, label]) => ({ id: `${tab}:${tool}:${label}`, name: `${tool} › ${label}`, parts: [tool, label], kind: "inner", tab, tool, label, adv: !!adv.get(`${tab}:${tool}`) })); // #5217 B2
  const menu = MENU_COMMANDS.map(([name, action, boost]) => ({ id: `menu:${action}`, name, kind: "menu", tab: null, action, boost, adv: false })); // #5422
  return [...tasks, ...guides, ...tools, ...actions, ...menu, ...inner];
}

// ---- what a tool needs (only what it is known to enforce: nothing else is ever blocked)
const NEEDS_HOLES = new Set(["Zoom to the holes", "Draw section", "3D slice", "By coordinates", "Fence series", "Section image", "Level plan", "Contact picks", "Implicit surface", "Explicit surface", "Litho groups", "Modelling codes", "Correlation", "Strat. stack", "Fence diagram", "Surface query", "Downhole plot"]);
const NEEDS_ASSAYS = new Set(["Grade stats", "Thresholds", "Best intercepts", "Compositing", "QAQC", "Anomaly score", "Estimation", "Variogram", "Grade shell", "Assays CSV"]);
// -> null (fine) | { reason, fix } : the same words and recoveries as the Tasks list
export function statusOf(cmd, store = {}) {
  if (cmd.kind === "task") { const r = taskRows(store).find((x) => x.id === cmd.taskId); return r && !r.ok ? { reason: r.status, fix: r.act } : null; }
  const holes = Number(store.collars?.length) || 0, els = Number(store.assayElements?.length) || 0;
  const nm = cmd.tool || cmd.name; // #5217 — a control inside a pane needs what its tool needs
  if (NEEDS_ASSAYS.has(nm) && !els) return { reason: noAssays(), fix: ASSAYS };
  if (NEEDS_HOLES.has(nm) && !holes) return { reason: noHoles(), fix: ADD };
  const no = cmd.kind === "inner" && cmd.tool === "Planned holes" && metresBlock(store.project); // #5881 — Probable grade and Drill program: Planned holes does not show them in feet
  return no ? { reason: no } : null;
}

// ---- words: the same tool under the names people use. A group's terms ("|" apart) are one idea; index 0 English, then es, pt, fr, ar.
const LANGS = ["en", "es", "pt", "fr", "ar"];
const SYNONYMS = [
  ["grade|grades|gold|silver|copper|zinc|lead|nickel|cobalt|lithium|uranium", "ley|leyes|oro|plata|cobre|zinc|plomo|niquel", "teor|teores|ouro|prata|cobre|zinco|chumbo|niquel", "teneur|teneurs|or|argent|cuivre|zinc|plomb|nickel", "عيار|ذهب|فضة|نحاس|زنك|رصاص|نيكل"], // #5654: any metal asks for grades
  ["colour|colours|color|colors", "color|colores", "cor|cores", "couleur|couleurs", "لون|ألوان|الألوان"],
  ["assay|assays|lab results|laboratory|geochemistry|analyses", "ensayo|ensayos|resultados de laboratorio|laboratorio|geoquimica|analisis", "ensaio|ensaios|resultados de laboratorio|laboratorio|geoquimica|analises", "dosage|dosages|analyse|analyses|resultats de laboratoire|laboratoire|geochimie", "تحليل|تحاليل|نتائج المختبر|مختبر|جيوكيمياء"],
  ["collar|collars|hole start|drillhole|drillholes|drill holes|borehole|boreholes|drilling", "collar|sondaje|sondajes|barreno|perforacion|perforaciones", "colar|furo|furos|sondagem|perfuracao", "collet|forage|forages|sondage|sondages|puits", "فوهة|حفرة|حفر|ثقب|ثقوب"],
  ["survey|deviation|dip|azimuth|downhole survey", "survey|desviacion|inclinacion|azimut|levantamiento", "levantamento|desvio|inclinacao|azimute", "deviation|inclinaison|azimut|leve", "مسح|انحراف|ميل|سمت"],
  ["section|cross-section|cross section|fence|slice|profile", "seccion|secciones|corte|perfil|cerca", "secao|secoes|corte|perfil|cerca", "coupe|coupes|section|profil|clôture", "مقطع|مقاطع|قطاع|شريحة"],
  ["kriging|estimation|grade estimate|block model|resource|interpolation", "krigeaje|kriging|estimacion|estimar|ley|modelo de bloques|recurso|interpolacion", "krigagem|estimativa|estimar|teor|modelo de blocos|recurso|interpolacao", "krigeage|estimation|estimer|teneur|modele de blocs|ressource|interpolation", "كريجينغ|تقدير|عيار|نموذج كتل|مورد|استيفاء"],
  ["variogram|semivariogram|spatial continuity|range sill nugget", "variograma|semivariograma|continuidad espacial", "variograma|semivariograma|continuidade espacial", "variogramme|semi-variogramme|continuite spatiale", "فاريوغرام|استمرارية مكانية"],
  ["dem|terrain|topography|elevation|srtm|relief", "dem|terreno|topografia|elevacion|relieve", "dem|terreno|topografia|elevacao|relevo", "mnt|terrain|topographie|altitude|relief", "تضاريس|طبوغرافيا|ارتفاع"],
  ["crs|projection|coordinate system|epsg|datum|utm|coordinates", "sistema de coordenadas|proyeccion|epsg|datum|utm|coordenadas", "sistema de coordenadas|projecao|epsg|datum|utm|coordenadas", "systeme de coordonnees|projection|epsg|datum|utm|coordonnees", "نظام الإحداثيات|إسقاط|إحداثيات"],
  ["lithology|rock type|rock types|litho|geology log|logs|logging", "litologia|tipo de roca|registro geologico|logueo|registros", "litologia|tipo de rocha|registro geologico|perfil|registros", "lithologie|type de roche|log geologique|logs", "ليثولوجيا|نوع الصخر|سجل جيولوجي"],
  ["structure|structures|strike|orientation|stereonet|foliation|joint", "estructura|estructuras|rumbo|orientacion|estereograma|foliacion", "estrutura|estruturas|direcao|orientacao|estereograma|foliacao", "structure|structures|direction|orientation|stereogramme|foliation", "بنية|هياكل|اتجاه|ستيريوغرام"],
  ["magnetics|magnetic|mag|tmi|aeromagnetic", "magnetometria|magnetico|magnetica|aeromagnetico", "magnetometria|magnetico|aeromagnetico", "magnetisme|magnetique|aeromagnetique", "مغناطيسية|مغناطيسي"],
  ["gravity|bouguer|gravimetry", "gravedad|gravimetria|bouguer", "gravidade|gravimetria|bouguer", "gravite|gravimetrie|bouguer", "جاذبية|جاذبية أرضية"],
  ["inversion|simpeg|3d inversion|geophysical model", "inversion|inversion 3d|modelo geofisico", "inversao|inversao 3d|modelo geofisico", "inversion|inversion 3d|modele geophysique", "عكس|انقلاب|نموذج جيوفيزيائي"],
  ["claims|tenure|permit|mineral titles", "claims|concesion|concesiones|titulos mineros|denuncios", "claims|concessao|concessoes|titulos minerarios", "claims|concession|titres miniers|permis", "امتياز|تراخيص التعدين"],
  ["pdf|print|printing|page|poster", "pdf|imprimir|impresion|pagina", "pdf|imprimir|impressao|pagina", "pdf|imprimer|impression|page", "طباعة|صفحة"],
  ["intercept|intercepts|intervals|grade width|composite|composites", "intercepto|intersecciones|intervalos|compositos|composito", "intercepto|intersecoes|intervalos|compositos", "intersection|intersections|intervalles|composites", "تقاطع|فواصل|مركبات"],
  ["qaqc|qa/qc|duplicates|standards|blanks|quality control|reference material", "qaqc|duplicados|estandares|blancos|control de calidad", "qaqc|duplicatas|padroes|brancos|controle de qualidade", "qaqc|doublons|standards|blancs|controle qualite", "ضبط الجودة|مكررات|معايير"],
  ["anomaly|anomalies|threshold|background|outlier|outliers|cutoff|cut-off", "anomalia|umbral|fondo|valor atipico|ley de corte", "anomalia|limiar|background|valor atipico|teor de corte", "anomalie|seuil|fond|valeur aberrante|teneur de coupure", "شذوذ|عتبة|خلفية|حد القطع"],
  ["target|targets|drill target|planned hole|planned holes|drill plan", "objetivo|objetivos|blanco|sondaje planificado|plan de perforacion", "alvo|alvos|furo planejado|plano de furos", "cible|cibles|forage planifie|plan de forage", "هدف|أهداف|ثقب مخطط"],
  ["vein|veins|lode|dyke|dike|shear zone|sheet", "veta|vetas|filon|dique|zona de cizalla", "veio|veios|dique|zona de cisalhamento", "veine|veines|filon|dyke|zone de cisaillement", "عرق|عروق|سد|منطقة قص"],
  ["fault|faults|offset|displacement", "falla|fallas|desplazamiento", "falha|falhas|deslocamento", "faille|failles|rejet", "صدع|صدوع|إزاحة"],
  ["alteration|alteration zones|hydrothermal", "alteracion|hidrotermal", "alteracao|hidrotermal", "alteration|hydrothermal", "تغير|حراري مائي"],
  ["surface|surface geology|outcrop|outcrops|geology map|mapping", "superficie|afloramiento|afloramientos|mapa geologico|mapeo", "superficie|afloramento|afloramentos|mapa geologico|mapeamento", "surface|affleurement|affleurements|carte geologique|cartographie", "سطح|بروز|خريطة جيولوجية"],
  ["satellite|imagery|image|aerial|photo", "satelite|imagen|imagenes|aerea|foto", "satelite|imagem|imagens|aerea|foto", "satellite|imagerie|image|aerienne|photo", "قمر صناعي|صورة|صور"],
  ["georeference|georeferencing|scanned map|rectify|calibrate", "georreferenciar|georreferencia|mapa escaneado", "georreferenciar|georreferenciamento|mapa digitalizado", "georeferencer|georeferencement|carte numerisee", "مرجعية جغرافية|خريطة ممسوحة"],
  ["export|save as|share|omf|kmz|geopackage", "exportar|guardar como|compartir", "exportar|salvar como|compartilhar", "exporter|enregistrer sous|partager", "تصدير|مشاركة"],
  ["import|load|open data|add data|bring in", "importar|cargar|abrir datos|agregar datos", "importar|carregar|abrir dados|adicionar dados", "importer|charger|ouvrir donnees|ajouter donnees", "استيراد|تحميل|إضافة بيانات"],
  ["tonnage|grade tonnage|grade-tonnage|curve|cutoffs", "tonelaje|curva ley tonelaje", "tonelagem|curva teor tonelagem", "tonnage|courbe teneur tonnage", "حمولة|منحنى العيار"],
  ["density|specific gravity|sg|bulk density", "densidad|gravedad especifica", "densidade|gravidade especifica", "densite|gravite specifique", "كثافة|وزن نوعي"],
  ["pxrf|xrf|handheld|portable xrf", "pxrf|xrf|portatil", "pxrf|xrf|portatil", "pxrf|xrf|portable", "XRF محمول"],
  // TASKS.csv #5446 — contours and a page's marks; a composite
  ["contour|contours|contour lines|isolines", "curva de nivel|curvas de nivel|isolineas", "curva de nivel|curvas de nivel|isolinhas", "courbe de niveau|courbes de niveau|isolignes", "الكنتور|كنتور|خطوط الكنتور"],
  ["north arrow", "flecha norte|flecha del norte", "seta norte|seta do norte", "fleche nord|fleche du nord", "سهم الشمال"],
  ["scale bar", "barra de escala|escala grafica", "barra de escala|escala grafica", "barre d echelle|echelle graphique", "مقياس الرسم"],
  ["legend", "leyenda", "legenda", "legende", "مفتاح الخريطة|دليل الرموز"],
  ["composite assays|compositing", "compositar ensayos|compositar", "compositar analises|compositar", "composites des analyses|composites", "تركيب التحاليل"],
  ["identify|inspect|click info|query|pick", "identificar|inspeccionar|consultar", "identificar|inspecionar|consultar", "identifier|inspecter|interroger", "تعريف|فحص|استعلام"],
];
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""); // every mark: an Arabic hamza counted as a word break (#5446)
const words = (s) => fold(s).match(/[\p{L}\p{N}]+/gu) || [];
const groupTerms = (g, lang) => [...new Set([...g[0].split("|"), ...(g[LANGS.indexOf(lang)] || "").split("|")])].map(fold).filter(Boolean);
// extra words for a few tools, so a plain phrase reaches them
const KEYWORDS = { "Old side panel": "sidebar", "New side panel": "sidebar", "Save project": "ctrl", "Import assays": "lab results csv excel file", "Try an example": "load sample samples demo project", "Zoom to the holes": "fit screen view centre center drillholes", "Litho groups": "rock types colour color", "Explicit surface": "wireframe mesh", "Claims": "claim boundaries", "Assays CSV": "export excel", "Surface samples": "soil rock stream samples", "Database": "sample database", "Grade shell": "isosurface", "Veins / dykes": "vein model", "Export PDF": "print map", "Anomaly score": "outliers anomalies", "Plot data": "scatter plot chart graph", "Hole log": "strip log", "Block models": "voxel voxels voxeles فوكسل الفوكسل grade tonnage curve density specific gravity sg", "Make sections": "make section export cross", "Import drilling": "drillholes boreholes load collars survey lithology csv excel file", "View holes": "drillholes drill holes boreholes 3d view lithology alteration legend colour color", "Measure a plane": "dip strike orientation point cloud outcrop face scan", "Grade stats": "assay statistics distribution histogram", "Best intercepts": "composites intervals grade width density specific gravity sg", "Plan survey": "soil sampling survey design", "Add data": "import load files drop use own csv excel density specific gravity sg", "Draw section": "cross-section cross section fence line export", "Model": "build guide", "Snapshot": "picture screenshot image figure", "Export": "google earth kmz leapfrog omf save share file", "Data QC": "check validate errors find missing holes density specific gravity sg", "Compositing": "composite assays density specific gravity sg", "GeoStrix Help": "manual tutorial documentation", "Data table": "spreadsheet rows", "Identify": "inspect click info", "Measure": "distance angle ruler", "Estimation": "grade tonnage block model resource grade density specific gravity sg", "Terrain": "dem topography elevation contour contours", "GeoTIFF / GXF": "contour contours", "Add": "north arrow scale bar legend", "Satellite": "imagery photo", "Project CRS": "change projection coordinate system projection epsg utm set epsg configurar epsg definir epsg تعيين epsg", "Planned holes": "new drill plan targets" };

// #5422 — a bare word that means one tool above all: it goes first (a name that starts with it, "Sondajes planificados", ranked ahead)
const HOLE_WORDS = "drillhole drillholes borehole boreholes sondaje sondajes furo furos forage forages حفر".split(" ");
const FIRST = { ...Object.fromEntries(HOLE_WORDS.map((w) => [w, "Import drilling"])), outlier: "Anomaly score", outliers: "Anomaly score", anomalies: "Anomaly score", "import csv": "Add data", "import excel": "Add data" };

// #5422 — filler words are dropped from a phrase (never all of them), and a plural also matches as its singular
const FILLER = new Set("a an the to my of in on for show me make do create crear criar creer d l um uma une un una el la le les de des mi انشاء why are".split(" "));
// #5955 — "voxel ranges" was a tool of Targeting: its other words count for nothing beside "voxel" (alone, a range is the variogram's)
const VOXEL = /^vox|^(ال)?فوكسل/, RANGE = "ranges values rangos valores intervalos faixas plages valeurs نطاقات قيم".split(" ");
const noRange = (ws) => (ws.some((w) => VOXEL.test(w)) ? ws.filter((w) => VOXEL.test(w) || !RANGE.some((r) => r.startsWith(w))) : ws);
const stems = (t) => (t.length > 4 && t.endsWith("s") ? [t, t.slice(0, -1)] : [t]);

// the terms (each a list of words) of every idea group that has a term starting with what was typed
function expand(token, lang) {
  if (token.length < 3) return [];
  const out = [];
  for (const g of SYNONYMS) {
    const terms = groupTerms(g, lang);
    if (stems(token).some((tk) => terms.some((t) => t.split(" ").some((w) => w.startsWith(tk)) || t.startsWith(tk)))) for (const t of terms) out.push(words(t));
  }
  return out;
}
// a term's word is in a tool's words: the same word, or one the start of the other (plural, ending) when both have 4+ letters; a term longer by 3+ is another word ("projection" is not "project", #5654)
const hit = (w, x) => x === w || (Math.min(w.length, x.length) >= 4 && (x.startsWith(w) || (w.startsWith(x) && w.length - x.length <= 2)));
const near = (a, b) => { // one slip: a word of 4+ letters within one edit
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
};

// TASKS.csv #5654 — what a person wants done with the thing: left out when the phrase finds nothing with it
const ACTIONS = new Set("set open load use view abrir cargar mostrar usar ver configurar definir establecer poner fijar carregar ouvrir charger afficher montrer utiliser regler choisir فتح تحميل عرض إظهار استخدام تعيين ضبط".split(" ").map((w) => w.normalize("NFD").replace(/\p{M}/gu, "")));

// query -> the matching commands, best first. ctx: { lang, current (the active tab), tr (the name translator), oldPanel }
// TASKS.csv #5689 — oldPanel: 3D Modelling shows its old side panel, so the new one is listed; otherwise the old one is
export function rank(query, given, ctx = {}) {
  const oldPanel = ctx.oldPanel ?? oldSidePanel(), list = given.filter((c) => !c.panel || c.panel === (oldPanel ? "new" : "old"));
  const found = match(query, list, ctx);
  if (found.length) return found;
  const rest = words(fold(query)).filter((w) => !ACTIONS.has(w));
  return rest.length && rest.length < words(fold(query)).length ? match(rest.join(" "), list, ctx) : found;
}
function match(query, list, ctx) {
  const lang = ctx.lang || "en", T = ctx.tr || tr, cur = ctx.current || null;
  const q = fold(query).trim();
  if (!q) return list.filter((c) => c.kind === "task");
  const all = words(q), kept = noRange(all.filter((t) => !FILLER.has(t))), qt = kept.length ? kept : all, qn = all.join(" "), ex = qt.map((t) => expand(t, lang));
  const scored = [];
  for (const c of list) {
    const en = fold(c.name), nm = fold(innerName(c, T)), nw = [...new Set([...words(en), ...words(nm)])];
    const kw = words(KEYWORDS[c.name] || KEYWORDS[c.tool] || ""), tabw = c.tab ? [...words(c.tab), ...words(TAB_NAME[c.tab] || ""), ...words(T(TAB_NAME[c.tab] || ""))] : [];
    const pre = (t, ws) => stems(t).some((tk) => ws.some((w) => w.startsWith(tk)));
    let s = 0;
    if (en === q || nm === q || words(en).join(" ") === qn || words(nm).join(" ") === qn) s = 1000; // #5217 — 'model settings trend' is the row 'Model settings › Trend', not its longer neighbour
    else if (en.startsWith(q) || nm.startsWith(q)) s = 900;
    else if (qt.every((t) => pre(t, nw))) s = 800;
    else if (qn.includes(" ") && (KEYWORDS[c.name] || "").includes(qn)) s = 700; // #5422 — a two-word phrase the tool lists as its own
    else if (qt.every((t, i) => pre(t, nw) || pre(t, kw) || (!c.action?.endsWith("project") && c.action !== "save-project-as" && ex[i].some((term) => term.length && term.every((w) => nw.some((x) => hit(w, x)) || kw.some((x) => hit(w, x))))))) s = c.kind === "inner" ? 580 : 600; // #5956 — a control inside a pane has its tool's other names too: after the tools ("kriging" is Estimation before Block models › Cell budget). And not the project commands: "projection" is not "project"
    else if (qt.every((t) => pre(t, tabw))) s = 400;
    else if (qt.every((t) => pre(t, nw) || nw.some((w) => near(t, w)))) s = 200;
    if (c.name === FIRST[qn]) s = 950;
    if (!s) continue;
    scored.push([s + (cur && c.tab === cur ? 30 : 0) + (c.adv ? 0 : 10) + (c.kind === "task" ? 5 : 0) + (c.boost || 0), c]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map((x) => x[1]).slice(0, 12);
}

// ---- running: open the tool. -> Promise<{ ok, reason? }>
const gesture = (action) => { try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: action })); } catch { /* no window */ } };
function ribbonButton(name) {
  const label = tr(name);
  return [...document.querySelectorAll(".ge-ribbon .ge-ribbon-btn")].find((b) => (b.getAttribute("aria-label") || noMarks(b.textContent).trim()) === label || noMarks(b.textContent).trim() === label);
}
// TASKS.csv #5880 — is the tool open already? Its button is a switch, so a press would shut it. Still pressed: Maps and Geophysics (their buttons only open, and also start the tool's own action), the
// Layout grid (a setting), and an open tool behind another tab of the side panel (#5689: the press brings it in front)
const isOpen = (b, cmd) => (b.getAttribute("aria-expanded") === "true" || (b.getAttribute("aria-pressed") === "true" && !["maps", "geophysics"].includes(cmd.tab) && cmd.name !== "Grid + snap"))
  && !document.querySelector('[data-side-tab="tool"][aria-selected="false"]');
// #5217 B2 — the control inside the pane the tool just opened: the first element, outside the ribbon, whose own text is the label (a step tab reads '2. Faults').
// A tab is pressed, a fold opened; a button or a choice (role=radio, a setting) is only focused. -> Promise<element | null> (gives up after 8 s: the tool stays open)
// a dialog's focus trap moves focus into its own first control on the frame after it mounts (useFocusTrap), which on a slow or busy computer can land after Find placed it:
// keep the focus on the control for 3 s, unless the person pressed a key or clicked meanwhile
function holdFocus(el) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  let moved = false, n = 0;
  const stop = () => { moved = true; };
  window.addEventListener("keydown", stop, true); window.addEventListener("pointerdown", stop, true);
  const again = () => {
    if (!moved && el.isConnected && document.activeElement !== el) el.focus?.();
    if (moved || ++n >= 20) { window.removeEventListener("keydown", stop, true); window.removeEventListener("pointerdown", stop, true); return; }
    setTimeout(again, 150);
  };
  setTimeout(again, 150);
}
const plain = (s) => noMarks(s).replace(/^\d+\.\s*/, "").replace(/\s+/g, " ").trim();
// TASKS.csv #5779 — a door: a button that only shows another part of the same pane, marked data-find-door="its own part|a part further in" (labels on screen). Find presses it: for its own part it
// stops there, for one further in it goes on looking
const doorOf = (e) => (e.getAttribute("data-find-door") || "").split("|").filter(Boolean).map(plain);
export function focusInner(label, root = typeof document !== "undefined" ? document : null) {
  const want = plain(tr(label));
  return new Promise((resolve) => {
    let tries = 0; const passed = new Set();
    const look = () => {
      const all = [...(root?.querySelectorAll('[role="tab"], [role="radio"], [role="group"], summary, button, h1, h2, h3, h4, [role="heading"]') || [])].filter((e) => !e.closest(".ge-ribbon, .ge-toolbar"));
      const el = all.find((e) => doorOf(e)[0] === want) || all.find((e) => plain(e.getAttribute("aria-label") || e.textContent) === want);
      const via = el ? null : all.find((e) => !passed.has(e) && doorOf(e).includes(want));
      if (via) { passed.add(via); via.click(); }
      if (el) {
        for (let d = el.parentElement?.closest?.("details:not([open])"); d; d = d.parentElement?.closest?.("details:not([open])")) d.open = true; // TASKS.csv #5779: a pane's choices, folded after a run
        el.scrollIntoView?.({ block: "nearest" });
        const role = el.getAttribute("role");
        if (role === "group") { const c = [...(el.querySelectorAll?.('[aria-pressed="true"], input, select') || [])].find((x) => !x.closest?.("details:not([open])")) /* #5779: not one inside a closed fold */ || el.querySelector("summary, button"); c?.focus?.(); holdFocus(c || el); return resolve(el); } // a named group of choices: the one in use
        if (!el.disabled && (role === "tab" || doorOf(el)[0] === want || (el.tagName === "SUMMARY" && !el.parentElement?.open))) el.click();
        if (el.tagName === "BUTTON" || role === "tab" || role === "radio" || el.tagName === "SUMMARY") el.focus?.(); else { el.tabIndex = -1; el.focus?.(); }
        holdFocus(el);
        return resolve(el);
      }
      if (++tries > 80) return resolve(null); // 8 s: a pane's lazy chunk can take that long on a slow computer; the tool stays open if it never shows
      setTimeout(look, 100);
    };
    look();
  });
}
// a guide's or a suggestion's { tool: [tab, ribbon tool, control inside its pane?] } as a command (#5217)
export const toolCommand = ([tab, name, label]) => (label ? { kind: "inner", tab, tool: name, label } : { kind: "tool", tab, name });
export function runCommand(cmd, store) {
  const need = statusOf(cmd, store);
  if (need) { if (need.fix) runSteps(need.fix); return Promise.resolve({ ok: false, reason: need.reason }); }
  if (cmd.kind === "guide") { startLearn(cmd.learnId); return Promise.resolve({ ok: true }); }
  if (cmd.kind === "task") { const r = taskRows(store).find((x) => x.id === cmd.taskId); setObjective(cmd.taskId); runSteps(r.act); return Promise.resolve({ ok: true }); }
  if (cmd.kind === "menu") { gesture(cmd.action); return Promise.resolve({ ok: true }); } // #5422
  gesture(`module-${cmd.tab}`);
  if (cmd.kind === "action") { setTimeout(() => requestModuleAction(cmd.action), SETTLE_MS); return Promise.resolve({ ok: true }); } // #5298 — after the tab switch
  return new Promise((resolve) => { // the tab's ribbon appears after the switch (a lazy tab a moment later): wait for the tool's own button, up to 4 s
    let tries = 0;
    const look = () => {
      const b = ribbonButton(cmd.tool || cmd.name);
      if (b) {
        if (b.getAttribute("aria-disabled") === "true") return resolve({ ok: false, reason: b.getAttribute("aria-description") || "" });
        if (b.disabled) return resolve({ ok: false, reason: "" });
        if (!isOpen(b, cmd)) b.click();
        return cmd.kind === "inner" ? focusInner(cmd.label).then(() => resolve({ ok: true })) : resolve({ ok: true });
      }
      if (++tries > 40) return resolve({ ok: false, reason: "" });
      setTimeout(look, 100);
    };
    setTimeout(look, SETTLE_MS);
  });
}
