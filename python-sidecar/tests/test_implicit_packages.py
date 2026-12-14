"""TASKS.csv #4831 / #4842 — packages are solved as one GemPy group each, so a fault offsets a package whole or not at all, and a
request gives every surface a package number or none. Real GemPy, made-up surfaces. Run: venv python tests/test_implicit_packages.py
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from fastapi import HTTPException  # noqa: E402

from app.main import implicit_model, ImplicitModelRequest  # noqa: E402


def _surface(name, z, package=None):
    s = {"name": name, "points": [{"x": x, "y": y, "z": z} for x in (150, 350, 650, 850) for y in (250, 750)],
         "orientations": [{"x": 250, "y": 500, "z": z, "dip": 0, "azimuth": 0}]}
    if package is not None:
        s["package"] = package
    return s


FAULT = {"name": "F1", "points": [{"x": 500.0, "y": y, "z": z} for y in (200, 500, 800) for z in (200, 500, 800)],
         "orientations": [{"x": 500, "y": 500, "z": 500, "dip": 90, "azimuth": 90}]}


def _req(packages=(0, 0, 1), offsets=None, relation="erode", names=("cover", "older", "deep")):
    surfaces = [_surface(n, z, p) for n, z, p in zip(names, (800.0, 600.0, 300.0), packages)]
    faults = [] if offsets is None else [dict(FAULT, offsets=list(offsets))]
    return ImplicitModelRequest(extent=[0, 1000, 0, 1000, 0, 1000], surfaces=surfaces, resolution=[10, 10, 10], relation=relation, faults=faults)


def _refused(req):
    try:
        implicit_model(req)
    except HTTPException as exc:
        assert exc.status_code == 400, exc.status_code
        return str(exc.detail)
    raise AssertionError("the request was solved")


def main():
    msg = _refused(_req(offsets=["older", "deep"]))
    assert "F1" in msg and "older" in msg and "cover" in msg, msg
    print("ok a fault aimed at part of a package is refused:", msg)

    msg = _refused(_req(packages=(None, None, None), offsets=["older", "deep"], relation="onlap"))
    assert "cover" in msg, msg
    print("ok the same for part of a conformable stack")

    out = implicit_model(_req(offsets=["deep"]))
    assert out.fault_offsets == {"F1": ["deep"]}, out.fault_offsets
    out = implicit_model(_req(offsets=["cover", "older"]))
    assert sorted(out.fault_offsets["F1"]) == ["cover", "older"], out.fault_offsets
    print("ok a whole package can be chosen")

    msg = _refused(_req(packages=(0, None, None)))
    assert "older" in msg and "deep" in msg and "cover" not in msg, msg
    print("ok a package number on some surfaces only is refused:", msg)

    msg = _refused(_req(names=("cover", "cover", "deep")))
    assert "cover" in msg, msg
    print("ok a surface name used twice is refused (one of the two would be dropped)")

    out = implicit_model(_req())
    assert sorted(s.name for s in out.surfaces) == ["cover", "deep", "older"], [s.name for s in out.surfaces]
    print("ok every surface comes back once")
    print("ALL OK")


if __name__ == "__main__":
    main()
