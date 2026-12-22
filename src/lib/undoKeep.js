// TASKS.csv #5321 / #5322 — what Undo keeps of removed model surfaces and block models, capped by memory and never part of one step: each kept item
// has { step, bytes }, oldest first in the map. While the total is over `max` the oldest step goes whole; the newest one stays, whatever its size.
// -> the items dropped, for the caller to dispose
export function capSteps(map, max) {
  let total = 0, last;
  for (const it of map.values()) { total += it.bytes || 0; last = it.step; }
  const dropped = [];
  while (total > max) {
    const { step } = map.values().next().value;
    if (step === last) break;
    for (const [id, it] of map) if (it.step === step) { map.delete(id); dropped.push(it); total -= it.bytes || 0; }
  }
  return dropped;
}
