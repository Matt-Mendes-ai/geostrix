"""TASKS.csv #5344 — the P10 - P90 range of a grade model: a second prediction of the same trained model with geoML's full variance.
    python tests/test_range.py
Part 1 always runs (stand-ins, no geoML): the option is on for that prediction only, also when it fails, and progress moves.
Part 2 needs geoML (the add-on's own Python); without it, it says SKIPPED. Synthetic data only: the 12 holes of test_reference_geoml.py on a
lognormal field with an exponential covariance, whose true block grades are known. About a minute."""
import contextlib
import importlib.util
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, ".."), HERE]

import numpy as np  # noqa: E402

from geostrix_geoml import models as M  # noqa: E402


def stand_ins():
    seen, said, hook = [], [], []

    class Model:
        options = types.SimpleNamespace(full_variance=False)

        def predict(self, grid, n_sim):
            seen.append((self.options.full_variance, n_sim))
            for i in range(3):
                hook[-1](types.SimpleNamespace(task="predict", within=(), done=i, total=2))
            if grid == "bad":
                raise RuntimeError("no memory")

    @contextlib.contextmanager
    def progress(fn):
        hook.append(fn)
        yield

    geo, m = types.SimpleNamespace(progress=progress), Model()
    M._predict(geo, m, "grid", 50, False, lambda f, t: said.append((f, t)), 0.8, 0.98)
    M._predict(geo, m, "grid", 50, True, lambda f, t: said.append((f, t)), 0.05, 0.98)
    assert seen == [(False, 50), (True, 50)] and m.options.full_variance is False
    assert said[-1] == (0.98, "P10-P90 range: 100 %"), said
    try:
        M._predict(geo, m, "bad", 50, True, lambda f, t: None, 0, 1)
        raise SystemExit("the failure was swallowed")
    except RuntimeError:
        assert m.options.full_variance is False, "the option goes back after a failure too"
    p = {"element": "Cu", "samples": [1], "seed": 1}
    assert M._training_key("grade", p) == M._training_key("grade", {**p, "range_only": True}), "the same trained model"
    print("part 1 passed: the option, its return, the progress and the training key")


def field(seed, rng_m=90.0, sd=0.9, n=600):
    r = np.random.default_rng(seed)
    w = r.normal(size=(n, 3)) / np.abs(r.normal(size=(n, 1))) / (rng_m / 3)
    ph = r.uniform(0, 2 * np.pi, n)

    def f(x, y, z):
        q = np.stack([np.asarray(x, float), np.asarray(y, float), np.asarray(z, float) * 1.5], -1)
        return 0.3 * np.exp(sd * np.sqrt(2 / n) * np.cos(q @ w.T + ph).sum(-1) - sd ** 2 / 2)
    return f


def with_geoml():
    import test_reference_geoml as R
    f = field(301)
    n = int(R.DEPTH / R.STEP)
    z = -(np.arange(n) + 0.5) * R.STEP
    samples = [dict(hole_id=h, **{"from": k * R.STEP, "to": (k + 1) * R.STEP}, value=round(float(v), 4))
               for h, x, y in R.HOLES for k, v in enumerate(f(np.full(n, x), np.full(n, y), z))]
    p = dict(R.holes(), samples=samples, element="Cu", bounds=R.BOUNDS, seed=1234, **R.FAST_GRADE)
    said = []
    grade = M.run_grade(p, lambda *_: None)
    rng = M.run_grade({**p, "range_only": True}, lambda a, t: said.append((a, t)))
    again = M.run_grade(p, lambda *_: None)
    M._TRAINED.clear()
    fresh = M.run_grade({**p, "range_only": True}, lambda *_: None)
    a, b = grade["blocks"], rng["blocks"]
    assert a == again["blocks"], "the grade is the same to the last digit after a range was predicted"
    assert rng["reused_training"] and not fresh["reused_training"] and rng["range_only"]
    assert b["prediction"] is None and "dispersion" not in b, "the range job gives no second average"
    assert (a["x"], a["y"], a["z"], a["cell"]) == (b["x"], b["y"], b["z"], b["cell"]), "the same blocks"
    assert np.allclose(b["p10"], fresh["blocks"]["p10"]) and np.allclose(b["p90"], fresh["blocks"]["p90"]), "a kept model and one trained again agree"
    assert [q[0] for q in said] == sorted(q[0] for q in said) and any("range: " in q[1] for q in said), said
    o = (np.arange(6) + 0.5) / 6 * a["cell"] - a["cell"] / 2
    X, Y, Z = (g.ravel() for g in np.meshgrid(o, o, o, indexing="ij"))
    truth = np.array([f(x + X, y + Y, q + Z).mean() for x, y, q in zip(a["x"], a["y"], a["z"])])
    held = lambda k: float(np.mean((truth >= np.array(k["p10"])) & (truth <= np.array(k["p90"]))))
    print(f"the range holds the true grade in {held(b):.0%} of {len(truth)} blocks; the narrow one in {held(a):.0%}")
    assert held(b) > held(a) + 0.15 and held(b) >= 0.65
    print("part 2 passed")


if __name__ == "__main__":
    stand_ins()
    if importlib.util.find_spec("geoml") is None:
        print("part 2 SKIPPED: no geoML in this Python")
    else:
        with_geoml()
