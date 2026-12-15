// TASKS.csv #5114 — the Stope outlines pane's typed dip: both the dip and its direction or neither. A dip of 90° (a vertical body) is allowed: the
// stope framework treats it as vertical columns, and the diluted-intercepts table reads the true width across a vertical vein from the direction.
// Only a dip of 0° (a flat body: no stope leans along it) or one over 90° is out of range. dip / dipDir: numbers or null (nothing typed).
export function stopeDipState(dip, dipDir) {
  const typed = dip != null || dipDir != null;
  const bad = typed && !(dip > 0 && dip <= 90 && dipDir != null && dipDir >= 0 && dipDir <= 360);
  return { typed, bad };
}
