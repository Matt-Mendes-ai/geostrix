"""TASKS.csv #5528, #5529, #6108 — the tops of a faulted stack break at the fault, a top with a hole is meshed again, and an older top ends on the unconformity. Fields made from known geometry, so no
GemPy and no wait. Run: python tests/test_faultmesh.py"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app import faultmesh  # noqa: E402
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


def test_cut_off():
    """TASKS.csv #6108 — a younger group that cuts a top inside the box has it meshed here and ended on it, a channel through its middle too; one that stays
    over it, or an ordinary stack in one group, leaves it to GemPy, and so does one whose step across a fault cannot be read."""
    a = {"fault": False, "names": ["A", "B"], "field": (Z - bed(X, Y)) / 500, "iso": [0.0, -150 / 500]}
    over = lambda h: {"fault": False, "names": ["U"], "field": (Z - h) / 500, "iso": [0.0]}  # noqa: E731
    assert faulted_meshes([over(420 + 0 * X), a], [[0, 0]] * 2, EXT, RES) == ({}, []), "never touches it"
    flat = {"fault": False, "names": ["A"], "field": (Z - 0.3 * X) / 500, "iso": [0.0]}
    assert faulted_meshes([over(300 + 0 * X), flat], [[0, 0]] * 2, EXT, RES) == ({}, []), "meets it at the box side only"
    for h in (lambda x, y: 330 - 0.2 * x, lambda x, y: 400 - 220 * np.exp(-((x - 500) / 120) ** 2)):
        m, _ = faulted_meshes([over(h(X, Y)), a], [[0, 0]] * 2, EXT, RES)
        assert "A" in m and "U" not in m
        for n, dz in ((k, 0 if k == "A" else -150) for k in m):
            V, F = m[n]
            assert np.abs(V[:, 2] - bed(V[:, 0], V[:, 1]) - dz).max() < 1.0 and (V[:, 2] - h(V[:, 0], V[:, 1])).max() < 2.0
            for x in np.arange(30, 980, 25.0):  # there wherever it lies under the younger one
                gap = bed(x, 390) + dz - h(x, 390)
                assert abs(gap) < 3 or (len(zs(V, F, x, 390)) > 0) == (gap < 0), (n, x, gap)
    s1 = f1(X, Y, Z) > 0
    flt = {"fault": True, "names": ["F1"], "field": f1(X, Y, Z) / 700, "iso": [0.0]}
    u = over(330 - 0.2 * X)
    u["field"] = u["field"] + 0.0006 * Y * s1
    assert faulted_meshes([flt, u, a], [[0, 1, 0], [0] * 3, [0] * 3], EXT, RES) == ({}, ["U"]), "A has no ramp to report"
    print("cut off by a younger group: ends on it, whole elsewhere; nothing else touched")


def _cut_before(V, F, keep):
    """faultmesh._cut as it was before #6108."""
    k = np.where(np.abs(keep) < 1e-12, 0.0, keep)
    inside = k[F] >= 0
    n = inside.sum(1)
    if (n == 3).all():
        return V, F
    one, two = n == 1, n == 2
    turn = lambda T, first: T[np.arange(len(T))[:, None], (first[:, None] + np.arange(3)) % 3]  # noqa: E731
    A, B = turn(F[one], np.argmax(inside[one], 1)), turn(F[two], np.argmin(inside[two], 1))
    e = np.concatenate([A[:, [0, 1]], A[:, [0, 2]], B[:, [0, 1]], B[:, [0, 2]]])
    e.sort(axis=1)
    e, at = np.unique(e, axis=0, return_inverse=True)
    at = at.reshape(-1) + len(V)
    t = (k[e[:, 0]] / (k[e[:, 0]] - k[e[:, 1]]))[:, None]
    a1, a2, b1, b2 = np.split(at, np.cumsum([len(A), len(A), len(B)]))
    return np.vstack([V, V[e[:, 0]] + t * (V[e[:, 1]] - V[e[:, 0]])]), np.concatenate([
        F[n == 3], np.stack([A[:, 0], a1, a2], 1), np.stack([b1, B[:, 1], B[:, 2]], 1), np.stack([b1, B[:, 2], b2], 1)])


def test_no_thin_triangles():
    """TASKS.csv #6108 — the triangles without area along the box's sides are gone from the tops a fault offsets, and the surface is the same one: every
    triangle with an area is where it was, and no other came."""
    s1 = f1(X, Y, Z) > 0
    d2 = Y - 400 + 30 * s1
    g = [{"fault": True, "names": ["F1"], "field": f1(X, Y, Z) / 700, "iso": [0.0]}, {"fault": True, "names": ["F2"], "field": d2 / 500, "iso": [0.0]},
         {"fault": False, "names": ["C"], "field": (Z - 340 + 0.02 * X + 20 * s1) / 500, "iso": [0.0]},
         {"fault": False, "names": ["A", "B"], "field": (Z - (bed(X, Y) + 60) + THROW * s1 - 25 * (d2 > 0)) / 500, "iso": [0.0, -0.2]}]
    rel = [[0, 1, 1, 1], [0, 0, 0, 1], [0] * 4, [0] * 4]
    new, _ = faulted_meshes(g, rel, EXT, RES)
    now, faultmesh._cut = faultmesh._cut, _cut_before
    try:
        old, _ = faulted_meshes(g, rel, EXT, RES)
    finally:
        faultmesh._cut = now
    assert sorted(new) == sorted(old) == ["A", "B", "C"]
    for n in new:
        area, tri = {}, {}
        for w, (V, F) in (("new", new[n]), ("old", old[n])):
            area[w] = 0.5 * np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
            tri[w] = sorted(tuple(sorted(map(tuple, np.round(t, 3) + 0.0))) for t in V[F[area[w] > 0.01]])
        assert (area["old"] < 1e-6).sum() > 50 and not (area["new"] < 1e-6).any(), n
        assert tri["new"] == tri["old"] and abs(area["new"].sum() - area["old"].sum()) < 0.01, n
    print("no triangles without area, and the faulted tops are the same surfaces")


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
    test_cut_off()
    test_no_thin_triangles()
    test_hole()
    print("ALL PASSED")
