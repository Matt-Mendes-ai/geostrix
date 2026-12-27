// TASKS.csv #5217 (usability phase 6, B2) — a scripted walkthrough in a running test Electron: for every control inside a pane that Find lists (INNER_COMMANDS), open Find, type what a person
// would, press Enter, and check the control was reached (a tab selected, a fold open, or a button or choice focused; a choice is never pressed). The obstacle it reproduces: before B2 none of these was found.
// Run (a project with holes and assays open, All tools on; start the app as scripts/drive-electron.mjs says):
//   CDP_PORT=9465 node scripts/walkthroughs/find-inner.mjs [--json out.json]
// Exit 1 when a control with its data present was not reached. A control a pane only draws with data it lacks (Drill program, Probable grade: no planned hole) is reported as "absent", not a failure.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { INNER_COMMANDS } from "../../src/lib/startChecklistFind.js";

const OPTIONAL = new Set(["Drill program", "Probable grade", "Holes that stopped in ore"]); // need a planned hole / a drilled-out zone
const drive = (js) => {
  const r = spawnSync(process.execPath, ["scripts/drive-electron.mjs", "eval", js], { encoding: "utf8", env: { ...process.env, CDP_TIMEOUT_MS: "40000" } });
  try { return JSON.parse(JSON.parse(r.stdout.trim())); } catch { return { error: (r.stdout || r.stderr || "").slice(0, 200) }; }
};
const page = (tool, label) => `(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const plain = (s) => String(s ?? "").replace(/^\\d+\\.\\s*/, "").replace(/\\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sl(150); }
  [...document.querySelectorAll("[role=dialog] button")].find((b) => /^(Cancel|Close)$/.test(b.textContent.trim()))?.click(); await sl(200);
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Find")?.click(); await sl(500);
  const input = document.querySelector("[role=combobox]"); if (!input) return JSON.stringify({ stage: "no Find box" });
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(input, ${JSON.stringify(`${tool} ${label}`)}); input.dispatchEvent(new Event("input", { bubbles: true })); await sl(400);
  const rows = [...document.querySelectorAll("[data-find-row]")].map((r) => r.getAttribute("data-find-row"));
  const listed = rows.includes(${JSON.stringify(`${tool} › ${label}`)});
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const want = plain(${JSON.stringify(label)});
  const look = () => [...document.querySelectorAll('[role="tab"], [role="radio"], [role="group"], summary, button, h1, h2, h3, h4, [role="heading"]')].find((e) => !e.closest(".ge-ribbon, .ge-toolbar") && (plain((e.getAttribute("data-find-door") || "").split("|")[0]) === want || plain(e.getAttribute("aria-label") || e.textContent) === want)); // #5779: a named group, a door
  const got = (e) => !!e && (e.getAttribute("role") === "radio" ? document.activeElement === e : e.getAttribute("aria-selected") === "true" || document.activeElement === e || e.parentElement?.open === true || (e.getAttribute("role") === "group" && e.contains(document.activeElement)));
  let el = null, reached = false;
  for (let i = 0; i < 40 && !reached; i++) { await sl(250); el = look(); reached = got(el); } // up to 10 s: a pane's lazy chunk on a cold start
  return JSON.stringify({ listed, first: rows[0] || null, found: !!el, reached, checked: el?.getAttribute("aria-checked") ?? null });
})()`;

const out = [];
for (const [tool, tab, label] of INNER_COMMANDS) {
  const r = drive(page(tool, label)), optional = OPTIONAL.has(label);
  const ok = r.listed && (r.reached || (optional && !r.found));
  out.push({ tool, tab, label, optional, ...r, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${tool} › ${label}  listed=${r.listed} found=${r.found} reached=${r.reached}${r.checked ? ` checked=${r.checked}` : ""}${r.error ? " " + r.error : ""}`);
}
const j = process.argv.indexOf("--json"); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
const bad = out.filter((x) => !x.ok);
console.log(`\n${out.length - bad.length} of ${out.length} reached${bad.length ? `; not: ${bad.map((x) => x.label).join(", ")}` : ""}`);
process.exit(bad.length ? 1 : 0);
