// TASKS.csv #5540 — the file name the Save dialog proposes: a second 'Untitled project' was proposed the name of the first, open in another tab, and saving to it is refused
// ('… is open in another tab: not saved.'). A name an open project's file has takes a (2), (3) ... suffix. base: without extension; openPaths: the other tabs' files
export function freeProjectName(base, openPaths = []) {
  const taken = new Set(openPaths.filter(Boolean).map((p) => String(p).split(/[\\/]/).pop().toLowerCase())), name = (n) => `${base}${n > 1 ? ` (${n})` : ""}.geostrix.json`;
  let n = 1;
  while (taken.has(name(n).toLowerCase())) n++;
  return name(n);
}
