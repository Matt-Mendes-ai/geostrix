"""TASKS.csv #5059 / #5060 — the held-out check (models._held_out_check), with stand-ins for training, the hole data and the scoring, so it runs
in a second with any Python that has the add-on's numpy and pandas (no geoML, no TensorFlow):
    python tests/test_held_out.py
#5059: the holes left out are picked among the holes that have a collar and a log after the left-out codes, and the answer says how many were
picked and how many were actually scored (eight collars with logs on four used to report two held-out holes while one was scored).
#5060: when there is no score, the answer says why (too few holes with the unit, a held-out set without both classes, or a failed
training), instead of one None the panel read as "needs 4 holes and an up-to-date add-on".
Made-up holes, synthetic logs."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from geostrix_geoml import models  # noqa: E402


class StandInHoles:
    """records which holes reach the scoring input"""
    def __init__(self, p):
        self.p, self.ids = p, set()

    def add_intervals(self, name, df, **kw):
        if df is not None:
            self.ids |= set(df["hole_id"].astype(str))

    def merge_domains(self, *a):
        return None

    def as_classification_input(self, *a, **kw):
        return self


SCORED = []


def stand_ins():
    models._holes = lambda geoml, p: StandInHoles(p)
    models._domain_train = lambda geoml, p, holes, progress: {"model": None, "trained_on": sorted({str(c["hole_id"]) for c in p["collars"]})}

    def fit(geoml, model, d):
        SCORED.append(sorted(d.ids))
        return {"in_unit": 0.5, "other": 0.5}
    models._fit_check = fit


def collar(h):
    return dict(hole_id=h, x=0.0, y=0.0, z=0.0, azimuth=0.0, dip=-90.0, length=100.0)


def iv(h, f, t, v):
    return {"hole_id": h, "from": f, "to": t, "value": v}


def params(collars, intervals, exclude=()):
    return dict(collars=[collar(h) for h in collars], survey=[], intervals=intervals, target_values=["A"], exclude_values=list(exclude))


def check(p):
    SCORED.clear()
    return models._held_out_check(None, p, lambda f, t: None, 0.5, 1.0)


def test_unlogged_holes_are_never_held_out():
    # eight collars, logs on the first four only (all with the unit): one of them held out, scored, and counted once
    p = params([f"DH-{i}" for i in range(1, 9)], [iv(f"DH-{i}", 0, 50, "A") for i in range(1, 5)] + [iv(f"DH-{i}", 50, 100, "B") for i in range(1, 5)])
    r = check(p)
    assert r is not None and "in_unit" in r, r
    assert r["holes_left_out"] == 1, r
    assert r["holes_scored"] == 1, r
    assert SCORED == [["DH-4"]], SCORED
    assert r["holes"] == 4, r  # the logged holes, not every collar


def test_holes_with_only_left_out_codes_are_not_eligible():
    # DH-5..DH-8 logged only as casing (left out): like unlogged holes, never picked
    ivs = [iv(f"DH-{i}", 0, 50, "A") for i in range(1, 5)] + [iv(f"DH-{i}", 50, 100, "B") for i in range(1, 5)] + [iv(f"DH-{i}", 0, 100, "CAS") for i in range(5, 9)]
    r = check(params([f"DH-{i}" for i in range(1, 9)], ivs, exclude=["CAS"]))
    assert r["holes_left_out"] == 1 and r["holes_scored"] == 1, r
    assert SCORED == [["DH-4"]], SCORED


def test_selected_and_scored_both_reported():
    # four holes with the unit, four logged without it: one of each held out and scored
    ivs = [iv(f"DH-{i}", 0, 50, "A") for i in range(1, 5)] + [iv(f"DH-{i}", 0, 100, "B") for i in range(1, 9)]
    r = check(params([f"DH-{i}" for i in range(1, 9)], ivs))
    assert r["holes_left_out"] == 2 and r["holes_scored"] == 2, r
    assert SCORED == [["DH-4", "DH-8"]], SCORED



def test_too_few_holes_with_the_unit_says_so():
    ivs = [iv(f"DH-{i}", 0, 50, "A") for i in range(1, 4)] + [iv(f"DH-{i}", 0, 100, "B") for i in range(1, 9)]
    r = check(params([f"DH-{i}" for i in range(1, 9)], ivs))
    assert r == {"unavailable": "few_holes", "holes_with_unit": 3}, r


def test_a_held_out_set_without_both_classes_says_so():
    # every logged hole is all unit: the held-out hole has no other rock to score
    r = check(params([f"DH-{i}" for i in range(1, 5)], [iv(f"DH-{i}", 0, 100, "A") for i in range(1, 5)]))
    assert r == {"unavailable": "no_class"}, r


def test_a_failed_training_is_a_failure_not_an_eligibility_problem():
    keep = models._domain_train

    def boom(*a, **k):
        raise RuntimeError("synthetic training failure")
    models._domain_train = boom
    try:
        ivs = [iv(f"DH-{i}", 0, 50, "A") for i in range(1, 5)] + [iv(f"DH-{i}", 0, 100, "B") for i in range(1, 9)]
        r = check(params([f"DH-{i}" for i in range(1, 9)], ivs))
    finally:
        models._domain_train = keep
    assert r.get("unavailable") == "failed", r
    assert "synthetic training failure" in r.get("message", ""), r

if __name__ == "__main__":
    stand_ins()
    failed = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print("ok  ", name)
            except Exception as e:  # noqa: BLE001
                failed += 1
                print("FAIL", name, e)
    sys.exit(1 if failed else 0)
