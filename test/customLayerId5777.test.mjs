// TASKS.csv #5777 — two custom layers must never share an id: everything that replaces, styles or removes a layer finds it by the id, so
// the second of a pair writes over the first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const { newCustomLayerId, emLayerId } = await import("../src/lib/customLayerId.js");

test("layers made in the same millisecond get different ids", () => {
  const now = Date.now;
  Date.now = () => 1_800_000_000_000;
  try {
    const ids = Array.from({ length: 2000 }, () => newCustomLayerId());
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((id) => id.startsWith("custom_1800000000000_")), ids[0]);
    assert.ok(newCustomLayerId("minlog_").startsWith("minlog_"));
  } finally { Date.now = now; }
});

test("a borehole EM file keeps its own layer, and another file never takes it", () => {
  const add = (list, file, comp, rows) => {
    const id = emLayerId(list, file, comp);
    const layer = { id, rows, em: { file, component: comp } };
    return list.some((l) => l.id === id) ? list.map((l) => (l.id === id ? layer : l)) : [...list, layer];
  };
  // two names whose ids were the same: alike for their first 40 letters, and different only in punctuation
  for (const [a, b] of [
    ["2024_North_Zone_Borehole_EM_Survey_Loop1_DH-001.tem", "2024_North_Zone_Borehole_EM_Survey_Loop1_DH-002.tem"],
    ["DH-7 loop.tem", "dh_7_loop.tem"],
  ]) {
    let list = add([], a, "Z", ["a"]);
    list = add(list, b, "Z", ["b"]);
    assert.equal(list.length, 2, `${a} | ${b}`);
    assert.notEqual(list[0].id, list[1].id);
    const ids = list.map((l) => l.id);
    list = add(add(list, a, "Z", ["a2"]), b, "Z", ["b2"]); // the same files again replace their own
    assert.deepEqual(list.map((l) => [l.id, l.rows[0]]), [[ids[0], "a2"], [ids[1], "b2"]]);
  }
  // a project saved before: the layer of that file keeps its old id
  assert.equal(emLayerId([{ id: "custom_em_old_name_tem_Z", em: { file: "old name.tem", component: "Z" } }], "old name.tem", "Z"), "custom_em_old_name_tem_Z");
  assert.equal(emLayerId([], "old name.tem", "Z"), "custom_em_old_name_tem_Z");
});

test("no custom layer id is made from the time alone", () => {
  const found = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.jsx?$/.test(name) && name !== "customLayerId.js") {
        readFileSync(path, "utf8").split("\n").forEach((line, i) => {
          if (/`(custom|minlog)_[^`]*\$\{Date\.now\(\)/.test(line)) found.push(`${name}:${i + 1}`);
        });
      }
    }
  };
  walk(SRC);
  assert.deepEqual(found, []);
});
