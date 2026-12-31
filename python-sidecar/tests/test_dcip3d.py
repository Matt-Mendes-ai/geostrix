"""TASKS.csv #643 — 3D DC/IP inversion checks (run: venv python tests/test_dcip3d.py).
1. ReciprocalDC3D (one solve per electrode) predicts exactly what SimPEG's own Simulation3DNodal predicts and has the
   same sensitivity matrix, for pole-dipole and dipole-dipole readings, on a model that is not uniform.
2. run_job on three pole-dipole lines over a conductive, chargeable block (10 ohm.m, 50 mV/V in 100 ohm.m, 0 mV/V)
   with 3 % noise: the DC fit reaches its target, the lowest resistivity and the highest chargeability lie in or next
   to the block, and the flat-ground geometric factor path gives the same answer as the draped one on flat ground.
3. TASKS.csv #929: the per-reading floors of the files' error columns raise each reading's floor (request order ->
   survey order), as the 2D inversion does (#683).
"""
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.geophys import dcip3d as D  # noqa: E402

LINES_Y = (0.0, 100.0, 200.0)
X = np.arange(0.0, 501.0, 25.0)  # 21 electrodes per line, 25 m apart
GROUND = 1000.0


def _readings(dipole=False):
    rows, chain = [], []
    for y in LINES_Y:
        for i, xa in enumerate(X):
            for n in range(1, 6):
                if dipole:
                    j = i + 1 + n
                    if j + 1 >= len(X):
                        continue
                    a, b, m, nn = xa, X[i + 1], X[j], X[j + 1]
                    rows.append([a, y, GROUND, b, y, GROUND, m, y, GROUND, nn, y, GROUND]); chain.append([a, b, m, nn])
                else:
                    j = i + n
                    if j + 1 >= len(X):
                        continue
                    a, m, nn = xa, X[j], X[j + 1]
                    rows.append([a, y, GROUND, None, None, None, m, y, GROUND, nn, y, GROUND]); chain.append([a, None, m, nn])
    return rows, chain


def _req(rows, chain, **kw):
    return {"readings": rows, "chain": chain, "rho": [100.0] * len(rows), "uncertainty": {"percent": 3, "floor": 0.0},
            "topo": [[x, y, GROUND] for x in np.arange(-300, 801, 100) for y in np.arange(-300, 501, 100)],
            "mesh": {"core": 25.0, "depth": 150.0}, "maxIter": 15, "geometricFactor": "draped", **kw}


def _block(mesh, active):
    cc = mesh.cell_centers[active]
    return (cc[:, 0] > 200) & (cc[:, 0] < 300) & (cc[:, 1] > 50) & (cc[:, 1] < 150) & (cc[:, 2] < GROUND - 25) & (cc[:, 2] > GROUND - 100)


def _surveys(dc, mesh, active, rows):
    from simpeg.electromagnetics.static.utils import generate_survey_from_abmn_locations
    r = np.asarray([[np.nan if v is None else v for v in row] for row in rows], dtype=float)
    a, b, m, n = r[:, 0:3], r[:, 3:6], r[:, 6:9], r[:, 9:12]
    b = np.where(np.isnan(b), a, b); n = np.where(np.isnan(n), m, n)
    _, order = generate_survey_from_abmn_locations(locations_a=a, locations_b=b, locations_m=m, locations_n=n, data_type="apparent_resistivity", output_sorting=True)
    s = generate_survey_from_abmn_locations(locations_a=a[order], locations_b=b[order], locations_m=m[order], locations_n=n[order], data_type="apparent_resistivity")
    s.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)
    s.set_geometric_factor()
    return s, np.asarray(order)


def test_reciprocal_matches_simpeg():
    from simpeg import maps
    from simpeg.electromagnetics.static import resistivity as dc
    for dipole in (False, True):
        rows, chain = _readings(dipole)
        mesh, active, _, _ = D.build_mesh(_req(rows, chain))
        n_act = int(active.sum())
        cmap = maps.InjectActiveCells(mesh, active, 1e-8) * maps.ExpMap(nP=n_act)
        rng = np.random.default_rng(3)
        m = np.log(np.where(_block(mesh, active), 1 / 10.0, 1 / 100.0)) + 0.2 * rng.standard_normal(n_act)
        s1, _ = _surveys(dc, mesh, active, rows)
        ref = dc.Simulation3DNodal(mesh, survey=s1, sigmaMap=cmap, storeJ=True, solver=D._solver_class())
        s2, _ = _surveys(dc, mesh, active, rows)
        rec = D._reciprocal_class(dc)(mesh, survey=s2, sigmaMap=cmap, solver=D._solver_class())
        rec.setup_reciprocal(*D.survey_electrodes(s2))
        t = time.time(); d_ref = ref.dpred(m); J_ref = ref.getJ(m); t_ref = time.time() - t
        t = time.time(); d_rec = rec.dpred(m); J_rec = rec.getJ(m); t_rec = time.time() - t
        derr = np.max(np.abs(d_rec - d_ref) / np.abs(d_ref))
        jerr = np.max(np.abs(J_rec - J_ref)) / np.max(np.abs(J_ref))
        print(f"  {'dipole-dipole' if dipole else 'pole-dipole'}: {len(rows)} readings, {n_act} cells; dpred rel err {derr:.1e}, J err {jerr:.1e}; SimPEG {t_ref:.1f} s, reciprocal {t_rec:.1f} s")
        assert derr < 1e-8, derr
        assert jerr < 1e-8, jerr
        v = rng.standard_normal(n_act)
        assert np.allclose(rec.Jvec(m, v), J_ref @ v, rtol=1e-8, atol=1e-12 * np.abs(J_ref @ v).max())


def _synthetic_data(rows, chain):
    from simpeg import maps
    from simpeg.electromagnetics.static import resistivity as dc
    req = _req(rows, chain)
    mesh, active, _, _ = D.build_mesh(req)
    n_act = int(active.sum())
    blk = _block(mesh, active)
    cmap = maps.InjectActiveCells(mesh, active, 1e-8) * maps.ExpMap(nP=n_act)
    s, order = _surveys(dc, mesh, active, rows)
    sim = D._reciprocal_class(dc)(mesh, survey=s, sigmaMap=cmap, solver=D._solver_class())
    sim.setup_reciprocal(*D.survey_electrodes(s))
    m = np.log(np.where(blk, 1 / 10.0, 1 / 100.0))
    rho_s = sim.dpred(m)
    eta = np.where(blk, 0.05, 0.0)
    ip_s = (-sim.getJ(m) / rho_s[:, None]) @ eta * 1000.0  # mV/V, the linearized response (Seigel)
    rng = np.random.default_rng(7)
    back = np.argsort(order)  # survey order -> the request's order
    rho = (rho_s * (1 + 0.03 * rng.standard_normal(len(rho_s))))[back]
    ip = (ip_s + 0.03 * np.abs(ip_s) * rng.standard_normal(len(ip_s)) + 0.2 * rng.standard_normal(len(ip_s)))[back]
    return req, rho, ip


def test_recovers_block():
    rows, chain = _readings(False)
    req, rho, ip = _synthetic_data(rows, chain)
    req.update(rho=rho.tolist(), chargeability=ip.tolist(), ipUncertainty={"percent": 3, "floor": 0.5})
    t = time.time()
    events = []
    res = D.run_job(req, events.append)
    c = res["cells"]
    x, y, z = (np.asarray(c[k]) for k in ("x", "y", "z"))
    rr, ch, sup = np.asarray(c["resistivity"]), np.asarray(c["chargeability"]), np.asarray(c["support"])
    seen = sup >= 0.01
    in_blk = (x > 200) & (x < 300) & (y > 50) & (y < 150) & (z < GROUND - 25) & (z > GROUND - 100)  # the true block
    i_lo, i_hi = np.argmin(np.where(seen, rr, np.inf)), np.argmax(np.where(seen, ch, -np.inf))
    print(f"  {len(rr)} cells kept, {time.time() - t:.0f} s; DC phi_d/N {res['phi_d'] / res['target']:.2f} ({res['iterations']} it), IP {res['ip']['phi_d'] / res['target']:.2f}; "
          f"min rho {rr[i_lo]:.1f} at {x[i_lo]:.0f},{y[i_lo]:.0f},{GROUND - z[i_lo]:.0f} m deep; max eta {ch[i_hi]:.1f} at {x[i_hi]:.0f},{y[i_hi]:.0f},{GROUND - z[i_hi]:.0f}; "
          f"block mean log10 rho {np.mean(np.log10(rr[in_blk & seen])):.2f} vs outside {np.mean(np.log10(rr[~in_blk & seen])):.2f}; mean eta {np.mean(ch[in_blk & seen]):.1f} vs {np.mean(ch[~in_blk & seen]):.1f} mV/V")
    print("  fit choice DC", res["fitChoice"], "IP", res["ip"]["fitChoice"])
    assert 0.6 <= res["phi_d"] / res["target"] <= 1.1, res["phi_d"] / res["target"]
    assert 0.6 <= res["ip"]["phi_d"] / res["target"] <= 1.1, res["ip"]["phi_d"] / res["target"]
    near = lambda i: abs(x[i] - 250) <= 75 and abs(y[i] - 100) <= 75 and 0 < GROUND - z[i] <= 125  # in or next to the block
    assert near(i_lo) and near(i_hi)
    assert np.mean(np.log10(rr[in_blk & seen])) < np.mean(np.log10(rr[~in_blk & seen])) - 0.2
    assert np.mean(ch[in_blk & seen]) > 5 * max(0.5, np.mean(ch[~in_blk & seen]))
    assert any(e.get("stage") == "dc" and e.get("iter") for e in events) and any(e.get("stage") == "ip" for e in events)


def test_flat_factor_equals_draped_on_flat_ground():
    from simpeg.electromagnetics.static import resistivity as dc
    rows, chain = _readings(True)
    req = _req(rows, chain, maxIter=1)
    mesh, active, _, _ = D.build_mesh(req)
    s, order = _surveys(dc, mesh, active, rows)
    g_draped = np.concatenate([rx.geometric_factor[src] for src in s.source_list for rx in src.receiver_list])
    ch = np.asarray([[np.nan if v is None else v for v in r] for r in chain])[order]
    inv = lambda p, q: np.where(np.isnan(np.abs(p - q)), 0.0, 1.0 / np.abs(p - q))
    g_flat = (inv(ch[:, 0], ch[:, 2]) - inv(ch[:, 0], ch[:, 3]) - inv(ch[:, 1], ch[:, 2]) + inv(ch[:, 1], ch[:, 3])) / (2 * np.pi)
    err = np.max(np.abs(g_flat - g_draped) / np.abs(g_draped))
    print(f"  flat vs draped geometric factor on flat ground: max rel diff {err:.1e}")
    assert err < 1e-6


def test_per_reading_factor_equals_draped():
    """TASKS.csv #1967 — a 3D array file gives each reading's geometric factor; fed the draped factors (request order), the
    per-reading path predicts what the draped path predicts, and a zero factor is refused."""
    from simpeg.electromagnetics.static import resistivity as dc
    rows, chain = _readings(True)
    req, rho, _ = _synthetic_data(rows, chain)
    mesh, active, _, _ = D.build_mesh(req)
    s, order = _surveys(dc, mesh, active, rows)
    g_survey = np.concatenate([rx.geometric_factor[src] for src in s.source_list for rx in src.receiver_list])
    g_req = g_survey[np.argsort(order)]  # survey order -> request order
    base = dict(rho=rho.tolist(), maxIter=1)
    r_d = D.run_job({**req, **base, "geometricFactor": "draped"}, lambda e: None)
    r_p = D.run_job({**req, **base, "geometricFactor": "perReading", "geometricFactorPerReading": g_req.tolist(), "chain": None}, lambda e: None)
    dp = np.max(np.abs(np.asarray(r_p["predicted"]) - np.asarray(r_d["predicted"])) / np.abs(np.asarray(r_d["predicted"])))
    print(f"  per-reading vs draped factor: max rel diff in predicted data {dp:.1e}, phi_d {r_p['phi_d']:.1f} vs {r_d['phi_d']:.1f}")
    assert dp < 1e-6 and abs(r_p["phi_d"] - r_d["phi_d"]) <= 1e-6 * max(1.0, r_d["phi_d"])
    bad = g_req.copy(); bad[3] = 0.0
    try:
        D.run_job({**req, **base, "geometricFactor": "perReading", "geometricFactorPerReading": bad.tolist(), "chain": None}, lambda e: None)
        raise AssertionError("a zero geometric factor was accepted")
    except ValueError as e:
        assert "non-zero geometric factor" in str(e)


def test_ip_use_mask():
    """TASKS.csv #1967 — readings marked ipUse false take no part in the IP fit: the target counts the used ones, and wrecking
    the chargeability of the unused readings changes nothing."""
    rows, chain = _readings(False)
    req, rho, ip = _synthetic_data(rows, chain)
    use = [i % 5 != 0 for i in range(len(rows))]
    wrecked = np.where(use, ip, 500.0)
    base = dict(rho=rho.tolist(), ipUncertainty={"percent": 3, "floor": 0.5}, maxIter=4)
    a = D.run_job({**req, **base, "chargeability": ip.tolist(), "ipUse": use}, lambda e: None)
    b = D.run_job({**req, **base, "chargeability": wrecked.tolist(), "ipUse": use}, lambda e: None)
    print(f"  ipUse: {a['ip']['readingsUsed']} of {len(rows)} readings used; IP phi_d {a['ip']['phi_d']:.1f} vs {b['ip']['phi_d']:.1f}")
    assert a["ip"]["readingsUsed"] == sum(use) and a["ip"]["target"] == float(sum(use))
    assert abs(a["ip"]["phi_d"] - b["ip"]["phi_d"]) <= 1e-6 * max(1.0, a["ip"]["phi_d"])
    assert np.allclose(a["cells"]["chargeability"], b["cells"]["chargeability"])
    # TASKS.csv #5863 — the chargeability's own support: that of the readings used, so nowhere above the resistivity's, and lower where fewer reach
    s, s_ip = np.array(a["cells"]["support"]), np.array(a["cells"]["supportIp"])
    print(f"  supportIp: {(s >= 0.5).sum()} cells measured for resistivity, {(s_ip >= 0.5).sum()} for chargeability")
    assert (s_ip <= s + 1e-9).all() and (s_ip < s - 0.01).any()
    far = [i < len(rows) // 2 for i in range(len(rows))]
    c = D.run_job({**req, **base, "chargeability": ip.tolist(), "ipUse": far, "maxIter": 1}, lambda e: None)
    assert (np.array(c["cells"]["supportIp"]) >= 0.5).sum() < 0.8 * (s >= 0.5).sum()
    d = D.run_job({**req, **base, "chargeability": ip.tolist(), "ipUse": [True] * len(rows), "maxIter": 1}, lambda e: None)
    assert "supportIp" not in d["cells"]  # every reading used: one support serves both


def test_plan_is_cheap_and_honest():
    rows, chain = _readings(False)
    p = D.plan(_req(rows, chain), 1.5e9)
    print(f"  plan: {p['cells']} cells, {p['active']} active, {p['readings']} readings, {p['electrodes']} electrodes, ~{p['seconds']} s, solver {p['solver']}")
    assert p["ok"] and p["readings"] == len(rows) and p["electrodes"] == 63
    assert not D.plan(_req(rows, chain), 1e5)["ok"], "a matrix over the cap is refused"
    # TASKS.csv #972 / #5862 — refused, and the cheaper options named when they really fit, else what else to do
    half = D.plan(_req(rows, chain), p["sensitivityBytes"] * 0.6, 1e12)
    assert not half["ok"] and "Every 2nd current position would fit." in half["reasons"][0], half["reasons"]
    tight = D.plan(_req(rows, chain), 1.5e9, p["peakRamBytes"] * 0.9)  # the factorization's memory: fewer readings do not lower it
    assert not tight["ok"] and "Every 2nd" not in tight["reasons"][0] and tight["limit"]["fits"]["core"] > 25, tight["reasons"]
    none = D.plan(_req(rows, chain), 1.5e9, 0.2e9)
    assert not none["ok"] and none["limit"]["fits"] == {} and "Use fewer lines or a shallower depth." in none["reasons"][0], none["reasons"]
    assert D.plan(_req(rows, chain), 1.5e9, p["peakRamBytes"] * 1.1)["ok"]


def _survey(core, lines=4, n_el=30, sp=50.0):
    """A run of the size refused on a 32 GB computer (TASKS.csv #5862): 4 lines of 30 electrodes, dipole-dipole, n 1-8, DC and IP."""
    rows = []
    for k in range(lines):
        for a in range(n_el - 3):
            for m in range(a + 2, min(a + 10, n_el - 1)):
                rows.append([c for i in (a, a + 1, m, m + 1) for c in (500000.0 + i * sp, 7000000.0 + 200.0 * k, 300.0)])
    return {"readings": rows, "rho": [100.0] * len(rows), "chargeability": [10.0] * len(rows), "mesh": {"core": core, "depth": 250.0},
            "uncertainty": {"percent": 5.0}, "ipUncertainty": {"percent": 5.0}}


def _with_memory(total_gb, free_gb, fn):
    from app import jobs as J
    keep, started = (J.total_ram_bytes, J.available_ram_bytes, J.promise_left_bytes), []
    J.promise_left_bytes = lambda: None  # not this computer's own page file
    J.total_ram_bytes, J.available_ram_bytes = (lambda: int(total_gb * 2 ** 30)), (lambda: int(free_gb * 2 ** 30))
    J.manager.start = lambda kind, req, cap=None: started.append(cap) or "stub"  # shadows the method, on this instance only
    try:
        return fn(J, started)
    finally:
        J.total_ram_bytes, J.available_ram_bytes, J.promise_left_bytes = keep
        del J.manager.start


def test_estimate_and_start_agree():
    """TASKS.csv #5862 - through the two routes themselves: a run the estimate accepts is started, one it refuses is refused in the same words."""
    import json
    from app import main as M

    def both(req):
        def go(J, started):
            p, r = M.dcip3d_plan(req), M.start_job({"jobKind": "dcip3d", "request": req})
            if p["ok"]:
                assert r["id"] == "stub" and started == [J.memory_limits()["matrix"]], r  # and the run is judged by the limit its plan was
            else:
                assert not started and json.loads(r.body) == {"detail": " ".join(p["reasons"]), "limit": p["limit"]}, r
            return p
        return go
    big, seen = _survey(5.5), {}
    for total, free in ((8, 5.5), (8, 2.5), (16, 11), (16, 5), (32, 14.8), (32, 6)):
        p = seen[total, free] = _with_memory(total, free, both(big))
        print(f"  {total} GB, {free} free: {'ok' if p['ok'] else p['reasons'][0]}")
    assert seen[32, 14.8]["ok"] and seen[16, 11]["ok"] and not seen[8, 5.5]["ok"]
    # closing programs is advised only where the free memory decides
    assert seen[8, 5.5]["limit"]["by"] == "computer" and "right now" not in seen[8, 5.5]["reasons"][0] and "Close other" not in seen[8, 5.5]["reasons"][0]
    assert seen[32, 6]["limit"]["by"] == "free" and "Close other programs" in seen[32, 6]["reasons"][0]
    # what the refusal says would fit does fit
    for (total, free), p in seen.items():
        core = p["limit"] and p["limit"]["fits"].get("core")
        if core:
            assert _with_memory(total, free, both(_survey(core)))["ok"], (total, free, core)
    print("  what is said to fit fits")
    # a cell finer than half the electrode spacing is named: it adds memory, hardly any detail
    assert "finer than half" not in seen[8, 5.5]["reasons"][0]
    p = _with_memory(8, 5.5, both({**big, "spacing": 50.0}))
    assert p["limit"]["halfSpacing"] == 25 and "finer than half the electrode spacing (25 m)" in p["reasons"][0], p["reasons"]


def test_memory_limits():
    """TASKS.csv #5862 — the limits by computer: an 8 GB one as they always were, more above it, 6 GB at most; and Windows' own promise when it is fixed."""
    from app import jobs as J
    gb, keep = 2 ** 30, (J.total_ram_bytes, J.available_ram_bytes, J.promise_left_bytes)
    try:
        J.promise_left_bytes = lambda: None
        for total, free in ((7.8, 7), (7.8, 5.5), (7.8, 2.5), (7.8, 0.5), (4, 3)):
            J.total_ram_bytes, J.available_ram_bytes = (lambda: int(total * gb)), (lambda: int(free * gb))
            before = int(max(50e6, min(1.5e9, 0.2 * int(total * gb), 0.6 * (int(free * gb) - 0.4e9) / 1.25)))
            lim = J.memory_limits()
            assert lim["matrix"] == before and lim["run"] == int(max(1.25 * before + 0.4e9, 0.6 * int(free * gb))), (total, free, lim)
        seen = []
        for total, free in ((8, 6), (16, 11), (32, 22), (64, 50)):
            J.total_ram_bytes, J.available_ram_bytes = (lambda: int(total * gb)), (lambda: int(free * gb))
            seen.append(J.memory_limits()["matrix"])
        assert seen == [1.5e9, 3e9, 6e9, 6e9], seen
        J.promise_left_bytes = lambda: int(4e9)  # a fixed page file with 4 GB left to promise, 50 GB free
        lim = J.memory_limits()
        assert lim["matrixBy"] == "free" and lim["free"] == 5e9 and lim["run"] <= 3.2e9, lim
    finally:
        J.total_ram_bytes, J.available_ram_bytes, J.promise_left_bytes = keep


def test_per_reading_floors():
    rho = np.array([100.0, 200.0, 50.0])
    charge = np.array([10.0, 0.0, 30.0])  # mV/V
    order = np.array([2, 0, 1])  # survey order = request readings 2, 0, 1
    req = {"uncertainty": {"percent": 2, "floor": 1.0, "floorPerReadingPercent": [5.0, None, 0.1]},
           "ipUncertainty": {"percent": 0, "floor": 0.5, "floorPerReadingMvV": [None, 2.0, 1.0]}}
    std, ip_std = D.data_std(req, rho[order], charge[order], order)
    # request reading 2 (50 ohm.m, 0.1 % -> 0.05 < floor 1): 1 + 1; reading 0 (100, 5 % -> 5): 2 + 5; reading 1 (200, none): 4 + 1
    assert np.allclose(std, [2.0, 7.0, 5.0]), std
    # IP floors in V/V: max(0.5, own) / 1000 -> reading 2: 1.0, reading 0: 0.5 (none), reading 1: 2.0
    assert np.allclose(ip_std * 1000, [1.0, 0.5, 2.0]), ip_std
    plain, none = D.data_std({"uncertainty": {"percent": 2, "floor": 1.0}}, rho[order], None, order)
    assert np.allclose(plain, 0.02 * rho[order] + 1.0) and none is None
    try:
        D.data_std({"uncertainty": {"percent": 2, "floorPerReadingPercent": [1.0]}}, rho, None, order)
        raise AssertionError("a wrong-length floor list is refused")
    except ValueError:
        pass


def test_support_per_volume():
    """TASKS.csv #1045 — support per unit volume: it falls with depth (the raw column norm rose again in the deep coarse
    cells), and at one depth a coarse cell does not read as better seen than the fine cells beside it."""
    rows, chain = _readings(False)
    req, rho, _ = _synthetic_data(rows, chain)
    req.update(rho=rho.tolist())
    c = D.run_job(req, lambda e: None)["cells"]
    z, dx, sup = np.asarray(c["z"]), np.asarray(c["dx"]), np.asarray(c["support"])
    depth = GROUND - z
    bands = [(0, 50), (50, 100), (100, 200), (200, 300), (300, 400)]
    med = [float(np.median(sup[(depth > a) & (depth <= b)])) if np.any((depth > a) & (depth <= b)) else None for a, b in bands]
    print("  median support by depth", dict(zip([f"{a}-{b} m" for a, b in bands], med)))
    seq = [m for m in med if m is not None]
    assert all(b <= a for a, b in zip(seq, seq[1:])), seq
    band = (depth > 25) & (depth <= 75)
    fine, coarse = band & (dx <= 25), band & (dx >= 50)
    if fine.any() and coarse.any():
        mf, mc = float(np.median(sup[fine])), float(np.median(sup[coarse]))
        print(f"  25-75 m deep: median support {mf:.4f} in 25 m cells, {mc:.4f} in 50 m+ cells")
        assert mc <= mf, (mf, mc)
    # the default cut-off stops near the array's reach (n = 1-5, a = 25 m: ~70 m of pseudo-depth), not at 125 m
    kept = depth[sup >= 0.5]
    print(f"  deepest cell at support >= 0.5: {kept.max():.0f} m")
    assert kept.max() <= 110, kept.max()


def test_half_signal_depths():
    """TASKS.csv #5864 - against the published median depths of investigation (Edwards 1977, per a or per L)."""
    p = lambda *x: [np.array([[v, 0.0, 0.0]]) for v in x]
    for name, abmn, want in (("Wenner", (0, 3, 1, 2), 0.519), ("dipole-dipole n = 1", (0, 1, 2, 3), 0.416), ("dipole-dipole n = 6", (0, 1, 7, 8), 1.730),
                             ("pole-pole", (0, 0, 1, 1), 0.867), ("pole-dipole n = 1", (0, 0, 1, 2), 0.519)):
        got = float(D.half_signal_depths(*p(*abmn))[0])
        print(f"  {name}: {got:.3f} (published {want})")
        assert abs(got - want) < 0.002, name


def test_remote_electrode_does_not_set_the_depth():
    """TASKS.csv #5895 - 100 m receiver dipoles with currents on a grid: a current electrode on a dipole's bisector gives it no signal, the remote one
    kilometres away gives it all. Such readings set the reference depth (1,293 m with the remote at 3 km, 3,999 at 8 km; 270 m for the same readings
    with a pole), and nearly every cell counted as measured. No reading of an ordinary array is left out."""
    def depth(remote, moved=0.0):
        rng = np.random.default_rng(1)
        at = lambda x, y: [float(x + (rng.uniform(-moved, moved) if moved else 0)), float(y + (rng.uniform(-moved, moved) if moved else 0)), 0.0]
        currents = [at(x, y) for x in np.arange(50, 950, 100.0) for y in np.arange(100, 700, 200.0)]
        dipoles = [(at(x, y), at(x + 100, y)) for x in np.arange(0, 801, 100.0) for y in np.arange(0, 700, 200.0)]
        rows = [a + (remote or [None] * 3) + m + n for a in currents for m, n in dipoles]
        return float(np.nanpercentile(D.half_signal_depths(*D._electrodes({"readings": rows})), 90))
    pole = depth(None)
    for remote in ([3000.0, 3000.0, 0.0], [8000.0, 8000.0, 0.0]):
        got = [depth(remote, moved) for moved in (0.0, 1.0, 3.0)]
        print(f"  remote at {remote[0]:.0f}: {[round(v) for v in got]} m, a pole {pole:.0f} m")
        assert all(abs(v - pole) < 0.05 * pole for v in got), (got, pole)
    n = np.arange(1.0, 61.0)
    z0 = np.zeros(60)
    for name, abmn in (("dipole-dipole", (z0, z0 + 1, n + 1, n + 2)), ("pole-dipole", (z0, z0, n, n + 1)), ("pole-dipole, remote 80 a behind", (z0, z0 - 80, n / 4, n / 4 + 1)),
                       ("dipole-pole", (z0, z0 + 1, n + 1, n + 1)), ("Schlumberger", (-n, n, z0 - 0.5, z0 + 0.5)), ("gradient", (z0 - 32, z0 + 32, n - 31, n - 30)), ("Wenner gamma", (z0, 2 * n, n, 3 * n))):
        assert not np.isnan(D.half_signal_depths(*(np.c_[v, z0, z0] for v in abmn))).any(), name


def test_support_same_at_every_cell_size():
    """TASKS.csv #5864 - the same readings are seen to about the same depth with cells of 50, 25 and 12.5 m (against the best-seen cell the depth fell with
    the cell), near the depth the deepest of them sense; and under a conductive cover not deeper than beside it."""
    rows, chain = _readings(False)
    want, got = float(np.percentile(D.half_signal_depths(*D._electrodes({"readings": rows})), 90)), {}
    for core in (50.0, 25.0, 12.5):
        c = {k: np.asarray(v) for k, v in D.run_job({**_req(rows, chain), "mesh": {"core": core, "depth": 150.0}, "maxIter": 1}, lambda e: None)["cells"].items()}
        deep = []
        for x in np.arange(162.5, 351, 25.0):  # under the middle line, between its electrodes
            i = np.where((np.abs(c["x"] - x) <= c["dx"] / 2) & (np.abs(c["y"] - 100.1) <= c["dy"] / 2))[0]
            i = i[np.argsort(-c["z"][i])]
            z, s = GROUND - c["z"][i], c["support"][i]
            k = int(np.where(s >= 0.5)[0].max())
            deep.append(np.interp(-0.5, -s[k:k + 2], z[k:k + 2]))  # between the two cell centres round the cut-off
        got[core] = float(np.median(deep))
    print(f"  the deepest tenth senses {want:.0f} m; seen to", {k: round(v) for k, v in got.items()})
    assert max(got.values()) <= 1.2 * min(got.values()) and all(abs(v - want) <= 0.2 * want for v in got.values()), (want, got)


def test_unused_ip_placeholders_need_no_uncertainty():
    """TASKS.csv #2704 — a resistivity-only reading (ipUse false) carries a 0 placeholder chargeability: only the used readings
    need a positive chargeability uncertainty; without ipUse a 0 reading with a percent-only uncertainty is still refused."""
    rho = np.array([100.0, 120.0, 90.0]); charge = np.array([5.0, 0.0, 7.0]); order = np.array([2, 0, 1])
    req = {"uncertainty": {"percent": 3}, "ipUncertainty": {"percent": 5}, "ipUse": [True, False, True]}
    _, ip_std = D.data_std(req, rho[order], charge[order], order)
    assert ip_std.shape == (3,)
    try:
        D.data_std({**req, "ipUse": None}, rho[order], charge[order], order)
        raise AssertionError("a 0 mV/V used reading with no floor was accepted")
    except ValueError as e:
        print("  refused:", e)


def test_mesh_uses_no_deprecated_discretize():
    """TASKS.csv #4050 — the octree is built with TreeMesh's own methods (refine_tree_xyz is deprecated, to be removed) and
    diagonal balancing set explicitly, so discretize warns about neither; the electrodes and the ground keep their small cells."""
    import warnings
    rows, chain = _readings(False)
    req = _req(rows, chain)
    with warnings.catch_warnings():
        warnings.simplefilter("error", DeprecationWarning)
        warnings.simplefilter("error", FutureWarning)
        mesh, active, elec, topo = D.build_mesh(req)
    core = req["mesh"]["core"]
    assert mesh.h_gridded[mesh.get_containing_cells(elec - [0, 0, 1e-3]), 0].max() == core
    assert mesh.h_gridded[mesh.get_containing_cells(topo - [0, 0, 1e-3]), 0].max() <= 2 * core
    print(f"  {mesh.n_cells} cells, {int(active.sum())} active")
    # the same mesh as the deprecated calls made, while discretize still has them, flat and on a hill with 10 m cells
    import discretize.utils as du
    if not hasattr(du, "refine_tree_xyz"):
        print("  discretize has no refine_tree_xyz any more: the same-mesh check is skipped"); return
    hill = lambda x, y: GROUND + 60 * np.sin(x / 180.0) * np.cos(y / 240.0) + 0.05 * x
    r2 = [[v if (v is None or k % 3 != 2) else float(hill(row[k - 2], row[k - 1])) for k, v in enumerate(row)] for row in rows]
    req2 = _req(r2, chain, mesh={"core": 10.0, "depth": 80.0}); req2["topo"] = [[x, y, float(hill(x, y))] for x in np.arange(-300, 801, 50) for y in np.arange(-300, 501, 50)]
    for q in (req, req2):
        a, b, m, n = D._electrodes(q)
        c, dep = q["mesh"]["core"], q["mesh"]["depth"]
        el = np.unique(np.round(np.vstack([a, b, m, n]), 1), axis=0)
        tp = np.vstack([np.asarray(q["topo"], dtype=float), el])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            old = du.mesh_builder_xyz(el, [c, c, c / 2], depth_core=dep + 200, padding_distance=[[D.PAD_M] * 2, [D.PAD_M] * 2, [D.PAD_M, 0]], mesh_type="tree")
            old = du.refine_tree_xyz(old, tp, octree_levels=[0, 1, 2], method="surface", finalize=False)
            old = du.refine_tree_xyz(old, np.vstack([el + [0, 0, -dz] for dz in np.arange(0, dep + 1, c)]), octree_levels=[0, 2, 2], method="radial", finalize=False)
            old = du.refine_tree_xyz(old, el, octree_levels=[2, 2], method="radial", finalize=True)
        new, new_active, _, _ = D.build_mesh(q)
        assert old.n_cells == new.n_cells and np.array_equal(old.cell_centers, new.cell_centers) and np.array_equal(old.h_gridded, new.h_gridded), (old.n_cells, new.n_cells)
        assert np.array_equal(du.active_from_xyz(old, tp), new_active)
        print(f"  same mesh as refine_tree_xyz: {new.n_cells} cells")


def test_smoothing_floor():
    """TASKS.csv #5411: a cell finer than half the electrode spacing smooths over half the spacing; at half the spacing and
    coarser, and without a spacing in the request, the run is the same to the last digit."""
    q = lambda core, spacing=100.0: {"mesh": {"core": core}, "spacing": spacing}
    assert D.smoothing_metres(q(100.0)) is None and D.smoothing_metres(q(50.0)) is None
    assert D.smoothing_metres(q(45.0)) == 50.0 and D.smoothing_metres(q(12.5)) == 50.0
    assert D.smoothing_metres({"mesh": {"core": 10.0}}) is None and D.smoothing_metres(q(10.0, 0)) is None
    rows, chain = _readings(dipole=True)
    rows, chain = rows[: len(rows) // 3], chain[: len(chain) // 3]  # one line
    rho = [100.0 + 30.0 * np.sin(i) for i in range(len(rows))]
    base = _req(rows, chain, rho=rho, maxIter=2, chargeability=[10.0] * len(rows), ipUncertainty={"percent": 3, "floor": 0.3})
    from simpeg import regularization
    made, real = [], regularization.WeightedLeastSquares

    def keep(*a, **kw):
        made.append(real(*a, **kw))
        return made[-1]

    # the smoothing length in metres of every regularization a run builds (resistivity, then chargeability)
    lengths = lambda: {round(float(np.sqrt(getattr(r, f"alpha_{k}") / r.alpha_s)), 6) for r in made for k in "xyz"}

    def run(**kw):
        made.clear()
        regularization.WeightedLeastSquares = keep
        try:
            return D.run_job({**base, **kw}, lambda e: None)
        finally:
            regularization.WeightedLeastSquares = real

    plain = run()
    assert lengths() == {12.5}  # SimPEG's own: a cell's height
    same = run(spacing=50.0)  # 25 m cells: half of 50
    assert lengths() == {12.5}
    fine = run(spacing=100.0)  # finer than half of 100
    assert lengths() == {50.0} and len(made) >= 2
    assert same["cells"] == plain["cells"] and "smoothingM" not in same["mesh"]
    assert fine["mesh"]["smoothingM"] == 50.0 and fine["cells"]["resistivity"] != plain["cells"]["resistivity"]
    assert fine["cells"]["chargeability"] != plain["cells"]["chargeability"]
    import json
    from app.main import _validate_dcip3d
    wire = json.loads(json.dumps(base, default=float))  # as the server receives it: plain numbers
    _validate_dcip3d({**wire, "spacing": 100.0})
    for bad in ("100", 0, -50.0, float("nan")):
        try:
            _validate_dcip3d({**wire, "spacing": bad})
        except Exception as e:
            assert "spacing" in str(getattr(e, "detail", e)), e
        else:
            raise AssertionError(f"accepted spacing {bad!r}")
    print("smoothing floor: ok")


def _ip_cases(run, n, body, uncertainty):
    """TASKS.csv #5986 — what an IP inversion gives for data without a signal. run(chargeability, **more) -> a result, n readings; body: the chargeability of a real body."""
    floor = uncertainty["floor"]
    zero = run([0.0] * n)
    ip = zero["ip"]
    assert set(zero["cells"]["chargeability"]) == {0.0}, max(zero["cells"]["chargeability"])  # the solver's start, 1 mV/V, was what came back
    assert ip["phi_d"] == 0 and set(ip["predicted"]) == {0.0} and ip["reachedTarget"] and ip["target"] == n and ip["iterations"] == 0
    assert ip["zeroModel"] == {"phi_d": 0.0, "readingsZero": True} and "start" not in ip
    # a quarter of the readings have none: placeholders, never read as zero and never fitted
    use = [i % 4 != 0 for i in range(n)]
    part = run([0.0 if u else 300.0 for u in use], ipUse=use)
    assert set(part["cells"]["chargeability"]) == {0.0} and part["ip"]["target"] == sum(use) and part["ip"]["zeroModel"]["readingsZero"]
    left = run([c if u else 0.0 for u, c in zip(use, body)], ipUse=use)  # zeros left out do not make the rest zero
    assert max(left["cells"]["chargeability"]) > 5 and "zeroModel" not in left["ip"]
    # a signal within its stated uncertainty: the solver's model as it was, and the misfit of a model of zero beside it
    weak = [0.6 * floor * (-1) ** i for i in range(n)]
    w = run(weak)
    phi = sum((c / (uncertainty["percent"] / 100 * abs(c) + floor)) ** 2 for c in weak)
    assert not w["ip"]["zeroModel"]["readingsZero"] and abs(w["ip"]["zeroModel"]["phi_d"] - phi) < 1e-6 * phi and max(w["cells"]["chargeability"]) > 0
    real = run(body)
    assert "zeroModel" not in real["ip"] and max(real["cells"]["chargeability"]) > 5
    print(f"  no signal: zero {max(zero['cells']['chargeability'])}, weak {max(w['cells']['chargeability']):.2f} mV/V (a zero model at {phi / n:.2f}x), body {max(real['cells']['chargeability']):.1f}")


def test_ip_without_a_signal():
    rows, chain = _readings(False)
    req, rho, ip = _synthetic_data(rows, chain)
    un = {"percent": 3, "floor": 0.5}
    _ip_cases(lambda c, **more: D.run_job({**req, "rho": rho.tolist(), "ipUncertainty": un, "chargeability": [float(v) for v in c], "maxIter": 4, **more}, lambda e: None), len(rows), ip.tolist(), un)
    none = D.run_job({**req, "rho": rho.tolist(), "maxIter": 2}, lambda e: None)  # no IP at all: no model of zero
    assert none["ip"] is None and "chargeability" not in none["cells"]


def test_ip_start():
    """TASKS.csv #6113 — ground no reading sees keeps the value the inversion starts from: the median of the readings used, and not 1 mV/V for every survey."""
    rows, chain = _readings(False)
    req, rho, ip = _synthetic_data(rows, chain)
    n = len(rows)
    run = lambda c, **more: D.run_job({**req, "rho": rho.tolist(), "ipUncertainty": {"percent": 3, "floor": 0.5}, "chargeability": [float(v) for v in c], "maxIter": 4, **more}, lambda e: None)
    unseen = lambda r: float(np.median(np.array(r["cells"]["chargeability"])[np.array(r["cells"]["support"]) < 0.02]))
    even = [7.0 + 0.4 * (-1) ** i for i in range(n)]
    now = run(even)
    assert abs(now["ip"]["start"]["value"] - np.median(even)) < 1e-9 and now["ip"]["start"]["from"] == "median" and abs(unseen(now) - 7) < 0.5, (now["ip"]["start"], unseen(now))
    use = [i % 4 != 0 for i in range(n)]
    part = run([v if u else 300.0 for u, v in zip(use, even)], ipUse=use)  # a placeholder is not a reading
    assert abs(part["ip"]["start"]["value"] - np.median([v for u, v in zip(use, even) if u])) < 1e-9
    # a body under readings with a median below 0: a start of exactly 0 stops the solver, and the model came back empty
    low = ip - np.median(ip) - 0.5
    below, one = run(low), run(low, ipStart=1)
    assert abs(below["ip"]["start"]["value"] - 0.01) < 1e-12 and min(below["cells"]["chargeability"]) >= 0
    high, before = max(below["cells"]["chargeability"]), max(one["cells"]["chargeability"])
    assert high > 20 and abs(high - before) < 0.2 * before and below["ip"]["phi_d"] < 1.2 * one["ip"]["phi_d"], (high, before, below["ip"]["phi_d"], one["ip"]["phi_d"])
    print(f"  median below 0: highest {high:.1f} from 0.01 mV/V, {before:.1f} from 1; misfit {below['ip']['phi_d']:.0f} and {one['ip']['phi_d']:.0f}")
    was = run(even, ipStart=1)
    assert was["ip"]["start"] == {"value": 1.0, "from": "given"} and unseen(was) < 2, unseen(was)
    print(f"  ground no reading sees, every reading about 7 mV/V: {unseen(now):.2f} from the median, {unseen(was):.2f} from 1; fit {now['ip']['phi_d'] / n:.2f} and {was['ip']['phi_d'] / n:.2f} of the target")


def test_line_test():
    """TASKS.csv #6112 — each line's chargeability hidden in turn: what comes back for it is what a run without that line's chargeability predicts, whatever the hidden readings hold."""
    from fastapi import HTTPException
    from app.main import _validate_dcip3d
    rows, chain = _readings(False)
    req, rho, ip = _synthetic_data(rows, chain)
    on = [LINES_Y.index(r[1]) for r in rows]
    base = {**req, "rho": rho.tolist(), "ipUncertainty": {"percent": 3, "floor": 0.5}, "maxIter": 4}
    full = D.run_job({**base, "chargeability": ip.tolist()}, lambda e: None)
    t = D.run_job({**base, "chargeability": ip.tolist(), "lineTest": {"lineOf": on, "hide": [1, 0], "cut": 0.5}}, lambda e: None)
    assert t["kind"] == "dcip3dLineTest" and "cells" not in t and [q["line"] for q in t["lines"]] == [1, 0]
    assert np.allclose(t["dcPredicted"], full["predicted"]) and np.allclose(t["predicted"], full["ip"]["predicted"]) and abs(t["phi_d"] - full["ip"]["phi_d"]) < 1e-6 * full["ip"]["phi_d"]
    c = {k: np.array(v) for k, v in full["cells"].items()}
    k = np.argmax(np.where(c["support"] >= 0.5, c["chargeability"], -1))
    assert np.allclose(t["top"], [c["x"][k], c["y"][k], c["z"][k], c["chargeability"][k]], rtol=1e-5)
    for q in t["lines"]:
        use = [v != q["line"] for v in on]
        alone = D.run_job({**base, "chargeability": np.where(use, ip, 500.0).tolist(), "ipUse": use}, lambda e: None)
        got = [v for v, u in zip(q["predicted"], use) if not u]
        assert all((v is None) == u for v, u in zip(q["predicted"], use)) and np.allclose(got, np.array(alone["ip"]["predicted"])[~np.array(use)])
        assert q["target"] == sum(use) and abs(q["phi_d"] - alone["ip"]["phi_d"]) < 1e-6 * alone["ip"]["phi_d"]
        print(f"  line {q['line']} hidden: mean error {np.mean(np.abs(np.array(got) - ip[~np.array(use)])):.2f} mV/V, highest block at {q['top'][:3]}")
    _check_line_test(rows, on, base, ip, _validate_dcip3d, HTTPException)


def _check_line_test(rows, on, base, ip, validate, refused):
    import json
    good = json.loads(json.dumps({**base, "chargeability": ip.tolist()}, default=float))  # as the server receives it: plain numbers
    validate({**good, "lineTest": {"lineOf": on, "hide": [0]}})
    bad = [{"lineOf": on[1:], "hide": [0]}, {"lineOf": on, "hide": []}, {"lineOf": on, "hide": [9]}, {"lineOf": [0] * len(rows), "hide": [0]}, {"lineOf": on, "hide": [True]}, []]
    for t in bad:
        try:
            validate({**good, "lineTest": t})
        except refused:
            continue
        raise AssertionError(f"not refused: {str(t)[:60]}")
    validate({**good, "ipStart": 1})  # #6113
    for start in (-1, 0, "1", True, float("nan"), 1001):
        try:
            validate({**good, "ipStart": start})
        except refused:
            continue
        raise AssertionError(f"not refused: ipStart {start!r}")
    first = [v == 0 for v in on]
    for more in ({"ipUse": first}, {"chargeability": None}):  # the only line with a chargeability; none at all
        try:
            validate({**good, "lineTest": {"lineOf": on, "hide": [0]}, **more})
        except refused:
            continue
        raise AssertionError(f"not refused: {list(more)}")


def test_line_test_request():
    """The checks of the request alone, and the memory: the test holds a copy of the matrix without the hidden line. No solve."""
    from fastapi import HTTPException
    from app.main import _validate_dcip3d
    rows, chain = _readings(False)
    on = [LINES_Y.index(r[1]) for r in rows]
    base = {**_req(rows, chain), "ipUncertainty": {"percent": 3, "floor": 0.5}}
    _check_line_test(rows, on, base, np.full(len(rows), 5.0), _validate_dcip3d, HTTPException)
    shares, rule = [], D.memory_need  # a survey this small peaks in the factorization, so the share is what can be seen
    D.memory_need = lambda *a: (shares.append(a[4]), rule(*a))[1]
    try:
        for more in ({}, {"lineTest": {"lineOf": on, "hide": [0, 1]}}):
            assert D.plan({**base, "chargeability": [5.0] * len(rows), **more}, 4e9)["ok"]
    finally:
        D.memory_need = rule
    assert shares[0] == 0 and abs(shares[-1] - max(np.mean([v != k for v in on]) for k in (0, 1))) < 1e-12, shares


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            print(name)
            fn()
    print("all passed")
