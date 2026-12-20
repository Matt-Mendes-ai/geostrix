// TASKS.csv #5281 — the Strat. stack solves at most six faults in one run: GemPy's limit (#3985), kept for the layer-cake too so a stack
// runs either way. A fault built as sheeted planes counts one per sheet. Pure.

export const MAX_STACK_FAULTS = 6;

// how many more faults the stack can take
export const stackFaultRoom = (stackFaults) => Math.max(0, MAX_STACK_FAULTS - (stackFaults?.length || 0));
