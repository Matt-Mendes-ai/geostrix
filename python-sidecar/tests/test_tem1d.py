"""TASKS.csv #3440 (step 1) — the 1D layered-earth TEM forward model (app/geophys/tem1d.py).

Plain script (no pytest in the venv): python tests/test_tem1d.py
  - the half-space closed forms of Ward & Hohmann (1988): a vertical dipole with the receiver at an offset (eq. 4.70) and a central
    loop (eq. 4.98), at a few centimetres' height
  - random layered models against empymod.bipole (a loop source and a loop receiver, the step-off, no displacement currents, no
    direct field) at airborne heights and offsets, and a central loop on the ground
  - SimPEG's 1D layered TDEM simulation, when it is installed
  - the waveform convolution (a linear ramp-off is the mean of the step-off response over the ramp) and the gate widths
  - the Jacobian (d data / d log10 conductivity) against finite differences
  - step 2: the inversion recovers a synthetic 3-layer earth (a conductor at 30-60 m) from its own data, with and without 3 % noise,
    through run_job; the request validation (app.main._validate_tem1d)
  - TASKS.csv #1987: the height (and rz) solved for with a prior, the posterior sd, a per-layer reference prior
"""
import math
import os
import sys
import time

import numpy as np
from scipy.special import erf

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.geophys import tem1d  # noqa: E402

MU0 = 4e-7 * math.pi
T = np.logspace(-5, -2, 13)


def check_half_space():
    sig = 0.01
    th = np.sqrt(MU0 * sig / (4 * T))
    r = 10.0
    x = th * r
    vmd = (1 / (2 * math.pi * MU0 * sig * r ** 5)) * (9 * erf(x) - (2 * x / math.sqrt(math.pi)) * (9 + 6 * x ** 2 + 4 * x ** 4) * np.exp(-x ** 2))
    ours = tem1d.step_off([[sig]], [], {"geom": "vmd", "r": r, "h": 0.01}, T)[0]
    q = ours / (MU0 * vmd)
    # outside the source's footprint on the ground the decay has the opposite sign of the central one (the off-axis reversal)
    print(f"VMD on a half-space, receiver 10 m off: ours / Ward & Hohmann 4.70 = {q.min():.5f} to {q.max():.5f} (sign reversed off-axis)")
    assert np.all(np.abs(np.abs(q) - 1) < 3e-3) and np.all(q < 0)
    a = 20.0
    xa = th * a
    loop = (1 / (MU0 * sig * a ** 3)) * (3 * erf(xa) - (2 / math.sqrt(math.pi)) * xa * (3 + 2 * xa ** 2) * np.exp(-xa ** 2))  # per unit current
    ours = tem1d.step_off([[sig]], [], {"geom": "loop", "a": a, "h": 0.01}, T)[0] * math.pi * a * a
    q = ours / (MU0 * loop)
    print(f"central loop (20 m) on a half-space: ours / Ward & Hohmann 4.98 = {q.min():.5f} to {q.max():.5f}")
    assert np.all(np.abs(q - 1) < 2e-3)


def _empymod_step_off(cond, thick, system, times):
    import empymod

    depth = np.r_[0.0, np.cumsum(thick)] if len(cond) > 1 else np.array([0.0])
    res = np.r_[2e14, 1.0 / np.asarray(cond, float)]
    z = -float(system.get("h", 0.0)) or -0.01
    zero = [0.0] * len(res)
    if system["geom"] == "vmd":
        out = empymod.bipole(src=[0, 0, z, 0, 90], rec=[-float(system["r"]), 0, z, 0, 90], depth=depth, res=res, freqtime=times, signal=-1,
                             msrc="loop", mrec="loop", verb=0, epermH=zero, epermV=zero, xdirect=None)
        return -np.asarray(out)
    raise ValueError("vmd only")


def check_against_empymod():
    rng = np.random.default_rng(3440)
    worst = 0.0
    for _ in range(6):
        n = int(rng.integers(1, 7))
        cond = 10 ** rng.uniform(-3.5, -0.5, n)
        thick = rng.uniform(2.0, 40.0, n - 1)
        system = {"geom": "vmd", "r": float(rng.uniform(5, 20)), "h": float(rng.uniform(20, 60))}
        a = tem1d.step_off([cond], thick, system, T)[0]
        b = _empymod_step_off(cond, thick, system, T)
        ok = np.abs(b) > 1e-6 * np.abs(b).max()  # where the decay has not fallen to the transform's noise
        worst = max(worst, float((np.abs(a - b)[ok] / np.abs(b)[ok]).max()))
    print(f"layered airborne models vs empymod.bipole (6 random models, 13 times 10 us to 10 ms): worst relative difference {worst:.2e}")
    assert worst < 2e-3


def check_against_simpeg():
    try:
        from simpeg import maps
        from simpeg.electromagnetics import time_domain as tdem
    except Exception as e:  # noqa: BLE001
        print(f"SimPEG 1D TDEM: not checked ({e})")
        return
    cond = np.array([0.02, 0.2, 0.005])
    thick = np.array([10.0, 30.0])
    h, r = 30.0, 13.0
    try:
        rx = tdem.receivers.PointMagneticFluxTimeDerivative(np.array([[r, 0.0, h]]), T, orientation="z")
        src = tdem.sources.MagDipole([rx], location=np.array([0.0, 0.0, h]), orientation="z", waveform=tdem.sources.StepOffWaveform())
        sim = tdem.Simulation1DLayered(survey=tdem.Survey([src]), thicknesses=thick, sigmaMap=maps.IdentityMap(nP=3))
        d = np.asarray(sim.dpred(cond))
    except Exception as e:  # noqa: BLE001
        print(f"SimPEG 1D TDEM: not checked (its API: {e})")
        return
    ours = tem1d.step_off([cond], thick, {"geom": "vmd", "r": r, "h": h}, T)[0]
    q = ours / -d
    print(f"against SimPEG Simulation1DLayered (step-off dB/dt, 13 times): ours / SimPEG = {q.min():.4f} to {q.max():.4f}")
    assert np.all(np.abs(q - 1) < 1e-2)


def check_waveform_and_gates():
    cond, thick, system = [0.05, 0.005], [25.0], {"geom": "vmd", "r": 13.0, "h": 35.0}
    ramp = 40e-6
    gates = np.logspace(-5, -3, 7)
    wf = [[-0.01, 0.0], [-0.01 + 1e-9, 1.0], [-ramp, 1.0], [0.0, 0.0]]  # on for 10 ms (a fast ramp-on), a 40 us linear ramp-off
    ours = tem1d.forward([cond], thick, system, gates, waveform=wf)[0]
    # the ramp-off alone: the mean of the step-off over [t, t + ramp]; the ramp-on 10 ms earlier adds - y(t + 10 ms)
    ref = []
    for g in gates:
        s = np.linspace(g, g + ramp, 401)
        y = tem1d.step_off([cond], thick, system, s)[0]
        on = tem1d.step_off([cond], thick, system, [g + 0.01 - 0.5e-9])[0][0]
        ref.append(np.trapezoid(y, s) / ramp - on)
    ref = np.asarray(ref)
    q = ours / ref
    print(f"40 us ramp-off and a 10 ms on-time vs a direct integration: ratio {q.min():.5f} to {q.max():.5f}")
    assert np.all(np.abs(q - 1) < 2e-3)
    # an ideal step-off: forward with no waveform is step_off at the gate centres
    a = tem1d.forward([cond], thick, system, gates)[0]
    b = tem1d.step_off([cond], thick, system, gates)[0]
    assert np.allclose(a, b, rtol=1e-12)
    # a gate's width: the mean over it
    w = gates * 0.2
    gw = tem1d.forward([cond], thick, system, gates, widths=w)[0]
    ref = np.array([np.trapezoid(tem1d.step_off([cond], thick, system, np.linspace(g - wi / 2, g + wi / 2, 301))[0], dx=wi / 300) / wi for g, wi in zip(gates, w)])
    q = gw / ref
    print(f"gates 20 % wide vs a direct mean: ratio {q.min():.5f} to {q.max():.5f}")
    assert np.all(np.abs(q - 1) < 1e-3)


def check_jacobian():
    cond = np.array([0.02, 0.2, 0.005, 0.05])
    thick = np.array([8.0, 20.0, 40.0])
    system = {"geom": "vmd", "r": 13.0, "h": 30.0}
    gates = np.logspace(-5, -2.5, 8)
    wf = [[-0.002, 0.0], [-0.0019, 1.0], [-5e-6, 1.0], [0.0, 0.0]]
    d, J = tem1d.forward([cond], thick, system, gates, waveform=wf, jac=True)
    m = np.log10(cond)
    eps = 1e-4
    worst = 0.0
    for k in range(len(cond)):
        mp, mm = m.copy(), m.copy()
        mp[k] += eps
        mm[k] -= eps
        fd = (tem1d.forward([10 ** mp], thick, system, gates, waveform=wf)[0] - tem1d.forward([10 ** mm], thick, system, gates, waveform=wf)[0]) / (2 * eps)
        worst = max(worst, float(np.max(np.abs(J[0, :, k] - fd) / (np.abs(d[0]) + 1e-30))))
    print(f"Jacobian d data / d log10 cond vs central differences (4 layers, 8 gates, a waveform): worst difference {worst:.1e} of the reading")
    assert worst < 1e-4


def check_speed():
    cond = np.full((32, 20), 0.01)
    thick = np.full(19, 5.0)
    system = {"geom": "vmd", "r": 13.0, "h": 30.0}
    gates = np.logspace(-5, -2, 24)
    tem1d.step_off(cond[:1], thick, system, gates)
    t0 = time.perf_counter()
    tem1d.step_off(cond, thick, system, gates, jac=True)
    dt = time.perf_counter() - t0
    print(f"speed: 32 soundings x 20 layers x 24 gates with the Jacobian in {dt * 1000:.0f} ms ({dt / 32 * 1000:.1f} ms a sounding)")


def check_inversion():
    system = {"geom": "vmd", "r": 13.0, "h": 30.0}
    gates = np.logspace(-5, math.log10(5e-3), 24)
    wf = [[-0.004, 0.0], [-0.0039, 1.0], [-3e-5, 1.0], [0.0, 0.0]]
    true_c, true_t = [0.01, 0.3, 0.005], [30.0, 30.0]
    d = tem1d.forward([true_c], true_t, system, gates, waveform=wf)[0] * tem1d.PV
    noisy = d * (1 + 0.03 * np.random.default_rng(1).standard_normal(d.size))
    t0 = time.perf_counter()
    out = tem1d.run_job({"system": system, "gates": gates.tolist(), "waveform": wf, "data": [noisy.tolist(), d.tolist()], "errRel": 0.03, "maxIter": 15}, lambda ev: None)
    dt = time.perf_counter() - t0
    thick = np.asarray(out["thick"])
    tops = np.r_[0.0, np.cumsum(thick)]
    mids = tops[:-1] + thick / 2
    for name, row, chi in zip(("3 % noise", "noise-free"), out["condMs"], out["chi"]):
        c = np.asarray(row[:-1]) / 1000.0  # S/m, the layers above the half-space
        peak = mids[int(np.argmax(c))]
        # the conductor's conductance (S): the true one is 0.3 S/m x 30 m = 9 S; a smooth model spreads it over the layers about it
        band = (mids > 15) & (mids < 80)
        conductance = float((c * thick)[band].sum())
        shallow = float(c[mids < 15].max())
        print(f"inversion ({name}): chi {chi:.2f}, peak at {peak:.0f} m ({c.max() * 1000:.0f} mS/m), conductance 15-80 m {conductance:.1f} S (true 9), "
              f"above 15 m at most {shallow * 1000:.1f} mS/m (true 10), DOI {out['doi'][0]:.0f} m")
        assert 0.4 < chi < 1.6
        assert 30 <= peak <= 60
        assert 0.6 * 9 < conductance < 1.4 * 9
        assert shallow < 0.03
    print(f"  2 stations in {dt:.1f} s")
    try:
        from fastapi import HTTPException
        from app.main import _validate_tem1d
    except Exception as e:  # noqa: BLE001
        print(f"request validation: not checked ({e})")
        return
    good = {"system": system, "gates": gates.tolist(), "data": [d.tolist()], "errRel": 0.05}
    _validate_tem1d(good)
    for bad, why in [({**good, "system": {"geom": "vmd", "h": 30}}, "no offset"), ({**good, "gates": gates[::-1].tolist()}, "decreasing gates"),
                     ({**good, "data": [d[:5].tolist()]}, "a short row"), ({**good, "waveform": [[-1e-3, 1.0], [-1e-5, 0.5]]}, "a waveform not ending off at 0")]:
        try:
            _validate_tem1d(bad)
        except HTTPException:
            continue
        raise AssertionError(f"accepted {why}")
    print("request validation: a good request passes, four bad ones are refused")


def check_step3():
    """step 3: two moments in one row, a height per station, partial results in the progress events, the validator's new fields"""
    system = {"geom": "vmd", "r": 13.0, "h": 30.0}
    lm = {"gates": np.logspace(-5, -3.5, 10).tolist(), "waveform": [[-0.0008, 0.0], [-0.00079, 1.0], [-5e-6, 1.0], [0.0, 0.0]]}
    hm = {"gates": np.logspace(-4, math.log10(6e-3), 14).tolist(), "waveform": [[-0.004, 0.0], [-0.0039, 1.0], [-4e-5, 1.0], [0.0, 0.0]]}
    true_c, true_t = [0.01, 0.3, 0.005], [30.0, 30.0]
    rows, heights = [], [25.0, 30.0, 41.0, 30.4]
    for h in heights:
        s = {**system, "h": h}
        a = tem1d.forward([true_c], true_t, s, lm["gates"], waveform=lm["waveform"])[0]
        b = tem1d.forward([true_c], true_t, s, hm["gates"], waveform=hm["waveform"])[0]
        rows.append((np.r_[a, b] * tem1d.PV).tolist())
    # a station's own height in one call: the same as one call a height (the kernel's per-station weights)
    cond = np.array([true_c] * 4)
    one = tem1d.forward(cond, true_t, {**system, "h": np.array(heights)}, hm["gates"], waveform=hm["waveform"], jac=True)
    for k, h in enumerate(heights):
        ref = tem1d.forward(cond[k:k + 1], true_t, {**system, "h": h}, hm["gates"], waveform=hm["waveform"], jac=True)
        assert np.allclose(one[0][k], ref[0][0], rtol=1e-12, atol=0) and np.allclose(one[1][k], ref[1][0], rtol=1e-12, atol=1e-30), k
    events = []
    out = tem1d.run_job({"system": system, "moments": [lm, hm], "data": rows, "heights": heights, "errRel": 0.03, "maxIter": 15}, events.append)
    assert len(events) == 2 and events[0]["iter"] == 0 and "partials" not in events[0]  # started, then one batch: the four heights together
    parts = events[-1]["partials"]
    seen = sorted(i for pt in parts for i in pt["idx"])
    assert seen == [0, 1, 2, 3], seen  # every station reported once
    # more stations than a batch: the events carry the last few batches, each station once
    ev2 = []
    tem1d.run_job({"system": system, "moments": [hm], "data": [r[10:] for r in rows] * 20, "heights": heights * 20, "errRel": 0.03, "maxIter": 2}, ev2.append)
    assert [e["iter"] for e in ev2] == [0, 32, 64, 80] and all(e["stations"] == 80 and e["passes"] == 1 for e in ev2)
    assert ev2[1]["etaS"] is None and ev2[2]["etaS"] is not None and ev2[3]["etaS"] == 0
    assert len(ev2) == 4 and [len(pt["idx"]) for pt in ev2[-1]["partials"]] == [32, 32, 16], [len(pt["idx"]) for pt in ev2[-1]["partials"]]
    assert events[1]["etaS"] is None  # the first batch carries the compile: no time left from it
    thick = np.asarray(out["thick"])
    mids = np.r_[0.0, np.cumsum(thick)][:-1] + thick / 2
    for k, (row, chi) in enumerate(zip(out["condMs"], out["chi"])):
        c = np.asarray(row[:-1]) / 1000.0
        conductance = float((c * thick)[(mids > 15) & (mids < 80)].sum())
        assert 0.4 < chi < 1.6 and 0.6 * 9 < conductance < 1.4 * 9 and 30 <= mids[int(np.argmax(c))] <= 60, (k, chi, conductance)
    # the partial rows are the final ones
    by = {i: pt["condMs"][j] for pt in parts for j, i in enumerate(pt["idx"])}
    assert all(by[i] == out["condMs"][i] for i in range(4))
    print(f"two moments (10 + 14 gates) and four heights (25-41 m): chi {min(out['chi']):.2f}-{max(out['chi']):.2f}, one batch; per-station heights match one call a height")
    from fastapi import HTTPException
    from app.main import _validate_tem1d
    good = {"system": system, "moments": [lm, hm], "data": rows, "heights": heights, "errRel": 0.03}
    _validate_tem1d(good)
    for bad, why in [({**good, "data": [r[:20] for r in rows]}, "rows of one moment only"), ({**good, "heights": heights[:2]}, "too few heights"),
                     ({**good, "heights": [25.0, -3.0, 30.0, 30.0]}, "a negative height"), ({**good, "moments": [lm, {"gates": [1e-3, 1e-4, 1e-2]}]}, "decreasing gates")]:
        try:
            _validate_tem1d(bad)
        except HTTPException:
            continue
        raise AssertionError(f"accepted {why}")
    print("step 3 validation: two moments and heights pass, four bad requests are refused")


def check_system_3485():
    """#3485: a loop of the frame's area with an offset receiver, the receiver above the transmitter, the receiver's low-pass filters, gates
    inside the turn-off, a bipolar waveform's earlier half-periods, and the gates as one fixed map of the frequencies"""
    cond, thick = [0.02, 0.2, 0.005], [25.0, 40.0]
    times = np.array([2e-6, 5e-6, 2e-5, 1e-4, 1e-3])
    # 1. the circular loop with an offset receiver against the loop's area integrated as dipoles (polar Gauss-Legendre, 8 x 24 points)
    a, r, h, rz = 10.36, 12.83, 35.0, 2.0
    loop = tem1d.step_off([cond], thick, {"geom": "cloop", "a": a, "r": r, "h": h, "rz": rz}, times)[0]
    xr, wr = np.polynomial.legendre.leggauss(8)
    rho = 0.5 * a * (xr + 1.0); wrho = 0.5 * a * wr
    phi = 2 * math.pi * (np.arange(24) + 0.5) / 24
    acc = np.zeros_like(times)
    for rr, wq in zip(rho, wrho):
        for ph in phi:
            d = math.hypot(r - rr * math.cos(ph), rr * math.sin(ph))
            acc += wq * rr * (2 * math.pi / 24) * tem1d.step_off([cond], thick, {"geom": "vmd", "r": d, "h": h, "rz": rz}, times)[0]
    ratio = loop / (acc / (math.pi * a * a))
    assert np.all(np.abs(ratio - 1) < 3e-3), ratio
    small = tem1d.step_off([cond], thick, {"geom": "cloop", "a": 0.05, "r": r, "h": h}, times)[0] / tem1d.step_off([cond], thick, {"geom": "vmd", "r": r, "h": h}, times)[0]
    assert np.all(np.abs(small - 1) < 1e-4), small
    print(f"loop of radius {a} m, receiver {r} m off and {rz} m up, vs its area as 192 dipoles: ratio {ratio.min():.4f} to {ratio.max():.4f}; a 5 cm loop is the dipole")
    # 2. the receiver's height: against empymod with the receiver 3 m above the source
    import empymod
    T = np.array([1e-5, 1e-4, 1e-3])
    ours = tem1d.step_off([cond], thick, {"geom": "vmd", "r": 13.0, "h": 30.0, "rz": 3.0}, T)[0]
    z0 = [0.0] * 4
    emp = -np.asarray(empymod.bipole(src=[0, 0, -30.0, 0, 90], rec=[-13.0, 0, -33.0, 0, 90], depth=np.r_[0.0, np.cumsum(thick)], res=np.r_[2e14, 1.0 / np.asarray(cond)],
                                     freqtime=T, signal=-1, msrc="loop", mrec="loop", verb=0, epermH=z0, epermV=z0, xdirect=None))
    assert np.all(np.abs(ours / emp - 1) < 3e-3), ours / emp
    print(f"receiver 3 m above the transmitter vs empymod: ratio {np.min(ours / emp):.4f} to {np.max(ours / emp):.4f}")
    # 3. the receiver's first-order low-pass filters (one at 300 kHz; SkyTEM's 210 and 300 kHz), against the unfiltered step-off convolved with
    #    the filters' impulse response, the image field's instantaneous part included: y_f(t) = Int h(s) y(t - s) ds + mu0 Hs_inf h(t).
    #    Within ~2 us of the turn-off the two parts nearly cancel (the filtered response crosses zero), so there the error is measured
    #    against the parts' size; no system uses those times (SkyTEM's transition zone)
    base = {"geom": "vmd", "r": 13.0, "h": 30.0}
    hinf = tem1d.hs_inf(base)[0]
    tt = np.array([1.5e-6, 3e-6, 5e-6, 8e-6, 3e-5])
    u, wu = np.polynomial.legendre.leggauss(80)
    worst_late, worst_early = 0.0, 0.0
    for fcs in ([3e5], [2.1e5, 3e5]):
        taus = [1.0 / (2 * math.pi * f) for f in fcs]
        hf = (lambda s, a=taus[0]: np.exp(-s / a) / a) if len(taus) == 1 else (lambda s, a=taus[0], b=taus[1]: (np.exp(-s / a) - np.exp(-s / b)) / (a - b))
        ours = tem1d.forward([cond], thick, {**base, "filters": fcs}, tt)[0]
        for t, o in zip(tt, ours):
            lo = math.log(1e-10 / t)
            x = t * np.exp(0.5 * lo * (1 - u))  # graded toward the response's sharp start
            y = tem1d.step_off([cond], thick, base, x)[0]
            inst = MU0 * hinf * hf(t)
            ref = np.sum(-0.5 * lo * wu * x * hf(t - x) * y) + inst
            if t >= 5e-6:
                worst_late = max(worst_late, abs(o / ref - 1))
            else:
                worst_early = max(worst_early, abs(o - ref) / (abs(ref) + abs(inst)))
    assert worst_late < 2e-3 and worst_early < 1e-2, (worst_late, worst_early)
    print(f"low-pass filters (300 kHz; 210 + 300 kHz) vs the time-domain convolution: from 5 us within {worst_late:.1e}; at 1.5-3 us, where the "
          f"parts cancel, within {worst_early:.1e} of their size")
    # #3501 — a filter given with its order: [fc, 2] is two first-order filters at fc (a receiver coil, a resonant circuit)
    two = tem1d.forward([cond], thick, {**base, "filters": [[2.1e5, 2], 3e5]}, tt)[0]
    same = tem1d.forward([cond], thick, {**base, "filters": [2.1e5, 2.1e5, 3e5]}, tt)[0]
    assert np.allclose(two, same, rtol=1e-12), two / same
    print("a second-order filter = two first-order ones at its cut-off")
    # #3501 — a decay predicted below zero at one gate (inside a turn-off, past a filter's zero crossing) must not derail the fit: the
    # log-space misfit floors it at a thousandth of its reading, with no gradient (it was log(1e-9), whose gradient swamped the station)
    from app.geophys.em1d import invert_batch

    class _OneGateBelowZero:
        kind = "log"

        def forward_fn(self, m, thick, jac=False):
            m = np.atleast_2d(np.asarray(m, float))
            c = 2e4 * 10.0 ** m[:, :1]
            p = np.hstack([0.5 * c - 300.0, c * np.array([1.0, 0.5, 0.25])])
            J = np.zeros(p.shape + (m.shape[1],))
            J[:, 0, 0] = 0.5 * c[:, 0] * math.log(10)
            J[:, 1:, 0] = c * np.array([1.0, 0.5, 0.25]) * math.log(10)
            return (p, J) if jac else p

    d = np.array([[100.0, 200.0, 100.0, 50.0]])  # the first gate is predicted below zero over much of the range
    mm, cc, pp, _, _ = invert_batch(_OneGateBelowZero(), d, 0.05 * d, np.array([]), max_iter=15)
    # the stated objective (the floored log misfit), by brute force over the one parameter: the fit must land near its minimum (within the
    # pull toward the reference that invert_batch keeps while chi stays above 1)
    grid = np.linspace(-4.0, 0.5, 4501)
    pg = _OneGateBelowZero().forward_fn(grid[:, None], None)
    lw = 1.0 / np.log1p(0.05)
    chi_g = np.sqrt((((np.log(np.maximum(pg, 1e-3 * d)) - np.log(d)) * lw) ** 2).mean(axis=1))
    assert np.isfinite(cc[0]) and cc[0] <= 1.05 * chi_g.min() and abs(mm[0, 0] - grid[np.argmin(chi_g)]) < 0.06, (mm, cc, chi_g.min(), grid[np.argmin(chi_g)])
    print(f"one gate predicted below zero over much of the range: the fit lands near the floored misfit's minimum (log10 sigma {mm[0, 0]:.3f}, "
          f"brute force {grid[np.argmin(chi_g)]:.3f}; chi {cc[0]:.2f} vs {chi_g.min():.2f})")
    # #3502 — the frame's tilt: with the receiver's position held (its height is rz), tilting both coils with the frame scales the reading by
    # cos(tilt) (against empymod: src and rec dipoles tilted by the pitch; roll likewise); the survey applies a per-station factor
    import empymod
    T3 = np.array([2e-5, 2e-4, 2e-3])
    z0 = [0.0] * 4
    kw = dict(depth=np.r_[0.0, np.cumsum(thick)], res=np.r_[2e14, 1.0 / np.asarray(cond)], freqtime=T3, signal=-1, msrc="loop", mrec="loop", verb=0, epermH=z0, epermV=z0, xdirect=None)
    level = -np.asarray(empymod.bipole(src=[0, 0, -40.0, 0, 90], rec=[-13.0, 0, -42.0, 0, 90], **kw))
    for az, ang in ((0.0, 6.0), (90.0, 6.0)):
        tilted = -np.asarray(empymod.bipole(src=[0, 0, -40.0, az, 90 - ang], rec=[-13.0, 0, -42.0, az, 90 - ang], **kw))
        assert np.all(np.abs(tilted / level / math.cos(math.radians(ang)) - 1) < 1.5e-3), tilted / level
    sv1 = tem1d.TemSurvey({"geom": "vmd", "r": 13.0, "h": np.array([30.0, 30.0]), "tilt": np.array([1.0, 0.99])}, gates=[1e-4, 1e-3])
    m2 = np.log10(np.array([cond, cond]))
    p2, J2 = sv1.forward_fn(m2, np.asarray(thick), jac=True)
    assert abs(p2[1, 0] / p2[0, 0] - 0.99) < 1e-12 and abs(J2[1, 0, 0] / J2[0, 0, 0] - 0.99) < 1e-12
    print("frame tilt: both coils tilted 6 degrees (pitch, roll) / level = cos(6 deg) within 1.5e-3 (empymod); a station's factor scales its data and Jacobian")
    # 4. gates inside a 20 us linear turn-off (no filter: the instantaneous part counted), against a direct integration
    wf = [[-2.002e-3, 0.0], [-2.0e-3, 1.0], [-2e-5, 1.0], [0.0, 0.0]]
    g = np.array([-1.2e-5, -4e-6, 3e-6, 2e-5])
    sysr = {"geom": "vmd", "r": 13.0, "h": 30.0}
    ours = tem1d.forward([cond], thick, sysr, g, waveform=wf)[0]
    hinf = tem1d.hs_inf(sysr)[0]
    ref = []
    for t in g:
        tot = 0.0
        for a0, b0, sl in ((-2.002e-3, -2.0e-3, 500.0), (-2e-5, 0.0, -5e4)):
            hi = min(b0, t)
            if hi <= a0:
                continue
            u, wu = np.polynomial.legendre.leggauss(60)
            # s = t - tau in [t - hi, t - a0], graded toward its lower end
            lo_s, hi_s = t - hi, t - a0
            v = np.linspace(0, 1, 2)
            q = 0.5 * (u + 1)
            sgrid = lo_s + (hi_s - lo_s) * q ** 3 if lo_s < 1e-7 else lo_s + (hi_s - lo_s) * q
            jac = (hi_s - lo_s) * 3 * q ** 2 * 0.5 if lo_s < 1e-7 else 0.5 * (hi_s - lo_s) * np.ones_like(q)
            sgrid = np.maximum(sgrid, 1e-10)
            y = tem1d.step_off([cond], thick, sysr, sgrid)[0]
            tot += -sl * np.sum(wu * jac * y)
            if a0 < t < b0:
                tot += -MU0 * hinf * sl
        ref.append(tot)
    rr = ours / np.array(ref)
    assert np.all(np.abs(rr - 1) < 5e-3), rr
    print(f"gates inside a 20 us turn-off (-12 and -4 us) and after it vs a direct integration: ratio {rr.min():.4f} to {rr.max():.4f}")
    # 5. a bipolar waveform at 25 Hz: the steady state is the alternating sum of the earlier half-periods' pulses
    g2 = np.array([1e-5, 1e-4, 1e-3, 5e-3])
    rep = tem1d.forward([cond], thick, sysr, g2, waveform=wf, base_freq=25.0)[0]
    half = 0.5 / 25.0
    manual = sum((-1) ** k * tem1d.forward([cond], thick, sysr, g2 + k * half, waveform=wf)[0] for k in range(tem1d.N_HALF_PERIODS))
    assert np.allclose(rep, manual, rtol=2e-3), rep / manual
    one = tem1d.forward([cond], thick, sysr, g2, waveform=wf)[0]
    print(f"a 25 Hz bipolar waveform = the alternating sum of {tem1d.N_HALF_PERIODS} half-periods (worst {np.max(np.abs(rep / manual - 1)):.1e}); "
          f"the earlier pulses lower the 5 ms gate to {rep[-1] / one[-1]:.3f} of one pulse's")
    # 6. the validator takes the new system and moment fields, and refuses bad ones
    from fastapi import HTTPException
    from app.main import _validate_tem1d
    good = {"system": {"geom": "cloop", "a": 10.36, "r": 12.83, "h": 30.0, "rz": 2.0, "filters": [2.1e5, 3e5]},
            "moments": [{"gates": g.tolist(), "widths": [1e-6] * 4, "waveform": wf, "baseFreq": 210.0}], "data": [[1.0] * 4], "rz": [1.5], "errRel": 0.05}
    _validate_tem1d(good)
    _validate_tem1d({**good, "system": {**good["system"], "filters": [[2.1e5, 2], 3e5]}})  # #3501: the coil's, second order
    _validate_tem1d({**good, "tilt": [0.995]})  # #3502
    for bad, why in [({**good, "system": {**good["system"], "filters": [10.0]}}, "a 10 Hz filter"),
                     ({**good, "moments": [{**good["moments"][0], "gates": [-3e-3, 1e-5, 2e-5, 3e-5]}]}, "a gate before the waveform"),
                     ({**good, "moments": [{**good["moments"][0], "baseFreq": 400.0}]}, "a half-period shorter than the waveform"),
                     ({**good, "rz": [50.0]}, "a receiver 50 m above"),
                     ({**good, "system": {**good["system"], "filters": [[2.1e5, 3]]}}, "a third-order filter"),
                     ({**good, "tilt": [0.3]}, "a tilt factor of 0.3"),
                     ({**good, "gapM": -5}, "a negative tie gap")]:
        try:
            _validate_tem1d(bad)
        except HTTPException:
            continue
        raise AssertionError(f"accepted {why}")
    print("system validation: a loop, filters (one second order), receiver heights, a tilt and a base frequency pass; seven bad requests are refused")


def check_prior_geometry_1987():
    """TASKS.csv #1987 (Stage A) — a 4-layer earth seen from 40 m by a SkyTEM-like frame, the altimeter reading 43 m: the height solved
    for (prior: the altimeter, sd 3 m) lands within its posterior sd; the sd shrinks with lower noise; a tight per-layer prior returns the
    reference and a wide one today's result; the line search's stations keep their own heights (rows); the time a station with each piece."""
    system = {"geom": "cloop", "a": 10.36, "r": 12.83, "h": 40.0, "rz": 2.0}
    gates = np.logspace(math.log10(1e-5), math.log10(5e-3), 24)
    wf = [[-0.004, 0.0], [-0.0039, 1.0], [-3e-5, 1.0], [0.0, 0.0]]
    d0 = tem1d.forward([[0.02, 0.005, 0.2, 0.01]], [20.0, 40.0, 40.0], system, gates, waveform=wf)[0] * tem1d.PV
    S = 16

    def run(extra, rel=0.03, seed=1):
        rng = np.random.default_rng(seed)
        data = [(d0 * (1 + rel * rng.standard_normal(d0.size))).tolist() for _ in range(S)]
        t0 = time.perf_counter()
        out = tem1d.run_job({"system": {**system, "h": 43.0}, "gates": gates.tolist(), "waveform": wf, "heights": [43.0] * S, "data": data,
                             "errRel": rel, "maxIter": 15, **extra}, lambda ev: None)
        return out, (time.perf_counter() - t0) / S * 1000

    fixed, t_fix = run({})
    free, t_h = run({"free": {"height": {"sd": 3.0}}})
    both, t_hr = run({"free": {"height": {"sd": 3.0}, "rz": {"sd": 0.5}}})
    h, hsd = np.array(free["heightM"]), np.array(free["heightSdM"])
    rms = float(np.sqrt(np.mean((h - 40.0) ** 2)))
    print(f"height free (true 40 m, altimeter 43, prior sd 3): solved {h.mean():.2f} m (spread {h.std():.2f}), posterior sd {np.median(hsd):.2f}, "
          f"rms error {rms:.2f}; chi {np.median(fixed['chi']):.2f} fixed, {np.median(free['chi']):.2f} free; "
          f"rz (prior 2.0, sd 0.5) {np.mean(both['rzM']):.2f} sd {np.median(both['rzSdM']):.2f}: the data do not resolve it")
    assert abs(h.mean() - 40.0) < np.median(hsd) < 3.0 and rms < 1.5 * np.median(hsd)
    assert 0.6 < np.median(free["chi"]) < 1.4
    assert np.median(both["rzSdM"]) > 0.9 * 0.5  # rz is left at its prior: its sd stays the prior's
    sd_lay = np.array(fixed["sdLog"], float)
    print(f"posterior sd (decades): {np.median(sd_lay[:, 0]):.3f} at the top, {np.median(sd_lay[:, 10]):.3f} at layer 11, "
          f"{np.median(sd_lay[:, -1]):.3f} in the half-space below the DOI")
    assert np.median(sd_lay[:, -1]) > 3 * np.median(sd_lay[:, 10])
    lo, _ = run({"free": {"height": {"sd": 3.0}}}, rel=0.01, seed=2)
    hi, _ = run({"free": {"height": {"sd": 3.0}}}, rel=0.05, seed=2)
    print(f"noise 1 % / 5 %: layer sd median {np.median(lo['sdLog']):.3f} / {np.median(hi['sdLog']):.3f}, height sd {np.median(lo['heightSdM']):.2f} / {np.median(hi['heightSdM']):.2f}")
    assert np.median(lo["sdLog"]) < np.median(hi["sdLog"]) and np.median(lo["heightSdM"]) < np.median(hi["heightSdM"])
    N = len(fixed["thick"]) + 1
    m0 = np.log10(np.array(fixed["condMs"], float))
    tight, _ = run({"prior": {"condMs": [30.0] * N, "sdLog": 1e-3}})
    wide, _ = run({"prior": {"condMs": [30.0] * N, "sdLog": 10.0}})
    d_tight = float(np.abs(np.log10(np.array(tight["condMs"], float)) - math.log10(30.0)).max())
    d_wide = float(np.abs(np.log10(np.array(wide["condMs"], float)) - m0).max())
    print(f"prior 30 mS/m: sd 0.001 decades -> within {d_tight:.4f} of it (chi {np.median(tight['chi']):.1f}); sd 10 -> within {d_wide:.4f} of no prior")
    assert d_tight < 0.01 and d_wide < 0.02
    # the line search runs on a subset of the batch: each station keeps its own height (before #1987 the subset took the batch's mean)
    sv = tem1d.TemSurvey({**system, "h": np.array([25.0, 40.0, 60.0, 80.0])}, gates=gates, waveform=wf)
    mm = np.full((4, 3), -2.0)
    thick = np.array([20.0, 40.0])
    rows = np.array([1, 3])
    assert np.allclose(sv.forward_fn(mm[rows], thick, rows=rows), sv.forward_fn(mm, thick)[rows])
    assert np.allclose(sv.forward_fn(mm[rows], thick, rows=rows, geo={"h": np.array([60.0, 25.0])}), sv.forward_fn(mm, thick)[[2, 0]])
    print(f"time a station: {t_fix:.0f} ms, height free {t_h:.0f} ms (+{100 * (t_h / t_fix - 1):.0f} %), height and rz {t_hr:.0f} ms (+{100 * (t_hr / t_fix - 1):.0f} %)")
    try:
        from fastapi import HTTPException
        from app.main import _validate_tem1d
    except Exception as e:  # noqa: BLE001
        print(f"#1987 validation: not checked ({e})")
        return
    good = {"system": system, "gates": gates.tolist(), "data": [d0.tolist()] * 2, "errRel": 0.05, "layers": {"n": 5, "first": 3, "bottom": 100},
            "prior": {"condMs": [30, None, 30, 30, 30], "sdLog": [0.3] * 5}, "free": {"height": {"sd": 3}, "rz": {"sd": 0.5}}}
    _validate_tem1d(good)
    _validate_tem1d({**good, "prior": {"condMs": [[30] * 5] * 2, "sdLog": 0.5}})
    for bad, why in [({**good, "prior": {"condMs": [30] * 6, "sdLog": 0.3}}, "a prior of the wrong length (one a layer: n, the half-space included)"),
                     ({**good, "prior": {"condMs": [30] * 5}}, "a prior with no uncertainty"),
                     ({**good, "prior": {"condMs": [30] * 5, "sdLog": 0}}, "a zero uncertainty"),
                     ({**good, "free": {"height": {}}}, "a freed height with no sd"), ({**good, "free": {"pitch": {"sd": 1}}}, "pitch (Stage B)")]:
        try:
            _validate_tem1d(bad)
        except HTTPException:
            continue
        raise AssertionError(f"accepted {why}")
    print("#1987 validation: a prior (a row, or one a station) and a freed height / rz pass; five bad requests are refused")


def check_bfield_4132():
    """TASKS.csv #4132 — a B-field receiver (fluxgate / SQUID: Bz, not dB/dt): a central loop's B over a half-space against Ward & Hohmann's
    closed form (eq. 4.97, the step-off H at the loop's centre), B at t against the dB/dt decay integrated from t on, gates inside the turn-off
    refused, the Jacobian, and a synthetic ground loop's B-field data inverted back to its conductor. Synthetic only."""
    a, sig = 50.0, 0.01
    th = np.sqrt(MU0 * sig / (4 * T))
    hz = (1 / (2 * a)) * (3 / (math.sqrt(math.pi) * th * a) * np.exp(-(th * a) ** 2) + (1 - 3 / (2 * (th * a) ** 2)) * erf(th * a))  # per unit current
    ours = tem1d.step_off([[sig]], [], {"geom": "loop", "a": a, "h": 0.01, "quantity": "B"}, T)[0] * math.pi * a * a
    q = ours / (MU0 * hz)
    print(f"B-field, central loop (50 m) on a half-space: ours / Ward & Hohmann 4.97 = {q.min():.5f} to {q.max():.5f}")
    assert np.all(np.abs(q - 1) < 2e-3)
    cond, thick, system = [[0.01, 0.1, 0.005]], [30.0, 40.0], {"geom": "loop", "a": 100.0, "h": 0.05}
    s = np.logspace(-6, 1, 20000)
    y = tem1d.step_off(cond, thick, system, s)[0]
    for t in (1e-4, 1e-3):
        b = tem1d.step_off(cond, thick, {**system, "quantity": "B"}, [t])[0][0]
        m = s >= t
        ref = float(np.trapezoid(y[m], s[m]))
        print(f"B at {t * 1000:g} ms against the dB/dt decay integrated from then on: ratio {b / ref:.4f}")
        assert abs(b / ref - 1) < 1e-2
    wf = [[-0.0204 - 1e-6, 0.0], [-0.0204, 1.0], [-0.0004, 1.0], [0.0, 0.0]]
    try:
        tem1d.forward(cond, thick, {**system, "quantity": "B"}, np.array([-1e-4, 1e-3, 1e-2]), waveform=wf)
        raise AssertionError("a B-field gate inside the turn-off was accepted")
    except ValueError:
        pass
    gates = np.logspace(-4, math.log10(5e-2), 20)
    bsys = {"geom": "loop", "a": 112.8, "h": 0.05, "quantity": "B"}
    d, J = tem1d.forward(cond, thick, bsys, gates, waveform=wf, jac=True)
    m0, eps, worst = np.log10(cond[0]), 1e-4, 0.0
    for k in range(3):
        mp, mm = m0.copy(), m0.copy()
        mp[k] += eps
        mm[k] -= eps
        fd = (tem1d.forward([10 ** mp], thick, bsys, gates, waveform=wf)[0] - tem1d.forward([10 ** mm], thick, bsys, gates, waveform=wf)[0]) / (2 * eps)
        worst = max(worst, float(np.max(np.abs(J[0, :, k] - fd) / (np.abs(d[0]) + 1e-30))))
    print(f"B-field Jacobian vs central differences: worst difference {worst:.1e} of the reading")
    assert worst < 1e-4 and np.all(d > 0)
    true_c, true_t = [0.01, 0.3, 0.005], [30.0, 30.0]
    obs = tem1d.forward([true_c], true_t, bsys, gates, waveform=wf)[0] * tem1d.PV  # pT / (A m^2)
    noisy = obs * (1 + 0.03 * np.random.default_rng(2).standard_normal(obs.size))
    out = tem1d.run_job({"system": bsys, "gates": gates.tolist(), "waveform": wf, "data": [noisy.tolist()], "errRel": 0.03, "maxIter": 15}, lambda ev: None)
    th_ = np.asarray(out["thick"])
    mids = np.r_[0.0, np.cumsum(th_)][:-1] + th_ / 2
    c = np.asarray(out["condMs"][0][:-1]) / 1000.0
    band = (mids > 15) & (mids < 80)
    conductance = float((c * th_)[band].sum())
    print(f"B-field inversion (ground loop, 3 % noise): chi {out['chi'][0]:.2f}, peak at {mids[int(np.argmax(c))]:.0f} m, conductance 15-80 m {conductance:.1f} S (true 9)")
    assert 0.4 < out["chi"][0] < 1.6 and 0.6 * 9 < conductance < 1.4 * 9
    # the same data read as dB/dt: no model fits it (what the pane did before)
    bad = tem1d.run_job({"system": {k: v for k, v in bsys.items() if k != "quantity"}, "gates": gates.tolist(), "waveform": wf, "data": [noisy.tolist()], "errRel": 0.03, "maxIter": 15}, lambda ev: None)
    print(f"  the same readings inverted as dB/dt: chi {bad['chi'][0]:.1f}")
    assert bad["chi"][0] > 5


def check_rx_offset_4140():
    """TASKS.csv #4140 — a fixed loop's receivers each at their own distance from its centre (geom 'loop' with rx): against 'cloop' (the J0
    filter at that one offset), one call with an offset a station against one call each, the Jacobian, the request validation, and a
    synthetic in-loop B-field survey inverted with and without the offsets. Synthetic only."""
    a, h = 112.8, 0.05
    cond, thick = [[0.01, 0.2, 0.005]], [20.0, 40.0]
    gates = np.logspace(-4, math.log10(5e-2), 15)
    wf = [[-0.0204 - 1e-6, 0.0], [-0.0204, 1.0], [-0.0004, 1.0], [0.0, 0.0]]
    worst = 0.0
    # 'cloop' samples J1(l a) on the J0 filter at r, so it loses accuracy near the centre (7 % at 2 m, 0.3 % at 20 m off a 113 m loop's
    # centre, the latest gate): compared from 60 m out, and near the centre the offset's effect must grow as r^2, as a loop's field does
    for q in ("dBdt", "B"):
        for r in (60.0, 100.0, 130.0):
            ours = tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h, "rx": r, "quantity": q}, gates, waveform=wf)[0]
            ref = tem1d.forward(cond, thick, {"geom": "cloop", "a": a, "r": r, "h": h, "quantity": q}, gates, waveform=wf)[0]
            worst = max(worst, float(np.max(np.abs(ours / ref - 1))))
    print(f"loop with the receiver off its centre (60-130 m, a 113 m loop) against 'cloop': worst {worst:.1e}")
    assert worst < 5e-4
    late = gates[-1:]
    c0 = tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h}, late, waveform=wf)[0][0]
    dev = {r: tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h, "rx": r}, late, waveform=wf)[0][0] / c0 - 1 for r in (5.0, 10.0, 20.0)}
    print(f"  near the centre: the change at 10 / 5 m is {dev[10.0] / dev[5.0]:.3f}, at 20 / 10 m {dev[20.0] / dev[10.0]:.3f} (r^2: 4)")
    assert abs(dev[10.0] / dev[5.0] - 4) < 0.1 and abs(dev[20.0] / dev[10.0] - 4) < 0.2
    rs = np.array([0.0, 40.0, 90.0])
    batch = tem1d.forward(np.repeat(cond, 3, axis=0), thick, {"geom": "loop", "a": a, "h": h, "rx": rs, "quantity": "B"}, gates, waveform=wf)
    one = np.array([tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h, "rx": float(r), "quantity": "B"}, gates, waveform=wf)[0] for r in rs])
    assert np.allclose(batch, one, rtol=1e-10)
    assert np.allclose(one[0], tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h, "quantity": "B"}, gates, waveform=wf)[0], rtol=1e-12), "rx 0 is the central loop"
    d, J = tem1d.forward(cond, thick, {"geom": "loop", "a": a, "h": h, "rx": 70.0, "quantity": "B"}, gates, waveform=wf, jac=True)
    m0, eps, wj = np.log10(cond[0]), 1e-4, 0.0
    for k in range(3):
        mp, mm = m0.copy(), m0.copy()
        mp[k] += eps
        mm[k] -= eps
        sysk = {"geom": "loop", "a": a, "h": h, "rx": 70.0, "quantity": "B"}
        fd = (tem1d.forward([10 ** mp], thick, sysk, gates, waveform=wf)[0] - tem1d.forward([10 ** mm], thick, sysk, gates, waveform=wf)[0]) / (2 * eps)
        wj = max(wj, float(np.max(np.abs(J[0, :, k] - fd) / (np.abs(d[0]) + 1e-30))))
    print(f"  its Jacobian vs central differences: worst {wj:.1e} of the reading")
    assert wj < 1e-4
    # a synthetic in-loop survey: four receivers 0-95 m off the centre, inverted with their offsets and as if each were at the centre
    true_c, true_t = [0.01, 0.3, 0.005], [30.0, 30.0]
    offs = [0.0, 45.0, 75.0, 95.0]
    bsys = {"geom": "loop", "a": a, "h": h, "quantity": "B"}
    obs = np.array([tem1d.forward([true_c], true_t, {**bsys, "rx": r}, gates, waveform=wf)[0] * tem1d.PV for r in offs])
    noisy = obs * (1 + 0.03 * np.random.default_rng(3).standard_normal(obs.shape))
    job = {"system": bsys, "gates": gates.tolist(), "waveform": wf, "data": noisy.tolist(), "errRel": 0.03, "maxIter": 15}
    with_rx = tem1d.run_job({**job, "rxOffset": offs}, lambda ev: None)
    central = tem1d.run_job(job, lambda ev: None)
    th_ = np.asarray(with_rx["thick"])
    mids = np.r_[0.0, np.cumsum(th_)][:-1] + th_ / 2
    band = (mids > 15) & (mids < 80)
    cs = lambda out: [round(float((np.asarray(row[:-1]) / 1000.0 * th_)[band].sum()), 1) for row in out["condMs"]]
    print(f"  in-loop survey, receivers 0-95 m off the centre: chi with the offsets {np.round(with_rx['chi'], 2).tolist()}, at the centre "
          f"{np.round(central['chi'], 2).tolist()}; conductance 15-80 m (true 9 S) {cs(with_rx)} against {cs(central)}")
    # the offset matters most for the receiver nearest the wire: 95 m off a 113 m loop's centre
    assert max(with_rx["chi"]) < 1.6 and central["chi"][-1] > 1.5 * with_rx["chi"][-1]
    assert all(0.7 * 9 < c < 1.3 * 9 for c in cs(with_rx))
    try:
        from fastapi import HTTPException
        from app.main import _validate_tem1d
    except Exception as e:  # noqa: BLE001
        print(f"  request validation: not checked ({e})")
        return
    good = {"system": bsys, "gates": gates.tolist(), "data": noisy.tolist(), "errRel": 0.05, "rxOffset": offs}
    _validate_tem1d(good)
    for bad in ({**good, "rxOffset": offs[:2]}, {**good, "rxOffset": [-1.0, 0, 0, 0]}, {**good, "system": {"geom": "vmd", "r": 13.0, "h": 30.0}}):
        try:
            _validate_tem1d(bad)
        except HTTPException:
            continue
        raise AssertionError("a bad rxOffset was accepted")
    print("  request validation: rxOffset with geom 'loop' passes; a short, a negative and a non-loop one are refused")


def check_start_search_4958():
    """TASKS.csv #4958: the starting half-space search gives every candidate the same geometry, whatever the number of stations (at 46 stations,
    the number of candidates, each got another station's height)"""
    seen = []
    from app.geophys.em1d import invert_batch
    real = tem1d.forward

    def fake(cond, thick, system, gates, widths=None, waveform=None, jac=False, base_freq=None):
        seen.append((len(cond), np.atleast_1d(np.asarray(system["h"], float)).copy()))
        p = np.repeat(cond.mean(1)[:, None], len(gates), 1)
        return (p, np.zeros((len(cond), len(gates), cond.shape[1]))) if jac else p

    tem1d.forward = fake
    try:
        for S in (45, 46, 47):
            seen.clear()
            sv = tem1d.TemSurvey({"geom": "vmd", "r": 13.0, "h": np.arange(1.0, S + 1)}, gates=T[:4])
            invert_batch(sv, np.full((S, 4), 1e-3), np.full((S, 4), 1e-4), np.array([10.0, 20.0]), max_iter=1)
            n, h = seen[0]
            assert n == 46 and np.all(h == h[0]), f"{S} stations: the search's candidates had heights {h[:3]}..."
    finally:
        tem1d.forward = real


def check_receiver_below_ground_5501():
    """TASKS.csv #5501: a station whose receiver (h + rz) is below the ground is left out and named; one on the surface is inverted; a solved
    rz never takes the receiver into the ground (it used to be read as if h + rz above the ground: 2 h + rz was all that was checked)"""
    gates = np.geomspace(2e-5, 3e-3, 12)
    system = {"geom": "vmd", "r": 13.0, "h": 5.0, "rz": 0.0}
    d = tem1d.forward([[0.01, 0.05, 0.01]], [20.0, 30.0], system, gates)[0] * tem1d.PV
    job = {"system": system, "gates": gates.tolist(), "data": [d.tolist()] * 3, "errRel": 0.03, "maxIter": 3, "layers": {"n": 5, "first": 5, "bottom": 80},
           "heights": [5.0, 5.0, 1.0], "rz": [0.0, -8.0, -1.0]}  # 3 m under the ground; on it
    out = tem1d.run_job(job, lambda ev: None)
    assert out.get("belowGround") == [1], out.get("belowGround")
    assert out["condMs"][0][0] is not None and out["condMs"][2][0] is not None and out["condMs"][1][0] is None
    assert out["chi"][1] is None and all(v is None for v in out["pred"][1])
    for rz in (-8.0, -11.0):
        try:
            tem1d.run_job({**job, "rz": [rz] * 3, "heights": [5.0] * 3}, lambda ev: None)
        except ValueError as e:
            assert "below the ground" in str(e), e
        else:
            raise AssertionError(f"every receiver below the ground (rz {rz}) was accepted")
    free = tem1d.run_job({**job, "heights": [5.0] * 3, "rz": [-4.9] * 3, "free": {"rz": {"sd": 5.0}}}, lambda ev: None)
    assert all(h + z >= -1e-9 for h, z in zip([5.0] * 3, free["rzM"])), free["rzM"]
    both = tem1d.run_job({**job, "heights": [2.0] * 3, "rz": [-1.9] * 3, "free": {"rz": {"sd": 5.0}, "height": {"sd": 3.0}}}, lambda ev: None)
    assert all(h + z >= -1e-9 for h, z in zip(both["heightM"], both["rzM"])), (both["heightM"], both["rzM"])
    print("  receiver below the ground (#5501): left out and named; on the surface kept; a solved rz stays above it")


def check_no_model_no_curve_5502():
    """TASKS.csv #5502: a station with no usable reading gets no predicted curve; a file's uncertainty of 0 is not one (the typed one is used);
    what is left out is counted by reason. The same for FDEM."""
    from app.geophys import em1d

    gates = np.geomspace(2e-5, 3e-3, 12)
    system = {"geom": "vmd", "r": 13.0, "h": 30.0}
    d = tem1d.forward([[0.01, 0.05, 0.01]], [20.0, 30.0], system, gates)[0] * tem1d.PV
    job = {"system": system, "gates": gates.tolist(), "data": [d.tolist(), [-1.0] * 12], "errRel": 0.05, "maxIter": 4, "layers": {"n": 5, "first": 5, "bottom": 80}}
    zero = tem1d.run_job({**job, "std": [[0.0] * 12] * 2}, lambda ev: None)
    plain = tem1d.run_job(job, lambda ev: None)
    assert zero["condMs"][0] == plain["condMs"][0] and zero["chi"][0] is not None, (zero["chi"], plain["chi"])
    assert all(v is None for v in zero["pred"][1]) and zero["condMs"][1][0] is None and zero["leftOut"] == 12 and "noSd" not in zero, zero["pred"][1]
    none = tem1d.run_job({**job, "errRel": 0.0, "errAbs": 0.0, "std": [[0.0] * 12] * 2}, lambda ev: None)
    assert none["noSd"] == 12 and all(v is None for v in none["pred"][0]) and none["condMs"][0][0] is None, (none.get("noSd"), none["pred"][0])
    fd = em1d.run_job({"coils": [{"geom": "HCP", "sep": 1.0, "freq": 9000}], "height": 0.5, "kind": "eca", "data": [[20.0], [-5.0]], "maxIter": 3}, lambda ev: None)
    assert fd["pred"][0][0] is not None and fd["pred"][1][0] is None and fd["condMs"][1][0] is None, fd["pred"]
    print("  no model, no curve (#5502): an uncertainty of 0 is the typed one; readings left out counted by reason")


if __name__ == "__main__":
    check_no_model_no_curve_5502()
    check_receiver_below_ground_5501()
    check_start_search_4958()
    check_rx_offset_4140()
    check_bfield_4132()
    check_half_space()
    check_against_empymod()
    check_against_simpeg()
    check_waveform_and_gates()
    check_jacobian()
    check_speed()
    check_inversion()
    check_step3()
    check_system_3485()
    check_prior_geometry_1987()
    print("tem1d: all checks passed")
