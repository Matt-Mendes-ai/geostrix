// What the Evidence overlay pane writes into the project (evidenceOverlay): only what the person changed, never on opening the pane.
// Saved layers whose source cannot be read (`kept`) stay in the saved setup, after the cards shown.

export function recipeToSave(recipe, kept = []) {
  const shown = new Set(recipe.layers.map((l) => l.key));
  const layers = [...recipe.layers, ...kept.filter((l) => !shown.has(l.key))];
  return layers.length ? { ...recipe, layers } : null;
}

// -> write(recipe, kept, saved): the value to write, or undefined for none. The first recipe it is given is the one the pane opened with.
export function createRecipeWriter() {
  let opened = null, changed = false;
  return (recipe, kept, saved) => {
    const now = JSON.stringify(recipe);
    if (opened === null) opened = now;
    if (!changed && now === opened) return undefined;
    changed = true;
    const next = recipeToSave(recipe, kept);
    return JSON.stringify(next) === JSON.stringify(saved ?? null) ? undefined : next;
  };
}
