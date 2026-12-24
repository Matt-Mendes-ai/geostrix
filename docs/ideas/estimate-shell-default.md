# When does a grade shell limit an estimate by default? (TASKS.csv #5597)

Written 2026-12-23 (side 2). Sections 1 and 2 were written BEFORE any estimate below was run.

A project's closed grade shell can limit Grade estimation: only samples inside it inform blocks, and only blocks inside it are kept. Three rules for doing so without being asked:

- **(a)** any closed shell (v0.2.39)
- **(b)** only a shell with no artificial wall at all (master since #5521)
- **(c)** a shell with at most 20 % artificial wall, the line above which its own volume is not shown (#4257)

In all three, a shell holding under half of its own composites never limits by default.

## 1. The test

The 22 cases of #5543 and the 16 of #5542: made-up bodies (thin, folded, dipping, level, thick, a pod, a pipe, a fading lens), each with two hole patterns. Each shell is the guided
Grade model's own, unchanged. Each estimate uses the dialog's own search, cells and samples, once limited to the shell and once not. At the shell's cut-off, against the true average
of the estimate's own blocks, within half a hole spacing of the drilling: the errors in volume, mean grade and metal, and the share of the reported volume that is really ore.

## 2. How the rule is chosen

The rules differ only for shells with some wall. Those that pass the half-of-composites test make two groups: wall above 0 and up to 20 %, and wall above 20 %. In a group, limiting
**helps** if

- its middle value is better on volume and on at least two of the other three measures, and
- it is better on more measures than it is worse in at least two thirds of the cases.

Limiting **harms** if the same holds the other way round.

- (b) is chosen over (c) only if limiting harms in the first group.
- (a) is chosen over (c) only if limiting helps in the second group, with at least four cases in it.
- Otherwise the rule is (c), the line users already meet for volumes.

## 3. Results

To be added.
