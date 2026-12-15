"""TASKS.csv #5061 — the probabilities at the app's check points go back at full precision. They were rounded to 3 decimals, so 0.5004 came
back as 0.5 and the app (which counts an intercept reached above 0.5, as training's fit check does) marked it missed. Rounding is for display
only. Stand-ins for geoML's PointData and model, so this runs with any Python that has the add-on's numpy and pandas:
    python tests/test_check_probability.py"""
import os
import sys
import types

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from geostrix_geoml import models  # noqa: E402

VALUES = [0.4996, 0.5, 0.5004, 0.50000001]


class PointData:
    def __init__(self, df, cols):
        self.n = len(df)
        self.probability = None

    def values(self, name):
        assert name == "UNIT/Target/probability", name
        return self.probability


class Model:
    def predict(self, pts):
        pts.probability = VALUES[:pts.n]


geoml = types.SimpleNamespace(data=types.SimpleNamespace(PointData=PointData))


def test_full_precision_either_side_of_the_line():
    got = models._probabilities_at(geoml, Model(), [[0.0, 0.0, float(i)] for i in range(len(VALUES))])
    assert got == VALUES, got
    assert [v > 0.5 for v in got] == [False, False, True, True], got


def test_no_points_is_none():
    assert models._probabilities_at(geoml, Model(), []) is None


if __name__ == "__main__":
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
