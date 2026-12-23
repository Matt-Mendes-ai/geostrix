"""TASKS.csv #5381 — with a structural trend a job reports the ratios its trained model uses beside those asked for.
    python tests/test_trend_ratios.py
Stand-ins for geoML's transform and trained factors, so it runs in a second without geoML. That the ratios are the model's own, worked out
from its covariances alone: test_range_in_use.py (needs geoML). Made-up numbers."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))

import numpy as np  # noqa: E402

from geostrix_geoml import models as M  # noqa: E402


class Value:
    def __init__(self, v):
        self.v = v

    def get_value(self):
        return self.v


class Transform:
    """geoML's Anisotropy3D as models.py uses it: coordinates over the ranges, in the order middle, longest, shortest, after any turn."""
    def __init__(self, longest, mid, low, turn=0.3):
        self.parameters = dict(maxrange=Value(longest), midrange_fct=Value(mid), minrange_fct=Value(low))
        c, s = np.cos(turn), np.sin(turn)
        self.m = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1.0]]) @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]]) / (longest * np.array([mid, 1, mid * low]))

    def __call__(self, x):
        return np.asarray(x) @ self.m


class Trained:
    def __init__(self, *factors):
        self.parameters = dict(ranges=Value(np.array([factors], float)))


def test_the_ratios_asked_and_used():
    r = M._range_report(Transform(300, 0.5, 1.0), 150, Trained(0.42, 1.0, 1.5), trend=True)["trend_ratios"]
    assert np.allclose(r["asked"], [1, 0.5, 0.5]), r
    assert np.allclose(r["in_use"], [1, 0.21, 0.75]), r  # on the trend's own axes: the shortest asked for may end longer than the middle one


def test_untouched_factors_say_the_same_twice():
    r = M._range_report(Transform(300, 0.4, 0.25), 150, Trained(2.0, 2.0, 2.0), trend=True)["trend_ratios"]
    assert np.allclose(r["asked"], [1, 0.4, 0.1]) and np.allclose(r["in_use"], r["asked"]), r


def test_nothing_was_asked_or_nothing_is_known():
    tr, gp = Transform(300, 0.5, 0.5), Trained(1, 2, 3)
    assert M._range_report(tr, 150, gp)["trend_ratios"] is None, "no trend: no ratio was asked for"
    assert M._range_report(tr, 150, None, trend=True)["trend_ratios"] is None, "fold-following"
    assert M._range_report(tr, 150, object(), trend=True)["trend_ratios"] is None, "a label never loses a finished training"
    assert M._range_report(tr, 150, gp, trend=True)["in_use"] == M._range_report(tr, 150, gp)["in_use"]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
    print("passed")
