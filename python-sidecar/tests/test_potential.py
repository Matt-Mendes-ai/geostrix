"""TASKS.csv #321 — acceptance checks for app/geophys/potential.py (run: venv python -m pytest tests -q, or
directly: venv python tests/test_potential.py). These are the #321 panel's own acceptance checks:
  1. forward accuracy against closed-form sphere solutions (gravity gz and magnetic TMI),
  2. gravity sign convention (a DENSE body must give POSITIVE gz, the Bouguer-anomaly convention users
     expect — asserted, because two reviewers could not confirm SimPEG's convention from the docs),
  3. recovery of a synthetic buried block by the inversion, reaching the target misfit,
  4. plan() refuses an oversize run before anything is allocated.
"""
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.geophys import ground_cut, potential as P  # noqa: E402

G_CONST = 6.674e-11


def _grid_stations(n, spacing, z, x0=500000.0, y0=6250000.0):
    xs = x0 + (np.arange(n) - (n - 1) / 2) * spacing
    ys = y0 + (np.arange(n) - (n - 1) / 2) * spacing
    X, Y = np.meshgrid(xs, ys)
    return np.c_[X.ravel(), Y.ravel(), np.full(X.size, z)]


def _sphere_model(mesh, centre_local, radius, value, actv):
    d = np.linalg.norm(mesh.cell_centers - centre_local, axis=1)
    full = np.where(d <= radius, value, 0.0)
    vol_cells = float(np.sum(mesh.cell_volumes[d <= radius]))
    return full[actv], vol_cells


def test_gravity_sphere_and_sign():
    st = _grid_stations(9, 60.0, 1000.0)
    centre = np.array([500000.0, 6250000.0, 700.0])
    req = {"stations": st.tolist(), "mesh": {"coreCell": 10.0, "depth": 450.0, "padCells": 0, "marginCells": 2}}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 10.0, 450.0, pad_cells=0, margin_cells=2)
    mesh = P.build_mesh(spec)
    actv = np.ones(mesh.n_cells, dtype=bool)
    _, sim = P._survey_and_sim("grav", mesh, actv, st - local, {}, "forward_only")
    drho = 0.5  # g/cc
    m, vol = _sphere_model(mesh, centre - local, 80.0, drho, actv)
    pred = sim.dpred(m)  # mGal
    # Point-mass solution for the SAME discretised volume (so this checks the kernel, not voxelisation).
    mass = drho * 1000.0 * vol
    d = st - centre
    r = np.linalg.norm(d, axis=1)
    gz_up_mgal = -G_CONST * mass * d[:, 2] / r ** 3 * 1e5  # upward component of the attraction: negative above a dense body
    rel = np.max(np.abs(pred - gz_up_mgal)) / np.max(np.abs(gz_up_mgal))
    print(f"gravity kernel: SimPEG gz min {pred.min():.4f} mGal, analytic (up-positive) {gz_up_mgal.min():.4f} mGal, max rel err {rel:.4%}")
    assert rel < 0.01
    assert pred.min() < 0 and pred.max() <= 1e-12, "SimPEG gz is up-positive: a dense body gives NEGATIVE raw gz"
    # ...and the job layer must present it in the user's (Bouguer) convention: positive over the dense body.
    plate = {"cx": centre[0], "cy": centre[1], "cz": centre[2], "dipDirection": 90.0, "dip": 90.0,
             "strikeLength": 120.0, "dipExtent": 120.0, "thickness": 120.0, "contrast": 0.5}
    out = P.run_job({"kind": "forward", "method": "grav", "stations": st.tolist(), "plate": plate,
                     "mesh": {"coreCell": 10.0, "depth": 450.0, "padCells": 0}}, lambda e: None, ram_cap_bytes=int(1.5e9))
    user_pred = np.array(out["predicted"])
    print(f"gravity job output (user convention): peak {user_pred.max():.4f} mGal, min {user_pred.min():.4f}")
    assert user_pred.max() > 0 and user_pred.min() >= -1e-12


def test_magnetic_sphere():
    st = _grid_stations(9, 60.0, 1000.0)
    centre = np.array([500000.0, 6250000.0, 700.0])
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 10.0, 450.0, pad_cells=0, margin_cells=2, top_z=990.0)
    mesh = P.build_mesh(spec)
    actv = np.ones(mesh.n_cells, dtype=bool)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only")
    chi = 0.01
    m, vol = _sphere_model(mesh, centre - local, 80.0, chi, actv)
    pred = sim.dpred(m)  # nT
    inc, dec = math.radians(field["inclination"]), math.radians(field["declination"])
    b0 = np.array([math.cos(inc) * math.sin(dec), math.cos(inc) * math.cos(dec), -math.sin(inc)])  # E, N, Up
    moment = chi * vol * field["strength"] * b0  # [nT m^3] * (1/mu0 folded into mu0/4pi below)
    d = st - centre
    r = np.linalg.norm(d, axis=1)[:, None]
    rhat = d / r
    B = (3 * np.sum(moment * rhat, axis=1)[:, None] * rhat - moment) / r ** 3 / (4 * math.pi)
    tmi = B @ b0
    rel = np.max(np.abs(pred - tmi)) / np.max(np.abs(tmi))
    print(f"magnetics: peak predicted {pred.max():.3f} nT, analytic {tmi.max():.3f} nT, max rel err {rel:.4%}")
    assert rel < 0.01


def test_plan_refuses_oversize():
    st = _grid_stations(60, 20.0, 1000.0)  # 3,600 stations
    topo = _grid_stations(40, 40.0, 990.0)
    req = {"kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(),
           "mesh": {"coreCell": 5.0, "depth": 600.0}}
    p = P.plan(req, ram_cap_bytes=int(1.5e9))
    print(f"plan: {p['nData']} data x ~{p['nActiveEst']} active cells = {p['sensitivityBytes'] / 1e9:.1f} GB -> ok={p['ok']}")
    assert not p["ok"] and "GB" in p["reasons"][0]


def test_plan_refuses_station_on_terrain():
    st = _grid_stations(5, 50.0, 1000.0)
    topo = _grid_stations(10, 40.0, 1000.0)  # stations exactly at ground level: zero clearance
    p = P.plan({"kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "mesh": {"coreCell": 25.0, "depth": 200.0}}, int(1.5e9))
    print("plan (stations on the ground):", p["reasons"])
    assert not p["ok"] and "above the terrain" in p["reasons"][0]


def test_inversion_recovers_block():
    rng = np.random.default_rng(3)
    st = _grid_stations(15, 40.0, 1010.0)  # 225 stations, 10 m above flat terrain at 1000
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    base = {"method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
            "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}}
    # Build the "truth" on the same mesh the job will build, then forward-model it with noise.
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only")
    cc = mesh.cell_centers[actv] + local
    true_centre = np.array([500000.0, 6250000.0, 875.0])
    block = (np.abs(cc[:, 0] - true_centre[0]) <= 60) & (np.abs(cc[:, 1] - true_centre[1]) <= 60) & (np.abs(cc[:, 2] - true_centre[2]) <= 50)
    m_true = np.where(block, 0.05, 0.0)
    clean = sim.dpred(m_true)
    std = 1.0 + 0.02 * np.abs(clean)
    dobs = clean + rng.standard_normal(len(clean)) * std
    req = dict(base, kind="inversion", observed=dobs.tolist(), uncertainty={"floor": 1.0, "percent": 2.0},
               reg={"maxIter": 20})
    events = []
    out = P.run_job(req, events.append, ram_cap_bytes=int(1.5e9))
    v = np.array(out["cells"]["value"])
    xyz = np.c_[out["cells"]["x"], out["cells"]["y"], out["cells"]["z"]]
    w = np.clip(v, 0, None)
    top = w >= np.quantile(w, 0.98)
    centroid = (xyz[top] * w[top, None]).sum(0) / w[top].sum()
    err = centroid - true_centre
    print(f"inversion: {out['iterations']} iterations, phi_d {out['phi_d']:.1f} vs target {out['target']:.0f} "
          f"(reached={out['reachedTarget']}), {out['seconds']:.1f} s; centroid error E {err[0]:.1f} N {err[1]:.1f} Z {err[2]:.1f} m "
          f"(core cell 25 m); peak recovered chi {v.max():.4f} vs true 0.05; stages {sorted({e.get('stage') for e in events})}")
    assert out["reachedTarget"]
    assert abs(err[0]) <= 25 and abs(err[1]) <= 25 and abs(err[2]) <= 50


def test_gravity_inversion_recovers_depth_and_mass_4108():
    # TASKS.csv #4108 (Matt: 'results are right') — a dense block under a gravity grid: the inversion's centroid recovers its position and
    # depth, and its size shows as the EXCESS MASS (sum of density contrast x cell volume), which gravity data fix whatever the shape the
    # smooth model takes (Gauss's theorem). Small: 225 stations, 25 m cells.
    rng = np.random.default_rng(7)
    st = _grid_stations(15, 40.0, 1001.0)  # 1 m above flat terrain at 1000 (a ground survey)
    topo = _grid_stations(30, 25.0, 1000.0)
    base = {"method": "grav", "stations": st.tolist(), "topo": topo.tolist(), "stationsOnGround": True, "sensorHeight": 1.0,
            "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("grav", mesh, actv, st - local, {}, "forward_only")
    cc = mesh.cell_centers[actv] + local
    true_centre = np.array([500000.0, 6250000.0, 875.0])
    block = (np.abs(cc[:, 0] - true_centre[0]) <= 60) & (np.abs(cc[:, 1] - true_centre[1]) <= 60) & (np.abs(cc[:, 2] - true_centre[2]) <= 50)
    drho = 0.4  # g/cc
    m_true = np.where(block, drho, 0.0)
    vol_true = float(mesh.cell_volumes[actv][block].sum())
    clean = -sim.dpred(m_true)  # the user's convention (positive over the dense body); SimPEG's gz is up-positive
    std = 0.005 + 0.02 * np.abs(clean)
    dobs = clean + rng.standard_normal(len(clean)) * std
    out = P.run_job(dict(base, kind="inversion", observed=dobs.tolist(), uncertainty={"floor": 0.005, "percent": 2.0}, reg={"maxIter": 20}),
                    lambda e: None, ram_cap_bytes=int(1.5e9))
    c = out["cells"]
    v = np.array(c["value"]); vol = np.array(c["dx"]) * np.array(c["dy"]) * np.array(c["dz"])
    xyz = np.c_[c["x"], c["y"], c["z"]]
    w = np.clip(v, 0, None)
    top = w >= np.quantile(w, 0.98)
    centroid = (xyz[top] * w[top, None]).sum(0) / w[top].sum()
    err = centroid - true_centre
    mass_true = drho * vol_true
    mass_got = float((v * vol).sum())
    print(f"gravity inversion: {out['iterations']} it, reached={out['reachedTarget']}; centroid error E {err[0]:.1f} N {err[1]:.1f} Z {err[2]:.1f} m; "
          f"excess mass {mass_got / mass_true:.3f} x the true block's ({mass_true * 1000:.3g} kg); peak {v.max():.3f} vs {drho} g/cc")
    assert out["reachedTarget"]
    assert abs(err[0]) <= 25 and abs(err[1]) <= 25 and abs(err[2]) <= 50  # one core cell sideways, two in depth
    assert 0.7 <= mass_got / mass_true <= 1.3, "the excess mass (the body's size x contrast) is what gravity data determine"


def test_dip_sweep_ignores_base_level():
    """TASKS.csv #366 — a constant base level in the data (IGRF-removed TMI always has one) must not hide the
    dip: synthetic data from a plate dipping 60 deg plus a 150 nT offset; the sweep must pick 60 and report
    the offset it removed."""
    st = _grid_stations(15, 40.0, 1030.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    plate = {"cx": 500000.0, "cy": 6250000.0, "cz": 880.0, "dipDirection": 90.0, "strikeLength": 300.0,
             "dipExtent": 200.0, "thickness": 40.0, "contrast": 0.05}
    base = {"kind": "forward", "method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
            "mesh": {"coreCell": 20.0, "depth": 400.0, "padCells": 4}}
    truth = P.run_job(dict(base, plates=[dict(plate, dip=60.0)]), lambda e: None, ram_cap_bytes=int(1.5e9))
    observed = (np.array(truth["predicted"]) + 150.0).tolist()
    dips = [20.0, 40.0, 60.0, 80.0]
    out = P.run_job(dict(base, observed=observed, plates=[dict(plate, dip=d) for d in dips]), lambda e: None, ram_cap_bytes=int(1.5e9))
    rms = [r["rmsResidual"] for r in out["runs"]]
    best = dips[int(np.argmin(rms))]
    spread = (max(rms) - min(rms)) / max(rms)
    print(f"dip sweep with a 150 nT base level: residual RMS {[round(x, 2) for x in rms]} -> best {best} deg, "
          f"spread {spread:.0%}, base level removed at 60 deg {out['runs'][2]['baseLevel']:.2f} nT")
    assert best == 60.0
    assert out["runs"][2]["rmsResidual"] < 1e-6 and abs(out["runs"][2]["baseLevel"] - 150.0) < 1e-6
    assert spread > 0.5


def test_thin_plate_keeps_its_volume():
    """TASKS.csv #367 — a plate thinner than a cell must keep its real volume (and a response) at every dip:
    centre-in-plate gave 0 cells for a vertical 10 m plate on 25 m cells and swung +-30% across dips."""
    st = _grid_stations(9, 50.0, 1030.0)
    topo = _grid_stations(24, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    plate = {"cx": 500000.0, "cy": 6250000.0, "cz": 850.0, "dipDirection": 90.0, "strikeLength": 300.0,
             "dipExtent": 200.0, "thickness": 10.0, "contrast": 0.05}
    dips = [10.0, 30.0, 50.0, 70.0, 90.0]
    out = P.run_job({"kind": "forward", "method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
                     "mesh": {"coreCell": 25.0, "depth": 400.0, "padCells": 4}, "plates": [dict(plate, dip=d) for d in dips]},
                    lambda e: None, ram_cap_bytes=int(1.5e9))
    ratios = [r["volumeRatio"] for r in out["runs"]]
    peaks = [float(np.max(np.abs(r["predicted"]))) for r in out["runs"]]
    print(f"thin plate (10 m on 25 m cells): volume ratio by dip {dict(zip(dips, [round(x, 3) for x in ratios]))}; "
          f"peak |TMI| {dict(zip(dips, [round(x, 2) for x in peaks]))} nT; thinnerThanCell={out['runs'][0]['thinnerThanCell']}")
    assert all(abs(x - 1) < 0.08 for x in ratios)
    assert min(peaks) > 0.5
    assert out["runs"][0]["thinnerThanCell"] is True




def test_plan_reports_clearance():
    # TASKS.csv #369 — stations 30 m over flat 100 m terrain -> median/p5 clearance 30 m.
    xs, ys = np.meshgrid(np.linspace(0, 400, 9), np.linspace(0, 400, 9))
    st = np.c_[xs.ravel(), ys.ravel(), np.full(xs.size, 130.0)]
    tx, ty = np.meshgrid(np.linspace(-800, 1200, 21), np.linspace(-800, 1200, 21))
    topo = np.c_[tx.ravel(), ty.ravel(), np.full(tx.size, 100.0)]
    req = {"method": "grav", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(),
           "mesh": {"coreCell": 50, "depth": 300}}
    p = P.plan(req, 4e9)
    assert abs(p["clearance"]["median"] - 30.0) < 1e-6 and abs(p["clearance"]["p5"] - 30.0) < 1e-6
    assert p["stationsOutside"] == 0  # TASKS.csv #4104 — the count the panel shows


def test_plan_counts_stations_outside_4104():
    # TASKS.csv #4104 — 3 of 84 stations beyond the terrain: the warning and the returned count agree (the panel says this one count)
    xs, ys = np.meshgrid(np.linspace(0, 400, 9), np.linspace(0, 400, 9))
    st = np.c_[xs.ravel(), ys.ravel(), np.full(xs.size, 130.0)]
    st = np.r_[st, [[3000.0, 3000.0, 130.0], [3100.0, 3000.0, 130.0], [-2500.0, 0.0, 130.0]]]
    tx, ty = np.meshgrid(np.linspace(-800, 1200, 21), np.linspace(-800, 1200, 21))
    topo = np.c_[tx.ravel(), ty.ravel(), np.full(tx.size, 100.0)]
    p = P.plan({"method": "grav", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "mesh": {"coreCell": 50, "depth": 300}}, 4e9)
    assert p["stationsOutside"] == 3 and p["nData"] == 84
    assert any(r.startswith("3 station(s) lie outside the terrain surface") for r in p["reasons"])


def test_base_level_removal_modes():
    # TASKS.csv #368 — the same removal the inversion applies, checked directly on a plane + constant.
    rng = np.random.default_rng(0)
    x, y = rng.uniform(0, 1000, 50), rng.uniform(0, 1000, 50)
    d = 120.0 + 0.02 * x - 0.01 * y
    A = np.c_[np.ones(50), x, y]
    coef, *_ = np.linalg.lstsq(A, d, rcond=None)
    assert np.allclose(d - A @ coef, 0, atol=1e-9)
    assert abs(coef[0] - 120.0) < 1e-6

def test_inversion_with_offset_and_mean_removal():
    # TASKS.csv #368 — the same block with a +150 nT base level. Removing the mean first lets the positive-
    # bounded inversion fit it; the removed constant and the applied bounds come back for provenance.
    rng = np.random.default_rng(5)
    st = _grid_stations(15, 40.0, 1010.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only")
    cc = mesh.cell_centers[actv] + local
    block = (np.abs(cc[:, 0] - 500000.0) <= 60) & (np.abs(cc[:, 1] - 6250000.0) <= 60) & (np.abs(cc[:, 2] - 875.0) <= 50)
    clean = sim.dpred(np.where(block, 0.05, 0.0))
    std = 1.0 + 0.02 * np.abs(clean)
    dobs = clean + 150.0 + rng.standard_normal(len(clean)) * std
    req = {"method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
           "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}, "kind": "inversion", "observed": dobs.tolist(),
           "uncertainty": {"floor": 1.0, "percent": 2.0}, "reg": {"maxIter": 20}, "baseLevel": "mean"}
    out = P.run_job(req, lambda e: None, ram_cap_bytes=int(1.5e9))
    removed = out["baseLevelRemoved"]
    print(f"offset test: removed {removed['constant']:.1f} (mean of data incl. anomaly), bounds {out['boundsApplied']}, reached={out['reachedTarget']}")
    assert removed["mode"] == "mean" and abs(removed["constant"] - float(np.mean(dobs))) < 1e-6
    assert out["boundsApplied"] == {"lower": 0.0, "upper": None}
    assert abs(float(np.mean(out["observedUsed"]))) < 1e-6
    assert out["reachedTarget"]


def test_drillhole_constraints_pin_cells():
    """TASKS.csv #323 — samples map to the right cells; air / outside samples are counted, not used."""
    import discretize
    mesh = discretize.TensorMesh([np.full(4, 10.0), np.full(4, 10.0), np.full(4, 10.0)], origin=[0, 0, 0])
    actv = mesh.cell_centers[:, 2] < 30  # top layer is "air"
    pts = [[5, 5, 5, 0.02], [6, 6, 6, 0.04],   # same cell -> mean 0.03
           [35, 35, 15, 0.01],                  # another cell
           [5, 5, 35, 0.5],                     # in the air layer
           [500, 5, 5, 0.1],                    # outside the mesh
           [15, 5, 5, -0.01]]                   # negative susceptibility, clipped at lower = 0
    lo, up, mref, hit, rep = P.drillhole_constraints(mesh, actv, np.array(pts, float), 0.005, 0.0, np.inf)
    assert rep["points"] == 6 and rep["outsideMesh"] == 1 and rep["inAirOrInactive"] == 1 and rep["pointsUsed"] == 4
    assert rep["cells"] == 3 and rep["clippedToBounds"] == 1
    act_idx = np.full(mesh.n_cells, -1); act_idx[np.flatnonzero(actv)] = np.arange(actv.sum())
    c0 = act_idx[mesh.point2index([5, 5, 5])]
    assert abs(mref[c0] - 0.03) < 1e-12 and abs(lo[c0] - 0.025) < 1e-12 and abs(up[c0] - 0.035) < 1e-12
    cneg = act_idx[mesh.point2index([15, 5, 5])]
    assert lo[cneg] == 0.0 and up[cneg] == 0.0
    free = ~hit
    assert np.all(lo[free] == 0.0) and np.all(np.isinf(up[free])) and np.all(mref[free] == 0.0)


def test_inversion_with_drillhole_constraints():
    """TASKS.csv #323 — a vertical hole through a buried block, logged with the true susceptibility: the
    model must honour the log (within tolerance) where the hole is, still fit the data, and recover more
    of the true amplitude than the unconstrained smooth model (which underestimates it)."""
    rng = np.random.default_rng(3)
    st = _grid_stations(15, 40.0, 1010.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    base = {"method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
            "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only")
    cc = mesh.cell_centers[actv] + local
    c = np.array([500000.0, 6250000.0, 875.0])
    inb = lambda x, y, z: (abs(x - c[0]) <= 60) & (abs(y - c[1]) <= 60) & (abs(z - c[2]) <= 50)
    m_true = np.where(inb(cc[:, 0], cc[:, 1], cc[:, 2]), 0.05, 0.0)
    clean = sim.dpred(m_true)
    std = 1.0 + 0.02 * np.abs(clean)
    dobs = clean + rng.standard_normal(len(clean)) * std
    hx, hy = c[0] + 10.0, c[1] - 10.0
    hole = [[hx, hy, z, 0.05 if inb(hx, hy, z) else 0.0] for z in np.arange(998.0, 720.0, -4.0)]
    req = dict(base, kind="inversion", observed=dobs.tolist(), uncertainty={"floor": 1.0, "percent": 2.0},
               reg={"maxIter": 20}, constraints={"points": hole, "tolerance": 0.005})
    out = P.run_job(req, lambda e: None, ram_cap_bytes=int(1.5e9))
    rep = out["constraintsApplied"]
    v = np.array(out["cells"]["value"])
    xyz = np.c_[out["cells"]["x"], out["cells"]["y"], out["cells"]["z"]]
    near = (np.abs(xyz[:, 0] - hx) <= 12.5) & (np.abs(xyz[:, 1] - hy) <= 12.5) & (xyz[:, 2] > 720) & (xyz[:, 2] < 998)
    truth_near = np.where(inb(xyz[near, 0], xyz[near, 1], xyz[near, 2]), 0.05, 0.0)
    worst = float(np.max(np.abs(v[near] - truth_near)))
    free = P.run_job(dict(req, constraints=None), lambda e: None, ram_cap_bytes=int(1.5e9))
    vf = np.array(free["cells"]["value"])
    body = inb(xyz[:, 0], xyz[:, 1], xyz[:, 2])
    print(f"constrained: {rep['cells']} cells from {rep['pointsUsed']} samples, worst departure along the hole "
          f"{worst:.4f} (tol 0.005), mean chi in the block {v[body].mean():.4f} vs unconstrained {vf[body].mean():.4f} "
          f"(true 0.05), phi_d {out['phi_d']:.0f}/{out['target']:.0f} reached={out['reachedTarget']}")
    assert rep["cells"] >= 10 and rep["outsideMesh"] == 0
    assert worst <= 0.005 + 1e-6
    assert out["reachedTarget"]
    assert abs(v[body].mean() - 0.05) < abs(vf[body].mean() - 0.05)


def test_octree_plan_is_smaller():
    """TASKS.csv #324 — the octree plan reports its mesh and needs several times fewer active cells."""
    st = _grid_stations(20, 40.0, 1010.0)
    topo = _grid_stations(40, 20.0, 1000.0)
    base = {"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(),
            "field": {"strength": 56000.0, "inclination": 75.0, "declination": 18.0},
            "mesh": {"coreCell": 20.0, "depth": 400.0, "padCells": 6}}
    t = P.plan(base, ram_cap_bytes=int(4e9))
    o = P.plan(dict(base, mesh=dict(base["mesh"], type="octree")), ram_cap_bytes=int(4e9))
    print(f"plan: tensor {t['nActiveEst']} active ({t['sensitivityBytes']/1e6:.0f} MB), octree {o['nActiveEst']} active "
          f"({o['sensitivityBytes']/1e6:.0f} MB), cell sizes {o['octree']['cellSizes']}")
    assert t["meshType"] == "tensor" and o["meshType"] == "octree" and o["ok"]
    assert o["octree"]["tensorActiveEst"] == t["nActiveEst"]
    assert o["nActiveEst"] * 3 < t["nActiveEst"]
    assert 20.0 in o["octree"]["cellSizes"] and 40.0 in o["octree"]["cellSizes"]
    # the forward tool ignores the octree option (its plate code needs the tensor grid)
    assert P.plan(dict(base, kind="forward", mesh=dict(base["mesh"], type="octree")), ram_cap_bytes=int(4e9))["meshType"] == "tensor"


def test_octree_inversion_recovers_block():
    """TASKS.csv #324 — the same buried block as test_inversion_recovers_block, data made on an independent
    FINE tensor mesh, inverted on the octree: the returned core cells tile the core volume exactly (no gaps,
    no overlaps), come in several sizes, and the block is found."""
    rng = np.random.default_rng(3)
    st = _grid_stations(15, 40.0, 1010.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    local = P._local_origin(st)
    tspec = P.mesh_spec(st - local, 12.5, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    tmesh = P.build_mesh(tspec)
    tact = P.active_cells(tmesh, topo - local)
    _, sim = P._survey_and_sim("mag", tmesh, tact, st - local, field, "forward_only")
    cc = tmesh.cell_centers[tact] + local
    true_centre = np.array([500000.0, 6250000.0, 875.0])
    block = (np.abs(cc[:, 0] - true_centre[0]) <= 60) & (np.abs(cc[:, 1] - true_centre[1]) <= 60) & (np.abs(cc[:, 2] - true_centre[2]) <= 50)
    clean = sim.dpred(np.where(block, 0.05, 0.0))
    std = 1.0 + 0.02 * np.abs(clean)
    dobs = clean + rng.standard_normal(len(clean)) * std
    req = {"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
           "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4, "type": "octree"},
           "observed": dobs.tolist(), "uncertainty": {"floor": 1.0, "percent": 2.0}, "reg": {"maxIter": 20}}
    out = P.run_job(req, lambda e: None, ram_cap_bytes=int(1.5e9))
    c = out["cells"]
    v = np.array(c["value"]); xyz = np.c_[c["x"], c["y"], c["z"]]; d = np.c_[c["dx"], c["dy"], c["dz"]]
    core = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)["core"]
    core_vol = (core["x"][1] - core["x"][0]) * (core["y"][1] - core["y"][0]) * (1000.0 - core["z"][0])
    vol = float(np.prod(d, axis=1).sum())
    w = np.clip(v, 0, None)
    top = w >= np.quantile(w, 0.98)
    err = (xyz[top] * w[top, None]).sum(0) / w[top].sum() - true_centre
    print(f"octree inversion: {out['mesh']['nActive']} active ({out['mesh']['cellSizes']} m), {len(v)} core cells in "
          f"{sorted(set(np.round(d[:, 0], 3)))} m; core volume {vol:.0f} vs box below terrain {core_vol:.0f} m3; "
          f"phi_d {out['phi_d']:.0f}/{out['target']:.0f} reached={out['reachedTarget']}; centroid error "
          f"E {err[0]:.1f} N {err[1]:.1f} Z {err[2]:.1f} m; peak chi {v.max():.4f}")
    assert out["mesh"]["type"] == "octree"
    assert len(set(np.round(d[:, 0], 3))) >= 2
    assert abs(vol - core_vol) < 1e-6 * core_vol
    assert out["reachedTarget"]
    assert abs(err[0]) <= 25 and abs(err[1]) <= 25 and abs(err[2]) <= 50
    # TASKS.csv #536 — the iterate at the target, not the overshoot (was 71/225 = 0.32x)
    assert 0.7 <= out["phi_d"] / out["target"] <= 1.05, out["fitChoice"]


def test_octree_settings():
    """TASKS.csv #324 follow-up — the panel's octree settings change the mesh as described, and nonsense is refused."""
    st = _grid_stations(16, 40.0, 1010.0)
    topo = _grid_stations(32, 20.0, 1000.0)
    base = {"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(),
            "field": {"strength": 56000.0, "inclination": 75.0, "declination": 18.0},
            "mesh": {"coreCell": 20.0, "depth": 400.0, "padCells": 6, "type": "octree"}}
    n = lambda depth=400.0, **o: P.plan(dict(base, mesh=dict(base["mesh"], depth=depth, octree=o)), ram_cap_bytes=int(4e9))["nActiveEst"]
    default, more_fine, finest_cap = n(), n(fine=8), n(maxFactor=1)
    # the cap only binds where the model is deep enough for cells to reach it (400 m: 4 x 20 + 4 x 40 m, then
    # 80 m cells fill the rest by the 2:1 balance, so x4 and x8 give the same mesh); at 1000 m it does
    deep4, deep8 = n(depth=1000.0), n(depth=1000.0, maxFactor=8)
    tensor = P.plan(dict(base, mesh=dict(base["mesh"], type="tensor")), ram_cap_bytes=int(4e9))["nActiveEst"]
    print(f"octree settings: default {default}, 8 fine layers {more_fine}, cap 1x {finest_cap}, tensor {tensor} active cells; "
          f"1000 m deep: cap 4x {deep4}, cap 8x {deep8}")
    assert more_fine > default
    assert finest_cap > more_fine
    assert deep8 < deep4
    for bad in ({"fine": 0}, {"fine2": 99}, {"maxFactor": 3}, {"fine": "x"}):
        try:
            n(**bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


def test_drillhole_constraints_octree():
    """TASKS.csv #324 — the drillhole constraints find cells in an octree too."""
    import discretize
    mesh = discretize.TreeMesh([[(10.0, 16)], [(10.0, 16)], [(10.0, 16)]], origin=[0, 0, 0])
    mesh.refine_box(np.array([[0, 0, 80]]), np.array([[80, 80, 160]]), [mesh.max_level], finalize=False)
    mesh.finalize()
    actv = np.ones(mesh.n_cells, dtype=bool)
    pts = np.array([[5, 5, 95, 0.02], [6, 6, 96, 0.04], [150, 150, 20, 0.01], [500, 5, 5, 0.1]], float)
    lo, up, mref, hit, rep = P.drillhole_constraints(mesh, actv, pts, 0.005, 0.0, np.inf)
    c0 = int(mesh.get_containing_cells([5, 5, 95])); c2 = int(mesh.get_containing_cells([150, 150, 20]))
    assert rep["outsideMesh"] == 1 and rep["pointsUsed"] == 3 and rep["cells"] == 2
    assert abs(mref[c0] - 0.03) < 1e-12 and abs(mref[c2] - 0.01) < 1e-12
    assert mesh.h_gridded[c0][0] == 10.0 and mesh.h_gridded[c2][0] > 10.0  # a fine and a coarse cell


def test_octree_support_per_volume():
    """TASKS.csv #506 — support is per unit volume: at the same depth a 50 m octree cell must read about the
    same support as the tensor mesh's 25 m cells (it read ~8x more, the volume ratio, so deep coarse cells
    passed the 'hide below' cutoff)."""
    from app.geophys import potential as P
    rng = np.random.default_rng(3)
    def g(n, sp, z, x0=500000.0, y0=6250000.0):
        xs = x0 + (np.arange(n) - (n - 1) / 2) * sp
        X, Y = np.meshgrid(xs, y0 + (np.arange(n) - (n - 1) / 2) * sp)
        return np.c_[X.ravel(), Y.ravel(), np.full(X.size, z)]
    st, topo = g(15, 40.0, 1010.0), g(30, 25.0, 1000.0)
    r = np.hypot(st[:, 0] - 500000, st[:, 1] - 6250000)
    dobs = rng.standard_normal(len(st)) * 2 + 50 * np.exp(-(r / 100) ** 2)
    med = {}
    for mt in ("octree", "tensor"):
        out = P.run_job({"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(),
                         "field": {"strength": 56000.0, "inclination": 75.0, "declination": 18.0},
                         "mesh": {"coreCell": 25.0, "depth": 400.0, "padCells": 4, "type": mt}, "observed": dobs.tolist(),
                         "uncertainty": {"floor": 2.0, "percent": 0}, "reg": {"maxIter": 2}, "baseLevel": "none"}, lambda e: None, int(1.5e9))
        c = out["cells"]
        x, y, z, s = (np.asarray(c[k]) for k in ("x", "y", "z", "support"))
        band = (np.abs(x - 500000) < 150) & (np.abs(y - 6250000) < 150) & (z > 750) & (z < 800)  # 200-250 m deep
        med[mt] = float(np.median(s[band]))
    print(f"support at 200-250 m: octree {med['octree']:.4f}, tensor {med['tensor']:.4f}")
    assert 0.5 < med["octree"] / med["tensor"] < 2.0, med


def _seen_request(method, cell=100.0, **mesh):
    """A 9 x 9 survey at 100 m over flat ground, cells of the reference cube's size, uneven data (so the percentage part of the error differs by station)."""
    st, topo = _grid_stations(9, 100.0, 1002.0), _grid_stations(9, 400.0, 1000.0)
    r = np.hypot(st[:, 0] - 500000, st[:, 1] - 6250000)
    return {"kind": "inversion", "method": method, "stations": st.tolist(), "topo": topo.tolist(), "baseLevel": "none",
            "field": {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}, "mesh": {"coreCell": cell, "depth": 600.0, "padCells": 3, **mesh},
            "observed": ((80.0 if method == "mag" else 1.0) * np.exp(-(r / 150) ** 2)).tolist(), "uncertainty": {"floor": 2.0 if method == "mag" else 0.02, "percent": 5.0}, "reg": {"maxIter": 1}}


def _run(req):
    return P.run_job(req, lambda e: None, int(1.5e9))


def test_support_is_the_reference_cube_over_the_noise():
    """TASKS.csv #5877 — support = the size of a 100 m cube's own response against the errors, sqrt(sum((response / error)^2)): the same cube as a
    forward model must say so, cell by cell, with the percentage part of the error in it."""
    for method, contrast in (("mag", 0.02), ("grav", 0.2)):
        req = _seen_request(method)
        out = _run(req)
        assert out["supportReference"] == {"side": 100.0, "contrast": contrast}, out.get("supportReference")
        c, std = out["cells"], np.asarray(out["standardDeviation"])
        for i in np.linspace(0, len(c["x"]) - 1, 5).astype(int):
            plate = {"cx": c["x"][i], "cy": c["y"][i], "cz": c["z"][i], "dipDirection": 90.0, "dip": 90.0, "strikeLength": 100.0, "dipExtent": 100.0, "thickness": 100.0, "contrast": contrast}
            own = np.asarray(_run({**req, "kind": "forward", "plate": plate})["predicted"])
            want = float(np.sqrt(np.sum((own / std) ** 2)))
            assert abs(c["support"][i] / want - 1) < 0.01, (method, i, c["support"][i], want)


def test_support_follows_the_noise_not_the_cell():
    """TASKS.csv #5877 — twice the error, half the support; and the ground is seen as well with 50 m cells as with 100 m ones, tensor or octree."""
    req = _seen_request("mag")
    a = _run(req)
    b = _run({**req, "uncertainty": {"floor": 4.0, "percent": 10.0}})
    assert np.allclose(np.asarray(a["cells"]["support"]), 2 * np.asarray(b["cells"]["support"]), rtol=2e-3)
    def at(out, deep):  # under the middle of the survey
        x, y, z, s = (np.asarray(out["cells"][k]) for k in ("x", "y", "z", "support"))
        near = (np.abs(x - 500000) <= 100) & (np.abs(y - 6250000) <= 100) & (np.abs(1000 - z - deep) <= 50)
        return float(np.median(s[near]))
    for mesh in ({"cell": 50.0}, {"cell": 50.0, "type": "octree", "octree": {"fine": 2, "fine2": 2, "maxFactor": 4}}):
        fine = _run(_seen_request("mag", **mesh))
        for deep in (250, 450):
            assert 0.8 < at(fine, deep) / at(a, deep) < 1.25, (mesh, deep, at(fine, deep), at(a, deep))


def test_support_of_a_vector_model():
    """TASKS.csv #5877 — the three components together: never less than a body magnetized along today's field gives, and about as much over most of the
    model (far more only where that body would read next to nothing)."""
    req = _seen_request("mag")
    scalar, vector = _run(req), _run({**req, "magModel": "vector"})
    ratio = np.asarray(vector["cells"]["support"]) / np.asarray(scalar["cells"]["support"])
    assert vector["supportReference"] == scalar["supportReference"] and ratio.min() >= 0.999 and np.median(ratio) < 2, (ratio.min(), np.median(ratio))
    print(f"vector / scalar support: median {np.median(ratio):.2f}")


def test_compact_inversion_is_more_compact():
    """TASKS.csv #769 — the compact (sparse-norm, IRLS) model puts more of the recovered moment inside the true
    block than the smooth one, still fits the data, and the response says which style ran."""
    rng = np.random.default_rng(3)
    st = _grid_stations(15, 40.0, 1010.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only")
    cc = mesh.cell_centers[actv] + local
    c0 = np.array([500000.0, 6250000.0, 875.0])
    block = (np.abs(cc[:, 0] - c0[0]) <= 60) & (np.abs(cc[:, 1] - c0[1]) <= 60) & (np.abs(cc[:, 2] - c0[2]) <= 50)
    clean = sim.dpred(np.where(block, 0.05, 0.0))
    dobs = clean + rng.standard_normal(len(clean)) * (1.0 + 0.02 * np.abs(clean))
    inside = {}
    for style in ("smooth", "compact"):
        out = P.run_job({"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
                         "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}, "observed": dobs.tolist(),
                         "uncertainty": {"floor": 1.0, "percent": 2.0}, "reg": {"maxIter": 20, "style": style}}, lambda e: None, int(1.5e9))
        assert out["style"] == style
        v = np.clip(np.array(out["cells"]["value"]), 0, None)
        x, y, z = (np.asarray(out["cells"][k]) for k in ("x", "y", "z"))
        inb = (np.abs(x - c0[0]) <= 60) & (np.abs(y - c0[1]) <= 60) & (np.abs(z - c0[2]) <= 50)
        inside[style] = float(v[inb].sum() / v.sum())
        print(f"{style}: {out['iterations']} iterations, phi_d {out['phi_d']:.0f} / {out['target']:.0f}, {out['seconds']:.1f} s, "
              f"peak {v.max():.4f} (true 0.05), {100 * inside[style]:.0f}% of the moment inside the block")
        assert out["phi_d"] <= 1.3 * out["target"]
    assert inside["compact"] > 1.5 * inside["smooth"], inside


def test_vector_inversion_finds_a_remanent_body():
    """TASKS.csv #770 — a block magnetised far from the inducing field (inclination -20, declination 90 vs the
    field's 75 / 18): the scalar susceptibility inversion misplaces it; the vector (MVI) inversion puts the
    magnetisation amplitude on the block and recovers its direction. Also: three unknowns per cell in plan(),
    and drillhole constraints refused."""
    rng = np.random.default_rng(5)
    st = _grid_stations(15, 40.0, 1010.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    base = {"method": "mag", "kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
            "mesh": {"coreCell": 25.0, "depth": 300.0, "padCells": 4}, "uncertainty": {"floor": 1.0, "percent": 2.0},
            "reg": {"maxIter": 20}, "baseLevel": "none"}
    local = P._local_origin(st)
    spec = P.mesh_spec(st - local, 25.0, 300.0, pad_cells=4, margin_cells=2, top_z=1000.0)
    mesh = P.build_mesh(spec)
    actv = P.active_cells(mesh, topo - local)
    _, sim = P._survey_and_sim("mag", mesh, actv, st - local, field, "forward_only", "vector")
    cc = mesh.cell_centers[actv] + local
    c0 = np.array([500000.0, 6250000.0, 875.0])
    block = (np.abs(cc[:, 0] - c0[0]) <= 60) & (np.abs(cc[:, 1] - c0[1]) <= 60) & (np.abs(cc[:, 2] - c0[2]) <= 50)
    i, d = np.radians(-20.0), np.radians(90.0)
    u = np.array([np.cos(i) * np.sin(d), np.cos(i) * np.cos(d), -np.sin(i)])
    clean = sim.dpred(np.outer(np.where(block, 0.05, 0.0), u).T.ravel())
    dobs = clean + rng.standard_normal(len(clean)) * (1.0 + 0.02 * np.abs(clean))
    p_s = P.plan(dict(base, observed=dobs.tolist()), int(1.5e9))
    p_v = P.plan(dict(base, observed=dobs.tolist(), magModel="vector"), int(1.5e9))
    assert p_v["sensitivityBytes"] == 3 * p_s["sensitivityBytes"]
    try:
        P.run_job(dict(base, observed=dobs.tolist(), magModel="vector", constraints={"points": [[500000, 6250000, 900, 0.01]], "tolerance": 0.005}), lambda e: None, int(1.5e9))
        raise AssertionError("constraints were accepted")
    except ValueError as e:
        assert "Drillhole constraints" in str(e)
    res = {}
    for mm in ("scalar", "vector"):
        out = P.run_job(dict(base, observed=dobs.tolist(), magModel=mm), lambda e: None, int(1.5e9))
        v = np.clip(np.array(out["cells"]["value"]), 0, None)
        x, y, z = (np.asarray(out["cells"][k]) for k in ("x", "y", "z"))
        inb = (np.abs(x - c0[0]) <= 60) & (np.abs(y - c0[1]) <= 60) & (np.abs(z - c0[2]) <= 50)
        cen = np.array([(x * v).sum(), (y * v).sum(), (z * v).sum()]) / v.sum()
        res[mm] = {"inside": float(v[inb].sum() / v.sum()), "off": float(np.hypot(*(cen[:2] - c0[:2]))), "dz": float(cen[2] - c0[2]), "out": out}
        print(f"{mm}: {out['seconds']:.1f} s, {out['iterations']} it, phi_d {out['phi_d']:.0f} / {out['target']:.0f}, peak {v.max():.4f} (true 0.05), "
              f"{100 * res[mm]['inside']:.0f}% inside, centre {res[mm]['off']:.0f} m off / {res[mm]['dz']:+.0f} m vert, direction {out.get('direction')}")
    out = res["vector"]["out"]
    assert out["magModel"] == "vector" and out["style"] == "vector"
    assert len(out["cells"]["inc"]) == len(out["cells"]["value"]) == len(out["cells"]["dec"])
    dr = out["direction"]
    assert abs(dr["inclination"] - (-20)) <= 25 and min(abs(dr["declinationGrid"] - 90), 360 - abs(dr["declinationGrid"] - 90)) <= 25, dr
    assert dr["angleToInducingField"] > 60 and dr["consistency"] > 0.7, dr
    assert out["boundsApplied"]["upper"] == P.MVI_MAX_AMPLITUDE  # #5494
    assert res["vector"]["inside"] > 2 * res["scalar"]["inside"] and res["vector"]["off"] < 30, res
    assert out["phi_d"] <= 1.6 * out["target"]


def test_geology_model_forward_matches_plate():
    """TASKS.csv #760 — a geology model (cells with a property contrast) on the forward mesh: a box built from
    10 m model cells must give the same response as the plate tool's box of the same size on 20 m mesh cells,
    the base level must be fitted, and the volume must be kept; cells above the terrain must drop out."""
    st = _grid_stations(13, 40.0, 1030.0)
    topo = _grid_stations(30, 25.0, 1000.0)
    field = {"strength": 56000.0, "inclination": 75.0, "declination": 18.0}
    base = {"kind": "forward", "method": "mag", "stations": st.tolist(), "topo": topo.tolist(), "field": field,
            "mesh": {"coreCell": 20.0, "depth": 400.0, "padCells": 4}}
    plate = {"cx": 500000.0, "cy": 6250000.0, "cz": 880.0, "dip": 90.0, "dipDirection": 90.0, "strikeLength": 300.0,
             "dipExtent": 200.0, "thickness": 40.0, "contrast": 0.05}
    ref = np.array(P.run_job(dict(base, plates=[plate]), lambda e: None, ram_cap_bytes=int(1.5e9))["predicted"])
    xs = 500000.0 - 20 + 5 + 10 * np.arange(4)
    ys = 6250000.0 - 150 + 5 + 10 * np.arange(30)
    zs = 780.0 + 5 + 10 * np.arange(20)
    cells = [[x, y, z, 10.0, 10.0, 10.0, 0.05] for x in xs for y in ys for z in zs]
    out = P.run_job(dict(base, model={"cells": cells}, observed=(ref + 150.0).tolist()), lambda e: None, ram_cap_bytes=int(1.5e9))
    pred = np.array(out["predicted"])
    rel = float(np.max(np.abs(pred - ref)) / np.max(np.abs(ref)))
    run = out["runs"][0]
    print(f"geology model forward: {len(cells)} model cells -> {run['modelCells']} mesh cells, max diff to the plate {rel:.2%}, "
          f"volume ratio {run['volumeRatio']:.3f}, base level {run['baseLevel']:.2f} nT, residual {run['rmsResidual']:.3f} nT, r {run['correlation']:.4f}, {out['seconds']:.1f} s")
    assert out["body"] == "model"
    assert rel < 0.03
    assert abs(run["volumeRatio"] - 1) < 0.02
    assert abs(run["baseLevel"] - 150) < 1.0 and run["correlation"] > 0.999
    # the same box raised so its top half is above the ground (terrain at 1000 m): that half is not counted
    up = [[x, y, z + 120.0, 10.0, 10.0, 10.0, 0.05] for x, y, z, *_ in cells]
    r2 = P.run_job(dict(base, model={"cells": up}), lambda e: None, ram_cap_bytes=int(1.5e9))["runs"][0]
    print(f"box straddling the ground: volume ratio {r2['volumeRatio']:.3f}")
    assert 0.35 < r2["volumeRatio"] < 0.65


def test_plan_ground_survey_clearance_2556():
    # TASKS.csv #2556 — a gravimeter 0.5 m above the ground was refused by the 1 m rule in every z mode
    st = _grid_stations(5, 50.0, 1000.5)
    topo = _grid_stations(10, 40.0, 1000.0)
    base = {"kind": "inversion", "stations": st.tolist(), "topo": topo.tolist(), "mesh": {"coreCell": 25.0, "depth": 200.0}}
    clear = lambda p: [r for r in p["reasons"] if "terrain" in r and "outside" not in r]
    assert not clear(P.plan(dict(base, method="grav"), int(1.5e9))), "gravity: no 1 m margin"
    assert not clear(P.plan(dict(base, method="mag", stationsOnGround=True, sensorHeight=0.5), int(1.5e9))), "ground mode: the entered height is the clearance"
    assert clear(P.plan(dict(base, method="mag"), int(1.5e9))), "a magnetometer whose z is its own elevation keeps the 1 m margin"
    hi = _grid_stations(10, 40.0, 1003.0)  # a terrain 3 m above the stations' own ground
    r = clear(P.plan(dict(base, topo=hi.tolist(), method="grav", stationsOnGround=True, sensorHeight=0.5), int(1.5e9)))
    print("plan (ground survey under a higher terrain):", r)
    assert r and "its own ground" in r[0] and "up to 3.0 m" in r[0]


def test_plan_station_ground_vertices_4131():
    # TASKS.csv #4131 — a ground from the stations reaches the engine decimated, so between its nodes the linear surface can sit above a
    # station in a hollow (Blake River: 170 of 504 refused, up to 37.6 m). The panel now adds each station's own ground as an exact point
    # (lib/inversion.js withStationGround); the engine's interpolation must then put every station at its entered height. Synthetic only.
    st = _grid_stations(5, 50.0, 1000.5)
    st[[3, 7, 12], 2] -= 30.0  # three stations in hollows the coarse nodes do not see
    topo = _grid_stations(6, 80.0, 1000.0)
    base = {"kind": "inversion", "method": "grav", "stationsOnGround": True, "sensorHeight": 0.5, "mesh": {"coreCell": 25.0, "depth": 200.0}}
    clear = lambda p: [r for r in p["reasons"] if "terrain" in r and "outside" not in r]
    r = clear(P.plan(dict(base, stations=st.tolist(), topo=topo.tolist()), int(1.5e9)))
    assert r and r[0].startswith("3 station(s) come out below the terrain"), r
    own = st.copy(); own[:, 2] -= 0.5  # each station's own ground
    p = P.plan(dict(base, stations=st.tolist(), topo=np.vstack([topo, own]).tolist()), int(1.5e9))
    print("plan (station ground as vertices):", clear(p), p["clearance"])
    assert not clear(p) and abs(p["clearance"]["min"] - 0.5) < 1e-6


# The response of the blocks themselves, each a rectangular prism, summed: no mesh, no simulation (#5492). stations (n, 3), cells as sent.
def _prisms(st, cells, method, field=None):
    c = np.asarray(cells, dtype=float)
    gz = xx = yy = zz = xy = xz = yz = 0.0
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1):
                x, y, z = (c[:, a] + n * c[:, 3 + a] / 2 - st[:, None, a] for a, n in enumerate((i, j, k)))
                r, s = np.sqrt(x * x + y * y + z * z), i * j * k
                if method == "grav":  # Nagy et al. (2000)
                    gz = gz + s * (x * np.log(y + r) + y * np.log(x + r) - z * np.arctan(x * y / (z * r)))
                else:  # the second derivatives of 1/r over the prism (Blakely 1995)
                    xx, yy, zz = xx + s * np.arctan(y * z / (x * r)), yy + s * np.arctan(x * z / (y * r)), zz + s * np.arctan(x * y / (z * r))
                    xy, xz, yz = xy - s * np.log(r + z), xz - s * np.log(r + y), yz - s * np.log(r + x)
    if method == "grav":
        return (gz * c[:, 6]).sum(axis=1) * 6.6743e-11 * 1000 * 1e5
    i, d = np.radians(field["inclination"]), np.radians(field["declination"])
    u = np.array([np.cos(i) * np.sin(d), np.cos(i) * np.cos(d), -np.sin(i)])
    return -(field["strength"] * c[:, 6] / (4 * np.pi) * (u[0] ** 2 * xx + u[1] ** 2 * yy + u[2] ** 2 * zz + 2 * (u[0] * u[1] * xy + u[0] * u[2] * xz + u[1] * u[2] * yz))).sum(axis=1)


def _brute_contrast(mesh, cells, local, sub):
    """Every sample point against every box: the smallest box that holds it."""
    c = np.asarray(cells, dtype=float)
    c = c[np.argsort(np.prod(c[:, 3:6], axis=1), kind="stable")]
    ctr, half = c[:, :3] - local, c[:, 3:6] / 2
    g = (np.arange(sub) + 0.5) / sub - 0.5
    offs = np.stack(np.meshgrid(g, g, g, indexing="ij"), axis=-1).reshape(-1, 3)
    out = np.zeros(mesh.n_cells)
    for i in range(mesh.n_cells):
        pts = mesh.cell_centers[i] + offs * mesh.h_gridded[i]
        hold = np.all(np.abs(pts[:, None, :] - ctr[None]) <= half[None] + 1e-9, axis=2)
        out[i] = np.where(hold.any(axis=1), c[hold.argmax(axis=1), 6], 0.0).mean()
    return out


def _cube_mesh(n=12, h=25.0):
    import discretize
    return discretize.TensorMesh([[(h, n)], [(h, n)], [(h, n)]], origin=[-n * h / 2, -n * h / 2, -n * h])


def _slab_cells(contrast):
    """A 50 m slab dipping 50 degrees: all in 5 m blocks, and with 20 m parents where a parent is all inside (as mine models are exported)."""
    nrm = np.array([math.sin(math.radians(50)), 0, math.cos(math.radians(50))])
    g = (np.arange(4) + 0.5) * 5 - 10
    off = np.stack(np.meshgrid(g, g, g, indexing="ij"), axis=-1).reshape(-1, 3)
    fine, sub = [], []
    for x in np.arange(-110, 111, 20):
        for y in np.arange(-90, 91, 20):
            for z in np.arange(-190, -29, 20):
                q = np.array([x, y, z]) + off
                w = np.abs((q - np.array([0, 0, -110])) @ nrm) <= 25
                small = [[*r, 5, 5, 5, contrast] for r in q[w].tolist()]
                fine += small
                sub += [[float(x), float(y), float(z), 20, 20, 20, contrast]] if w.all() else small
    return fine, sub


def test_model_of_unequal_cells_5492():
    """TASKS.csv #5492 (Codex inversion review INV-01) — the contrast was looked up at the NEAREST cell centre, which for a point in a big block
    next to small ones is a small one that does not hold it: part of the body was left out. A point takes the box that holds it."""
    st = _grid_stations(9, 50.0, 15.0)
    base = {"kind": "forward", "stations": st.tolist(), "topo": _grid_stations(7, 150.0, 0.0).tolist(), "mesh": {"coreCell": 25, "depth": 300, "padCells": 3}}
    run = lambda cells, **o: P.run_job({**base, "method": "grav", **o, "model": {"cells": cells}}, lambda e: None, ram_cap_bytes=int(1.5e9))["runs"][0]
    run_at = run
    run = lambda cells, **o: run_at([[r[0] + 500000.0, r[1] + 6250000.0, *r[2:]] for r in cells], **o)  # around the stations
    bar = lambda a, b: [[-150 + a / 2, 0, -100, a, 100, 100, 0.35], [150 - b / 2, 0, -100, b, 100, 100, 0.35]]
    ref = run(bar(150, 150))
    for a, b in ((200, 100), (250, 50), (295, 5)):
        r = run(bar(a, b))
        print(f"bar split {a} + {b} m: kept {r['volumeRatio']:.4f}, max diff {np.abs(np.array(r['predicted']) - np.array(ref['predicted'])).max():.2e} mGal")
        assert abs(r["volumeRatio"] - 1) < 1e-9 and np.allclose(r["predicted"], ref["predicted"], rtol=0, atol=1e-9)
    for method, contrast, extra in (("grav", 0.35, {}), ("mag", 0.05, {"field": {"strength": 57000, "inclination": 75, "declination": 18}})):
        fine, sub = _slab_cells(contrast)
        f, s = run(fine, method=method, **extra), run(sub, method=method, **extra)
        d = np.abs(np.array(f["predicted"]) - np.array(s["predicted"])).max() / np.abs(s["predicted"]).max()
        print(f"sub-blocked slab, {method}: {len(fine)} blocks kept {f['volumeRatio']:.3f}, {len(sub)} blocks kept {s['volumeRatio']:.3f}, max diff {d:.1e} of the peak")
        assert abs(s["volumeRatio"] - 1) < 1e-9 and abs(f["volumeRatio"] - 1) < 1e-9 and d < 1e-9 and not s["sampled"]
    # what is lost is said by cause, as shares of what was sent
    up = run([[0, 0, 0, 100, 100, 100, 0.35], [0, 0, -75, 50, 50, 50, 0.35]])
    print("half above the ground:", up["lost"])
    assert up["lost"]["aboveGround"] > 0.4 and up["lost"]["outside"] < 1e-9 and up["lost"]["overlapOrThin"] < 0.01
    deep = run([[0, 0, -100, 100, 100, 100, 0.35], [0, 0, -5000, 100, 100, 100, 0.35]])
    print("half below the mesh:", deep["lost"])
    assert abs(deep["lost"]["outside"] - 0.5) < 1e-6 and deep["lost"]["aboveGround"] < 0.01 and deep["lost"]["overlapOrThin"] < 0.01
    twice = run([[0, 0, -100, 100, 100, 100, 0.35], [0, 0, -100, 100, 100, 100, 0.35]])
    print("the same box twice:", twice["lost"])
    assert abs(twice["lost"]["overlapOrThin"] - 0.5) < 1e-6 and twice["lost"]["aboveGround"] < 0.01 and twice["lost"]["outside"] < 1e-9


def test_model_contrast_lookup_5492():
    mesh, zero = _cube_mesh(), np.zeros(3)
    rng = np.random.default_rng(5492)
    # equal cells with holes between them: exact, against every cubic metre
    small = _cube_mesh(8, 10.0)
    for size in ((20, 20, 20), (30, 20, 5), (10, 10, 1), (7, 9, 4)):
        ctr = np.stack(np.meshgrid(*[np.arange(-60 if a < 2 else -110, 60 if a < 2 else 0, q) + q / 2 for a, q in enumerate(size)], indexing="ij"), axis=-1).reshape(-1, 3)
        ctr = ctr[rng.random(len(ctr)) < 0.3]
        cells = np.c_[ctr, np.tile(size, (len(ctr), 1)), rng.uniform(-0.5, 0.5, len(ctr))]
        near = _cube_mesh(4, 10.0)
        assert np.allclose(P.model_contrast(near, cells, zero), _brute_contrast(near, cells, zero, 10), rtol=0, atol=1e-12), size
    # boxes of every size, some over others: laid by their faces, against every box tried for every cubic metre: the smallest that holds it
    m = 200
    size = np.round(np.exp(rng.uniform(np.log(1), np.log(60), (m, 3))))
    low = np.round(np.c_[rng.uniform(-60, 40, (m, 2)), rng.uniform(-90, -5, m)])
    whole = np.c_[low + size / 2, size, rng.uniform(-0.5, 0.5, m)]
    a, b = P.model_contrast(small, whole, zero), _brute_contrast(small, whole, zero, 10)
    print(f"200 random boxes, exact: max diff to every cubic metre {np.abs(a - b).max():.1e}")
    assert np.allclose(a, b, rtol=0, atol=1e-12)
    # sheets thinner than any sampling keep their volume, wherever they lie (sampled, 5 to 270 % of it)
    for thick in (0.5, 1.0, 2.0, 5.0):
        for z in (-150.0, -151.3):
            sheet = np.array([[x, y, z, 10, 10, thick, 0.1] for x in np.arange(-95, 96, 10.0) for y in np.arange(-95, 96, 10.0)] + [[0, 0, -250, 20, 20, 20, 0.1]])
            kept = (P.model_contrast(mesh, sheet, zero) * mesh.cell_volumes).sum() / (sheet[:, 6] * np.prod(sheet[:, 3:6], axis=1)).sum()
            assert abs(kept - 1) < 1e-9, (thick, z, kept)
    # too many faces: sampled, the same rule
    n = 250
    cells = np.c_[rng.uniform(-130, 130, (n, 2)), rng.uniform(-280, -20, n), np.exp(rng.uniform(np.log(4), np.log(180), (n, 3))), rng.uniform(-0.5, 0.5, n)]
    assert P.model_on_mesh(mesh, cells, zero)[2] is False
    most, P.MAX_PIECES = P.MAX_PIECES, 1000
    try:
        a, _, sampled = P.model_on_mesh(mesh, cells, zero, sub=4)
    finally:
        P.MAX_PIECES = most
    assert sampled is True
    b = _brute_contrast(mesh, cells, zero, 4)
    print(f"250 random boxes, sampled: max diff to trying every box {np.abs(a - b).max():.1e}")
    assert np.allclose(a, b, rtol=0, atol=1e-12)
    # rows of equal blocks shifted against each other (a brick wall)
    wall = np.array([[x + (10 * (k % 2)), y, -150 + 5.0 * k, 20, 100, 5, 0.3] for k in range(20) for x in np.arange(-80, 81, 20.0) for y in (-50.0, 50.0)])
    assert np.allclose(P.model_contrast(_cube_mesh(8), wall, zero), _brute_contrast(_cube_mesh(8), wall, zero, 10), rtol=0, atol=1e-12)
    # an open gap between two boxes stays background
    gap = P.model_contrast(mesh, [[-100, 0, -150, 100, 100, 100, 0.3], [80, 0, -150, 40, 100, 100, 0.3]], zero, sub=5)
    assert (gap[(np.abs(mesh.cell_centers[:, 0]) < 40)] == 0).all()


def test_equal_blocks_against_prisms_5492():
    """The exact placing is the better number for equal blocks too: against the sum of the blocks' own prisms, which knows no mesh. Sampled (as it was),
    a body changed with its block size, and a 1 m vein vanished."""
    field = {"strength": 57000.0, "inclination": 75.0, "declination": 18.0}
    # the prisms themselves, far away: a point mass and a dipole
    far, cube = np.array([[30.0, 40.0, 500.0], [-200.0, 90.0, 450.0]]), [[0, 0, 0, 10, 10, 10, 1.0]]
    r = np.linalg.norm(far, axis=1)
    u = np.array([np.cos(np.radians(75)) * np.sin(np.radians(18)), np.cos(np.radians(75)) * np.cos(np.radians(18)), -np.sin(np.radians(75))])
    assert np.allclose(_prisms(far, cube, "grav"), 6.6743e-11 * 1e6 * far[:, 2] / r ** 3 * 1e5, rtol=1e-6)
    assert np.allclose(_prisms(far, cube, "mag", field), 57000 * 1e3 / (4 * np.pi) * (3 * (far @ u / r) ** 2 - 1) / r ** 3, rtol=1e-6)
    ax = lambda lo, hi, s: np.arange(lo, hi, s) + s / 2
    def blocks(size, keep):
        p = np.stack(np.meshgrid(ax(-120, 120, size[0]), ax(-120, 120, size[1]), ax(-200, 0, size[2]), indexing="ij"), axis=-1).reshape(-1, 3)
        p = p[keep(p)]
        return np.c_[p, np.tile(size, (len(p), 1)), np.ones(len(p))]
    nrm = np.array([math.sin(math.radians(50)), 0, math.cos(math.radians(50))])
    bodies = {"slab, 5 m blocks": blocks((5, 5, 5), lambda p: (np.abs((p - [0, 0, -110]) @ nrm) < 25) & (np.abs(p[:, 1]) < 100) & (p[:, 2] < -20)),
              "box, 20 m blocks": blocks((20, 20, 20), lambda p: (np.abs(p[:, 0]) < 60) & (np.abs(p[:, 1]) < 60) & (np.abs(p[:, 2] + 90) < 45)),
              "vein, 10 x 10 x 1 m blocks": blocks((10, 10, 1), lambda p: (np.abs(p[:, 2] + 40.5) < 0.4) & (np.abs(p[:, 0]) < 100) & (np.abs(p[:, 1]) < 100))}
    st = _grid_stations(9, 40.0, 15.3) - [500000.0 - 1.7, 6250000.0 - 2.6, 0]
    mesh = P.build_mesh(P.mesh_spec(st, 25.0, 300.0, 3, top_z=0.0))
    act = np.ones(mesh.n_cells, dtype=bool)
    for name, c in bodies.items():
        idx = np.arange(mesh.n_cells)
        was = P._paint_cells(mesh, c[:, :3], c[:, 3:6] / 2, c[:, 6], idx, (np.arange(8) + 0.5) / 8 - 0.5)[0]
        now = P.model_contrast(mesh, c, np.zeros(3))
        for method, k, most in (("grav", 0.35, 0.05), ("mag", 0.05, 0.10)):
            true = _prisms(st, np.c_[c[:, :6], k * c[:, 6]], method, field)
            a, b = (np.abs(v - true).max() / np.abs(true).max() for v in P._forward_nonzero(method, mesh, act, st, field, [was * k, now * k]))
            print(f"{name}, {method}: {100 * a:.2f} % of the peak off when sampled, {100 * b:.2f} % exact")
            assert b < most and b < 0.6 * a


def test_model_forward_is_on_a_tensor_mesh_5492():
    """The block model's response is only ever asked on a tensor mesh: an octree in the request is for inversions; and an octree handed in says so."""
    import discretize
    st = _grid_stations(5, 50.0, 15.0)
    req = {"kind": "forward", "method": "grav", "stations": st.tolist(), "topo": _grid_stations(7, 150.0, 0.0).tolist(), "model": {"cells": [[500000, 6250000, -100, 60, 60, 60, 0.35]]}}
    a, b = (P.run_job({**req, "mesh": {"coreCell": 25, "depth": 200, "padCells": 3, "type": t}}, lambda e: None, int(1e9))["runs"][0] for t in ("tensor", "octree"))
    assert a["predicted"] == b["predicted"] and max(a["predicted"]) > 0
    tree = discretize.TreeMesh([[(25.0, 8)]] * 3)
    tree.refine(2)
    try:
        P.model_contrast(tree, [[50, 50, 50, 20, 20, 20, 1.0]], np.zeros(3))
        raise AssertionError("an octree was taken")
    except ValueError as e:
        assert "tensor mesh" in str(e)


def test_model_contrast_speed_5492():
    """800,000 equal blocks, and a sub-blocked model of 700,000, on a 60 x 60 x 30 mesh: seconds."""
    import discretize
    mesh = discretize.TensorMesh([[(25.0, 60)], [(25.0, 60)], [(25.0, 30)]], origin=[-750, -750, -750])
    ax = lambda n, s: (np.arange(n) - (n - 1) / 2) * s
    big = np.stack(np.meshgrid(ax(100, 15.0), ax(100, 15.0), ax(80, 9.0) - 370, indexing="ij"), axis=-1).reshape(-1, 3)
    equal = np.c_[big, np.tile([15.0, 15.0, 9.0], (len(big), 1)), np.full(len(big), 0.1)]
    par = np.stack(np.meshgrid(ax(50, 20.0), ax(50, 20.0), ax(34, 20.0) - 370, indexing="ij"), axis=-1).reshape(-1, 3)
    split = np.abs(par @ np.array([0.7, 0, 0.7]) + 260) < 25
    g = np.array([-7.5, -2.5, 2.5, 7.5])
    off = np.stack(np.meshgrid(g, g, g, indexing="ij"), axis=-1).reshape(-1, 3)
    small = (par[split][:, None, :] + off[None]).reshape(-1, 3)
    mixed = np.r_[np.c_[par[~split], np.full((int((~split).sum()), 3), 20.0), np.full(int((~split).sum()), 0.1)], np.c_[small, np.full((len(small), 3), 5.0), np.full(len(small), 0.1)]]
    for name, cells in (("equal", equal), ("sub-blocked", mixed)):
        t = time.time()
        out = P.model_contrast(mesh, cells, np.zeros(3))
        kept = (out * mesh.cell_volumes).sum() / (cells[:, 6] * np.prod(cells[:, 3:6], axis=1)).sum()
        print(f"{name}: {len(cells)} blocks in {time.time() - t:.1f} s, kept {kept:.4f}")
        assert abs(kept - 1) < 1e-9 and time.time() - t < 90


def test_vector_direction_of_cancelling_cells_5493():
    """TASKS.csv #5493 - directions that cancel give no mean direction and no angle; a coherent reversed body keeps its verdict; a moment is
    magnetisation x volume; a cell without magnetisation has no direction."""
    field = {"inclination": 75.0, "declination": 18.0}
    unit = lambda inc, dec: np.array([np.cos(np.radians(inc)) * np.sin(np.radians(dec)), np.cos(np.radians(inc)) * np.cos(np.radians(dec)), -np.sin(np.radians(inc))])
    summary = lambda v, vol=None: P._direction_summary(np.asarray(v, float), np.linalg.norm(v, axis=1), field, None if vol is None else np.asarray(vol, float))
    a = unit(-20, 90)
    for other in (-a, -0.8 * a):  # consistency 0 and 0.11
        d = summary([a, other])
        assert d["inclination"] is None and d["declinationGrid"] is None and d["angleToInducingField"] is None and d["cells"] == 2, d
    assert summary([a, -a])["consistency"] == 0
    # random directions never pass; a reversed body whose cells scatter by 25 degrees always does, with its direction
    rng = np.random.default_rng(3)
    for n in (20, 160, 2000):
        r = rng.standard_normal((n, 3)); r /= np.linalg.norm(r, axis=1)[:, None]
        assert summary(r)["inclination"] is None
        body = -unit(75, 18) + np.tan(np.radians(25)) * rng.standard_normal((n, 3)) / np.sqrt(2); body /= np.linalg.norm(body, axis=1)[:, None]
        d = summary(body)
        assert d["consistency"] > 0.7 and d["angleToInducingField"] > 165, d
    # a 50 m cell carries eight times a 25 m one
    b = unit(60, 0)
    even, weighted = summary([a, b]), summary([a, b], [25.0 ** 3, 50.0 ** 3])
    m = a + 8 * b
    assert abs(weighted["inclination"] - np.degrees(np.arcsin(-m[2] / np.linalg.norm(m)))) < 0.06 and abs(even["inclination"] - weighted["inclination"]) > 10
    c = P._direction_columns(np.array([a, np.zeros(3)]), np.array([True, True, False]), np.array([True, True, True]), 3)
    assert c["inc"] == [-20.0, None, None] and c["dec"] == [90.0, None, None], c


def test_inversion_records_5494():
    """TASKS.csv #5494 - the plane removed is reported at the stations' centre; the matrix limit holds for the true cell count, not the
    estimate; the vector inversion's amplitude limit is recorded."""
    rng = np.random.default_rng(1)
    st = _grid_stations(8, 50.0, 1010.0) + [730.0, 640.0, 0.0]
    x, y = st[:, 0], st[:, 1]
    plane = 10.0 + 0.004 * (x - x.mean()) - 0.003 * (y - y.mean())
    # a slope: the estimate of the cells below ground is not the count
    topo = _grid_stations(30, 40.0, 0.0) + [730.0, 640.0, 0.0]
    topo[:, 2] = 1000.0 - 0.35 * np.abs(topo[:, 0] - x.mean())
    base = {"method": "grav", "kind": "inversion", "stations": st.tolist(), "observed": (plane + 0.01 * rng.standard_normal(len(st))).tolist(), "topo": topo.tolist(),
            "mesh": {"coreCell": 50.0, "depth": 200.0, "padCells": 3}, "uncertainty": {"floor": 0.02, "percent": 0.0}, "reg": {"maxIter": 2}, "baseLevel": "plane"}
    cap = int(1.5e9)
    out = P.run_job(dict(base), lambda e: None, cap)
    b = out["baseLevelRemoved"]
    assert abs(b["atStationsCentre"] - 10.0) < 0.01 and abs(b["constant"] - 10.0) > 0.3, b
    again = b["constant"] + b["perMetreX"] * (x - b["origin"][0]) + b["perMetreY"] * (y - b["origin"][1])
    assert np.abs(np.asarray(base["observed"]) - again - np.asarray(out["observedUsed"])).max() < 1e-9
    est, true = P.plan(dict(base), cap)["nActiveEst"], out["mesh"]["nActive"]
    print(f"cells below ground: {est} estimated, {true} counted")
    assert est < true
    between = len(st) * 4 * (est + true) // 2
    assert P.plan(dict(base), between)["ok"]
    try:
        P.run_job(dict(base), lambda e: None, between)
        raise AssertionError("a matrix above the limit was made")
    except ValueError as e:
        assert "sensitivity matrix would need" in str(e)
    assert P.MVI_MAX_AMPLITUDE == 10.0


def test_start_refusal_keeps_every_reason():
    """TASKS.csv #5910 - through the route itself: a run refused for a station off the terrain and for its memory gives both, the memory one last (the
    app writes that one in its own language from `limit`)."""
    import json
    from app import jobs as J, main as M
    st = _grid_stations(13, 40.0, 1030.0).tolist()
    st[0][0] -= 5000.0
    req = {"kind": "inversion", "method": "mag", "observed": [0.0] * len(st), "uncertainty": {"floor": 2.0, "percent": 0}, "stations": st, "topo": _grid_stations(30, 25.0, 1000.0).tolist(), "field": {"strength": 56000.0, "inclination": 75.0, "declination": 18.0},
           "mesh": {"coreCell": 20.0, "depth": 400.0, "padCells": 4}}
    keep = J.memory_limits
    try:
        J.memory_limits = lambda: {"matrix": int(1e6), "run": int(500e6), "matrixBy": "free", "matrixCeiling": int(1.5e9), "total": 8 * 2 ** 30, "free": int(1e9)}
        body = json.loads(M.start_job({"jobKind": "potential", "request": req}).body)
    finally:
        J.memory_limits = keep
    assert len(body["reasons"]) == 2 and "outside the terrain" in body["reasons"][0] and "memory" in body["reasons"][1] and body["limit"], body
    assert body["detail"] == " ".join(body["reasons"])


# TASKS.csv #6083 — a magnetic sensor beside the ground: the cells there end at the ground (ground_cut.py)

FIELD_6083 = {"strength": 57000.0, "inclination": 74.0, "declination": 18.0}


def _hill(x, y, relief, base=1003.0):
    a, b = np.asarray(x) - 500000.0, np.asarray(y) - 6250000.0
    h = np.sin(2 * np.pi * (a + 0.35 * b) / 520 + 0.6) * np.cos(2 * np.pi * (b - 0.2 * a) / 610 - 0.4) + 0.28 * np.sin(2 * np.pi * (a - b) / 230 + 1.1) * np.cos(2 * np.pi * (a + b) / 190)
    return base + relief * (h / 2.3 + 0.5)


def _survey_6083(height, relief, base=1003.0, cell=25.0, mesh="tensor", half=200, step=50, scatter=6.0, node=12.5, **more):
    """stations a few metres off a grid (or on it: scatter 0), draped `height` above the hill"""
    g, t = np.arange(-half, half + 1, step, dtype=float), np.arange(-half - 500, half + 501, node)
    rng = np.random.default_rng(6083)
    x, y = (a.ravel() for a in np.meshgrid(500000 + g, 6250000 + g, indexing="ij"))
    x, y = x + rng.uniform(-scatter, scatter, len(x)), y + rng.uniform(-scatter, scatter, len(y))
    tx, ty = (a.ravel() for a in np.meshgrid(500000 + t, 6250000 + t, indexing="ij"))
    return {"method": "mag", "kind": "inversion", "stationsDraped": True, "field": FIELD_6083, "uncertainty": {"floor": 2.0, "percent": 0}, "reg": {"maxIter": 15},
            "stations": np.c_[x, y, _hill(x, y, relief, base) + height].tolist(), "topo": np.c_[tx, ty, _hill(tx, ty, relief, base)].tolist(),
            "mesh": {"coreCell": cell, "depth": 200.0, "padCells": 4, "type": mesh}, **more}


def _mesh_6083(req):
    st = np.asarray(req["stations"])
    local = P._local_origin(st)
    s, topo = st - local, P._topo_local(req, local)
    mesh = P._octree_from_req(req, s, topo)[0] if req["mesh"]["type"] == "octree" else P.build_mesh(P.mesh_spec(s, req["mesh"]["coreCell"], req["mesh"]["depth"], 4, top_z=topo[:, 2].max()))
    return mesh, P.active_cells(mesh, topo), s, topo, local


def _clear(mesh, actv, cut, s):
    """how far the nearest rock is from each sensor; 0 or less: the sensor is in it"""
    cc, h, _ = cut.geometry(mesh)
    lo, hi = (cc - h / 2)[actv], (cc + h / 2)[actv]
    return np.array([np.maximum(lo - p, p - hi).max(axis=1).min() for p in s])


def _hill_tmi(req, relief, base, chi, deep=800.0, half=400.0):
    """the anomaly of an evenly magnetic hill (a square of it, from `deep` up to the ground), summed over columns that get narrower toward a sensor"""
    st = np.asarray(req["stations"])
    s = st - [500000.0, 6250000.0, 0.0]
    total = np.zeros(len(s))
    g = np.arange(-half, half, 10.0) + 5.013  # no column's edge under a sensor: the closed form has no value there
    for n, p in enumerate(s):
        x, y = (a.ravel() for a in np.meshgrid(g, g, indexing="ij"))
        w = np.full(len(x), 10.0)
        for size in (5.0, 2.5, 1.25, 0.625):  # split those near this sensor
            near = np.hypot(x - p[0], y - p[1]) < 5 * size
            q = size / 2
            x = np.r_[x[~near], (x[near][:, None] + [-q, -q, q, q]).ravel()]
            y = np.r_[y[~near], (y[near][:, None] + [-q, q, -q, q]).ravel()]
            w = np.r_[w[~near], np.repeat(w[near] / 2, 4)]
        top = _hill(x + 500000, y + 6250000, relief, base)
        total[n] = _prisms(p[None, :], np.c_[x, y, (top + deep) / 2, w, w, top - deep, np.full(len(x), chi)], "mag", FIELD_6083)[0]
    return total


def test_cut_cells_are_simpegs_prisms_6083():
    """A whole cell sent through the cut cells' own kernel is SimPEG's column, for a susceptibility and for the three components of a vector model."""
    for kind in ("tensor", "octree"):
        mesh, actv, s, _, _ = _mesh_6083(_survey_6083(2, 100, mesh=kind))
        some = np.flatnonzero(actv)[::1500]
        only = np.zeros(mesh.n_cells, dtype=bool)
        only[some] = True
        whole = ground_cut.Cut(some, mesh.cell_centers[some, 2] + mesh.h_gridded[some, 2] / 2)
        for vector in (False, True):
            G = P._survey_and_sim("mag", mesh, only, s, FIELD_6083, "ram", "vector" if vector else "scalar")[1].G
            off = np.abs(np.hstack(ground_cut.tmi_columns(mesh, whole, s, FIELD_6083, vector)) - G).max() / np.abs(G).max()
            print(f"{kind}, {'vector' if vector else 'scalar'}: {off:.1e} of the largest value off SimPEG's")
            assert off < 1e-6


def test_no_sensor_in_the_rock_6083():
    """Hills at 2, 20 and 40 m, flat ground at 1003 and 1015 m, stations on the cells' own edges, both meshes: no sensor is in the rock afterwards, a cell
    keeps its bottom face, no column has a gap, and a survey clear of the rock gets the very same cells back."""
    for kind in ("tensor", "octree"):
        for relief, base, height, scatter, inside in ((100, 1003, 2, 6, True), (100, 1003, 20, 6, None), (100, 1003, 40, 6, False), (250, 1003, 2, 6, True), (0, 1015, 2, 6, True),
                                                      (100, 1003, 2, 0, True), (0, 1015, 2, 0, True), (0, 1003, 2, 6, False), (0, 1015, 40, 6, False)):
            mesh, actv, s, topo, _ = _mesh_6083(_survey_6083(height, relief, base, mesh=kind, scatter=scatter))
            was = _clear(mesh, actv, ground_cut.Cut(), s)
            act, cut = ground_cut.cut_beside_sensors(mesh, actv, topo, s, 25.0)
            now = _clear(mesh, act, cut, s)
            print(f"{kind}, relief {relief} on {base} m, {height} m up: {(was <= 0).sum()} of {len(s)} sensors in the rock, {(now <= 0).sum()} after, the nearest {now.min():.1f} m from it; {len(cut.cells)} cells cut, {cut.removed} out")
            assert now.min() > 0.5 * min(height, 5) and (inside is None or (was <= 0).any() == inside)
            if relief == 0 and not inside:
                assert act is actv and not cut and cut.geometry(mesh)[0] is mesh.cell_centers
                continue
            cc, h, vol = cut.geometry(mesh)
            assert np.allclose((cc - h / 2)[:, 2], (mesh.cell_centers - mesh.h_gridded / 2)[:, 2]) and np.allclose(vol, h.prod(axis=1)) and (h[cut.cells, 2] >= 0.02 * 25 - 1e-9).all()
            above = mesh.cell_centers[cut.cells] + [0, 0, 25.0]  # nothing stands on a cut cell
            at = np.asarray(mesh.get_containing_cells(above)) if kind == "octree" else np.ravel_multi_index([np.clip(np.searchsorted(n, above[:, i]) - 1, 0, len(n) - 2) for i, n in
                                                                                                          enumerate((mesh.nodes_x, mesh.nodes_y, mesh.nodes_z))], tuple(len(q) for q in mesh.h), order="F", mode="clip")
            over = above[:, 2] < mesh.nodes_z[-1] if kind == "tensor" else np.ones(len(above), dtype=bool)
            assert not act[at[over & (at != cut.cells)]].any()


def test_magnetic_hill_forward_6083():
    """The forward tool under an evenly magnetic hill, against the sum of its fine columns. It was 91 nT off 2 m up, where the hill varies by about 50.
    On FLAT, evenly magnetic ground whole cells are only a constant off, which the base level takes; the cut beside each sensor leaves up to 6 nT there."""
    for relief, base, height, scatter, most in ((100, 1003, 2, 6, 40), (100, 1003, 20, 6, 12), (100, 1003, 40, 6, 8), (100, 1003, 2, 0, 40), (20, 1015, 2, 6, 20), (0, 1015, 2, 6, 8), (0, 1003, 2, 6, 1)):
        req = _survey_6083(height, relief, base, scatter=scatter, half=150)
        true = _hill_tmi(req, relief, base, 0.005)
        req.update(kind="forward", model={"cells": [[500000, 6250000, 1000, 800, 800, 400, 0.005]]})
        keep, errors = ground_cut.cut_beside_sensors, []
        for how in (keep, lambda mesh, actv, *a: (actv, ground_cut.Cut())):
            ground_cut.cut_beside_sensors = how
            try:
                out = P.run_job(dict(req), lambda e: None, int(1e9))
            finally:
                ground_cut.cut_beside_sensors = keep
            assert np.isfinite(out["predicted"]).all()
            r = np.asarray(out["predicted"]) - true
            errors.append(float(np.std(r)))
            lost = out["runs"][0]["lost"]
            assert abs(out["runs"][0]["volumeRatio"] + lost["aboveGround"] + lost["outside"] + lost["overlapOrThin"] - 1) < 1e-6
        print(f"magnetic hill, relief {relief} on {base} m, {height} m up{', on the cell edges' if not scatter else ''}: {errors[0]:.1f} nT off, {errors[1]:.1f} with whole cells; the hill varies by {np.std(true):.1f}")
        assert errors[0] < most and (relief == 0 or errors[0] < errors[1])


def _block_data(req, chi=0.05):
    s = np.asarray(req["stations"])
    return _prisms(s, [[500010.0, 6250020.0, 880.0, 100.0, 100.0, 100.0, chi]], "mag", FIELD_6083)


def test_a_millimetre_changes_nothing_6083():
    """Codex's case: 25 stations over flat ground, 60 m cells whose top is 20 m above it. A sensor 1 mm higher, where the cell's top was, changed the
    whole model by 60 %; and nothing jumps where the cut begins, 60 m from the cell."""
    st = _grid_stations(5, 100.0, 0.0)
    topo = _grid_stations(21, 60.0, 1000.0).tolist()
    clean = _prisms(st + [0, 0, 1020.0], [[500000.0, 6250000.0, 850.0, 120.0, 120.0, 120.0, 0.05]], "mag", FIELD_6083)
    model = {}
    for z in (1020.0, 1020.001, 1079.9, 1080.1):
        req = {"kind": "inversion", "method": "mag", "stations": (st + [0, 0, z]).tolist(), "topo": topo, "field": FIELD_6083, "observed": clean.tolist(), "uncertainty": {"floor": 3.0, "percent": 0},
               "mesh": {"coreCell": 60.0, "depth": 280.0, "padCells": 4}, "reg": {"maxIter": 15}}
        model[z] = P.run_job(req, lambda e: None, int(1e9))["cells"]["value"]
    for a, b, most in ((1020.0, 1020.001, 0.1), (1079.9, 1080.1, 2.0)):
        moved = 100 * np.linalg.norm(np.subtract(model[a], model[b])) / np.linalg.norm(model[a])
        print(f"sensors {a} -> {b} m: the model changes by {moved:.3f} %")
        assert moved < most


def test_inversions_beside_the_ground_6083():
    """Both meshes, the vector model and stations on the cells' edges: the runs fit, the cut cells come back as cut, and the body is not pushed down."""
    for kind, more, scatter in (("tensor", {}, 6), ("octree", {}, 6), ("tensor", {}, 0), ("tensor", {"magModel": "vector"}, 6)):
        req = _survey_6083(2, 100, mesh=kind, half=150, scatter=scatter, **more)
        req["observed"] = (_block_data(req) + np.random.default_rng(1).normal(0, 2, len(req["stations"]))).tolist()
        out = P.run_job(req, lambda e: None, int(1.5e9))
        c = {k: np.asarray(v) for k, v in out["cells"].items() if k in ("x", "y", "z", "dx", "dy", "dz", "value", "support")}
        cut = c["dz"] < c["dx"] - 1e-6
        bottom = c["z"] - c["dz"] / 2
        lift = (bottom / 25.0) % 1
        sure = c["value"] >= 0.5 * c["value"].max()
        depth = float(np.average(c["z"][sure], weights=c["value"][sure] * (c["dx"] * c["dy"] * c["dz"])[sure]))
        print(f"{kind}{' vector' if more else ''}{', on the edges' if not scatter else ''}: {out['mesh']['cutAtGround']} cut cells, {out['mesh']['takenOut']} out, phi_d {out['phi_d']:.0f} of {out['target']:.0f}, centre {depth - 880:+.0f} m")
        assert out["reachedTarget"] and np.isfinite(c["value"]).all() and np.isfinite(c["support"]).all() and np.isfinite(out["predicted"]).all()
        assert cut.sum() == out["mesh"]["cutAtGround"] > 50 and np.minimum(lift, 1 - lift).max() < 1e-6 and abs(depth - 880) < 35
        s = np.asarray(req["stations"])
        for p in s:  # the cells as returned, not the engine's own
            assert np.maximum.reduce([np.abs(p[0] - c["x"]) - c["dx"] / 2, np.abs(p[1] - c["y"]) - c["dy"] / 2, np.abs(p[2] - c["z"]) - c["dz"] / 2]).min() > 1


def test_bodies_at_the_ground_6083():
    """A plate and a block model that come to surface beside the sensors: a cut cell holds what is in it, and what the ground cut off is said to be above it."""
    req = _survey_6083(2, 0, 1015, half=150)
    req.update(kind="forward", mesh=dict(req["mesh"]))
    plate = {"cx": 500000, "cy": 6250000, "cz": 957.5, "strike": 0, "dip": 90, "dipDirection": 90, "strikeLength": 200, "dipExtent": 100, "thickness": 50, "contrast": 0.05}  # its top 7.5 m under the ground
    a = P.run_job({**req, "plate": plate}, lambda e: None, int(1e9))
    true = _prisms(np.asarray(req["stations"]), [[500000, 6250000, 957.5, 50, 200, 100, 0.05]], "mag", FIELD_6083)
    b = P.run_job({**req, "model": {"cells": [[500000, 6250000, 960, 40, 200, 100, 0.05], [500000, 6250000, 1020, 40, 200, 20, 0.05]]}}, lambda e: None, int(1e9))  # and 10 m of it over the ground's level
    lost = b["runs"][0]["lost"]
    print(f"plate: {a['runs'][0]['volumeRatio']:.3f} of its volume, {100 * np.abs(np.subtract(a['predicted'], true)).max() / np.abs(true).max():.0f} % of the peak off; blocks: {lost}")
    assert abs(a["runs"][0]["volumeRatio"] - 1) < 0.03 and np.abs(np.subtract(a["predicted"], true)).max() < 0.2 * np.abs(true).max()
    assert abs(lost["aboveGround"] - 1 / 8) < 0.02 and lost["outside"] < 0.02 and abs(lost["overlapOrThin"]) < 1e-6


def test_gravity_is_left_alone_6083():
    req = _survey_6083(2, 100, half=100)
    req.update(method="grav", observed=[0.0] * 25, uncertainty={"floor": 0.02, "percent": 0})
    keep = ground_cut.cut_beside_sensors
    ground_cut.cut_beside_sensors = None  # not even asked
    try:
        out = P.run_job(req, lambda e: None, int(1e9))
    finally:
        ground_cut.cut_beside_sensors = keep
    assert out["mesh"]["cutAtGround"] == 0 and np.allclose(out["cells"]["dz"], 25.0)


def test_cut_time_and_memory_6083():
    """2,401 stations 2 m over a hill: a few seconds, and little beside the matrix it goes into."""
    import time
    import tracemalloc
    mesh, actv, s, topo, _ = _mesh_6083(_survey_6083(2, 100, half=600, step=25))
    _ = ground_cut.tmi_columns(mesh, ground_cut.Cut([0], [mesh.nodes_z[1]]), s[:1], FIELD_6083)  # compiled once a run
    tracemalloc.start()
    t0 = time.time()
    act, cut = ground_cut.cut_beside_sensors(mesh, actv, topo, s, 25.0)
    t1 = time.time()
    columns = ground_cut.tmi_columns(mesh, cut, s, FIELD_6083)[0]
    t2, peak = time.time(), tracemalloc.get_traced_memory()[1]
    tracemalloc.stop()
    matrix = len(s) * int(act.sum()) * 4
    print(f"{len(s)} stations, {len(cut.cells)} cut cells: found in {t1 - t0:.1f} s, computed in {t2 - t1:.1f} s, {peak / 1e6:.0f} MB at most beside a {matrix / 1e6:.0f} MB matrix")
    assert len(s) == 2401 and columns.shape == (2401, len(cut.cells)) and t2 - t0 < 60 and peak < 0.5 * matrix


def test_outer_cells_part_6084():
    """What the cells that do not come back add: with the returned cells' own part it is the predicted value. Magnetic (scalar, vector, octree, some cells cut) and gravity."""
    for name, more in (("magnetic", {}), ("vector", {"magModel": "vector"}), ("octree", {"mesh": "octree"}), ("gravity", {"method": "grav"})):
        req = _survey_6083(2, 60, **more)
        method, vector = req["method"], req.get("magModel") == "vector"
        st = np.asarray(req["stations"])
        s = st - st.mean(axis=0)
        obs = 40 * np.exp(-(s[:, 0] ** 2 + s[:, 1] ** 2) / 2 / 80.0 ** 2) + 30
        req.update(observed=(obs if method == "mag" else obs / 50).tolist(), reg={"maxIter": 4}, uncertainty={"floor": 2.0 if method == "mag" else 0.04, "percent": 0})
        out = P.run_job(req, lambda e: None, int(4e9))
        part, pred = np.array(out["outerPredicted"]), np.array(out["predicted"])
        c = {k: np.array(v, dtype=float) for k, v in out["cells"].items()}
        o = np.array(out["localOrigin"])
        lo, hi = [np.c_[c["x"] + a * c["dx"] / 2 - o[0], c["y"] + a * c["dy"] / 2 - o[1], c["z"] + a * c["dz"] / 2 - o[2]] for a in (-1, 1)]
        own = _prisms_6084(method, lo, hi, c, st - o, vector)
        print(f"{name}: outer cells add {np.abs(part).mean():.3g} of {np.abs(pred).mean():.3g}; largest difference {np.abs(own + part - pred).max():.2g}")
        assert np.abs(own + part - pred).max() < 0.001 * np.abs(pred).max(), name
        assert out["mesh"]["nActive"] > out["mesh"]["nCoreActive"] and len(part) == len(pred)


def _prisms_6084(method, lo, hi, c, s, vector):
    """The anomaly of the returned cells alone, as a user of the exported files would work it out: choclo's prisms, one by one."""
    from choclo.prism import magnetic_field, gravity_u
    f = FIELD_6083
    unit = lambda inc, dec: np.stack([np.cos(np.radians(inc)) * np.sin(np.radians(dec)), np.cos(np.radians(inc)) * np.cos(np.radians(dec)), -np.sin(np.radians(inc))], axis=-1)
    out = np.zeros(len(s))
    if method == "grav":
        for i, p in enumerate(s):
            out[i] = -sum(v * gravity_u(*p, a[0], b[0], a[1], b[1], a[2], b[2], 1000.0) for a, b, v in zip(lo, hi, c["value"])) * 1e5
        return out
    t = unit(f["inclination"], f["declination"])
    m = unit(np.nan_to_num(c["inc"]), np.nan_to_num(c["dec"])) if vector else np.tile(t, (len(lo), 1))
    m = m * (c["value"] * f["strength"] * 1e-9 / (4e-7 * np.pi))[:, None]
    for i, p in enumerate(s):
        out[i] = sum(float(np.dot(magnetic_field(*p, a[0], b[0], a[1], b[1], a[2], b[2], *q), t)) for a, b, q in zip(lo, hi, m)) * 1e9
    return out


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            fn()
    print("ALL PASSED")
