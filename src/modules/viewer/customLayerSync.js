// TASKS.csv #5718 — the 3D View keeps NO list of custom layers of its own: its list is the project's list with a three.js group on each layer,
// made one way only (project -> view). It used to keep a second copy that one effect wrote into the project and another refilled from it. From
// v0.2.40 (new setters for each project opened, #5487) both ran in one render with each other's old value, and the two lists changed places on
// every render from then on: a Save or autosave that met the empty one wrote no custom layers. What the person does in the view writes the
// project's list (viewLayerWrite); nothing else in the view does.
import { layerWith } from "../../lib/tableFields.js";

export const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// the view's list for the project's list. groups: the scene's group map (layerGroupsRef.current); root: the scene's root; held: kept by the caller
// ({ ids: the layers whose group is looked after here, views: WeakMap project layer -> view layer, so an unchanged layer stays the same object and
// is not built again); fresh: the project changed (#2361), every group is made again.
// -> { list, made: the ids a group was made for here (an open, a tab switch, an Undo), not those an import had already built }
export function syncViewLayers(store, { groups, root, held, makeGroup, fresh = false }) {
  const ids = new Set((store || []).map((l) => l.id));
  for (const id of [...held.ids]) {
    if (!fresh && ids.has(id)) continue;
    const g = groups[id];
    if (g) { g.parent?.remove(g); delete groups[id]; } // shared prototype geometries: detached, not disposed, as a removal
    held.ids.delete(id);
  }
  const made = [];
  const list = (store || []).map((l) => {
    let g = groups[l.id];
    if (!g) { g = makeGroup(l.id); groups[l.id] = g; root.add(g); made.push(l.id); }
    held.ids.add(l.id);
    let v = held.views.get(l);
    if (!v || v.group !== g) held.views.set(l, (v = layerWith(l, { group: g })));
    return v;
  });
  return { list, made };
}

const withoutGroup = (l) => { if (!("group" in l)) return l; const o = layerWith(l); delete o.group; return o; }; // never into the project file

// an edit made in the view, as an update of the project's list. update: what setState takes, over the project's list
export function viewLayerWrite(update) {
  return (prev) => {
    const next = (typeof update === "function" ? update(prev || []) : update).map(withoutGroup);
    return prev && sameList(next, prev) ? prev : next;
  };
}
