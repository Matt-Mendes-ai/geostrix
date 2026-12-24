// TASKS.csv #5536 — each grade shell its own colour (six in one section key were all orange): the first of these no surface in the view has; colour-blind safe (Okabe-Ito)
export const SHELL_COLOURS = [0xe2a63c, 0x56b4e9, 0x009e73, 0xcc79a7, 0x0072b2, 0xd55e00];
export function nextShellColour(used) {
  const taken = new Set(used);
  return SHELL_COLOURS.find((c) => !taken.has(c)) ?? SHELL_COLOURS[used.length % SHELL_COLOURS.length];
}
