"""TASKS.csv #5528, #5529 — the tops of a faulted stack break at the fault, and a top with a hole is meshed again. Fields made from known geometry, so no
GemPy and no wait. Run: python tests/test_faultmesh.py"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.faultmesh import faulted_meshes, torn_surfaces, _net  # noqa: E402

EXT, RES = [0, 1000, 0, 800, 0, 500], (40, 32, 25)
X, Y, Z = np.meshgrid(*[np.linspace(EXT[2 * a], EXT[2 * a + 1], 2 * RES[a] + 1)[1::2] for a in range(3)], indexing="ij")
bed = lambda x, y: 300 - 0.12 * x + 18 * np.sin(x / 140) * np.cos(y / 170)  # noqa: E731
N1 = np.array([np.sin(np.radians(65)), 0.0, np.cos(np.radians(65))])  # dips 65 degrees east, through (520, *, 250)
f1 = lambda x, y, z: (x - 520) * N1[0] + (z - 250) * N1[2]  # noqa: E731
THROW = 45.0


def zs(V, F, x, y):
    """Every height of the mesh over (x, y)."""
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    ok = np.abs(d) > 1e-9
    d = np.where(ok, d, 1.0)
    u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
    v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
    w = 1 - u - v
    s = ok & (u >= 0) & (v >= 0) & (w >= 0)
    return (u * a[:, 2] + v * b[:, 2] + w * c[:, 2])[s]


def test_one_fault():
    """Folded beds, 45 m down to the east on a 65 degree normal fault: each side is right up to the fault, nothing joins them."""
    s1 = f1(X, Y, Z) > 0
    g = [{"fault": True, "names": ["F1"], "field": f1(X, Y, Z) / 700, "iso": [0.0]},
         {"fault": False, "names": ["A", "B"], "field": (Z - bed(X, Y) + THROW * s1) / 500, "iso": [0.0, -60 / 500]}]
    m, _ = faulted_meshes(g, [[0, 1], [0, 0]], EXT, RES)
    assert sorted(m) == ["A", "B"]
    for name, dz in (("A", 0), ("B", -60)):
        V, F = m[name]
        d = f1(*V.T)
        true = bed(V[:, 0], V[:, 1]) + dz
        err = np.where(d > 0, V[:, 2] - true + THROW, V[:, 2] - true)
        err[np.abs(d) < 0.05] = np.minimum(np.abs(V[:, 2] - true), np.abs(V[:, 2] - true + THROW))[np.abs(d) < 0.05]
        assert np.abs(err).max() < 0.6, (name, np.abs(err).max())
        s = np.where(d > 0.05, 1, np.where(d < -0.05, -1, 0))[F]
        assert not ((s.max(1) > 0) & (s.min(1) < 0)).any(), "a triangle crosses the fault"
        for lo in (d >= -0.05, d <= 0.05):  # both sheets reach the fault along its whole length
            e = V[(np.abs(d) < 0.05) & lo]
            assert np.diff(np.sort(np.concatenate([[0], e[:, 1], [800]]))).max() < 30
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        assert (n[:, 2] >= -1e-6).all(), "facing up, as the field"
    print("one fault: right to 0.6 m on both sides, nothing across it")


def test_erosion_and_two_faults():
    """A second fault that the first one offsets, and an unconformity that the first offsets too: older tops end at all of them."""
    s1 = f1(X, Y, Z) > 0
    d2 = Y - 400 + 30 * s1  # an east-west vertical fault, moved 30 m by the first
    s2 = d2 > 0
    cover = 340 - 0.02 * X
    g = [{"fault": True, "names": ["F1"], "field": f1(X, Y, Z) / 700, "iso": [0.0]}, {"fault": True, "names": ["F2"], "field": d2 / 500, "iso": [0.0]},
         {"fault": False, "names": ["C"], "field": (Z - cover + 20 * s1) / 500, "iso": [0.0]},
         {"fault": False, "names": ["A"], "field": (Z - (bed(X, Y) + 60) + THROW * s1 - 25 * s2) / 500, "iso": [0.0]}]
    m, _ = faulted_meshes(g, [[0, 1, 1, 1], [0, 0, 0, 1], [0] * 4, [0] * 4], EXT, RES)
    V, F = m["A"]
    c = V[F].mean(1)
    a, b = f1(*c.T) > 0, None
    b = c[:, 1] - 400 + 30 * a > 0
    err = c[:, 2] - (bed(c[:, 0], c[:, 1]) + 60) + THROW * a - 25 * b
    area = 0.5 * np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
    assert np.abs(err[area > 1]).max() < 1.0, np.abs(err[area > 1]).max()
    over = c[:, 2] - (340 - 0.02 * c[:, 0]) + 20 * a
    assert over[area > 1].max() < 0.5 and (over > -3).any(), "it ends at the unconformity"
    V, F = m["C"]
    c = V[F].mean(1)
    assert np.abs(c[:, 2] - (340 - 0.02 * c[:, 0]) + 20 * (f1(*c.T) > 0)).max() < 0.5
    print("two faults and an unconformity: ok")


def test_left_alone():
    """No fault, a fault that offsets nothing here, a step that is not one constant: GemPy's own mesh stays."""
    s1 = f1(X, Y, Z) > 0
    flt = {"fault": True, "names": ["F1"], "field": f1(X, Y, Z) / 700, "iso": [0.0]}
    a = {"fault": False, "names": ["A"], "field": (Z - bed(X, Y)) / 500, "iso": [0.0]}
    assert faulted_meshes([a], [[0]], EXT, RES)[0] == {}
    assert faulted_meshes([flt, a], [[0, 0], [0, 0]], EXT, RES)[0] == {}
    assert faulted_meshes([flt, a], [[0, 1], [0, 0]], EXT, RES)[0] == {}, "offset 0"
    b = {**a, "field": a["field"] + 0.0006 * Y * s1}
    assert faulted_meshes([flt, b], [[0, 1], [0, 0]], EXT, RES) == ({}, ["A"]), "a scissor fault: not one step"
    print("left alone: ok")


def test_hole():
    """A top with a patch missing is found and meshed again; one that is whole, eroded or short of the box is not touched."""
    a = {"fault": False, "names": ["A"], "field": (Z - bed(X, Y)) / 500, "iso": [0.0]}
    V, F = _net(a["field"])
    V = np.array([12.5, 12.5, 10]) + V * [25, 25, 20]
    c = V[F].mean(1)
    torn = F[np.hypot(c[:, 0] - 400, c[:, 1] - 400) > 70]
    assert torn_surfaces([a], EXT, RES, {"A": (V, F)}) == []
    assert torn_surfaces([a], EXT, RES, {"A": (V, torn)}) == ["A"]
    assert torn_surfaces([a], EXT, RES, {"A": (V, F[c[:, 0] > 90])}) == [], "short of the box side"
    cap = {"fault": False, "names": ["C"], "field": (Z - (330 - 150 * np.exp(-((X - 400) ** 2 + (Y - 400) ** 2) / 9000))) / 500, "iso": [0.0]}
    assert torn_surfaces([cap, a], EXT, RES, {"A": (V, F[np.hypot(c[:, 0] - 400, c[:, 1] - 400) > 95])}) == [], "a channel cut it"
    m, _ = faulted_meshes([a], [[0]], EXT, RES, also=["A"])
    W, G = m["A"]
    for x, y in ((400, 400), (430, 380), (20, 30), (985, 790)):
        z = zs(W, G, x, y)
        assert len(z) and np.ptp(z) < 1e-6 and abs(z[0] - bed(x, y)) < 1.0, (x, y, z)
    print("a hole is found and filled: ok")


if __name__ == "__main__":
    test_one_fault()
    test_erosion_and_two_faults()
    test_left_alone()
    test_hole()
    print("ALL PASSED")
