// TASKS.csv #3939 — scripts/word-count.mjs reads tx() (lib/i18nRich.js) as well as tr(), and counts a string in the body of a closed fold (a MoreFold or a
// details, not its summary or an attribute) as behind More, as Help's `more` is. SYNTHETIC source in a temp file.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { trStringsOf } from "../scripts/word-count.mjs";

test("#3939 tx() is counted, and a fold's body is behind More while its summary and attributes are seen first", () => {
  const f = path.join(mkTemp(path.join(os.tmpdir(), "wc3939-")), "Card.jsx");
  fs.writeFileSync(f, [
    'import { t as tr } from "../lib/i18n.js";',
    'import { tx } from "../lib/i18nRich.js";',
    'export function Card({ list }) {',
    '  return (<div>',
    '    <p>{tx("Seen rich {b} words", { b: <b>{tr("bold")}</b> })}</p>',
    '    <MoreFold summary={tr("Fold heading")}>{tr("Folded words")}{list.map((x) => <span key={x} title={tr("Folded tooltip")}>{tx("Folded rich {x}", { x })}</span>)}</MoreFold>',
    '    <details><summary>{tr("Details heading")}</summary><div>{tr("Details body")}</div></details>',
    '  </div>);',
    '}',
  ].join("\n"));
  const got = Object.fromEntries(trStringsOf(f).map((s) => [s.text, s.more]));
  assert.deepEqual(got, { "Seen rich {b} words": false, bold: false, "Fold heading": false, "Folded words": true, "Folded tooltip": true, "Folded rich {x}": true, "Details heading": false, "Details body": true });
});

test("#5779 text that reaches a closed fold by a variable, a caution's reasons and what a run did are behind More; a question asked by a button in a fold is not", () => {
  const f = path.join(mkTemp(path.join(os.tmpdir(), "wc5779-")), "Tool.jsx");
  fs.writeFileSync(f, [
    'import { t as tr } from "../lib/i18n.js";',
    'export default function Tool({ r, ask }) {',
    '  const adv = <div>{tr("Advanced words")}</div>, both = tr("Read in two places"), why = r.a ? tr("Reason A") : tr("Reason B"), line = <i>{why}</i>;',
    '  const list = [], did = [], say = (t) => { if (t) did.push(t); }, add = (short, full) => { if (short) list.push({ short, full }); else did.push(full); };',
    '  list.push({ short: tr("Short line"), full: tr("Its reasons") }); did.push(tr("Did one")); say(tr("Did two")); add(tr("Added line"), tr("Added reasons"));',
    '  const other = { full: tr("Full of something else") }, remove = () => ask(tr("Remove it?"));',
    '  let later = tr("Written twice"); if (r.b) later = null;',
    '  return (<div>{both}{other.full}',
    '    {adv && <AdvancedFold summary={tr("Fold heading")}>{adv}{both}{line}{later}<button onClick={remove}>{tr("Remove")}</button></AdvancedFold>}',
    '    <Cautions list={list} did={did} />',
    '  </div>);',
    '}',
  ].join("\n"));
  const got = trStringsOf(f), more = (b) => got.filter((s) => s.more === b).map((s) => s.text).sort();
  assert.deepEqual(more(true), ["Added reasons", "Advanced words", "Did one", "Did two", "Its reasons", "Reason A", "Reason B", "Remove"]);
  assert.deepEqual(more(false), ["Added line", "Fold heading", "Full of something else", "Read in two places", "Remove it?", "Short line", "Written twice"]);
});
