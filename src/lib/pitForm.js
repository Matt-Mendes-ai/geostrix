// TASKS.csv #4877 — the Pit shell's typed fields, read without a silent default. Pure.

// an extra metal's recovery: blank is 100 %, a typed number is itself (a typed 0 was priced at 100)
export const alsoRecovery = (v) => (v == null || v === "" ? 100 : Number(v));
export const recoveryOutOfRange = (v) => !(alsoRecovery(v) > 0 && alsoRecovery(v) <= 100);
