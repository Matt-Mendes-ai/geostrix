# Proposal: two crossing veins logged under one code (TASKS.csv #5587)

Not tested yet. A warning only: no new solid, no automatic split.

**Today.** Crossing veins come out as 2 or 3 flat parallel sheets (all 20 seeds of side 5's study). Each sheet is judged alone, so a refused
group can sit beside a small mixed sheet that is shown (review: 8 of 32 intercepts give 64 / 116).

**Recognize (intercept midpoints, per unit, not when the unit reads as folded).** Fit two planes: start from planes through three intercepts
(a fixed-seed sample when there are many), give each intercept to the nearer, refit. Say "two veins" only when all hold: each plane has 4 or
more intercepts from 3 or more holes; 85 % of intercepts lie within max(mean true thickness, 2 m) of their plane; the planes differ by 20
degrees or more (so a fault offset or parallel veins never count); and the misfit is under half that of the parallel sheets. Core orientations
in two sets, where logged, are named in the tooltip but not required.

**Say (accepted after the second run).** On each shown sheet and its record: "Two veins under one code?" Tooltip: the two attitudes with
their hole counts, then "Or scattered veinlets: check the logs. Give each vein its own code." The tooltip never states that there are two
veins. No volume changes, and no sheet is hidden.

**Check, marks fixed before running.** Made-up, 20 seeds each: crossing at 45, 60 and 90 degrees flagged in 18 or more; single flat, noisy,
rolling, faulted (offset 5 to 28 m) and parallel pairs flagged in 1 at most. 30 degrees is reported only. Bundled open samples: every vein
code with 8 or more intercepts is run, and each flag is read against its logs before the warning ships.

**Limits.** A tight fold missed by the fold test reads the same as two veins, which is why it asks. Fewer than 8 intercepts: nothing said.

## First run (seeds 1-20, detector ca6cd8139)

Flagged of 20: crossing 30 degrees 20, 45 20, 60 18, **90 11 (mark 18: failed)**; flat, noisy, rolling, faulted and parallel 0.
Reason, checked: in 9 of the 90 degree seeds the made-up second vein ran along the holes and had no intercept; all 11 where it was
drilled were flagged. The case was at fault.

## Second run: the rule, fixed before running

New seeds for every case (from 101). A crossing case counts only if both veins have 4 or more intercepts from 3 or more holes, else the
next seed is drawn; the number passed over is reported per angle. 20 counted seeds per case, the same marks, the detector untouched.
If a mark fails again there is no third run.

"Show none of its sheets" is left out: the warning goes on the shown sheets only, and a refused sheet keeps its own message.

## Second run: results

Flagged of 20: crossing 30 degrees 20 (reported only), 45 20, 60 20, 90 20; flat, noisy, rolling, faulted and parallel 0. Passed over
for too few intercepts on one vein: 60 degrees 8, 90 degrees 4, others 0. Every mark passed.

**Bundled open samples** (16 vein codes with 8 or more intercepts that the vein run can model): one flag, the synthetic root sample's
QZ-CHL (23 degrees; 6 and 4 intercepts). The logs do not support two veins: they are 0.2 to 0.6 m veinlets scattered through a silicified
breccia and its wall rocks, no vein orientation is logged, and one hole carries two overlapping rows. No flag on any real sample.

**Untested on real rock.** No real bundled sample shows the warning, so its use on real crossing veins is untested: only the made-up
veins above show that it finds them.
