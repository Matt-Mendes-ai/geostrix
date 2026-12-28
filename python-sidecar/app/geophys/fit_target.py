"""TASKS.csv #536 — return the model that fits the data to the STATED uncertainty, not the one beta-cooling overshot to.

SimPEG's BetaSchedule halves beta every iteration and TargetMisfit stops only after the iteration whose phi_d is at
or below the target, so a run can end well under it: the #324 octree test went 230 (1.02x the target of 225, just
above it) -> 71.5 (0.32x), and the tensor test 374 (1.66x) -> 122 (0.54x). fitVerdict then said "likely fitting
noise; the uncertainty may be set too large" and the over-fitted, rougher model was kept and exported — blaming
a correctly stated uncertainty for a solver step.

Now:
  1. every iteration's model is tracked (only the last two, the best in-band one and the last that gained are kept: four copies of n_active
     floats, nothing that scales with iterations);
  2. if the last iterate is in the band [0.7, 1.05] x target it is used, as before;
  3. else an earlier in-band iterate is used (octree: iteration 7, 1.02x);
  4. else, when the last step jumped from above the target to below the band, the step is retried from the previous
     model with beta between the two (geometric bisection, at most `max_tries` single Gauss-Newton steps);
  5. else the last iterate is kept and the overshoot is reported as such.
  6. TASKS.csv #5598, asked for by the 2D resistivity run only - no iterate reached the target, the last one is over
     1.5 x it, and at the model of the last step that still lowered phi_d by 10 % a few readings far off carry more than
     half of the misfit: that model. Such readings keep the target out of reach, and the cooling that goes on fits them
     with stripes. Without them the last model stays: with errors stated too small, or strong structure, the earlier one
     lost a true body (a deep conductor recovered to 0.18 instead of 0.56).
The choice and the reason are returned so the result can say "the last solver step overshot" separately from
"the uncertainty may be too large".
"""
import numpy as np

BAND = (0.7, 1.05)  # upper = the app's "reached the target" test (#507)
GAIN, MISSED = 0.10, 1.5  # #5598: a step that still gains; how far over the target a run must end for it to count


def few_far_off(r):
    """#5598 - is the misfit that of a few readings? r: residuals in standard errors. Far off as the app names them (src/lib/dcip.js
    suspectReadings): over 3 and over 3 robust spreads, at most a quarter of the readings; together more than half of phi_d."""
    a = np.abs(np.asarray(r, dtype=float))
    far = a > 3 * max(1.0, 1.4826 * float(np.median(a)))
    return bool(far.any() and far.sum() <= len(a) / 4 and np.sum(a[far] ** 2) > 0.5 * np.sum(a ** 2))


class Track:
    def __init__(self, target):
        self.target = float(target)
        self.prev = None  # (iter, phi_d, beta, model)
        self.cur = None
        self.best = None  # the in-band iterate closest to the target
        self.gained = None  # #5598 - the last iterate of the unbroken run of steps that each lowered phi_d by GAIN

    def _score(self, phi):
        return abs(np.log(max(phi, 1e-300) / self.target))

    def push(self, it, phi, beta, model):
        self.prev, self.cur = self.cur, (int(it), float(phi), float(beta), np.array(model, dtype=float, copy=True))
        if self.prev is None or (self.gained is self.prev and phi <= (1 - GAIN) * self.prev[1]):
            self.gained = self.cur
        lo, hi = BAND
        if lo * self.target <= phi <= hi * self.target and (self.best is None or self._score(phi) < self._score(self.best[1])):
            self.best = self.cur


def track_directive(directives, track):
    """A directive that records each iteration's (phi_d, beta used, model). Put it BEFORE BetaSchedule in the directive
    list, so the beta it sees is the one that produced this iteration's model (BetaSchedule cools it at endIter)."""
    class KeepIterates(directives.InversionDirective):
        def endIter(self):
            track.push(self.opt.iter, self.invProb.phi_d, self.invProb.beta, self.invProb.model)
    return KeepIterates()


def choose(track, refine=None, max_tries=3, stalled=None):
    """refine(m_start, beta) -> model: one Gauss-Newton step at a fixed beta; phi(model) is computed by the caller's
    `refine` returning (model, phi). stalled(model) -> residuals in standard errors (#5598), or None. Returns {model, phi, how, overshot, lastPhi, iteration}."""
    lo, hi = BAND
    N = track.target
    last = track.cur
    if last is None:
        return None
    base = {"lastPhi": last[1], "lastIteration": last[0]}
    if lo * N <= last[1] <= hi * N:
        return {**base, "model": last[3], "phi": last[1], "how": "last", "overshot": False, "iteration": last[0]}
    overshot = last[1] < lo * N
    if track.best is not None:
        b = track.best
        return {**base, "model": b[3], "phi": b[1], "how": "earlier", "overshot": overshot, "iteration": b[0]}
    prev = track.prev
    if overshot and refine is not None and prev is not None and prev[1] > N and prev[2] > last[2] > 0:
        b_hi, b_lo = prev[2], last[2]  # prev's beta under-fit (phi > N), last's beta over-fit
        tried = []
        for _ in range(max_tries):
            b = float(np.sqrt(b_hi * b_lo))
            m, phi = refine(prev[3], b)
            tried.append({"beta": b, "phi": float(phi)})
            if lo * N <= phi <= hi * N:
                return {**base, "model": m, "phi": float(phi), "how": "refined", "overshot": True, "iteration": prev[0] + 1, "beta": b, "tried": tried}
            if phi > N:
                b_hi = b
            else:
                b_lo = b
        return {**base, "model": last[3], "phi": last[1], "how": "last", "overshot": True, "iteration": last[0], "tried": tried}
    if stalled and last[1] > MISSED * N and track.gained is not last and few_far_off(stalled(track.gained[3])):  # #5598
        g = track.gained
        return {**base, "model": g[3], "phi": g[1], "how": "stalled", "overshot": False, "iteration": g[0]}
    return {**base, "model": last[3], "phi": last[1], "how": "last", "overshot": overshot, "iteration": last[0]}


def zero_model(obs, std):
    """TASKS.csv #5986 - does a model of zero already explain these IP readings? An IP run starts at 1 mV/V everywhere, so data without a signal
    gave that start, one step on, as a chargeability model. obs, std: the readings the IP model uses, never one that is missing or left out.
    -> {"phi_d": the misfit of a model of zero, "readingsZero": every reading is exactly zero, so zero IS the model} or None: the data need an
    anomaly (over the same 1.05 x the target that counts as reached)."""
    phi = float(np.sum((np.asarray(obs) / np.asarray(std)) ** 2))
    return {"phi_d": phi, "readingsZero": not np.any(obs)} if len(obs) and phi <= BAND[1] * len(obs) else None


def fit_report(choice):
    """The part of the result the app reads (no model arrays)."""
    if not choice:
        return None
    return {k: v for k, v in choice.items() if k != "model"}
