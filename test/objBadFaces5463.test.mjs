// TASKS.csv #5463 — an OBJ face that could not be used is said in the import note, never dropped without a word.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSolidFile } from "../src/lib/solidImport.js";

const V = "v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\n";

test("faces with a bad vertex number and faces with no area are counted in the note", () => {
  const m = parseSolidFile("a.obj", V + "f 1 2 3\nf 1 3 4\nf 1 2 99\nf 1 0 3\nf 1 2 3 99\nf 1 1 2\n");
  assert.equal(m.triangleCount, 3, "what is kept is unchanged");
  assert.match(m.note, /3 face\(s\) with a bad vertex number/);
  assert.match(m.note, /1 face\(s\) with no area left out/);
});

test("a sound file says nothing about left-out faces", () => {
  assert.doesNotMatch(parseSolidFile("a.obj", V + "f 1 2 3\nf 1 3 4\n").note, /left out|bad vertex/);
});
