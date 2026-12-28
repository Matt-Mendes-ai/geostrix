// TASKS.csv #5940 (usability review of v0.2.47) — a true-scale section through five holes said "5 labels left out: no room" and named none: the collars stood just under the frame, with no
// room above them, and a crowded name may not go down into the data (#3139). Such a name now takes the nearest clear room beside the holes, with its leader line; what is still missing is listed by name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeLabels, namesElsewhere, namesOut, leaderEnd } from "../src/lib/sectionLabels.js";

const over = (a, b) => a.x - a.w / 2 < b.x + b.w / 2 && b.x - b.w / 2 < a.x + a.w / 2 && a.y - a.h < b.y && b.y - b.h < a.y;
const TITLE = { x: 500, y: 47, w: 1000, h: 47 }; // the title band above the frame
const opts = { fontSize: 9, bounds: [50, 950], yBounds: [2, 400], avoid: [TITLE] };
// n parallel holes dipping to the right, collars `gap` px apart, 14 px under the frame
const cut = (n, gap, x0 = 350) => {
  const items = [], lines = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap, pts = [[x, 64], [x + 100, 240]];
    items.push({ key: `DH-${i + 1}|collar`, name: `DEMO0${i + 1}`, text: `DEMO0${i + 1}`, ax: x, ay: 64, dir: -1, noFlip: true, line: `DH-${i + 1}` });
    lines.push({ id: `DH-${i + 1}`, pts, band: pts, half: 5 });
  }
  const near = placeLabels(items, { ...opts, dropCrowded: true });
  return { items, lines, near, far: namesElsewhere(items, near, { ...opts, lines }) };
};
const clear = ({ near, far, lines }) => {
  const all = [...near, ...far];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) assert.ok(!over(all[i], all[j]), `${all[i].key} over ${all[j].key}`);
    assert.ok(!over(all[i], TITLE), all[i].key);
    assert.ok(all[i].x - all[i].w / 2 >= 50 && all[i].x + all[i].w / 2 <= 950 && all[i].y <= 400);
    if (far.includes(all[i])) for (const l of lines) for (let t = 0; t <= 1; t += 0.01) { // never over a hole
      const x = l.pts[0][0] + t * (l.pts[1][0] - l.pts[0][0]), y = l.pts[0][1] + t * (l.pts[1][1] - l.pts[0][1]), b = all[i];
      assert.ok(x < b.x - b.w / 2 || x > b.x + b.w / 2 || y < b.y - b.h || y > b.y, `${b.key} over ${l.id}`);
    }
  }
};

test("#5940 five close holes just under the frame: none was named, now all five are, clear of each other and of the holes", () => {
  const c = cut(5, 20);
  assert.equal(c.near.length, 0, "the fault: no name had room above its collar");
  assert.equal(c.far.length, 5);
  clear(c);
  assert.ok(c.far.every((b) => b.leader), "each with its leader line");
  assert.deepEqual(namesOut(c.items, c.far), []);
});

test("#5940 no leader line runs over another name", () => {
  const { far } = cut(6, 20);
  for (const b of far) for (const o of far) if (o !== b) {
    const [lx, ly] = leaderEnd(b);
    for (let t = 0; t <= 1; t += 0.02) { const x = b.ax + t * (lx - b.ax), y = b.ay + t * (ly - b.ay); assert.ok(!(x > o.x - o.w / 2 && x < o.x + o.w / 2 && y > o.y - o.h && y < o.y), `${b.key} over ${o.key}`); }
  }
});

test("#5940 forty holes 10 px apart: the names stay off the holes (#3139), and the ones without room are listed", () => {
  const c = cut(40, 10, 200);
  clear(c);
  const out = namesOut(c.items, [...c.near, ...c.far]);
  assert.ok(out.length > 0);
  assert.equal(out.length + c.near.length + c.far.length, 40);
  assert.ok(out.every((n) => /^DEMO0\d+$/.test(n)));
});

test("#5940 one hole: its name is above its collar as before, or beside it under the frame", () => {
  const one = cut(1, 0);
  assert.equal(one.near.length + one.far.length, 1);
  clear(one);
});

test("#5940 a hole labelled at both ends is missing only when neither name is drawn", () => {
  const items = [{ key: "A|collar", name: "A" }, { key: "A|end", name: "A" }, { key: "B|collar", name: "B" }];
  assert.deepEqual(namesOut(items, [{ key: "A|end" }]), ["B"]);
});

test("#5940 many holes with nowhere to go are quick", () => {
  const t = performance.now();
  cut(400, 2, 60);
  assert.ok(performance.now() - t < 1500);
});

test("#5940 wiring: the section places the names before the depths, lists the missing ones, and says so on the figure", () => {
  const s = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.ok(s.indexOf("namesElsewhere(items, near") > 0 && s.indexOf("namesElsewhere(items, near") < s.indexOf("resolveLabels(shown,"));
  assert.match(s, /leftOutText\(labelsLeftOut\.n, labelsLeftOut\.names/);
  assert.match(s, /if \(printing && namesMissing\.length\) subtitleLines\.push\(/);
});
