// TASKS.csv #5718 — the 3D View's side of the custom layers without three.js: a scene root and groups as plain objects
import { syncViewLayers } from "../../src/modules/viewer/customLayerSync.js";

export function customView() {
  const root = { children: [], add(g) { g.parent?.remove(g); g.parent = this; this.children.push(g); }, remove(g) { this.children = this.children.filter((x) => x !== g); g.parent = null; } };
  const v = { root, groups: {}, held: { ids: new Set(), views: new WeakMap() } };
  v.sync = (store, fresh = false) => syncViewLayers(store, { groups: v.groups, root, held: v.held, makeGroup: (id) => ({ name: id, parent: null }), fresh });
  return v;
}
