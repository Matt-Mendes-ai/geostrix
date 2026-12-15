// TASKS.csv #4998 (audit 32, GS-345) — with two eligible scenes and three tries, a read error on the first scene ended the latest-picture fetch
// after one call, though the second was readable. A scene that fails is now noted and the next one read; a cancel still stops at once; when no
// scene can be read the error lists what was tried. Made-up scenes.
import test from "node:test";
import assert from "node:assert/strict";
import { pickClearScene } from "../src/lib/imageryFetch.js";

const scenes = [{ date: "2026-08-20" }, { date: "2026-08-10" }, { date: "2026-07-30" }];
const ok = (cloud) => ({ masked: { cover: { cloud, shadow: 0, valid: 1 } } });

test("a first scene that cannot be read falls back to the next", async () => {
  const read = [];
  const got = await pickClearScene(scenes, async (s) => { read.push(s.date); if (s.date === "2026-08-20") throw new Error("HTTP 503"); return ok(0.02); }, { tries: 3 });
  assert.deepEqual(read, ["2026-08-20", "2026-08-10"]);
  assert.equal(got.scene.date, "2026-08-10");
  assert.equal(got.tried[0].error, "HTTP 503");
  assert.equal(got.tried[1].bad, 0.02);
});

test("every scene unreadable: one error that lists them", async () => {
  await assert.rejects(pickClearScene(scenes, async (s) => { throw new Error(`bad ${s.date}`); }, { tries: 2 }), (e) => /2026-08-20/.test(e.message) && /2026-08-10/.test(e.message) && !/2026-07-30/.test(e.message));
});

test("a cancel stops at once, not tried as a failure", async () => {
  const read = [];
  const abort = Object.assign(new Error("cancelled"), { name: "AbortError" });
  await assert.rejects(pickClearScene(scenes, async (s) => { read.push(s.date); throw abort; }, { tries: 3 }), (e) => e === abort);
  assert.deepEqual(read, ["2026-08-20"]);
  const ac = new AbortController(), seen = [];
  await assert.rejects(pickClearScene(scenes, async (s) => { seen.push(s.date); ac.abort(); throw new Error("socket closed"); }, { tries: 3, signal: ac.signal }));
  assert.deepEqual(seen, ["2026-08-20"]);
});
