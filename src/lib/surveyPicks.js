// TASKS.csv #5665 — several survey files read at once: a failure keeps its own file's name. Pure.
// fn over each file, every failure with its own file -> { values, failed: [{ file, error }] }
export async function readEach(files, fn) {
  const failed = [], values = await Promise.all(Array.from(files, async (file) => { try { return await fn(file); } catch (error) { failed.push({ file, error }); return undefined; } }));
  return { values, failed: failed.sort((a, b) => files.indexOf(a.file) - files.indexOf(b.file)) };
}
