// TASKS.csv #6103 — which side of a run's one surface its unit lies on, for the run itself and for "Build with spread" (modules/viewer/modellingRuns.js). The engine labels a
// block [null, unit]: the unit's name on everything UNDER its surface, to the box floor (python-sidecar/app/main.py). That is right for a unit's top; the spread read it as it
// came for the others too, and gave a 12 m cover the volume of all the rock below it.
//   base: overburden is modelled by its BASE, so it is what lies above (#1684), capped by the ground and by nothing else
//   body: a dyke, vein or breccia has its top only: what lies under that is not the body (#5588)
export function surfaceRole(specs) {
  const type = specs.length === 1 ? specs[0].type : null, base = type === "overburden_base", body = type === "dyke" || type === "breccia_body";
  return {
    base, body,
    block: (b) => (b && base ? { ...b, labels: [specs[0].meshName, ...b.labels.slice(1).map(() => null)] } : b), // the block with the unit's name on its own side
    bounded: (ground) => !body && !(base && !ground), // can the unit's cells be told from the block: a share or a volume of it. ground: the block is cut at the ground
  };
}
