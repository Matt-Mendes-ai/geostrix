"""TASKS.csv #322 — 2D DC/IP inversion acceptance check (run: venv python tests/test_dcip2d.py).
A conductive, chargeable block (10 ohm.m, 50 mV/V) in a 100 ohm.m, non-chargeable half-space under a
dipole-dipole line (64 electrodes 10 m apart, a = 20 m, n = 1-6), gently sloping ground. Data are forward-
modelled with SimPEG on the same kind of mesh, 3 % noise added, then inverted by run_job. The inversion must
reach its target misfit and put the lowest resistivity and the highest chargeability inside (or right at)
the block, at far lower resistivity / higher chargeability than the background."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.geophys import dcip2d as D  # noqa: E402


def _synthetic():
    from discretize.utils import active_from_xyz
    from simpeg import maps
    from simpeg.electromagnetics.static import resistivity as dc, induced_polarization as ip
    x = np.arange(64) * 10.0
    rows = []
    for i in range(64):
        for n in range(1, 7):
            a, b = x[i], x[i] + 20
            m, nn = b + n * 20, b + n * 20 + 20
            if nn <= x[-1]:
                rows.append([a, b, m, nn])
    rows = np.array(rows)
    topo = np.c_[np.linspace(-500, 1200, 50), 1000 - 0.05 * np.linspace(-500, 1200, 50)]  # 5 % slope
    pos = np.unique(rows.ravel())
    locs = np.c_[pos, np.interp(pos, topo[:, 0], topo[:, 1])]
    idx = np.searchsorted(pos, rows)
    mesh, _ = D._mesh(pos, topo, 5.0, 150.0)
    tx = np.linspace(mesh.nodes_x[0], mesh.nodes_x[-1], 600)
    active = active_from_xyz(mesh, np.c_[tx, np.interp(tx, topo[:, 0], topo[:, 1])])
    cc = mesh.cell_centers[active]
    ground = np.interp(cc[:, 0], topo[:, 0], topo[:, 1])
    block = (cc[:, 0] > 280) & (cc[:, 0] < 360) & (ground - cc[:, 1] > 20) & (ground - cc[:, 1] < 60)
    sigma = np.where(block, 1 / 10.0, 1 / 100.0)
    cmap = maps.InjectActiveCells(mesh, active, 1e-8)
    survey = D._survey(idx, locs, "apparent_resistivity")
    survey.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)
    survey.set_geometric_factor()
    rho = dc.Simulation2DNodal(mesh, survey=survey, sigmaMap=cmap).dpred(sigma)
    ip_survey = D._survey(idx, locs, "apparent_chargeability")
    ip_survey.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)
    eta = np.where(block, 0.05, 0.0)
    charge = ip.Simulation2DNodal(mesh, survey=ip_survey, etaMap=maps.InjectActiveCells(mesh, active, 0.0), sigma=cmap * sigma).dpred(eta) * 1000
    rng = np.random.default_rng(7)
    rho_n = rho * (1 + 0.03 * rng.standard_normal(len(rho)))
    ch_n = charge + (0.03 * np.abs(charge) + 0.5) * rng.standard_normal(len(charge))
    return rows, rho_n, ch_n, topo


def test_dcip2d_recovers_block():
    rows, rho, ch, topo = _synthetic()
    req = {"readings": rows.tolist(), "rho": rho.tolist(), "chargeability": ch.tolist(), "topo": topo.tolist(),
           "mesh": {"cell": 5.0, "depth": 150.0}, "uncertainty": {"percent": 3, "floor": 0.0},
           "ipUncertainty": {"percent": 3, "floor": 0.5}, "maxIter": 20}
    events = []
    out = D.run_job(req, events.append)
    c = out["cells"]
    s, z, res, eta = (np.asarray(c[k]) for k in ("s", "z", "resistivity", "chargeability"))
    ground = np.interp(s, topo[:, 0], topo[:, 1])
    inb = (s > 280) & (s < 360) & (ground - z > 20) & (ground - z < 60)
    far = (s < 150) & (ground - z < 30)
    lo, hi = int(np.argmin(res)), int(np.argmax(eta))
    print(f"DC: {len(out['history'])} iterations, phi_d {out['phi_d']:.0f} / target {out['target']:.0f} (reached={out['reachedTarget']}); "
          f"min resistivity {res[lo]:.1f} at s={s[lo]:.0f} depth={ground[lo]-z[lo]:.0f}; block median {np.median(res[inb]):.1f} vs background {np.median(res[far]):.1f} ohm.m | "
          f"IP: phi_d {out['ip']['phi_d']:.0f}; max {eta[hi]:.1f} mV/V at s={s[hi]:.0f} depth={ground[hi]-z[hi]:.0f}; block median {np.median(eta[inb]):.1f} | {out['seconds']:.0f} s, stages {sorted({e.get('stage') for e in events})}")
    assert out["reachedTarget"]
    assert 260 <= s[lo] <= 380 and 5 <= ground[lo] - z[lo] <= 80
    assert np.median(res[inb]) < 0.5 * np.median(res[far])
    assert 260 <= s[hi] <= 380 and np.median(eta[inb]) > 5 * max(1e-3, np.median(eta[far]))
    # TASKS.csv #771 — no invented resistive patches at depth (sensitivity-weight threshold 1e-2; at SimPEG's
    # default 1e-12 the deep 100 ohm.m host read p95 236, max 661 ohm.m)
    deep = (ground - z > 80) & ~inb
    print(f"deep host (> 80 m): median {np.median(res[deep]):.0f}, p95 {np.percentile(res[deep], 95):.0f}, max {res[deep].max():.0f} ohm.m (true 100)")
    assert np.percentile(res[deep], 95) < 150 and res[deep].max() < 250


def test_pole_dipole_homogeneous():
    """A pole-dipole line (B at infinity, sent as None) over uniform 100 ohm.m ground: the data are exactly
    100 ohm.m apparent resistivity, and the inverted section must stay close to 100 everywhere it is supported."""
    x = np.arange(40) * 10.0
    rows = [[x[i], None, x[i] + n * 10, x[i] + n * 10 + 10] for i in range(40) for n in range(1, 7) if x[i] + n * 10 + 10 <= x[-1]]
    req = {"readings": rows, "rho": [100.0] * len(rows), "mesh": {"cell": 5.0, "depth": 80.0},
           "uncertainty": {"percent": 3}, "maxIter": 10}
    out = D.run_job(req, lambda e: None)
    res = np.asarray(out["cells"]["resistivity"]); sup = np.asarray(out["cells"]["support"])
    seen = res[sup > 0.5]  # #5876 — was 0.01 of the best-seen cell
    print(f"pole-dipole: {len(rows)} readings, phi_d {out['phi_d']:.1f} / {out['target']:.0f}, supported cells {seen.min():.1f}-{seen.max():.1f} ohm.m")
    assert out["reachedTarget"] and seen.min() > 85 and seen.max() < 115


def test_support_not_biased_against_conductors():
    """TASKS.csv #505 — support must not grey out conductive ground just because its apparent resistivities are
    small. Flat line, left half 1000 ohm.m, right half 30 ohm.m: the share of shallow cells under the panel's
    default cutoff must be about the same on both sides (unweighted support: ~77% conductive vs 0% at 0.02 of the best-seen cell), and so must the depth
    it reaches (#5876)."""
    from discretize.utils import active_from_xyz
    from simpeg import maps
    from simpeg.electromagnetics.static import resistivity as dc
    x = np.arange(64) * 10.0
    rows = np.array([[x[i], x[i] + 20, x[i] + 20 + n * 20, x[i] + 40 + n * 20] for i in range(64) for n in range(1, 7) if x[i] + 40 + n * 20 <= x[-1]])
    topo = np.c_[[-500.0, 1200.0], [1000.0, 1000.0]]
    pos = np.unique(rows.ravel())
    locs = np.c_[pos, np.full(len(pos), 1000.0)]
    idx = np.searchsorted(pos, rows)
    mesh, _ = D._mesh(pos, topo, 5.0, 150.0)
    tx = np.linspace(mesh.nodes_x[0], mesh.nodes_x[-1], 600)
    active = active_from_xyz(mesh, np.c_[tx, np.full(len(tx), 1000.0)])
    cc = mesh.cell_centers[active]
    sigma = np.where(cc[:, 0] < 315, 1 / 1000.0, 1 / 30.0)
    survey = D._survey(idx, locs, "apparent_resistivity")
    survey.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)
    survey.set_geometric_factor()
    rho = dc.Simulation2DNodal(mesh, survey=survey, sigmaMap=maps.InjectActiveCells(mesh, active, 1e-8)).dpred(sigma)
    rho = rho * (1 + 0.03 * np.random.default_rng(11).standard_normal(len(rho)))
    out = D.run_job({"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": 5.0, "depth": 150.0},
                     "uncertainty": {"percent": 3, "floor": 0.0}, "maxIter": 20}, lambda e: None)
    c = out["cells"]
    s, z, sup = (np.asarray(c[k]) for k in ("s", "z", "support"))
    shallow = (1000 - z) < 10
    res_side, con_side = shallow & (s > 100) & (s < 260), shallow & (s > 370) & (s < 530)
    g_res, g_con = np.mean(sup[res_side] < 0.5), np.mean(sup[con_side] < 0.5)
    print(f"support (0-10 m, cutoff 0.5): greyed {g_res:.0%} on the 1000 ohm.m side, {g_con:.0%} on the 30 ohm.m side; "
          f"median support {np.median(sup[res_side]):.3f} vs {np.median(sup[con_side]):.3f}")
    assert abs(g_con - g_res) <= 0.15, (g_res, g_con)
    d_res, d_con = (np.median(_seen_depth(s, 1000 - z, sup, lo, hi)) for lo, hi in ((100, 260), (370, 530)))
    print(f"  seen to {d_res:.0f} m on the 1000 ohm.m side, {d_con:.0f} m on the 30 ohm.m side; the readings sense {out['supportReference']['depthM']} m")
    assert abs(d_res - d_con) <= 0.35 * max(d_res, d_con), (d_res, d_con)


def _seen_depth(s, depth, sup, lo, hi):
    """Per column between lo and hi: the depth where the support falls under 0.5, read between two cell centres."""
    out = []
    for x in np.unique(s[(s > lo) & (s < hi)]):
        i = np.where(s == x)[0]
        i = i[np.argsort(depth[i])]
        ok = np.where(sup[i] >= 0.5)[0]
        k = int(ok.max()) if len(ok) else 0
        out.append(np.interp(-0.5, -sup[i][k:k + 2], depth[i][k:k + 2]) if len(ok) else 0.0)
    return out


def test_support_same_at_every_cell_size():
    """TASKS.csv #5876 - the same readings are seen to about the same depth with cells of 20, 10 and 5 m (against the best-seen cell the depth fell with the
    cell), near the depth the deepest tenth of them sense."""
    rows, rho, _, topo = _synthetic()
    got, want = {}, None
    for cell in (20.0, 10.0, 5.0):
        out = D.run_job({"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": cell, "depth": 120.0},
                         "uncertainty": {"percent": 5, "floor": 0.0}, "maxIter": 2}, lambda e: None)
        s, z, sup = (np.asarray(out["cells"][k]) for k in ("s", "z", "support"))
        want = out["supportReference"]["depthM"]
        got[cell] = float(np.median(_seen_depth(s, np.interp(s, topo[:, 0], topo[:, 1]) - z, sup, 150, 450)))
    print(f"  the deepest tenth senses {want} m; seen to", {k: round(v) for k, v in got.items()})
    assert max(got.values()) <= 1.25 * min(got.values()) and all(abs(v - want) <= 0.3 * want for v in got.values()), (want, got)


def test_ip_zero_reading_needs_a_floor():
    """TASKS.csv #564 — a 0 mV/V reading with a percent-only uncertainty would get std 0 (infinite weight):
    refused by the request validator and by run_job (before any inversion), accepted once a floor is given."""
    from fastapi import HTTPException
    from app.main import _validate_dcip2d
    x = np.arange(20) * 10.0
    rows = [[x[i], x[i] + 10, x[i] + 20 + n * 10, x[i] + 30 + n * 10] for i in range(20) for n in range(3) if x[i] + 30 + n * 10 <= x[-1]]
    base = {"readings": rows, "rho": [100.0] * len(rows), "chargeability": [0.0] + [5.0] * (len(rows) - 1),
            "mesh": {"cell": 5.0, "depth": 40.0}, "uncertainty": {"percent": 3}, "maxIter": 2}
    for iu, ok in (({"percent": 5}, False), ({}, False), ({"percent": 5, "floor": 0.5}, True)):
        req = dict(base, ipUncertainty=iu)
        try:
            _validate_dcip2d(req); valid = True
        except HTTPException as e:
            valid = False; print("  refused:", e.detail)
        assert valid == ok, iu
    try:
        D.run_job(dict(base, ipUncertainty={"percent": 5}), lambda e: None)
        raise AssertionError("run_job accepted a zero-std chargeability reading")
    except ValueError as e:
        print("  run_job:", e)


def test_flat_geometric_factor_on_a_ridge():
    """TASKS.csv #580 — uniform 100 ohm.m under a 60 m ridge (flanks to ~40 %), apparent resistivity written the way
    a receiver / contractor does: V over the geometric factor of the nominal FLAT spacings. Inverted with the
    draped factor this came back 76-127 ohm.m in the shallow supported cells (the factor difference fitted as
    structure); with the default flat factor it must stay within 85-115, and the run records the choice."""
    from discretize.utils import active_from_xyz
    from simpeg import maps
    from simpeg.electromagnetics.static import resistivity as dc
    from simpeg.electromagnetics.static.utils import static_utils
    x = np.arange(48) * 10.0
    rows = np.array([[x[i], x[i] + 20, x[i] + 20 + n * 20, x[i] + 40 + n * 20] for i in range(48) for n in range(1, 7) if x[i] + 40 + n * 20 <= x[-1]])
    tx_ = np.linspace(-500, 1000, 301)
    topo = np.c_[tx_, 1000 + 60 * np.exp(-((tx_ - 235) / 70.0) ** 2)]
    pos = np.unique(rows.ravel())
    idx = np.searchsorted(pos, rows)
    mesh, _ = D._mesh(pos, topo, 5.0, 120.0)
    tx = np.linspace(mesh.nodes_x[0], mesh.nodes_x[-1], 800)
    active = active_from_xyz(mesh, np.c_[tx, np.interp(tx, topo[:, 0], topo[:, 1])])
    survey = D._survey(idx, np.c_[pos, np.interp(pos, topo[:, 0], topo[:, 1])], "apparent_resistivity")
    survey.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)
    g_draped = survey.set_geometric_factor()
    volts = dc.Simulation2DNodal(mesh, survey=survey, sigmaMap=maps.InjectActiveCells(mesh, active, 1e-8)).dpred(np.full(int(active.sum()), 0.01)) * g_draped
    rho = volts / static_utils.geometric_factor(D._survey(idx, np.c_[pos, np.zeros_like(pos)], "apparent_resistivity"))
    out = D.run_job({"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": 5.0, "depth": 120.0},
                     "uncertainty": {"percent": 3}, "maxIter": 12}, lambda e: None)
    c = out["cells"]
    s, z, res, sup = (np.asarray(c[k]) for k in ("s", "z", "resistivity", "support"))
    shallow = (sup > 0.05) & (np.interp(s, topo[:, 0], topo[:, 1]) - z < 25)
    p5, p95 = np.percentile(res[shallow], [5, 95])
    print(f"flat geometric factor on a ridge: shallow supported cells {p5:.1f}-{p95:.1f} ohm.m (true 100), recorded {out['geometricFactor']}")
    assert out["geometricFactor"] == "flat" and out["reachedTarget"] and 85 < p5 and p95 < 115


def test_n_block_file_order():
    """TASKS.csv #652 — contractor TDIP files list readings by n-block (every source's n = 1, then n = 2 ...), not
    source by source. SimPEG regroups them by source; before #652 the data were passed in file order and paired
    with the wrong electrodes (this block scored phi_d/N = 508). The same synthetic, listed by n-block, must fit and
    recover the block, and predicted[i] must belong to the file's reading i."""
    rows, rho, ch, topo = _synthetic()
    nlev = np.round((rows[:, 2] - rows[:, 1]) / 20.0).astype(int)
    perm = np.argsort(nlev, kind="stable")
    rows, rho, ch = rows[perm], rho[perm], ch[perm]
    req = {"readings": rows.tolist(), "rho": rho.tolist(), "chargeability": ch.tolist(), "topo": topo.tolist(),
           "mesh": {"cell": 5.0, "depth": 150.0}, "uncertainty": {"percent": 3, "floor": 0.0},
           "ipUncertainty": {"percent": 3, "floor": 0.5}, "maxIter": 20}
    out = D.run_job(req, lambda e: None)
    pred, std = np.asarray(out["predicted"]), np.asarray(out["standardDeviation"])
    chi_file = float(np.mean(((rho - pred) / std) ** 2))
    ip_pred, ip_std = np.asarray(out["ip"]["predicted"]), np.asarray(out["ip"]["standardDeviation"])
    chi_ip = float(np.mean(((ch - ip_pred) / ip_std) ** 2))
    c = out["cells"]
    s, z, res = (np.asarray(c[k]) for k in ("s", "z", "resistivity"))
    ground = np.interp(s, topo[:, 0], topo[:, 1])
    lo = int(np.argmin(res))
    print(f"n-block order: {len(rows)} readings, DC chi {out['phi_d'] / out['target']:.2f} (file-order recompute {chi_file:.2f}), "
          f"IP chi {chi_ip:.2f}, {out['iterations']} iterations, min resistivity {res[lo]:.1f} at s={s[lo]:.0f}")
    assert out["reachedTarget"] and chi_file <= 1.05 and chi_ip <= 1.5
    assert abs(chi_file - out["phi_d"] / out["target"]) < 1e-6
    assert 260 <= s[lo] <= 380 and 5 <= ground[lo] - z[lo] <= 80


def test_per_reading_floor_from_the_file():
    """TASKS.csv #683 — the file's own error column as a per-reading floor: given in FILE order (here n-block order,
    which SimPEG regroups), each reading's returned standard deviation must be percent * |d| + max(floor, its own)."""
    rows, rho, ch, topo = _synthetic()
    nlev = np.round((rows[:, 2] - rows[:, 1]) / 20.0).astype(int)
    perm = np.argsort(nlev, kind="stable")
    rows, rho, ch = rows[perm], rho[perm], ch[perm]
    n = len(rho)
    fl_pct = np.where(np.arange(n) % 3 == 0, 10.0, 0.5)          # every third reading noisy (10 %)
    fl_ip = np.where(np.arange(n) % 4 == 0, 2.0, 0.0)            # every fourth chargeability reading +-2 mV/V
    req = {"readings": rows.tolist(), "rho": rho.tolist(), "chargeability": ch.tolist(), "topo": topo.tolist(),
           "mesh": {"cell": 5.0, "depth": 150.0}, "uncertainty": {"percent": 3, "floor": 0.0, "floorPerReadingPercent": fl_pct.tolist()},
           "ipUncertainty": {"percent": 3, "floor": 0.5, "floorPerReadingMvV": fl_ip.tolist()}, "maxIter": 2}
    out = D.run_job(req, lambda e: None)
    std = np.asarray(out["standardDeviation"])
    assert np.allclose(std, 0.03 * rho + np.maximum(0.0, fl_pct / 100.0 * rho))
    ip_std = np.asarray(out["ip"]["standardDeviation"])  # mV/V
    assert np.allclose(ip_std, 0.03 * np.abs(ch) + np.maximum(0.5, fl_ip))


def test_depth_of_investigation_index():
    """TASKS.csv #772 — the Oldenburg & Li DOI index: ~0 where the data control the model (the block and the
    shallow ground under the line), ~1 at depth where each run returns its own reference model."""
    rows, rho, _, topo = _synthetic()
    req = {"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": 5.0, "depth": 150.0},
           "uncertainty": {"percent": 3, "floor": 0.0}, "maxIter": 20, "doi": True}
    stages = set()
    out = D.run_job(req, lambda e: stages.add(e.get("stage")))
    c = out["cells"]
    s, z, doi, sup = (np.asarray(c[k]) for k in ("s", "z", "doi", "support"))
    ground = np.interp(s, topo[:, 0], topo[:, 1])
    depth = ground - z
    mid = (s > 150) & (s < 450)
    # the top 5 m (half the 10 m electrode spacing) is not resolved cell by cell: measured doi median 0.47 there,
    # although its sensitivity is the highest — so the data-controlled band is tested from 5 m down
    shallow, deep = mid & (depth > 5) & (depth < 45), mid & (depth > 110)
    blk = (s > 280) & (s < 360) & (depth > 20) & (depth < 60)
    reach = []
    for x in np.unique(s[mid]):
        k = (s == x)
        seen = k & (doi <= 0.2)
        reach.append((depth[seen].max() if seen.any() else 0.0, depth[k & (sup >= 0.5)].max() if (k & (sup >= 0.5)).any() else 0.0))
    reach = np.asarray(reach)
    print(f"DOI: {out['seconds']:.0f} s, stages {sorted(stages)}; median doi 5-45 m {np.median(doi[shallow]):.3f}, block {np.median(doi[blk]):.3f}, deep {np.median(doi[deep]):.3f}; "
          f"per column reach: DOI<=0.2 median {np.median(reach[:, 0]):.0f} m, support>=0.5 median {np.median(reach[:, 1]):.0f} m; method {out.get('doiMethod')}")
    assert {"doi-low", "doi-high"} <= stages and out["doiMethod"]["threshold"] == 0.2
    assert len(doi) == len(s) and np.all(doi >= 0)
    # The per-cell index INSIDE the block depends on how the two reference runs end (0.19 started from the main
    # result, 0.50 from the median half-space with fits 0.48x / 0.97x); the column reach does not (56-58 m every
    # time), so that is what is asserted and what the panel draws.
    assert np.median(doi[shallow]) < 0.25 and np.median(doi[deep]) > 0.8
    assert np.median(reach[:, 0]) > np.median(reach[:, 1])
    fits = out["doiMethod"]["misfitOfEachRun"]
    assert len(fits) == 2 and all(0.3 < f <= 1.5 for f in fits), fits


def test_ip_from_a_subset_of_readings():
    """TASKS.csv #2704 — DC on every reading with a resistivity, IP only on those with a chargeability (ipUse, as dcip3d's
    #1967): a quarter of the readings get absurd placeholder chargeabilities and ipUse false; the IP fit ignores them
    (its target counts the used readings, its outputs are null there), DC still uses all, and the block is still found."""
    from fastapi import HTTPException
    from app.main import _validate_dcip2d
    rows, rho, ch, topo = _synthetic()
    n = len(rows)
    use = [(i % 4) != 0 for i in range(n)]
    ch_wild = [999.0 if not u else float(c) for c, u in zip(ch, use)]
    req = {"readings": rows.tolist(), "rho": rho.tolist(), "chargeability": ch_wild, "ipUse": use, "topo": topo.tolist(),
           "mesh": {"cell": 5.0, "depth": 150.0}, "uncertainty": {"percent": 3, "floor": 0.0},
           "ipUncertainty": {"percent": 3, "floor": 0.5}, "maxIter": 20}
    _validate_dcip2d(dict(req))
    for bad in ([True] * (n - 1), [False] * n, ["yes"] * n):
        try:
            _validate_dcip2d(dict(req, ipUse=bad)); raise AssertionError(f"accepted ipUse {str(bad)[:20]}")
        except HTTPException as e:
            print("  refused:", e.detail)
    out = D.run_job(req, lambda e: None)
    ip = out["ip"]
    n_used = sum(use)
    assert ip["target"] == n_used and ip["readingsUsed"] == n_used and out["target"] == n, (ip["target"], out["target"])
    assert len(ip["predicted"]) == n and all((p is None) == (not u) for p, u in zip(ip["predicted"], use))
    assert len(out["predicted"]) == n and all(v is not None for v in out["predicted"])
    c = out["cells"]
    s, z, eta = (np.asarray(c[k]) for k in ("s", "z", "chargeability"))
    ground = np.interp(s, topo[:, 0], topo[:, 1])
    inb = (s > 280) & (s < 360) & (ground - z > 20) & (ground - z < 60)
    far = (s < 150) & (ground - z < 30)
    hi = int(np.argmax(eta))
    print(f"IP subset: {n_used} of {n} readings, phi_d {ip['phi_d']:.0f} / {ip['target']:.0f} (reached={ip['reachedTarget']}); max {eta[hi]:.1f} mV/V at s={s[hi]:.0f}, block median {np.median(eta[inb]):.1f}")
    assert ip["reachedTarget"]  # the 999 placeholders were never fitted
    assert 260 <= s[hi] <= 380 and np.median(eta[inb]) > 5 * max(1e-3, np.median(eta[far]))


def test_stalled_run_shows_the_last_model_that_gained():
    """TASKS.csv #5598 - when no step reaches the target, the model of the last step that still lowered the misfit by 10 %, not the
    most cooled one. The rule alone, without a mesh: phi_d of a run with a few bad readings (target 100), then runs it must not touch."""
    from app.geophys import fit_target as F

    def track(phis, target=100.0):
        t = F.Track(target)
        for k, p in enumerate(phis):
            t.push(k + 1, p, 1.0 / 2 ** k, [float(k + 1)])
        return t
    phis = [2477, 1544, 1140, 914, 790, 715, 665, 628, 598, 574, 562]
    few = lambda m: np.r_[np.ones(96), 9.0, 12.0, 11.0, 8.0]  # noqa: E731 - residuals in errors: four readings carry most of the misfit
    c = F.choose(track(phis), stalled=few)
    assert c["how"] == "stalled" and c["iteration"] == 5 and c["phi"] == 790 and list(c["model"]) == [5.0], c
    assert c["lastPhi"] == 562 and c["lastIteration"] == 11 and not c["overshot"]
    assert F.choose(track(phis))["how"] == "last"  # asked for only by the 2D resistivity run, where it was tested
    for ok in ([900, 400, 180, 98], [900, 400, 180, 60], [900, 400, 200], [900, 500, 160, 145, 135]):  # reached, overshot, still gaining, close to the target
        assert F.choose(track(ok), stalled=few)["how"] == "last", ok
    # where no few readings are why (errors stated too small, or strong structure), an earlier model lost a true body: the last one is shown
    for r in (np.full(100, 2.8), np.r_[np.full(97, 2.0), 6.5, 7.0, 6.2], np.r_[np.ones(60), np.full(40, 9.0)]):
        assert F.choose(track(phis), stalled=lambda m: r)["how"] == "last", r[-4:]


def test_bad_readings_do_not_stripe_the_section():
    """TASKS.csv #5598 - 6 of 339 readings far off (the row's synthetic had 4 of 229): the section shown stays near the 100 ohm.m host. The most
    cooled model swung by more than a factor of 10 from cell to cell. The run still says that it missed the target."""
    rows, rho, _, topo = _synthetic()
    bad = [20, 75, 130, 190, 250, 310]
    rho = rho.copy()
    rho[bad] *= [4, 0.25, 3, 0.3, 5, 0.2]
    out = D.run_job({"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": 10.0, "depth": 100.0},
                     "uncertainty": {"percent": 5, "floor": 0.0}, "maxIter": 12}, lambda e: None)
    s, sup, res = (np.asarray(out["cells"][k]) for k in ("s", "support", "resistivity"))
    host = res[(sup >= 0.5) & ((s < 220) | (s > 420))]
    p2, p98 = np.percentile(host, [2, 98])
    r = (rho - np.asarray(out["predicted"])) / np.asarray(out["standardDeviation"])
    print(f"bad readings: fit {out['phi_d'] / out['target']:.1f}x, {out['fitChoice']['how']}, iteration {out['fitChoice']['iteration']}; host 2-98 % {p2:.0f}-{p98:.0f} ohm.m; planted residuals {np.round(np.abs(r[bad]), 1).tolist()}")
    assert not out["reachedTarget"] and out["phi_d"] > 1.5 * out["target"]
    assert out["fitChoice"]["how"] == "stalled"
    assert p98 / p2 < 6, (p2, p98)
    assert np.all(np.abs(r[bad]) > 3)  # each planted one is still named as far from the model


def _ip_cases(run, n, body, uncertainty):
    """TASKS.csv #5986 — what an IP inversion gives for data without a signal. run(chargeability, **more) -> a result, n readings; body: the chargeability of a real body."""
    floor = uncertainty["floor"]
    zero = run([0.0] * n)
    ip = zero["ip"]
    assert set(zero["cells"]["chargeability"]) == {0.0}, max(zero["cells"]["chargeability"])  # the solver's start, 1 mV/V, was what came back
    assert ip["phi_d"] == 0 and set(ip["predicted"]) == {0.0} and ip["reachedTarget"] and ip["target"] == n and ip["iterations"] == 0
    assert ip["zeroModel"] == {"phi_d": 0.0, "readingsZero": True}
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
    rows, rho, ch, topo = _synthetic()
    un = {"percent": 3, "floor": 0.5}
    base = {"readings": rows.tolist(), "rho": rho.tolist(), "topo": topo.tolist(), "mesh": {"cell": 10.0, "depth": 150.0}, "uncertainty": {"percent": 3, "floor": 0.0}, "ipUncertainty": un, "maxIter": 6}
    def run(c, **more):
        out = D.run_job({**base, "chargeability": [float(v) for v in c], **more}, lambda e: None)
        out["ip"]["predicted"] = [v for v in out["ip"]["predicted"] if v is not None]
        return out
    _ip_cases(run, len(rows), ch.tolist(), un)
    none = D.run_job(base, lambda e: None)  # no IP at all: no model of zero
    assert none["ip"] is None and "chargeability" not in none["cells"]


if __name__ == "__main__":
    test_stalled_run_shows_the_last_model_that_gained()
    test_bad_readings_do_not_stripe_the_section()
    test_ip_zero_reading_needs_a_floor()
    test_pole_dipole_homogeneous()
    test_dcip2d_recovers_block()
    test_n_block_file_order()
    test_support_not_biased_against_conductors()
    test_support_same_at_every_cell_size()
    test_flat_geometric_factor_on_a_ridge()
    test_per_reading_floor_from_the_file()
    test_depth_of_investigation_index()
    test_ip_from_a_subset_of_readings()
    test_ip_without_a_signal()
    print("ALL PASSED")

