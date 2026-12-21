// TASKS.csv #5214 (usability phase 3, step 2) — the command search. A command is a tool the app already has: a ribbon button (src/lib/commandList.js, written from the
// source) or one of the eight tasks (phase 2, startChecklistTasks.js). Running one only OPENS the tool: switch to its tab, then press the tool's own ribbon button
// (so it is exactly what a click does, in Basic tools or All tools, and the mode is never changed). Nothing that deletes, removes, clears or resets is listed.
// Words people use are found through SYNONYMS: English for every tool, and the top geological terms in es / pt / fr / ar (plain data, not interface strings).
// Loaded only with the Find panel (a lazy chunk).
import { t as tr } from "./i18n.js";
import { RIBBON_COMMANDS } from "./commandList.js";
import { TASKS, taskRows, runSteps, setObjective, SETTLE_MS, ADD, ASSAYS, noAssays, noHoles } from "./startChecklistTasks.js";
import { HIDDEN_TABS } from "./features.js";
import { LEARN_PATHS, startLearn } from "./learn/paths.js"; // TASKS.csv #5215
import { requestModuleAction } from "./menuRequests.js"; // TASKS.csv #5298

export const TAB_NAME = { viewer: "StrixViewer", maps: "Maps", layout: "Layout", surface: "Geological Mapping", modelling: "3D Modelling", geochem: "Geochem", geophysics: "Geophysics", targeting: "Targeting", minedesign: "Mine Design" };
export const DENY = /delete|remove|clear|reset|discard|erase|wipe/i;

// TASKS.csv #5298 — tools with no ribbon button of their own: [name, tab, the module action that starts it (lib/menuRequests.js)]
export const ACTION_COMMANDS = [["Measure a plane", "viewer", "measure-plane"]];
export function allCommands() {
  const tasks = TASKS.map((t) => ({ id: `task:${t.id}`, name: t.label, kind: "task", tab: null, taskId: t.id, adv: false }));
  const tools = RIBBON_COMMANDS.filter(([n, tab]) => !HIDDEN_TABS.includes(tab) && !DENY.test(n)).map(([name, tab, f]) => ({ id: `${tab}:${name}`, name, kind: "tool", tab, adv: f === "a" }));
  const guides = LEARN_PATHS.map((p) => ({ id: `learn:${p.id}`, name: p.title, kind: "guide", tab: null, learnId: p.id, adv: false })); // TASKS.csv #5215 — the guided examples
  const actions = ACTION_COMMANDS.filter(([, tab]) => !HIDDEN_TABS.includes(tab)).map(([name, tab, action]) => ({ id: `${tab}:${name}`, name, kind: "action", tab, action, adv: false })); // #5298
  return [...tasks, ...guides, ...tools, ...actions];
}

// ---- what a tool needs (only what it is known to enforce: nothing else is ever blocked)
const NEEDS_HOLES = new Set(["Draw section", "3D slice", "By coordinates", "Fence series", "Section image", "Level plan", "Contact picks", "Implicit surface", "Explicit surface", "Litho groups", "Modelling codes", "Correlation", "Strat. stack", "Fence diagram", "Surface query", "Downhole plot"]);
const NEEDS_ASSAYS = new Set(["Grade stats", "Thresholds", "Best intercepts", "Compositing", "QAQC", "Anomaly score", "Estimation", "Variogram", "Grade shell", "Assays CSV"]);
// -> null (fine) | { reason, fix } : the same words and recoveries as the Tasks list
export function statusOf(cmd, store = {}) {
  if (cmd.kind === "task") { const r = taskRows(store).find((x) => x.id === cmd.taskId); return r && !r.ok ? { reason: r.status, fix: r.act } : null; }
  const holes = Number(store.collars?.length) || 0, els = Number(store.assayElements?.length) || 0;
  if (NEEDS_ASSAYS.has(cmd.name) && !els) return { reason: noAssays(), fix: ASSAYS };
  if (NEEDS_HOLES.has(cmd.name) && !holes) return { reason: noHoles(), fix: ADD };
  return null;
}

// ---- words: the same tool under the names people use. A group's terms ("|" apart) are one idea; index 0 English, then es, pt, fr, ar.
const LANGS = ["en", "es", "pt", "fr", "ar"];
const SYNONYMS = [
  ["assay|assays|lab results|laboratory|geochemistry|analyses", "ensayo|ensayos|resultados de laboratorio|laboratorio|geoquimica|analisis", "ensaio|ensaios|resultados de laboratorio|laboratorio|geoquimica|analises", "dosage|dosages|analyse|analyses|resultats de laboratoire|laboratoire|geochimie", "تحليل|تحاليل|نتائج المختبر|مختبر|جيوكيمياء"],
  ["collar|collars|hole start|drillhole|borehole|drilling", "collar|sondaje|sondajes|barreno|perforacion|perforaciones", "colar|furo|furos|sondagem|perfuracao", "collet|forage|forages|sondage|sondages|puits", "فوهة|حفرة|حفر|ثقب|ثقوب"],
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
  ["anomaly|threshold|background|outlier|cutoff|cut-off", "anomalia|umbral|fondo|valor atipico|ley de corte", "anomalia|limiar|background|valor atipico|teor de corte", "anomalie|seuil|fond|valeur aberrante|teneur de coupure", "شذوذ|عتبة|خلفية|حد القطع"],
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
  ["identify|inspect|click info|query|pick", "identificar|inspeccionar|consultar", "identificar|inspecionar|consultar", "identifier|inspecter|interroger", "تعريف|فحص|استعلام"],
];
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const words = (s) => fold(s).match(/[\p{L}\p{N}]+/gu) || [];
const groupTerms = (g, lang) => [...new Set([...g[0].split("|"), ...(g[LANGS.indexOf(lang)] || "").split("|")])].map(fold).filter(Boolean);
// extra words for a few tools, so a plain phrase reaches them
const KEYWORDS = { "Measure a plane": "dip strike orientation point cloud outcrop face scan", "Grade stats": "assay statistics distribution histogram", "Best intercepts": "composites intervals grade width", "Plan survey": "soil sampling survey design", "Add data": "import load files drop", "Draw section": "cross-section fence line", "Model": "build guide", "Snapshot": "picture screenshot image figure", "Export": "save share file", "Data QC": "check validate errors", "Data table": "spreadsheet rows", "Identify": "inspect click info", "Measure": "distance angle ruler", "Estimation": "block model resource grade", "Terrain": "dem topography elevation", "Satellite": "imagery photo", "Project CRS": "coordinate system projection epsg utm", "Planned holes": "drill plan targets" };

// the terms (each a list of words) of every idea group that has a term starting with what was typed
function expand(token, lang) {
  if (token.length < 3) return [];
  const out = [];
  for (const g of SYNONYMS) {
    const terms = groupTerms(g, lang);
    if (terms.some((t) => t.split(" ").some((w) => w.startsWith(token)) || t.startsWith(token))) for (const t of terms) out.push(words(t));
  }
  return out;
}
// a term's word is in a tool's words: the same word, or one the start of the other (plural, ending) when both have 4+ letters
const hit = (w, x) => x === w || (Math.min(w.length, x.length) >= 4 && (x.startsWith(w) || w.startsWith(x)));
const near = (a, b) => { // one slip: a word of 4+ letters within one edit
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
};

// query -> the matching commands, best first. ctx: { lang, current (the active tab), tr (the name translator) }
export function rank(query, list, ctx = {}) {
  const lang = ctx.lang || "en", T = ctx.tr || tr, cur = ctx.current || null;
  const q = fold(query).trim();
  if (!q) return list.filter((c) => c.kind === "task");
  const qt = words(q), ex = qt.map((t) => expand(t, lang));
  const scored = [];
  for (const c of list) {
    const en = fold(c.name), nm = fold(T(c.name)), nw = [...new Set([...words(en), ...words(nm)])];
    const kw = words(KEYWORDS[c.name] || ""), tabw = c.tab ? [...words(c.tab), ...words(TAB_NAME[c.tab] || ""), ...words(T(TAB_NAME[c.tab] || ""))] : [];
    const pre = (t, ws) => ws.some((w) => w.startsWith(t));
    let s = 0;
    if (en === q || nm === q) s = 1000;
    else if (en.startsWith(q) || nm.startsWith(q)) s = 900;
    else if (qt.every((t) => pre(t, nw))) s = 800;
    else if (qt.every((t, i) => pre(t, nw) || pre(t, kw) || ex[i].some((term) => term.length && term.every((w) => nw.some((x) => hit(w, x)) || kw.some((x) => hit(w, x)))))) s = 600;
    else if (qt.every((t) => pre(t, tabw))) s = 400;
    else if (qt.every((t) => pre(t, nw) || nw.some((w) => near(t, w)))) s = 200;
    if (!s) continue;
    scored.push([s + (cur && c.tab === cur ? 30 : 0) + (c.adv ? 0 : 10) + (c.kind === "task" ? 5 : 0), c]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map((x) => x[1]).slice(0, 12);
}

// ---- running: open the tool. -> Promise<{ ok, reason? }>
const gesture = (action) => { try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: action })); } catch { /* no window */ } };
function ribbonButton(name) {
  const label = tr(name);
  return [...document.querySelectorAll(".ge-ribbon .ge-ribbon-btn")].find((b) => (b.getAttribute("aria-label") || b.textContent.trim()) === label || b.textContent.trim() === label);
}
export function runCommand(cmd, store) {
  const need = statusOf(cmd, store);
  if (need) { runSteps(need.fix); return Promise.resolve({ ok: false, reason: need.reason }); }
  if (cmd.kind === "guide") { startLearn(cmd.learnId); return Promise.resolve({ ok: true }); }
  if (cmd.kind === "task") { const r = taskRows(store).find((x) => x.id === cmd.taskId); setObjective(cmd.taskId); runSteps(r.act); return Promise.resolve({ ok: true }); }
  gesture(`module-${cmd.tab}`);
  if (cmd.kind === "action") { setTimeout(() => requestModuleAction(cmd.action), SETTLE_MS); return Promise.resolve({ ok: true }); } // #5298 — after the tab switch
  return new Promise((resolve) => { // the tab's ribbon appears after the switch (a lazy tab a moment later): wait for the tool's own button, up to 4 s
    let tries = 0;
    const look = () => {
      const b = ribbonButton(cmd.name);
      if (b) {
        if (b.getAttribute("aria-disabled") === "true") return resolve({ ok: false, reason: b.getAttribute("aria-description") || "" });
        if (b.disabled) return resolve({ ok: false, reason: "" });
        b.click(); return resolve({ ok: true });
      }
      if (++tries > 40) return resolve({ ok: false, reason: "" });
      setTimeout(look, 100);
    };
    setTimeout(look, SETTLE_MS);
  });
}
