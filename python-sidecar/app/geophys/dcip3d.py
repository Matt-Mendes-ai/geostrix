"""TASKS.csv #643 — true 3D DC resistivity and IP inversion of several survey lines together (SimPEG, octree mesh).

Matt (2026-10-17): "Is it possible to make a true 3d inversion?" The 2D route (#322: each line alone, 2.5D, then the
#640 merge between lines) assumes the ground does not change across each line and cannot use readings between lines.
This inverts every reading of every line in ONE 3D model, so cross lines and 3D structure are used as they are.

Input (built by the app from the saved lines, src/lib/dcip3d.js):
  readings  [[ax, ay, az, bx, by, bz, mx, my, mz, nx, ny, nz]] world metres; b* / n* null = a pole (at infinity)
  chain     [[a, b, m, n]] the same electrodes as distances along their line (null = pole), for the flat-ground
            geometric factor the file's apparent resistivities were computed with (#580)
  rho, chargeability (mV/V, optional), uncertainty {percent, floor, floorPerReadingPercent?},
            ipUncertainty {percent, floor, floorPerReadingMvV?} (per-reading floors from the files' error columns, null =
            none for that reading, as the 2D inversion takes them: TASKS.csv #683 / #929)
  topo      [[x, y, z]] ground points (station elevations, terrain samples)
  mesh      {core (m), depth (m below the electrodes where core-sized cells stop)}, maxIter, geometricFactor "flat" | "draped"
            | "perReading" (TASKS.csv #1967: geometricFactorPerReading, one factor per reading in request order, for a 3D array
            whose electrodes carry their own coordinates and whose file gives each reading's factor; chain is then null)
  spacing   the electrode spacing (m), optional: cells finer than half of it are smoothed over half of it (#5411)
Method, as prototyped in #643 and as the 2D inversion does it:
  * TreeMesh: core x core x core/2 cells at the electrodes, 2x core cells to `depth` under every line, the surface
    refined, ~2 km padding; cells above the ground inactive (air);
  * DC: Simulation3DNodal on log conductivity, smooth L2 regularisation, reference / start = the median apparent
    resistivity, beta cooling to chi = 1 (#536: the iterate that fits to the stated uncertainty is returned);
    sensitivity weights (#771); the stored sensitivity matrix (storeJ) so each Gauss-Newton step reuses it;
  * IP (with chargeability): Simulation3DNodal for eta on the recovered conductivity, bounded 0..1 V/V, start / reference = the
    median of the readings used, 0.01 mV/V at least (#6113; ipStart, mV/V: that value instead);
  * support = the uncertainty-weighted sensitivity per cell, normalised (#505).
Reciprocity (the main cost saving): SimPEG's own 3D nodal simulation solves once per current position for the data
and once per READING for the sensitivities, with Python work per source on top (Woodjam, 6 lines, 2,249 readings: no
first Gauss-Newton step after 20+ minutes on a laptop with SciPy). The DC system matrix is symmetric and does not depend
on the source (SimPEG's Robin boundary uses a fixed reference point), so the field of a unit current at EVERY
electrode (238 at Woodjam) gives all readings - V(A,B,M,N) = Q_M.E_A - Q_M.E_B - Q_N.E_A + Q_N.E_B - and, with SimPEG's
own getADeriv, every row of the sensitivity matrix: J_i = -(dA/dm u_src)^T (E_M - E_N) / K_i. ReciprocalDC3D does this
and is checked against SimPEG's own dpred / getJ in tests/test_dcip3d.py. IP is then linear in chargeability (Seigel):
eta_a = -sum_j (dln V / dln sigma_j) eta_j, i.e. G = -J / rho_pred on the recovered DC model, inverted as a linear problem.
Solver: SciPy's SuperLU in symmetric mode (the matrix is symmetric; minimum-degree ordering on A + A^T and no pivoting gave
half the fill of the default and a 3.4x faster factorization on the Woodjam mesh). The regularisation Hessian is NOT
factorized as SimPEG does by default (bfgsH0): with SuperLU that alone took over 20 minutes on Woodjam; a Jacobi
preconditioner (UpdatePreconditioner) is used instead, as in 2D.
"""
import gc
import math
import time

import numpy as np
from . import fit_target

PAD_M = 2000.0


def solver_name():
    return "superlu-symmetric"


def _solver_class():
    from pymatsolver.solvers import Base
    import scipy.sparse.linalg as sla

    class SymmetricLU(Base):
        def __init__(self, A, **kw):
            super().__init__(A, **{k: v for k, v in kw.items() if k in ("is_symmetric", "is_positive_definite", "is_hermitian", "check_accuracy", "check_rtol", "check_atol")})
            self._f = sla.splu(self.A.tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0.0, options=dict(SymmetricMode=True))

        def _solve_single(self, rhs):
            return self._f.solve(np.asarray(rhs, dtype=np.float64))

        def _solve_multiple(self, rhs):
            return self._f.solve(np.asarray(rhs, dtype=np.float64))
    return SymmetricLU


def _reciprocal_class(dc):
    class ReciprocalDC3D(dc.Simulation3DNodal):
        """SimPEG's 3D nodal DC simulation (same matrix, boundary conditions, maps and derivatives), solved once per
        ELECTRODE instead of once per source and once per reading (see the module header)."""

        def setup_reciprocal(self, elocs, iA, iB, iM, iN, G):
            self._Q = self.mesh.get_interpolation_matrix(elocs, location_type="N").T.tocsr()  # nodes x electrodes
            self._iA, self._iB, self._iM, self._iN, self._G = iA, iB, iM, iN, np.asarray(G, dtype=float)
            groups = {}
            for i, k in enumerate(zip(iA.tolist(), iB.tolist())):
                groups.setdefault(k, []).append(i)
            self._groups = [(a, b, np.asarray(rows)) for (a, b), rows in groups.items()]
            self._E = self._Ekey = self._J = self._Jkey = None

        def _fields_e(self, m):
            if self._E is not None and np.array_equal(self._Ekey, m):
                return self._E
            self.model = m
            # TASKS.csv #5862 — the fields and the matrix of the model before are of no use any more: they went after this factorization, the
            # run's highest point, so it stood on top of a whole matrix it did not need
            self._E = self._Ekey = self._J = self._Jkey = None
            Ainv = self.solver(self.getA(), **(self.solver_opts or {}))
            E = Ainv * self._Q.toarray()
            if hasattr(Ainv, "clean"):
                Ainv.clean()
            self._E, self._Ekey, self._J = np.asarray(E), np.array(m, copy=True), None
            return self._E

        def fields(self, m=None, calcJ=True):
            return self._fields_e(self.model if m is None else m)

        def dpred(self, m=None, f=None):
            E = self._fields_e(self.model if m is None else m)
            V = np.asarray(self._Q.T @ E)  # electrode x electrode potentials (symmetric by reciprocity)
            iA, iB, iM, iN = self._iA, self._iB, self._iM, self._iN
            hb, hn = iB >= 0, iN >= 0
            b0, n0 = np.where(hb, iB, 0), np.where(hn, iN, 0)
            v = V[iM, iA] - np.where(hb, V[iM, b0], 0.0) - np.where(hn, V[n0, iA], 0.0) + np.where(hb & hn, V[n0, b0], 0.0)
            return v / self._G

        def getJ(self, m, f=None):
            if self._J is not None and np.array_equal(self._Jkey, m):
                return self._J
            E = self._fields_e(m)
            self.model = m
            J = np.empty((len(self._iA), self.sigmaMap.shape[1]))
            for a, b, rows in self._groups:
                u = E[:, a] - E[:, b] if b >= 0 else E[:, a]
                W = E[:, self._iM[rows]].copy()
                hn = self._iN[rows] >= 0
                if hn.any():
                    W[:, hn] -= E[:, self._iN[rows][hn]]
                J[rows] = -np.asarray(self.getADeriv(u, W, adjoint=True)).T / self._G[rows, None]
            self._J, self._Jkey = J, np.array(m, copy=True)
            return J

        def Jvec(self, m, v, f=None):
            return self.getJ(m) @ v

        def Jtvec(self, m, v, f=None):
            return self.getJ(m).T @ v

        def getJtJdiag(self, m, W=None, f=None):
            J = self.getJ(m)
            w = np.ones(J.shape[0]) if W is None else W.diagonal() ** 2
            return np.einsum("i,ij,ij->j", w, J, J)
    return ReciprocalDC3D


def _linear_class():
    from simpeg import simulation

    class Linear(simulation.LinearSimulation):
        def getJtJdiag(self, m, W=None, f=None):
            w = np.ones(self.G.shape[0]) if W is None else W.diagonal() ** 2
            return np.einsum("i,ij,ij->j", w, self.G, self.G)
    return Linear


def survey_electrodes(survey):
    """Per reading, in the survey's own order: indices of A, B, M, N (-1 = pole) into the unique (draped) electrode
    positions, and the geometric factor the predicted voltages are divided by."""
    pts, G = [], []
    for src in survey.source_list:
        a = np.asarray(src.location_a if hasattr(src, "location_a") else src.location, dtype=float).reshape(3)
        b = np.asarray(src.location_b, dtype=float).reshape(3) if hasattr(src, "location_b") else np.full(3, np.nan)
        for rx in src.receiver_list:
            if hasattr(rx, "locations_m"):
                mm, nn = np.asarray(rx.locations_m, dtype=float), np.asarray(rx.locations_n, dtype=float)
            else:
                mm = np.asarray(rx.locations, dtype=float).reshape(-1, 3)
                nn = np.full_like(mm, np.nan)
            for k in range(len(mm)):
                pts.append((a, b, mm[k], nn[k]))
            G.append(np.asarray(rx.geometric_factor[src], dtype=float).reshape(-1))
    allp = np.vstack([p for row in pts for p in row if not np.isnan(p[0])])
    elocs, inv = np.unique(np.round(allp, 6), axis=0, return_inverse=True)
    inv = np.asarray(inv).reshape(-1)
    idx = np.full((len(pts), 4), -1)
    k = 0
    for i, row in enumerate(pts):
        for j, p in enumerate(row):
            if not np.isnan(p[0]):
                idx[i, j] = inv[k]
                k += 1
    return elocs, idx[:, 0], idx[:, 1], idx[:, 2], idx[:, 3], np.concatenate(G)


def _electrodes(req):
    r = np.asarray([[np.nan if v is None else v for v in row] for row in req["readings"]], dtype=float).reshape(-1, 12)
    a, b, m, n = r[:, 0:3], r[:, 3:6], r[:, 6:9], r[:, 9:12]
    b = np.where(np.isnan(b), a, b)  # SimPEG's pole convention: B = A, N = M
    n = np.where(np.isnan(n), m, n)
    return a, b, m, n


def _refine_ground(mesh, xyz, octree_levels):
    """TASKS.csv #4050 — the ground's refinement exactly as discretize 0.12's refine_tree_xyz(method="surface") made it (no
    horizontal padding), with TreeMesh.insert_cells: the ground sampled on a grid one cell apart at each level and the cells under
    it inserted, level by level from the coarsest. With octree_levels (0, 1, 2): 2 x core cells along the ground, 4 x core cells to
    4 core below. NOT TreeMesh.refine_surface: it refines every cell the ground's triangles touch (3-5 % more cells along the
    ground), and on a synthetic hill the inversion then fitted worse (1.6-2.0 x the target after 15 iterations, against 1.0-1.1)."""
    from scipy.interpolate import LinearNDInterpolator
    from scipy.spatial import Delaunay
    levels = np.asarray(octree_levels)
    hx, hy, hz = (h.min() for h in mesh.h)
    depth = np.cumsum(hz * levels * 2 ** np.arange(len(levels)))[-1]
    centroid = np.mean(xyz, axis=0)
    loc = (xyz - centroid) * 1.0 + centroid  # as discretize did (its expansion factor is 1 without padding): same rounding
    tri = Delaunay(loc[:, :2])
    height = LinearNDInterpolator(tri, loc[:, 2])
    for ii in range(len(levels) - 1, -1, -1):
        dx, dy, dz = hx * 2 ** ii, hy * 2 ** ii, hz * 2 ** ii
        nx = int(np.ceil((loc[:, 0].max() - loc[:, 0].min()) / dx))
        ny = int(np.ceil((loc[:, 1].max() - loc[:, 1].min()) / dy))
        gx, gy = np.meshgrid(np.linspace(loc[:, 0].min(), loc[:, 0].max(), nx), np.linspace(loc[:, 1].min(), loc[:, 1].max(), ny))
        xy = np.c_[gx.reshape(-1), gy.reshape(-1)]
        xy = xy[tri.find_simplex(xy) != -1]
        pts = np.c_[xy, height(xy)]
        off = 0
        while off < depth:
            if len(pts):
                mesh.insert_cells(np.c_[pts[:, :2], pts[:, -1] - off], np.ones(len(pts)) * mesh.max_level - ii, finalize=False)
            off += dz
        depth -= dz * levels[ii]


def build_mesh(req):
    """The octree mesh and its active cells (numpy + discretize only: also used by the plan, in the sidecar process)."""
    import discretize  # noqa: F401
    from discretize.utils import mesh_builder_xyz, active_from_xyz
    a, b, m, n = _electrodes(req)
    core, depth = float(req["mesh"]["core"]), float(req["mesh"]["depth"])
    elec = np.unique(np.round(np.vstack([a, b, m, n]), 1), axis=0)
    topo = np.asarray(req.get("topo") or [], dtype=float).reshape(-1, 3)
    topo = np.vstack([topo, elec]) if len(topo) else elec
    # TASKS.csv #4050 — discretize's refine_tree_xyz (deprecated since 0.9, to be removed) is replaced by the TreeMesh methods it
    # called, giving the SAME mesh, and diagonal balancing is set explicitly: off, as the mesh has always been built (discretize 1.0
    # turns it on by default, which would change the mesh and the numbers)
    mesh = mesh_builder_xyz(elec, [core, core, core / 2], depth_core=depth + 200, padding_distance=[[PAD_M, PAD_M], [PAD_M, PAD_M], [PAD_M, 0]], mesh_type="tree",
                            tree_diagonal_balance=False)
    top = mesh.max_level
    _refine_ground(mesh, topo, (0, 1, 2))
    # under every line: 2 x core cells within 4 core of the electrodes' column to `depth`, 4 x core cells within 12 core
    deep = np.vstack([elec + [0, 0, -dz] for dz in np.arange(0, depth + 1, core)])
    for radius, level in ((4 * core, top - 1), (12 * core, top - 2)):
        mesh.refine_ball(deep, np.full(len(deep), radius), np.full(len(deep), level), finalize=False)
    # the electrodes: core cells within 2 core, 2 x core cells within 6 core
    for radius, level in ((2 * core, top), (6 * core, top - 1)):
        mesh.refine_ball(elec, np.full(len(elec), radius), np.full(len(elec), level), finalize=False)
    mesh.finalize()
    active = active_from_xyz(mesh, topo)
    return mesh, active, elec, topo


# Seconds per Gauss-Newton iteration ~ K * electrodes * nodes^1.13 (one factorization + one solve per electrode, then the
# sensitivity rows). SuperLU measured in #643 on Matt's 8-core laptop with other work open: Woodjam, 6 lines, 50 m core,
# 238 electrodes, 48,167 nodes: ~40 s per iteration (the 4,326-cell synthetic: ~1 s); all 455 electrodes: ~65 s.
# (#643 prototype: Intel MKL Pardiso factorized ~4x faster, but with reciprocity the standard solver already inverts the
# Woodjam survey in 5-9 minutes, so the 185 MB MKL download is not offered; revisit as an optional add-on if larger
# surveys need it.)
K_SECONDS = {"superlu-symmetric": 8.6e-7}


def memory_need(n_data, n_act, n_nodes, n_elec, ip_part=0.0):
    """-> (the sensitivity matrix, the whole run's peak), bytes. ip_part: the share of the readings in the IP stage's own copy of the matrix (0 when
    every reading is used: it works in the resistivity matrix's memory).
    TASKS.csv #5862 — measured, 4 lines of 30 electrodes: 21,352 nodes 0.51 GB (0.51 here), 57,550 nodes 1.14 (1.12), 92,392 nodes 1.68 (1.76); the rule
    before it, 5.4 kB per node for the factorization, gave 1.17 GB for a run that took 1.70. The two highest points are not reached together: the
    factorization with two fields per electrode, and the matrix with one."""
    j_bytes = n_data * n_act * 8
    base = 0.22e9 + 4000 * n_nodes  # Python, SimPEG and the mesh
    factorization = 1934 * n_nodes ** 1.15 + 16 * n_nodes * n_elec
    matrix = j_bytes * (1 + ip_part) + 8 * n_nodes * n_elec + 3200 * n_nodes
    return j_bytes, base + max(factorization, matrix)


def _round_up(core):
    unit = 0.5 if core < 20 else 1 if core < 50 else 5
    return math.ceil(core / unit - 1e-9) * unit


def what_fits(req, n_data, n_act, n_nodes, n_elec, ip_part, cap_bytes, budget):
    """TASKS.csv #5862 — what would really fit, tried, not guessed: "step" 2 when every 2nd current position does, "core" the first
    larger cell that does (its mesh is built: about a second, less for each coarser one). Neither: fewer lines or a shallower model."""
    fits = lambda need: need[0] <= cap_bytes and need[1] <= budget
    out = {}
    if fits(memory_need((n_data + 1) // 2, n_act, n_nodes, n_elec, ip_part)):
        out["step"] = 2
    core, last = float(req["mesh"]["core"]), None
    for f in (1.1, 1.2, 1.35, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0):
        c = _round_up(core * f)
        if c == last:
            continue
        last = c
        mesh, active, elec, _ = build_mesh({**req, "mesh": {**req["mesh"], "core": c}})
        if fits(memory_need(n_data, int(active.sum()), mesh.n_nodes, len(elec), ip_part)):
            out["core"] = c
            break
    return out


def refusal(limit):
    """The refusal in words. The app writes the same in its own languages from `limit` (src/lib/memoryRefusal.js)."""
    near = abs(limit["need"] - limit["allowed"]) < 1e8
    gb = lambda v: f"{v / 1e9:.{2 if near else 1}f} GB"
    what = "The sensitivity matrix needs" if limit["what"] == "matrix" else "The run needs about"
    peak = "" if limit["what"] == "matrix" else " of memory at its peak"
    text = [f"{what} {gb(limit['need'])}{peak}; the limit is {gb(limit['allowed'])} " + (f"with {gb(limit['free'])} of memory free right now." if limit["by"] == "free" else f"on a computer with {limit['total'] / 2 ** 30:.0f} GB of memory.")]
    if limit["by"] == "free":
        text.append("Close other programs, or make the run smaller.")
    fit = limit["fits"]
    if "step" in fit:
        text.append("Every 2nd current position would fit.")
    if "core" in fit:
        text.append(f"Cells of {fit['core']:g} m would fit.")
    if not fit:
        text.append("Use fewer lines or a shallower depth.")
    if limit.get("halfSpacing"):
        text.append(f"This cell is finer than half the electrode spacing ({limit['halfSpacing']:g} m).")
    return " ".join(text)


def plan(req, cap_bytes, ram_budget_bytes=None, limits=None):
    """ram_budget_bytes (TASKS.csv #972): the peak memory the run may take, else 1.25 x the sensitivity cap + 0.4 GB (the
    potential-field plan's own peak rule at its cap). limits: jobs.memory_limits(), which gives both and says what set them."""
    mesh, active, elec, _ = build_mesh(req)
    a, b, _, _ = _electrodes(req)
    n_data = len(a)
    n_src = len(np.unique(np.round(np.hstack([a, b]), 1), axis=0))
    n_act = int(active.sum())
    solver = solver_name()
    it = K_SECONDS[solver] * len(elec) * mesh.n_nodes ** 1.13
    max_iter = int(req.get("maxIter", 12))
    ip = req.get("chargeability") is not None
    # Woodjam reached the target in 6 iterations; allow 8 plus up to 2 retried steps (#536). IP is linear on the stored
    # sensitivities: seconds, not iterations' worth of solves
    seconds = it * (min(max_iter, 8) + 2) + 15
    used = np.asarray(req["ipUse"], dtype=bool) if ip and req.get("ipUse") is not None else np.ones(1, dtype=bool)
    test = req.get("lineTest")
    if ip and test:  # #6112 — the largest copy the test holds: the readings used, less the hidden line's
        on = np.asarray(test["lineOf"])
        used = max((used & (on != k) for k in test["hide"]), key=np.count_nonzero)
    ip_part = 0.0 if used.all() else float(used.mean())
    j_bytes, ram = memory_need(n_data, n_act, mesh.n_nodes, len(elec), ip_part)
    reasons, limit = [], None
    # TASKS.csv #972 — the matrix alone was judged, while the run also holds a field per electrode and the factorization
    budget = ram_budget_bytes if ram_budget_bytes else 1.25 * cap_bytes + 0.4e9
    if j_bytes > cap_bytes or ram > budget:
        lim = limits or {"matrixBy": "free", "matrixCeiling": cap_bytes, "total": budget, "free": budget}
        what, need, allowed = ("matrix", j_bytes, cap_bytes) if j_bytes > cap_bytes else ("run", ram, budget)
        # "free": closing programs can help. A run that would not pass with nearly all the memory free is stopped by the computer
        most = lim["matrixCeiling"] if what == "matrix" else 0.6 * 0.85 * lim["total"]
        by = "free" if (what == "run" or lim["matrixBy"] == "free") and need <= most or not limits else "computer"
        if by == "computer":
            allowed = max(allowed, most)
        limit = {"what": what, "need": int(need), "allowed": int(allowed), "by": by, "total": int(lim["total"]), "free": int(lim["free"]),
                 "fits": what_fits(req, n_data, n_act, mesh.n_nodes, len(elec), ip_part, cap_bytes, budget)}
        spacing = req.get("spacing")
        if spacing and float(req["mesh"]["core"]) < spacing / 2:
            limit["halfSpacing"] = spacing / 2
        reasons.append(refusal(limit))
    return {"ok": not reasons, "limit": limit, "memory": limits, "reasons": reasons, "cells": int(mesh.n_cells), "active": n_act, "nodes": int(mesh.n_nodes), "readings": n_data, "sources": n_src,
            "electrodes": int(len(elec)), "sensitivityBytes": int(j_bytes), "peakRamBytes": int(ram), "secondsPerIteration": round(it, 1), "seconds": round(seconds),
            "solver": solver, "maxIter": max_iter, "ramBudgetBytes": int(budget)}


NEAR_NULL = 0.02


def half_signal_depths(a, b, m, n):
    """Each reading's depth of investigation in uniform ground (Roy & Apparao 1971; Edwards 1977): half of its signal comes from above it. From the
    electrodes alone (rows of x, y, z; a pole's far electrode = its partner, as _electrodes gives it), so it knows nothing of the mesh. NaN where the
    array has next to no signal in uniform ground.
    TASKS.csv #5895: a current electrode on the perpendicular bisector of the receiver dipole gives it none, and what is left comes from the remote
    electrode kilometres away: half of THAT is sensed kilometres down, though the reading sees the ground round its own electrodes. Such a reading gives
    less than NEAR_NULL of the most its dipole can read at that distance, MN / (AM x AN), the same with the currents and potentials exchanged. A
    dipole-dipole reading gives 2 / (n + 2) of it."""
    a, b, m, n = (np.asarray(v, dtype=float) for v in (a, b, m, n))
    far_b, far_n, d, w = np.all(b == a, axis=1), np.all(n == m, axis=1), [], []
    for p, q, sign, far in ((a, m, 1.0, np.zeros(len(a), dtype=bool)), (a, n, -1.0, far_n), (b, m, -1.0, far_b), (b, n, 1.0, far_b | far_n)):
        r = np.sqrt(np.sum((p - q) ** 2, axis=1))
        ok = (r > 0) & ~far
        d.append(np.where(ok, r, 1.0))
        w.append(np.where(ok, sign, 0.0))
    d, w = np.array(d), np.array(w)
    total = np.sum(w / d, axis=0)
    apart = lambda p, q: np.sqrt(np.sum((p - q) ** 2, axis=1))
    most = lambda size, *pairs: np.max([np.where((w[i] != 0) & (w[j] != 0), size / (d[i] * d[j]), 0.0) for i, j in pairs], axis=0)  # d, w: AM, AN, BM, BN
    bounds = [most(apart(m, n), (0, 1), (2, 3)), most(apart(a, b), (0, 2), (1, 3)), np.sum(np.abs(w) / d, axis=0)]
    ok = np.abs(total) > NEAR_NULL * np.min([np.where(v > 0, v, np.inf) for v in bounds], axis=0)
    lo, hi = np.zeros(d.shape[1]), np.full(d.shape[1], 10.0 * float(d.max()))
    for _ in range(50):
        z = (lo + hi) / 2
        above = np.sum(w * (1 / d - 1 / np.sqrt(d * d + 4 * z * z)), axis=0) / np.where(ok, total, 1.0)
        lo, hi = np.where(above < 0.5, z, lo), np.where(above < 0.5, hi, z)
    return np.where(ok, lo, np.nan)


def reference_sensitivity(mesh, active, density, elec, depth):
    """The sensitivity per unit volume at `depth` under the electrodes: read between the cell centres of each electrode's column (on a log scale), the
    median over the electrodes."""
    cc, hh, top = mesh.cell_centers[active], mesh.h_gridded[active], {}
    for x, y, z in elec:
        top[x, y] = max(z, top.get((x, y), -np.inf))
    seen = []
    for (x, y), z in top.items():
        i = np.where((np.abs(cc[:, 0] - x - 0.01) <= hh[:, 0] / 2) & (np.abs(cc[:, 1] - y - 0.01) <= hh[:, 1] / 2) & (density > 0))[0]
        if len(i):
            i = i[np.argsort(-cc[i, 2])]
            seen.append(np.interp(depth, z - cc[i, 2], np.log(density[i])))
    return float(np.exp(np.median(seen))) if seen else 0.0


def data_std(req, rho, charge, order):
    """TASKS.csv #929 — the standard deviations of the resistivity (ohm.m) and chargeability (V/V, or None) readings, both
    already in the survey's order: percent x |datum| + floor, where each reading's floor is the larger of the typed floor
    and its own error from the file's error column (floorPerReadingPercent / floorPerReadingMvV, in request order), as
    dcip2d.py does it (#683)."""
    # The per-reading floors of the files' own error columns (request order -> survey order):
    # each reading's floor is the larger of the typed floor and its own error
    def _per_reading(arr, name):
        if arr is None:
            return None
        v = np.asarray([np.nan if x is None else x for x in arr], dtype=float)
        if v.shape != (len(order),):
            raise ValueError(f"{name}: one value per reading expected.")
        v = v[order]
        v[~np.isfinite(v)] = 0.0
        return np.clip(v, 0.0, None)

    unc = req["uncertainty"]
    _fl_pct = _per_reading(unc.get("floorPerReadingPercent"), "uncertainty.floorPerReadingPercent")
    _floor = float(unc.get("floor", 0))
    _floor_dc = np.maximum(_floor, _fl_pct / 100.0 * np.abs(rho)) if _fl_pct is not None else _floor
    std = float(unc.get("percent", 0)) / 100.0 * np.abs(rho) + _floor_dc
    if np.any(~np.isfinite(std)) or np.any(std <= 0):
        raise ValueError("Every reading needs a positive uncertainty.")
    if charge is not None:
        iu = req.get("ipUncertainty") or {}
        _ip_fl = _per_reading(iu.get("floorPerReadingMvV"), "ipUncertainty.floorPerReadingMvV")
        _ip_floor = np.maximum(float(iu.get("floor", 0)), _ip_fl) / 1000.0 if _ip_fl is not None else float(iu.get("floor", 0)) / 1000.0
        ip_std = float(iu.get("percent", 0)) / 100.0 * np.abs(charge / 1000.0) + _ip_floor
        # TASKS.csv #2704 — only the readings the IP fit uses (ipUse) need a positive uncertainty: a resistivity-only reading's
        # chargeability is a placeholder
        use = np.ones(len(order), dtype=bool) if req.get("ipUse") is None else np.asarray(req["ipUse"], dtype=bool)[order]
        if np.any(~np.isfinite(ip_std[use])) or np.any(ip_std[use] <= 0):
            raise ValueError("Every chargeability reading needs a positive uncertainty (a 0 mV/V reading needs a floor).")
    return std, (ip_std if charge is not None else None)


# TASKS.csv #5411 — a cell finer than half the electrode spacing alternated from electrode to electrode: the data cannot
# resolve it, and SimPEG's smoothing length (a cell's height) shrinks with the cell. Such a run smooths over half the spacing,
# what a spacing-sized cell does by default; at half the spacing and coarser nothing changes. req["spacing"]: the survey's
# electrode spacing (m), the figure the default cell comes from. -> the smoothing length in metres, or None (SimPEG's own)
def smoothing_metres(req):
    spacing, core = req.get("spacing"), float(req["mesh"]["core"])
    return float(spacing) / 2 if spacing and core < float(spacing) / 2 * (1 - 1e-6) else None


# SimPEG counts a smoothing length in the mesh's smallest edge (here half the core cell, its height), not in metres: the one
# place that converts
def length_scales(mesh, metres):
    return {f"length_scale_{k}": metres / float(mesh.edge_lengths.min()) for k in "xyz"}


# TASKS.csv #6112 — how well the other lines give a line's chargeability back: it is left out, the rest is inverted again on the same resistivity (every
# reading of it kept), and the line is predicted. test: { lineOf: each reading's line, in the request's order, hide: the lines left out, one at a time, cut: the
# support from which a block counts as seen }. The highest block is looked for in the same blocks every time: those the whole survey sees. No model is returned.
IP_START_MIN = 1e-5  # V/V (#6113, run_job)


def line_test(test, ip_fit, keep, order, back, whole, dc_pred, centres, support, seconds):
    on, seen = np.asarray(test["lineOf"])[order], support >= float(test.get("cut") or 0)
    if not seen.any():
        seen = np.ones(len(support), dtype=bool)
    t0 = time.time()

    def top(m):
        k = np.flatnonzero(seen)[np.argmax(m[seen])]
        return [round(float(v), 2) for v in centres[k]] + [float(m[k]) * 1000]
    lines = []
    for k in test["hide"]:
        used = keep & (on != k)
        m, hist, _, _, p, phi, _ = ip_fit(used)
        gc.collect()  # the copy of the matrix without this line, before the next one
        lines.append({"line": int(k), "predicted": [float(v) * 1000 if hid else None for v, hid in zip(p[back], (keep & (on == k))[back])],
                      "phi_d": phi, "target": float(used.sum()), "iterations": len(hist), "top": top(m)})
    m, p, phi = whole
    return {"kind": "dcip3dLineTest", "dcPredicted": dc_pred[back].tolist(), "predicted": (p[back] * 1000).tolist(), "phi_d": phi, "target": float(keep.sum()), "top": top(m), "lines": lines,
            "seconds": seconds + time.time() - t0}


def run_job(req, progress, cap_bytes=None):
    t0 = time.time()
    progress({"stage": "loading", "message": "Loading SimPEG"})
    import warnings
    from simpeg import maps, data as sdata, data_misfit, regularization, optimization, inverse_problem, inversion, directives
    from simpeg.electromagnetics.static import resistivity as dc
    from simpeg.electromagnetics.static.utils import generate_survey_from_abmn_locations

    progress({"stage": "mesh", "message": "Building the 3D mesh"})
    mesh, active, elec, topo = build_mesh(req)
    n_act = int(active.sum())
    a, b, m, n = _electrodes(req)
    rho = np.asarray(req["rho"], dtype=float)
    charge = np.asarray(req["chargeability"], dtype=float) if req.get("chargeability") is not None else None
    if cap_bytes and len(rho) * n_act * 8 > cap_bytes:
        raise ValueError(f"The sensitivity matrix would need {len(rho) * n_act * 8 / 1e9:.1f} GB; this run was given {cap_bytes / 1e9:.1f} GB. Use a larger cell or every 2nd current position.")

    # #652 — SimPEG groups readings by source; every per-reading vector goes in ITS order, outputs back to the request's
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        _, order = generate_survey_from_abmn_locations(locations_a=a, locations_b=b, locations_m=m, locations_n=n, data_type="apparent_resistivity", output_sorting=True)
    order = np.asarray(order, dtype=int)
    back = np.argsort(order)
    a, b, m, n, rho = a[order], b[order], m[order], n[order], rho[order]
    if charge is not None:
        charge = charge[order]
    chain = np.asarray([[np.nan if v is None else v for v in row] for row in req["chain"]], dtype=float)[order] if req.get("chain") is not None else None

    def make_survey(dtype):
        s = generate_survey_from_abmn_locations(locations_a=a, locations_b=b, locations_m=m, locations_n=n, data_type=dtype)
        s.drape_electrodes_on_topography(mesh, active, topo_cell_cutoff="top", shift_horizontal=False)  # unshifted, as in 2D (#322)
        # each receiver's interpolation matrix is built once, not on every forward / sensitivity call (SimPEG's default
        # rebuilds it: on 2 Woodjam lines that was 26 of the 52 s of one Gauss-Newton iteration, 2,349 rebuilds)
        for src in s.source_list:
            for rx in src.receiver_list:
                rx.storeProjections = True
        return s
    survey = make_survey("apparent_resistivity")
    survey.set_geometric_factor()
    gf_mode = req.get("geometricFactor") or "flat"
    if gf_mode == "perReading":
        # TASKS.csv #1967 — a 3D array (offline diamond dipoles, remote electrodes) has no line to measure along: the file
        # gives each reading's own geometric factor (Kodiak: G = P / Ra, the normalized potential over the apparent
        # resistivity, which matches the half-space factor of the surveyed electrode coordinates to within 0.5 %). Diamond
        # geometries give negative factors for about half the readings; only zero is refused.
        g = np.asarray([np.nan if v is None else v for v in req.get("geometricFactorPerReading") or []], dtype=float)
        if g.shape != (len(order),):
            raise ValueError("geometricFactorPerReading: one value per reading expected.")
        g = g[order]
        if np.any(~np.isfinite(g)) or np.any(g == 0):
            raise ValueError("Every reading needs a non-zero geometric factor.")
        slices = survey.get_all_slices()
        for src in survey.source_list:
            for rx in src.receiver_list:
                rx._geometric_factor[src] = g[slices[src, rx]]
    elif gf_mode == "flat" and chain is not None:
        # #580 — K from the nominal along-line spacings on flat ground, as the receiver computed the file's rho_a
        def inv_d(p, q):
            d = np.abs(p - q)
            return np.where(np.isnan(d), 0.0, 1.0 / np.where(d > 0, d, np.nan))
        ca, cb, cm, cn = chain[:, 0], chain[:, 1], chain[:, 2], chain[:, 3]
        g = (inv_d(ca, cm) - inv_d(ca, cn) - inv_d(cb, cm) + inv_d(cb, cn)) / (2 * np.pi)
        g = np.nan_to_num(g)
        if np.any(np.abs(g) <= 0):
            raise ValueError("Some readings have coincident electrodes along their line: no geometric factor.")
        slices = survey.get_all_slices()
        for src in survey.source_list:
            for rx in src.receiver_list:
                rx._geometric_factor[src] = g[slices[src, rx]]

    std, ip_std = data_std(req, rho, charge, order)
    n_src = len(survey.source_list)
    progress({"stage": "mesh", "message": f"Mesh {mesh.n_cells:,} cells ({n_act:,} below ground), {len(rho):,} readings from {n_src} current positions"})

    Slv = _solver_class()
    cmap = maps.InjectActiveCells(mesh, active, 1e-8) * maps.ExpMap(nP=n_act)
    m0 = np.full(n_act, np.log(1.0 / np.median(rho)))
    sim = _reciprocal_class(dc)(mesh, survey=survey, sigmaMap=cmap, solver=Slv)
    sim.setup_reciprocal(*survey_electrodes(survey))
    dc_data = sdata.Data(survey, dobs=rho, standard_deviation=std)
    max_iter = int(req.get("maxIter", 12))

    def inv_run(dmis, reg, opt, m_start, label, target, phi_fn=None, opt_factory=None):
        history = []
        track = fit_target.Track(target)

        class Progress(directives.InversionDirective):
            def endIter(self):
                h = {"iter": int(self.opt.iter), "beta": float(self.invProb.beta), "phi_d": float(self.invProb.phi_d), "phi_m": float(self.invProb.phi_m), "seconds": round(time.time() - t0, 1)}
                history.append(h)
                progress({"stage": label, "iter": h["iter"], "maxIter": max_iter, "phi_d": h["phi_d"], "target": target})

        prob = inverse_problem.BaseInvProblem(dmis, reg, opt)
        prob.init_bfgs = False  # no factorization of the regularisation Hessian (see the header)
        dirs = [directives.UpdateSensitivityWeights(every_iteration=False, threshold_value=1e-2), directives.BetaEstimate_ByEig(beta0_ratio=100.0, random_seed=1, n_pw_iter=2),
                fit_target.track_directive(directives, track), directives.BetaSchedule(coolingFactor=2.0, coolingRate=1),
                directives.TargetMisfit(chifact=1.0), directives.UpdatePreconditioner(), Progress()]
        mm = inversion.BaseInversion(prob, directiveList=dirs).run(m_start)

        # #536 — when the last step jumped from above the target to below the band, retry it at a beta in between
        def refine(m0_, beta):
            p = inverse_problem.BaseInvProblem(dmis, reg, opt_factory())
            p.init_bfgs = False
            p.beta = beta
            m1 = inversion.BaseInversion(p, directiveList=[directives.UpdatePreconditioner()]).run(m0_)
            return m1, phi_fn(m1)
        choice = fit_target.choose(track, refine if (phi_fn and opt_factory) else None)
        # 3D: one Gauss-Newton step from the previous model fits almost as well at the previous beta as at the last
        # one (the IP synthetic: 0.61-0.69 x the target across that whole range), so the bisection can stay below the
        # band; then bracket the band from above (2, 4, 8 x the previous beta) and bisect, as single steps from the
        # previous model, at most 5 more steps. An overshoot on the FIRST iteration (Woodjam IP: 0.26 x the target) has
        # no previous model: the step is retried from the starting model, from 2 x its beta up.
        if choice and choice.get("how") == "last" and choice.get("overshot") and phi_fn and opt_factory and track.cur is not None:
            lo, hi = fit_target.BAND
            base_m = track.prev[3] if track.prev is not None else m_start
            choice.setdefault("tried", [])
            b_lo = max([t["beta"] for t in choice["tried"]] + [track.prev[2] if track.prev is not None else track.cur[2]])
            b_hi = None
            for _ in range(5):
                b = b_lo * 2.0 if b_hi is None else float(np.sqrt(b_lo * b_hi))
                m1, phi = refine(base_m, b)
                choice["tried"].append({"beta": b, "phi": float(phi)})
                if lo * target <= phi <= hi * target:
                    choice.update(model=m1, phi=float(phi), how="refined", beta=b, iteration=(track.prev[0] + 1) if track.prev is not None else 1)
                    break
                if phi > hi * target:
                    b_hi = b
                else:
                    b_lo = b
        return (choice["model"] if choice else mm), history, fit_target.fit_report(choice)

    progress({"stage": "dc", "iter": 0, "maxIter": max_iter, "message": "Inverting resistivity in 3D"})
    smooth = smoothing_metres(req)  # #5411
    scales = {} if smooth is None else length_scales(mesh, smooth)
    reg = regularization.WeightedLeastSquares(mesh, active_cells=active, reference_model=m0, **scales)
    opt = optimization.ProjectedGNCG(maxIter=max_iter, lower=np.log(1e-5), upper=np.log(1e2), cg_maxiter=10, cg_atol=1e-3, cg_rtol=0.0)
    m_dc, hist_dc, fit_dc = inv_run(data_misfit.L2DataMisfit(data=dc_data, simulation=sim), reg, opt, m0, "dc", float(len(rho)),
                                    phi_fn=lambda mm: float(np.sum(((rho - sim.dpred(mm)) / std) ** 2)),
                                    opt_factory=lambda: optimization.ProjectedGNCG(maxIter=1, lower=np.log(1e-5), upper=np.log(1e2), cg_maxiter=10, cg_atol=1e-3, cg_rtol=0.0))
    pred = sim.dpred(m_dc)
    phi_d = float(np.sum(((rho - pred) / std) ** 2))
    J = sim.getJ(m_dc)
    # TASKS.csv #1967 — ipUse (request order): readings kept for resistivity whose chargeability the contractor removed
    # (Mx_deleted) take no part in the IP fit; the misfit target counts only the readings used
    ip_keep = np.ones(len(rho), dtype=bool) if req.get("ipUse") is None else np.asarray(req["ipUse"], dtype=bool)[order]
    sens = np.zeros(n_act)
    # TASKS.csv #5863 — a chargeability model is drawn as measured only where the readings that carry one reach
    sens_ip = np.zeros(n_act) if charge is not None and not ip_keep.all() else None
    for k in range(len(rho)):  # reading by reading: no weighted copy of the whole matrix (#5862), the same sum to the last bit
        w = J[k] / std[k]
        w = w * w
        sens += w
        if sens_ip is not None and ip_keep[k]:
            sens_ip += w
    sens = np.sqrt(sens)
    # TASKS.csv #1045 (review #1016, geophysicist) — per unit VOLUME, as potential.py does since #506: a column of J scales
    # with its cell's volume, and this octree mixes 25, 50 and 100 m cells (8x per step), so the deep coarse cells read as
    # better seen than the fine ones above them (median raw support 0.0027 at 300-400 m vs 0.0016 at 200-300 m on the test
    # survey) and the 0.02 cutoff kept 50 m cells to 125 m on an array that reaches ~70 m of pseudo-depth.
    sens = sens / mesh.cell_volumes[active]
    # TASKS.csv #5864 — against the best-seen cell this depended on the mesh: that cell touches an electrode, and its value climbs as it shrinks, so the
    # same readings were "seen" to 288 m with 100 m cells and to 119 m with 17.5 m ones. The measure is now the ground at the depth the deepest tenth of
    # the readings sense (half_signal_depths): support = r / (1 + r), r = this cell's sensitivity / the sensitivity there. 0.5 = seen as well as that.
    ref_depth = float(np.nanpercentile(half_signal_depths(*_electrodes(req)), 90))
    ref = reference_sensitivity(mesh, active, sens, elec, ref_depth)
    sens = sens / (sens + ref) if ref > 0 else np.zeros(n_act)
    if sens_ip is not None:  # against the same ground as the resistivity's, so fewer readings see less
        sens_ip = np.sqrt(sens_ip) / mesh.cell_volumes[active]
        sens_ip = sens_ip / (sens_ip + ref) if ref > 0 else np.zeros(n_act)

    out_ip = None
    if charge is not None:
        progress({"stage": "ip", "iter": 0, "maxIter": max_iter, "message": "Inverting chargeability in 3D"})
        eta_obs = charge / 1000.0
        # Seigel, see the header. TASKS.csv #5862 — in the resistivity matrix's own memory: its last use was the support above, and the IP stage
        # held three copies (that matrix, this one and the readings used)
        G_ip = np.negative(J, out=J)
        G_ip /= pred[:, None]
        sim._J = sim._Jkey = sim._E = sim._Ekey = None

        def ip_fit(keep):
            """The chargeability from the readings in keep -> model, history, how it was chosen, a model of zero (#5986), every reading predicted, the misfit of those kept, the value it started from (V/V; None: a model of zero, no run)."""
            ip_sim = _linear_class()(G=G_ip if keep.all() else G_ip[keep], model_map=maps.IdentityMap(nP=n_act))
            ip_data = sdata.Data(ip_sim.survey, dobs=eta_obs[keep], standard_deviation=ip_std[keep])
            ip_reg = regularization.WeightedLeastSquares(mesh, active_cells=active, mapping=maps.IdentityMap(nP=n_act), **scales)
            ip_opt = optimization.ProjectedGNCG(maxIter=max_iter, lower=0.0, upper=1.0, cg_maxiter=10, cg_atol=1e-3, cg_rtol=0.0)
            null = fit_target.zero_model(eta_obs[keep], ip_std[keep])  # #5986
            # TASKS.csv #6113 (Matt's yes, 2026-12-30) — ground no reading sees keeps the value the inversion starts from. It was 1 mV/V for every survey, so between lines far apart a survey
            # that reads 3 mV/V came back as 1. Now the median of the readings used, as the resistivity starts; ipStart (mV/V): the start of the run a line test belongs to.
            # Never 0 or below: with every cell on its lower limit the solver's first step is zero, and a body under readings with a median of 0 or less came back as an empty model
            start = max(float(np.median(eta_obs[keep])) if req.get("ipStart") is None else float(req["ipStart"]) / 1000.0, IP_START_MIN)
            if null and null["readingsZero"]:
                m, hist, fit, start = np.zeros(n_act), [], {"how": "zero"}, None
            else:
                m, hist, fit = inv_run(data_misfit.L2DataMisfit(data=ip_data, simulation=ip_sim), ip_reg, ip_opt, np.full(n_act, start), "ip", float(keep.sum()),
                                       phi_fn=lambda mm: float(np.sum(((eta_obs[keep] - ip_sim.dpred(mm)) / ip_std[keep]) ** 2)),
                                       opt_factory=lambda: optimization.ProjectedGNCG(maxIter=1, lower=0.0, upper=1.0, cg_maxiter=10, cg_atol=1e-3, cg_rtol=0.0))
            p = G_ip @ m  # every reading, used or not (an unused one's prediction is still shown)
            return m, hist, fit, null, p, float(np.sum((((eta_obs - p) / ip_std)[keep]) ** 2)), start
        n_ip = int(ip_keep.sum())
        m_ip, hist_ip, fit_ip, null, ip_pred, ip_phi, ip_start = ip_fit(ip_keep)
        if req.get("lineTest"):
            return line_test(req["lineTest"], ip_fit, ip_keep, order, back, (m_ip, ip_pred, ip_phi), pred, mesh.cell_centers[active], sens if sens_ip is None else sens_ip, time.time() - t0)
        out_ip = {"model": m_ip, "predicted": (ip_pred[back] * 1000).tolist(), "phi_d": ip_phi, "target": float(n_ip), "readingsUsed": n_ip, "reachedTarget": ip_phi <= 1.05 * n_ip, "iterations": len(hist_ip),
                  "history": hist_ip, "standardDeviation": (ip_std[back] * 1000).tolist(), "fitChoice": fit_ip, **({"zeroModel": null} if null else {}), **({} if ip_start is None else {"start": {"value": ip_start * 1000, "from": "median" if req.get("ipStart") is None else "given"}})}

    # cells: below ground, within 300 m of the electrodes' footprint and down to depth + 300 m below the lowest electrode
    cc = mesh.cell_centers[active]
    hh = mesh.h_gridded[active]
    lo, hi = elec.min(axis=0), elec.max(axis=0)
    depth = float(req["mesh"]["depth"])
    keep = (cc[:, 0] > lo[0] - 300) & (cc[:, 0] < hi[0] + 300) & (cc[:, 1] > lo[1] - 300) & (cc[:, 1] < hi[1] + 300) & (cc[:, 2] > lo[2] - depth - 300)
    f32 = lambda v: np.asarray(v, dtype=np.float32).astype(float).tolist()
    result = {
        "kind": "dcip3d",
        "cells": {"x": np.round(cc[keep, 0], 2).tolist(), "y": np.round(cc[keep, 1], 2).tolist(), "z": np.round(cc[keep, 2], 2).tolist(),
                  "dx": np.round(hh[keep, 0], 2).tolist(), "dy": np.round(hh[keep, 1], 2).tolist(), "dz": np.round(hh[keep, 2], 2).tolist(),
                  "resistivity": f32(1.0 / np.exp(m_dc[keep])), "support": np.round(sens[keep], 4).tolist(),
                  **({"chargeability": f32(out_ip["model"][keep] * 1000)} if out_ip else {}),
                  **({"supportIp": np.round(sens_ip[keep], 4).tolist()} if sens_ip is not None else {})},
        "predicted": pred[back].tolist(), "standardDeviation": std[back].tolist(), "phi_d": phi_d, "target": float(len(rho)),
        "reachedTarget": phi_d <= 1.05 * len(rho), "history": hist_dc, "iterations": len(hist_dc), "fitChoice": fit_dc,
        "ip": ({k: v for k, v in out_ip.items() if k != "model"} if out_ip else None),
        "mesh": {"cells": int(mesh.n_cells), "nActive": n_act, "core": float(req["mesh"]["core"]), "depth": depth, "kept": int(keep.sum()), "sources": n_src, **({} if smooth is None else {"smoothingM": smooth})},
        "geometricFactor": gf_mode, "solver": solver_name(), "seconds": time.time() - t0,
        "supportReference": {"depthM": round(ref_depth, 1)},
    }
    import simpeg
    import discretize
    result["versions"] = {"simpeg": simpeg.__version__, "discretize": discretize.__version__}
    return result
