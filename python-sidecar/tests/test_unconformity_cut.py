"""TASKS.csv #6108 — an older top ends ON the younger unconformity that cuts it off, solved with GemPy on made-up surfaces whose crossing is known. Before, the top
ended up to a voxel past it (an unconformity marked in the stack) or short of it (each unit erodes the older ones): 8 to 140 m in these boxes of 1 km.
Run: python tests/test_unconformity_cut.py"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.main import ImplicitModelRequest, implicit_model  # noqa: E402

STYLES = ("package", "erode")  # an unconformity marked between two packages; each unit erodes the older ones
YS = (150, 500, 850)


def flat(z):
    return lambda x, y: z


def plane(z0, s, t=0.0):
    return lambda x, y: z0 + s * x + t * y


def valley(x, y):
    return 690 - 110 * math.exp(-((x - 560) / 190) ** 2)


CASES = {  # the tops youngest first (name, height, package), and which younger top ends which older one
    "flat": ([("Cover", flat(850), 0), ("A", flat(650), 0), ("B", plane(350, .5), 1), ("C", plane(150, .5), 1)], {"B": "A"}),
    "dipping": ([("Cover", flat(880), 0), ("A", plane(720, -.12, .06), 0), ("B", plane(330, .55, -.1), 1), ("C", plane(130, .55, -.1), 1)], {"B": "A"}),
    "valley": ([("Cover", flat(880), 0), ("A", valley, 0), ("B", plane(400, .42), 1), ("C", plane(200, .42), 1)], {"B": "A"}),
    "two": ([("Cover", flat(880), 0), ("U1", plane(760, -.05), 0), ("A", plane(560, .3), 1), ("U2", plane(430, .3), 1), ("B", plane(150, .75), 2), ("C", plane(-20, .75), 2)],
            {"A": "U1", "B": "U2"}),
    "bare": ([("A", flat(650), 0), ("B", plane(350, .5), 1), ("C", plane(150, .5), 1)], {"B": "A"}),  # #6109: the unconformity is the first surface, alone in its package
    "steep": ([("Cover", flat(850), 0), ("A", flat(650), 0), ("B", plane(-250, 1.6), 1), ("C", plane(-500, 1.6), 1)], {"B": "A"}),
}
FAULT_X, THROW = 375.0, 60.0


def attitude(f, x, y):
    gx, gy = f(x + .5, y) - f(x - .5, y), f(x, y + .5) - f(x, y - .5)
    d = math.hypot(gx, gy)
    return {"dip": math.degrees(math.atan(d)), "azimuth": math.degrees(math.atan2(-gx, -gy)) % 360 if d > 1e-9 else 90.0}


def solve(tops, style, stretch=1.0, faults=(), relation="erode"):
    """Each top is picked only where it lies under every younger one that cuts it, as holes would log it."""
    out = []
    for i, (name, f, pkg) in enumerate(tops):
        over = [g for _, g, p in tops[:i] if style == "erode" or p < pkg]
        there = [(x, y) for x in range(60, 960, 90) for y in YS if all(f(x, y) < g(x, y) - 3 for g in over) and 5 < f(x, y) < 995]
        pts = [{"x": float(x), "y": float(y), "z": f(x, y) * stretch} for x, y in there]
        ori = [{"x": float(x), "y": 500.0, "z": f(x, 500) * stretch, **attitude(lambda a, b: f(a, b) * stretch, x, 500)} for x, y in there if y == 500][::2]
        out.append({"name": name, "points": pts, "orientations": ori, "package": pkg if style == "package" else None})
    return implicit_model(ImplicitModelRequest(extent=[0, 1000, 0, 1000, 0, 1000 * stretch], resolution=[16, 16, 16], surfaces=out, faults=list(faults), precision="float32", relation=relation))


def mesh(o, name, stretch=1.0):
    s = next(q for q in o.surfaces if q.name == name)
    return np.array(s.vertices, float) / [1, 1, stretch], np.array(s.faces, int)


def section(V, F, y):
    """The mesh cut along y: the (x, z) of every crossed edge."""
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        p, q = V[F[:, a]], V[F[:, b]]
        hit = (p[:, 1] < y) != (q[:, 1] < y)
        p, q = p[hit], q[hit]
        t = ((y - p[:, 1]) / (q[:, 1] - p[:, 1]))[:, None]
        out.append((p + t * (q - p))[:, [0, 2]])
    return np.concatenate(out)


def ends_on(V, F, old, young, limit, what):
    for y in (210.0, 390.0, 501.0, 620.0, 790.0):
        x = np.arange(0, 1000, 0.5)
        under = np.array([old(a, y) < young(a, y) for a in x])
        true = x[np.flatnonzero(under[:-1] & ~under[1:])[0]]
        got = section(V, F, y)[:, 0].max()
        assert abs(got - true) <= limit, f"{what}: at y {y:.0f} the top ends at {got:.0f} m, the unconformity cuts it at {true:.0f} m"


def no_thin(V, F, what):
    area = 0.5 * np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
    assert (area > 1e-6).all(), f"{what}: {int((area <= 1e-6).sum())} triangles without area"


def check(name, stretch=1.0, limit=6.0):
    tops, pairs = CASES[name]
    f = {n: g for n, g, _ in tops}
    for style in STYLES:
        o = solve(tops, style, stretch)
        assert set(pairs) <= set(o.remeshed["cut"] + o.remeshed["filled"]), (style, o.remeshed)
        assert not {"Cover", "A" if name != "two" else "U1"} & set(sum(o.remeshed.values(), [])), "nothing cuts the unconformity: GemPy's own mesh"
        for old, young in pairs.items():
            V, F = mesh(o, old, stretch)
            ends_on(V, F, f[old], f[young], limit, f"{name}, {style}, {old}")
            no_thin(V, F, f"{name}, {style}, {old}")
    print(f"{name}{' with a trend' if stretch != 1 else ''}: ends on it, both styles")


def test_flat():
    check("flat")


def test_nothing_above():
    check("bare")


def test_dipping():
    check("dipping")


def test_valley():
    check("valley")


def test_two_unconformities():
    check("two")


def test_steep():
    check("steep")


def test_trend():
    """A trend reaches the engine as a stretched box: the same three times as high."""
    check("dipping", stretch=3.0)


def test_with_a_fault():
    """A vertical fault lowers the older pile, or the whole stack: the older top still ends on the unconformity, and is listed as split, not cut."""
    low = lambda f, on=True: (lambda x, y: f(x, y) - (THROW if on and x > FAULT_X else 0))  # noqa: E731
    for whole in (False, True):
        tops = [(n, low(f, whole or p == 1), p) for n, f, p in CASES["flat"][0]]
        fault = {"name": "F", "points": [{"x": FAULT_X, "y": float(y), "z": float(z)} for y in YS for z in (150, 500, 850)],
                 "orientations": [{"x": FAULT_X, "y": 500.0, "z": 500.0, "dip": 90.0, "azimuth": 90.0}], "offsets": [n for n, _, p in tops if whole or p == 1]}
        for style in STYLES:
            o = solve(tops, style, faults=[fault])
            assert "B" in o.remeshed["split"] and not o.remeshed["cut"] and not o.remeshed["ramped"], o.remeshed
            V, F = mesh(o, "B")
            ends_on(V, F, tops[2][1], tops[1][1], 6.0, f"fault, {style}")
            no_thin(V, F, f"fault, {style}")
    print("with a fault: ends on it, both styles, the unconformity moved or not")


def fold(under, level_b, ask=None):
    """A tight fold leaning over (its short limb is overturned), alone or under an unconformity that cuts its crests."""
    at = lambda x, z: z - 130 * math.sin(2 * math.pi * (x - 0.9 * z) / 520)  # noqa: E731
    cut = lambda x: 660 - .05 * x  # noqa: E731
    tops = [("Cover", flat(880)), ("A", plane(660, -.05))] if under else []
    out = [{"name": n, "points": [{"x": float(x), "y": float(y), "z": f(x, y)} for x in range(60, 960, 90) for y in YS],
            "orientations": [{"x": float(x), "y": 500.0, "z": f(x, 500), **attitude(f, x, 500)} for x in range(60, 960, 180)], "package": 0 if under == "package" else None} for n, f in tops]
    for name, level in (("B", level_b), ("C", level_b - 190)):
        pts, ori = [], []
        for x in range(40, 980, 40):
            z = np.arange(20, 980, 1.0)
            v = np.array([at(x, q) - level for q in z])
            for i in np.flatnonzero((v[:-1] > 0) != (v[1:] > 0)):
                h = float(z[i] - v[i] / (v[i + 1] - v[i]))
                if under and h > cut(x) - 5:
                    continue
                gx, gz = at(x + .5, h) - at(x - .5, h), at(x, h + .5) - at(x, h - .5)
                up = 1 if gz >= 0 else -1
                pts += [{"x": float(x), "y": float(y), "z": h} for y in YS]
                ori.append({"x": float(x), "y": 500.0, "z": h, "dip": math.degrees(math.atan2(abs(gx), abs(gz))), "azimuth": 90.0 if gx * up > 0 else 270.0, "polarity": up})
        out.append({"name": name, "points": pts, "orientations": ori, "package": 1 if under == "package" else None})
    return implicit_model(ImplicitModelRequest(extent=[0, 1000, 0, 1000, 0, 1000], resolution=[16, 16, 16], surfaces=out, faults=[], precision="float32", relation="erode" if under else "onlap", evaluate_at=ask)), cut


def overturned(V, F):
    """The area that faces down (the triangles' normals point to the younger side), as a share."""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    a = np.linalg.norm(n, axis=1)
    return a[n[:, 2] < -0.02 * a].sum() / a.sum()


def test_overturned_fold():
    """Alone (conformable, one field) nothing is cut. Under an unconformity only the crests go: what is left lies on the solved
    contact, overturned limb and all (the unit changes from 10 m under it to 10 m over it)."""
    o, *_ = fold(None, 520)
    assert not o.remeshed["cut"] and not o.remeshed["split"], o.remeshed
    for style in STYLES:
        o, cut = fold(style, 590)
        assert "B" in o.remeshed["cut"] + o.remeshed["filled"], o.remeshed
        V, F = mesh(o, "B")
        no_thin(V, F, f"fold, {style}")
        over = V[:, 2] - cut(V[:, 0])
        assert over[np.unique(F)].max() < 1.0 and (over[np.unique(F)] > -0.5).any(), f"{style}: up to the unconformity, not through it"
        assert overturned(V, F) > 0.04, (style, overturned(V, F))
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        c, a = V[F].mean(1), np.linalg.norm(n, axis=1)
        s = (a > 20) & ((c > 40) & (c < 960)).all(1) & (c[:, 2] < cut(c[:, 0]) - 25)
        up = 10 * n[s] / a[s][:, None]
        ids = np.array(fold(style, 590, np.vstack([c[s] - up, c[s] + up]).tolist())[0].evaluated).reshape(2, -1)
        assert (ids[0] != ids[1]).mean() > 0.95, (style, (ids[0] != ids[1]).mean())
    print("overturned fold: alone as before; under an unconformity only the crests are cut")


if __name__ == "__main__":
    test_flat()
    test_nothing_above()
    test_dipping()
    test_valley()
    test_two_unconformities()
    test_steep()
    test_trend()
    test_with_a_fault()
    test_overturned_fold()
    print("ALL PASSED")
