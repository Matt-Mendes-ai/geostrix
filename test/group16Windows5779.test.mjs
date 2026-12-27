// TASKS.csv #5779 (group 16) — the StrixViewer and 3D Modelling windows as drawn and approved on 2026-12-27
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 SQL workspace: Run query is the gold button right under the box; the footer has Export CSV and Close, and no second gold one", () => {
  const s = read("SQLWorkspaceModal"), box = s.indexOf("<textarea"), run = s.indexOf('onClick={run} disabled={!ready || running} className="gs-btn gs-btn--primary"');
  assert.ok(box > 0 && run > box && run < s.indexOf("{queryError &&") && run < s.indexOf("data-sql-result"), "box, Run query, what it says, the rows");
  assert.equal(s.split("gs-btn--primary").length - 1, 1);
  assert.match(s, /primary: null, .*footer: result\?\.rows\.length > 0 && <button type="button" onClick=\{exportCSV\} className="gs-btn">/);
  assert.ok(read("StepDialog").includes("{step.primary !== null && <button {...p.attrs}"), "the shared window draws no gold button then");
});

test("#5779 Connect to database: one gold button connects and opens the tables; a database already open is shown at once; its own name and user are on the line", () => {
  const s = read("DatabaseConnectModal");
  assert.match(s, /Object\.entries\(liveDbConnections\)\.sort\(\(a, b\) => b\[1\]\.connectedAt - a\[1\]\.connectedAt\)\[0\]/, "the one opened last");
  assert.ok(s.includes("const [login, setLogin] = useState(!conn);") && s.includes("useEffect(() => { if (conn) listTables(conn.id); }, []);"));
  assert.match(s, /if \(!res\.ok\) setError\(res\.error\);\n    else \{/);
  assert.ok(s.includes("setTablesError(t.ok ? null : t.error)"), "a list that cannot be read says why");
  assert.match(s, /if \(res\.id !== conn\?\.id\) \{ setTables\(null\); setTablesError\(null\); setResult\(null\);/, "nothing of the last database stays");
  assert.ok(s.includes('stat(tr("Database"), conn.info?.db || config.database)') && s.includes("conn.reused ?"), "what the server says, not what is typed");
  assert.match(s, /primary: result \? \{ label: tr\("Import these \{v\} rows…"/);
});

test("#5779 Connect to database: the password goes nowhere new: it is typed in one password box and never kept with the profile", () => {
  const s = read("DatabaseConnectModal");
  assert.equal(s.split('type="password"').length - 1, 1);
  assert.ok(s.includes("const { password, ...safe } = config;") && s.includes('...liveDbConnections[conn.name].config, name: conn.name })), password: "" }'), "a window opened on a live connection starts with none");
  assert.doesNotMatch(s, /console\.|stat\([^)]*password/i);
});

test("#5779 Surface query: one screen; another surface, step or block model takes the old table away; a point asks for no sweep", () => {
  const s = read("SurfaceQueryModal");
  assert.ok(s.includes("const choices = JSON.stringify([surface?.id, step, bm?.id]), showing = swept === choices;"));
  assert.match(s, /const primary = !holesTab \? null : table \? \{ label: tr\("Export CSV"\)/);
  assert.match(s, /mesh\.closed \? stat\(tr\("Closed"\), tr\("yes"\)[^\n]* : stat\(tr\("Open edges"\), fmtNum\(mesh\.boundaryEdges\), true/, "open edges in amber");
  assert.ok(s.includes('tr("Open: distances and pierce depths only.") : tr("Inside/outside is not defined for an open surface.")'), "and what that means, in view");
  assert.ok(s.indexOf("have no {el} sample: there the shell is the estimate's reach") < s.indexOf("data-query-holes"), "the metres with no sample, over the table");
  assert.ok(!s.includes("(intersects)") && s.includes('r.minDistance === 0 ? "0"'));
});

test("#5779 Connect to database: the first rows scroll in their own box, with decimals sent as text to the right", () => {
  const s = read("DatabaseConnectModal");
  assert.match(s, /key: "data"[^\n]*overflow: "hidden", flexWrap: "nowrap"/, "in a wrapping body the table ran out under the buttons, with no way to its last rows");
  const re = new RegExp(/typeof r\[h\] === "string" && \/(.+?)\/\.test/.exec(s)[1]);
  for (const v of ["5.03", "-12", "0"]) assert.ok(re.test(v), v);
  for (const v of ["C680156", "2024-01-05", "", "1e"]) assert.ok(!re.test(v), v);
});

test("#5779 Georeference a section: the figure, then points and placement on one screen, and another page of the same PDF", () => {
  const s = read("SectionGeorefModal");
  assert.ok(s.includes('stat(tr("Height"), `${Math.abs(summary.zTop - summary.zBottom).toFixed(0)} m`)'), "Height is the height, not the two elevations");
  assert.ok(s.includes('tr("Elevation {a} to {b} m", {') && s.includes('stat(tr("Fit error"), `${rmse.toFixed(1)} m`, outlier >= 0)'));
  assert.ok(s.includes("(pdf?.numPages > 1 ? setPaging(true) : fileInput.current.click())"), "a PDF's other pages stay in reach");
  assert.equal(s.split("setPaging(false)").length - 1, 3, "a page taken, an image taken, Back");
  assert.match(s, /\{s\.id === nearest\?\.id \? `\$\{s\.name\} · \$\{tr\("Recommended"\)\}` : s\.name\}/, "the line nearest the holes is marked, never chosen");
  assert.match(s, /<Segmented again label=\{tr\("Values"\)\}/, "a detected choice can be taken for good");
});

test("#5779 Solid tools: one screen; a result with open edges shows no volume, as its record has none (#5889), and its open edges in amber", () => {
  const s = read("SolidToolsModal");
  assert.match(s, /stat\(tr\("Volume"\), done\.withheld \|\| !done\.closed [^\n]*\? tr\("Withheld"\) : m3\(done\.volumeM3\)\)/);
  assert.match(s, /done\.closed \? stat\(tr\("Closed"\), tr\("yes"\)\) : stat\(tr\("Open edges"\), fmtNum\(done\.boundaryEdges\), true\)/);
  assert.ok(s.includes("setMsg(null); setError(null); setDone(null); }; // another choice"), "another choice takes the last result's words away");
  assert.match(s, /const primary = stops \? \{ label: tr\("Cancel"\), onClick: \(\) => job\.current\?\.cancel\(\) \}/);
  assert.match(read("toolParts"), /disabled=\{disabled \|\| !!off\}/, "a tool the data does not allow cannot be chosen");
});

test("#5779 SQL workspace: what limits the answer stays in view: the first 500 rows, the oxide columns left out, the snapshot", () => {
  const s = read("SQLWorkspaceModal"), body = s.slice(s.indexOf("const render = "));
  for (const k of ["Showing the first 500 of {rows} rows — export to CSV for the full result.", "{list} are computed oxide columns, left out of SELECT *: name them to include them.", "The data as it was when this window opened."]) assert.ok(body.includes(k), k);
});
