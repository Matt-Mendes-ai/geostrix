"""TASKS.csv #5346 — the range a job reports as "in_use" is the one its trained model uses.
    python tests/test_range_in_use.py
Needs geoML (the add-on's own Python); without it, it says SKIPPED. Synthetic data only (test_reference_geoml.py's 12 holes). About two minutes.
The model's own ranges are worked out here from its covariances alone, not from its parameters: between two points h apart the correlation is
exp(-3 q) (exponential kernel) or exp(-3 q^2) (Gaussian), with q^2 = h' G h, so six steps give the matrix G and its eigenvalues the ranges."""
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, ".."), HERE]

import numpy as np  # noqa: E402

from geostrix_geoml import models as M  # noqa: E402

STEPS = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1]], float) * 5.0  # metres: easting, northing, elevation


def own_ranges(tr, gp, power):
    at = lambda x: tr(np.atleast_2d(np.asarray(x, float)))
    k = np.asarray(gp.covariance_matrix(at(STEPS), at([0, 0, 0]))).ravel()
    k0 = float(np.asarray(gp.covariance_matrix(at([0, 0, 0]), at([0, 0, 0]))).ravel()[0])
    assert abs(k0 - 1) < 1e-4, k0  # a correlation: 1 at no distance, but for geoML's own guard
    a, b, c = STEPS.T
    G = np.linalg.solve(np.stack([a * a, b * b, c * c, 2 * a * b, 2 * a * c, 2 * b * c], 1), (-np.log(k) / 3) ** (2 / power))
    return np.sort(1 / np.sqrt(np.linalg.eigvalsh(G[[[0, 3, 4], [3, 1, 5], [4, 5, 2]]])))[::-1]


def check(name, report, kept, power):
    own, said = own_ranges(kept["tr"], kept["gp"], power), np.array(report["in_use"])
    print(f"{name}: in use {said.round(1)}, the model's own {own.round(1)}, the transform's longest axis {report['trained']:.1f}")
    assert np.allclose(said, own, rtol=1e-3), (said, own)
    assert said[0] >= said[1] >= said[2] > 0


def with_geoml():
    import test_reference_geoml as R
    quiet, quick = (lambda *_: None), dict(iterations=60)
    trend = dict(azimuth=35.0, dip=50.0, rake=20.0, midFct=0.5, minFct=0.4)
    plain = M.run_grade(R.grade_params(**quick), quiet)
    check("grade", plain["range"], M._TRAINED["grade"][1], 1)
    assert abs(plain["range"]["trained"] / plain["range"]["in_use"][0] - 1) > 0.02, "the old figure is another number: this test can tell them apart"
    again = M.run_grade(R.grade_params(**quick), quiet)
    assert again["reused_training"] and again["range"] == plain["range"] and again["blocks"] == plain["blocks"], "a kept model reports the same"
    check("grade, a tilted trend", M.run_grade(R.grade_params(trend=trend, **quick), quiet)["range"], M._TRAINED["grade"][1], 1)
    check("rock unit", M.run_domain(R.domain_params(**quick), quiet)["range"], M._TRAINED["domain"][1], 2)
    deep = M.run_domain({**R.domain_params(iterations=15), "model": "deep"}, quiet)
    assert deep["range"]["in_use"] is None and deep["range"]["trained"] > 0, "fold-following: no single range in metres"
    print("passed")


if __name__ == "__main__":
    if importlib.util.find_spec("geoml") is None:
        print("SKIPPED: no geoML in this Python")
    else:
        with_geoml()
