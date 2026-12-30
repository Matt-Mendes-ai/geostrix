"""TASKS.csv #321 — magnetic (TMI) and gravity (gz) forward modelling and smooth inversion with SimPEG.

Scope decided by the #321 specialist panel (geophysicist, exploration geologist, QP, Leapfrog, Micromine,
GIS, structural, database, performance, security, software design, UX, visual design):
  * potential fields only (mag TMI scalar susceptibility, gravity gz density contrast) — no DC/IP/EM/MT,
    no MVI, no sparse/IRLS, no joint inversion in v1;
  * TENSOR mesh by default (maps 1:1 onto GeoStrix's existing UBC tensor voxel path); TASKS.csv #324 adds an
    OCTREE option for inversions (fine cells near the surface under the survey, coarser with depth), which
    needs ~6x fewer active cells and so ~6x less sensitivity RAM for the same core cell;
  * integral-equation simulation with the choclo engine; the dense sensitivity matrix is float32
    (SimPEG 0.25.2's default sensitivity_dtype, checked in potential_fields/base.py) and its size is
    checked by `plan()` BEFORE anything is allocated;
  * every physical parameter (inducing field, units, uncertainties, sensor height meaning) comes from the
    caller — nothing here defaults them.

Pure functions, no FastAPI; `run_job` is what the job child process calls.

Coordinates: callers send project-CRS metres (easting, northing, elevation). A round local origin is
subtracted before meshing (float64 is fine at UTM magnitudes, but it keeps UBC-style numbers readable and
removes any float32 risk in downstream code) and recorded in the result so the renderer can add it back.
"""
import math
import time

import numpy as np
from . import fit_target  # TASKS.csv #536
from . import ground_cut  # TASKS.csv #6083

SENS_BYTES = 4  # float32 — SimPEG 0.25.2 potential_fields sensitivity_dtype default


# GRAVITY SIGN CONVENTION — measured, not assumed (tests/test_potential.py): SimPEG's gz is positive
# UPWARD, so a body DENSER than its surroundings gives NEGATIVE gz (the forward kernel matched a closed-form
# point mass to 0.005% with that sign). Exploration gravity data (Bouguer/residual anomalies from any
# contractor or Oasis montaj) use the opposite convention: positive over excess mass. Feeding user data in
# unchanged would invert every density contrast's sign. So user-facing gravity values are negated on the
# way in and on the way out, and everything the renderer sees is in the user's convention: positive mGal
# over dense bodies, positive recovered contrast for dense rock. Magnetics needs no conversion.
def _to_sim(method, arr):
    arr = np.asarray(arr, dtype=float)
    return -arr if method == "grav" else arr


def _to_user(method, arr):
    arr = np.asarray(arr, dtype=float)
    return -arr if method == "grav" else arr


# ---------------------------------------------------------------------------------------------
# Mesh
# ---------------------------------------------------------------------------------------------

def _pad_widths(cell, n, factor):
    return [cell * factor ** (i + 1) for i in range(n)]


def mesh_spec(stations, core_cell, depth, pad_cells=6, pad_factor=1.3, margin_cells=2, top_z=None):
    """Tensor mesh description (no discretize import needed) — used by plan() and build_mesh().

    Core: the station footprint plus `margin_cells` core cells each side, from `top_z` (at or above the
    highest station/terrain) down to `depth` below the lowest station. Padding: `pad_cells` cells growing
    by `pad_factor` on every side except the top. Returns widths per axis and the mesh origin (x0, y0, z0 =
    BOTTOM of the mesh, discretize's convention)."""
    xs, ys, zs = stations[:, 0], stations[:, 1], stations[:, 2]
    c = float(core_cell)
    x_lo = math.floor((xs.min() - margin_cells * c) / c) * c
    x_hi = math.ceil((xs.max() + margin_cells * c) / c) * c
    y_lo = math.floor((ys.min() - margin_cells * c) / c) * c
    y_hi = math.ceil((ys.max() + margin_cells * c) / c) * c
    # The mesh top follows the TERRAIN, never the stations: a station lying exactly on a cell face or edge
    # is a singular point of the magnetic prism kernel (measured: NaN TMI when stations sat on the top face).
    # Without terrain (forward tool only) the top is put a cell below the lowest station.
    z_top = math.ceil(top_z / c) * c if top_z is not None else math.floor((zs.min() - c) / c) * c
    z_bot = math.floor((zs.min() - depth) / c) * c
    ncx, ncy, ncz = int(round((x_hi - x_lo) / c)), int(round((y_hi - y_lo) / c)), int(round((z_top - z_bot) / c))
    pad = _pad_widths(c, pad_cells, pad_factor)
    hx = pad[::-1] + [c] * ncx + pad
    hy = pad[::-1] + [c] * ncy + pad
    hz = pad[::-1] + [c] * ncz  # no padding above the top
    x0 = x_lo - sum(pad)
    y0 = y_lo - sum(pad)
    z0 = z_bot - sum(pad)
    core = {"x": [x_lo, x_hi], "y": [y_lo, y_hi], "z": [z_bot, z_top],
            "ix": [pad_cells, pad_cells + ncx], "iy": [pad_cells, pad_cells + ncy], "iz": [pad_cells, pad_cells + ncz]}
    return {"hx": hx, "hy": hy, "hz": hz, "x0": x0, "y0": y0, "z0": z0, "core": core,
            "n": [len(hx), len(hy), len(hz)], "nCells": len(hx) * len(hy) * len(hz)}


def build_mesh(spec):
    from discretize import TensorMesh
    return TensorMesh([np.array(spec["hx"]), np.array(spec["hy"]), np.array(spec["hz"])],
                      origin=[spec["x0"], spec["y0"], spec["z0"]])


# TASKS.csv #324 — adaptive (octree) mesh for inversions. Same core box and total padding width as the tensor
# mesh above (mesh_spec), but only the top of the model under the survey uses the core cell: `fine` layers of
# it below the terrain, then `fine2` layers of 2x, and nothing coarser than `max_factor` x the core cell
# anywhere in the core volume down to `depth`; the padding coarsens freely (octree 2:1 balance). Measured on
# a 900-station TMI survey (25 m cells, 500 m depth): 24,892 active cells vs 147,852 for the tensor mesh,
# sensitivity 90 MB vs 532 MB, and the same recovery of a buried block (moment centre 76 vs 69 m off, 39 vs
# 40% of the core moment within 150 m of it) — the cost is coarser cells at depth, where the data resolve
# little anyway. Only the terrain inside the survey footprint drives the fine layer.
OCTREE_DEFAULTS = {"fine": 4, "fine2": 4, "maxFactor": 4}


def octree_mesh(stations, topo_xyz, core_cell, depth, pad_cells=6, pad_factor=1.3, margin_cells=2, fine=4, fine2=4, max_factor=4):
    from discretize import TreeMesh
    c = float(core_cell)
    spec = mesh_spec(stations, c, depth, pad_cells, pad_factor, margin_cells, top_z=topo_xyz[:, 2].max())
    core = spec["core"]
    pad = sum(_pad_widths(c, pad_cells, pad_factor))
    x_lo, x_hi = core["x"][0] - pad, core["x"][1] + pad
    y_lo, y_hi = core["y"][0] - pad, core["y"][1] + pad
    z_lo, z_top = core["z"][0] - pad, core["z"][1]
    pow2 = lambda L: 2 ** int(math.ceil(math.log2(max(2.0, L / c))))
    nx, ny, nz = pow2(x_hi - x_lo), pow2(y_hi - y_lo), pow2(z_top - z_lo)
    origin = [(x_lo + x_hi) / 2 - nx * c / 2, (y_lo + y_hi) / 2 - ny * c / 2, z_top - nz * c]  # top stays on the terrain grid
    mesh = TreeMesh([[(c, nx)], [(c, ny)], [(c, nz)]], origin=origin, diagonal_balance=True)
    inb = ((topo_xyz[:, 0] >= core["x"][0]) & (topo_xyz[:, 0] <= core["x"][1])
           & (topo_xyz[:, 1] >= core["y"][0]) & (topo_xyz[:, 1] <= core["y"][1]))
    surf = topo_xyz[inb] if inb.sum() >= 3 else topo_xyz
    mesh.refine_surface(surf, padding_cells_by_level=[[0, 0, int(fine)], [0, 0, int(fine2)]], finalize=False)
    level = mesh.max_level - int(round(math.log2(max(1, int(max_factor)))))
    mesh.refine_box(np.array([[core["x"][0], core["y"][0], core["z"][0]]]), np.array([[core["x"][1], core["y"][1], core["z"][1]]]),
                    [level], finalize=False)
    mesh.finalize()
    spec = dict(spec, type="octree", nCells=int(mesh.n_cells), base=[nx, ny, nz],
                cellSizes=sorted({float(round(h, 3)) for h in np.unique(mesh.h_gridded[:, 0])}))
    return mesh, spec


def _mesh_type(req):
    t = ((req.get("mesh") or {}).get("type") or "tensor").lower()
    if t not in ("tensor", "octree"):
        raise ValueError(f"Unknown mesh type '{t}' (tensor or octree).")
    return t if req.get("kind", "inversion") == "inversion" else "tensor"  # the forward tool stays on the tensor mesh


def _octree_from_req(req, st, topo):
    m = req["mesh"]
    o = {**OCTREE_DEFAULTS, **(m.get("octree") or {})}
    # #324 follow-up — the panel exposes these; refuse nonsense rather than build a strange mesh
    try:
        fine, fine2, mf = int(o["fine"]), int(o["fine2"]), int(o["maxFactor"])
    except (TypeError, ValueError):
        raise ValueError("Octree settings must be whole numbers.")
    if not (1 <= fine <= 16) or not (0 <= fine2 <= 16):
        raise ValueError("Octree layers: 1-16 layers of the core cell, then 0-16 layers of 2x.")
    if mf not in (1, 2, 4, 8):
        raise ValueError("Coarsest cell inside the model must be 1, 2, 4 or 8 x the core cell.")
    o = {"fine": fine, "fine2": fine2, "maxFactor": mf}
    return octree_mesh(st, topo, m["coreCell"], m["depth"], m.get("padCells", 6), m.get("padFactor", 1.3), m.get("marginCells", 2),
                       fine=o["fine"], fine2=o["fine2"], max_factor=o["maxFactor"])


def active_cells(mesh, topo_xyz):
    """Cells below the terrain. topo_xyz: (N,3) local coordinates of the terrain grid nodes."""
    from discretize.utils import active_from_xyz
    return active_from_xyz(mesh, topo_xyz, grid_reference="CC", method="linear")


def estimate_active_fraction(spec, topo_xyz):
    """Cheap estimate of the active-cell count without building the mesh: the share of each column's
    cells whose centre lies below the terrain elevation interpolated at the column centre (nearest node)."""
    hx, hy, hz = map(np.asarray, (spec["hx"], spec["hy"], spec["hz"]))
    xc = spec["x0"] + np.cumsum(hx) - hx / 2
    yc = spec["y0"] + np.cumsum(hy) - hy / 2
    zc = spec["z0"] + np.cumsum(hz) - hz / 2
    if topo_xyz is None or not len(topo_xyz):
        return len(xc) * len(yc) * len(zc)
    from scipy.spatial import cKDTree
    tree = cKDTree(topo_xyz[:, :2])
    gx, gy = np.meshgrid(xc, yc, indexing="ij")
    _, idx = tree.query(np.c_[gx.ravel(), gy.ravel()])
    ztop = topo_xyz[idx, 2]
    return int(np.sum(zc[None, :] < ztop[:, None]))


# ---------------------------------------------------------------------------------------------
# Planning — sizes and a refusal BEFORE anything heavy is allocated
# ---------------------------------------------------------------------------------------------

def _is_vector(req):
    return req.get("method") == "mag" and (req.get("magModel") or "scalar") == "vector"


def _too_big(sens, cap, limit=None):
    # TASKS.csv #5862 — what set the limit: the free memory (closing programs helps) or the computer
    why = "" if not limit else f" with {limit['free'] / 1e9:.1f} GB of memory free right now" if limit["by"] == "free" else f" on a computer with {limit['total'] / 2 ** 30:.0f} GB of memory"
    return (f"The sensitivity matrix would need ≈ {sens / 1e9:.2f} GB (data x active cells x 4 bytes); "  # ≈: #4104, '~' read as a minus
            f"the limit is {cap / 1e9:.2f} GB{why}. {'Close other programs, use' if limit and limit['by'] == 'free' else 'Use'} a larger core cell or thin the stations.")


def plan(req, ram_cap_bytes, limits=None):
    """limits: jobs.memory_limits(), which gives ram_cap_bytes and says what set it (#5862)."""
    stations = np.asarray(req["stations"], dtype=float)
    local = _local_origin(stations)
    st = stations - local
    topo = _topo_local(req, local)
    spec = mesh_spec(st, req["mesh"]["coreCell"], req["mesh"]["depth"], req["mesh"].get("padCells", 6),
                     req["mesh"].get("padFactor", 1.3), req["mesh"].get("marginCells", 2),
                     top_z=topo[:, 2].max() if topo is not None and len(topo) else None)
    n_active = estimate_active_fraction(spec, topo)
    n_data = len(stations)
    kind = req.get("kind", "inversion")
    mesh_type = _mesh_type(req)
    tensor_active = n_active
    octree_info = None
    if mesh_type == "octree" and topo is not None and len(topo) and len(stations):
        # #324 — an octree can't be sized by formula; building it (no simulation) takes well under a second
        omesh, ospec = _octree_from_req(req, st, topo)
        n_active = int(active_cells(omesh, topo).sum())
        octree_info = {"nCells": ospec["nCells"], "cellSizes": ospec["cellSizes"], "tensorActiveEst": tensor_active}
    # TASKS.csv #770 — a vector (MVI) inversion has three unknowns per cell, so three times the matrix
    ncomp = 3 if (kind == "inversion" and _is_vector(req)) else 1
    sens = n_data * n_active * SENS_BYTES * ncomp if kind == "inversion" else 0
    reasons = []
    clearance_stats = None
    outside = None  # TASKS.csv #4104 — returned, so the panel says the same count as this warning (it said "covers every station" beside "3 ... outside")
    if not len(stations):
        reasons.append("No stations.")
    if kind == "inversion" and topo is None:
        reasons.append("A terrain surface is required to decide which cells are below ground.")
    if topo is not None and len(topo) and len(stations):
        from scipy.interpolate import griddata
        tz = griddata(topo[:, :2], topo[:, 2], st[:, :2], method="linear")
        near = np.isfinite(tz)
        clearance = st[near, 2] - tz[near]
        # TASKS.csv #1173 — stations draped at a chosen height were compared with a coarser sample of the same terrain: on an 18 m TIN a 2 m drape read 0.9 m and was
        # refused. A draped station's height is what the geologist set; it is refused only if it comes out below the ground.
        # TASKS.csv #2556 (review #2486) — a ground survey ('z column is the ground; add the sensor height') sets the clearance itself, and a
        # gravimeter reads 0.2-0.5 m above the ground: the 1 m rule refused every one. The 1 m margin stays for a magnetic sensor whose z is
        # its own elevation (a magnetometer at or under the ground means a datum or height mistake); otherwise a station is refused only below
        # the ground, and a ground survey's refusal says the terrain disagrees with the stations' own ground.
        on_ground = bool(req.get("stationsOnGround"))
        min_clear = 0.0 if (req.get("stationsDraped") or on_ground or req.get("method") == "grav") else 1.0
        low = int(np.sum(clearance < min_clear))
        outside = int(np.sum(~near))
        # TASKS.csv #369 — what the sensor clearance actually is, so it can be compared with the contractor's
        # nominal survey height. A datum mismatch (GPS ellipsoidal heights vs an EGM96 DEM: ~17 m in the
        # Golden Triangle) shows up here as a clearance ~17 m off nominal, long before it biases depths.
        if near.any():
            clearance_stats = {"median": float(np.median(clearance)), "p5": float(np.percentile(clearance, 5)),
                               "p95": float(np.percentile(clearance, 95)), "min": float(clearance.min()), "n": int(near.sum())}
        if low:
            if on_ground:
                h = float(req.get("sensorHeight") or 0)
                reasons.append(f"{low} station(s) come out below the terrain although the z column puts each {h:g} m above its own ground: the terrain is up to "
                               f"{h - float(clearance.min()):.1f} m above the stations' ground there. Check the terrain (or build the ground from the stations) and the datums.")
            else:
                reasons.append((f"{low} draped station(s) come out below the terrain sample. Use a larger height. " if req.get("stationsDraped") else f"{low} station(s) are less than 1 m above the terrain (or below it). " if min_clear > 0 else f"{low} station(s) come out below the terrain. ") + "The sensor elevation "
                           "must be above ground — check the height setting, or the station and terrain datums.")
        if outside:
            reasons.append(f"{outside} station(s) lie outside the terrain surface. Load terrain that covers the whole survey.")
    limit = None
    if sens > ram_cap_bytes:
        if limits:
            by = "free" if limits["matrixBy"] == "free" and sens <= limits["matrixCeiling"] else "computer"
            limit = {"what": "matrix", "need": int(sens), "allowed": int(ram_cap_bytes if by == "free" else limits["matrixCeiling"]), "by": by, "total": limits["total"], "free": limits["free"]}
        reasons.append(_too_big(sens, limit["allowed"] if limit else ram_cap_bytes, limit))
    # Measured on an i7-1165G7 / 16 GB (#321 performance review): peak RAM ~= 1.2 x matrix + 250-350 MB;
    # building the matrix ~10 s per GB. Reported so the user sees the cost before committing to it.
    peak = int(1.25 * sens + 0.4e9) if kind == "inversion" else int(0.4e9)
    return {"peakRamEstimateBytes": peak, "buildSecondsEstimate": round(10 * sens / 1e9, 1),
            "nData": n_data, "nCells": octree_info["nCells"] if octree_info else spec["nCells"], "nActiveEst": n_active, "meshShape": spec["n"],
            "meshType": mesh_type, "octree": octree_info,
            "coreCell": req["mesh"]["coreCell"], "sensitivityBytes": sens, "ramCapBytes": ram_cap_bytes,
            "localOrigin": local.tolist(), "core": spec["core"], "ok": not reasons, "reasons": reasons, "limit": limit, "memory": limits,
            "clearance": clearance_stats, "stationsOutside": outside}


def _local_origin(stations):
    if not len(stations):
        return np.zeros(3)
    return np.array([math.floor(stations[:, 0].min() / 1000) * 1000, math.floor(stations[:, 1].min() / 1000) * 1000, 0.0])


def _topo_local(req, local):
    t = req.get("topo")
    if not t:
        return None
    arr = np.asarray(t, dtype=float)
    return arr - local if len(arr) else None


# ---------------------------------------------------------------------------------------------
# Survey / simulation
# ---------------------------------------------------------------------------------------------

def _survey_and_sim(method, mesh, actv, st_local, field, store, model_type="scalar"):
    from simpeg import maps
    n_act = int(actv.sum())
    ident = maps.IdentityMap(nP=n_act * (3 if model_type == "vector" else 1))
    if method == "mag":
        from simpeg.potential_fields import magnetics as mag
        rx = mag.receivers.Point(st_local, components="tmi")
        src = mag.sources.UniformBackgroundField(receiver_list=[rx], amplitude=float(field["strength"]),
                                                 inclination=float(field["inclination"]), declination=float(field["declination"]))
        survey = mag.survey.Survey(src)
        sim = mag.simulation.Simulation3DIntegral(mesh, survey=survey, chiMap=ident, active_cells=actv,
                                                  engine="choclo", store_sensitivities=store, model_type=model_type)
    elif method == "grav":
        from simpeg.potential_fields import gravity as grav
        rx = grav.receivers.Point(st_local, components="gz")
        src = grav.sources.SourceField(receiver_list=[rx])
        survey = grav.survey.Survey(src)
        sim = grav.simulation.Simulation3DIntegral(mesh, survey=survey, rhoMap=ident, active_cells=actv,
                                                   engine="choclo", store_sensitivities=store)
    else:
        raise ValueError(f"Unknown method {method!r}")
    return survey, sim


# ---------------------------------------------------------------------------------------------
# TASKS.csv #770 — magnetic vector inversion (MVI) for remanent magnetisation
# ---------------------------------------------------------------------------------------------

MVI_MAX_AMPLITUDE = 10.0  # SI-equivalent: far above any rock, a limit for the solver (#5494, INV-06: recorded as "none")


def _vector_inversion(mesh, actv, dmis, sim, n_act, progress):
    """SimPEG's published two-stage MVI recipe (Fournier, Heagy & Oldenburg 2020, Geophysics 85(3); the SimPEG
    gallery's plot_inv_mag_MVI_Sparse_TreeMesh): a Cartesian inversion (three components per cell, sparse), then a
    spherical one started from it with a sparse amplitude (norms 0/1/1/1) and smooth-edged angles. Measured on a
    block magnetised 104 deg from the inducing field (scratchpad mvi_probe.py, 59k cells, 400 stations): the scalar
    susceptibility inversion put none of the moment in the body (centre 232 m off, 154 m too deep); this recipe:
    centre 4 m off, 62 m too deep, |M| peak 0.052 vs 0.050, direction 1 deg off, 104 s. Returns (model in the
    simulation's spherical parameters, (n, 3) Cartesian magnetisation, history, nominal iterations)."""
    from simpeg import maps, regularization, optimization, inverse_problem, inversion, directives, utils
    history = []

    class Progress(directives.InversionDirective):
        def __init__(self, stage, offset, **kw):
            super().__init__(**kw)
            self.stage, self.offset = stage, offset

        def endIter(self):
            h = {"iter": int(self.opt.iter) + self.offset, "beta": float(self.invProb.beta), "phi_d": float(self.invProb.phi_d),
                 "phi_m": float(self.invProb.phi_m), "stage": self.stage}
            history.append(h)
            progress({"stage": "iterating", "iter": h["iter"], "maxIter": 30, "phi_d": h["phi_d"], "target": float(dmis.nD),
                      "message": f"Vector inversion, stage {'1 of 2 (Cartesian)' if self.stage == 'cartesian' else '2 of 2 (spherical)'}"})

    zero = np.zeros(3 * n_act)
    wires = maps.Wires(("x", n_act), ("y", n_act), ("z", n_act))
    regs = [regularization.Sparse(mesh, active_cells=actv, mapping=w, norms=[0, 0, 0, 0], reference_model=zero) for w in (wires.x, wires.y, wires.z)]
    opt = optimization.ProjectedGNCG(maxIter=10, lower=-MVI_MAX_AMPLITUDE, upper=MVI_MAX_AMPLITUDE, maxIterLS=20, cg_maxiter=20, cg_rtol=1e-3)
    prob = inverse_problem.BaseInvProblem(dmis, regs[0] + regs[1] + regs[2], opt, print_version=False)
    m_c = inversion.BaseInversion(prob, directiveList=[
        directives.UpdateSensitivityWeights(every_iteration=False), directives.UpdateIRLS(f_min_change=1e-3, max_irls_iterations=10),
        directives.UpdatePreconditioner(), directives.BetaEstimate_ByEig(beta0_ratio=1e1, random_seed=1), Progress("cartesian", 0)]).run(np.full(3 * n_act, 1e-4))

    m_start = utils.mat_utils.cartesian2spherical(m_c.reshape((n_act, 3), order="F"))
    sim.chiMap = maps.SphericalSystem()
    sim.model = m_start
    w2 = maps.Wires(("amp", n_act), ("theta", n_act), ("phi", n_act))
    reg_a = regularization.Sparse(mesh, gradient_type="total", active_cells=actv, mapping=w2.amp, norms=[0.0, 1.0, 1.0, 1.0], reference_model=zero)
    reg_t = regularization.Sparse(mesh, gradient_type="total", active_cells=actv, mapping=w2.theta, norms=[0.0, 1.0, 1.0, 1.0])
    reg_p = regularization.Sparse(mesh, gradient_type="total", active_cells=actv, mapping=w2.phi, norms=[0.0, 1.0, 1.0, 1.0])
    for r in (reg_t, reg_p):
        r.alpha_s = 0.0
        r.units = "radian"
    reg = reg_a + reg_t + reg_p
    reg.reference_model = zero
    lo = np.kron(np.asarray([0.0, -np.inf, -np.inf]), np.ones(n_act))
    up = np.kron(np.asarray([MVI_MAX_AMPLITUDE, np.inf, np.inf]), np.ones(n_act))
    opt2 = optimization.ProjectedGNCG(maxIter=20, lower=lo, upper=up, maxIterLS=20, cg_maxiter=30, cg_rtol=1e-3, stepOffBoundsFact=1e-8)
    prob2 = inverse_problem.BaseInvProblem(dmis, reg, opt2, beta=prob.beta, print_version=False)
    m_s = inversion.BaseInversion(prob2, directiveList=[
        directives.ProjectSphericalBounds(), directives.SphericalUnitsWeights(amplitude=w2.amp, angles=[reg_t, reg_p]),
        directives.UpdateIRLS(f_min_change=1e-4, max_irls_iterations=20, misfit_tolerance=0.5),
        directives.UpdateSensitivityWeights(), directives.UpdatePreconditioner(), Progress("spherical", 10)]).run(m_start)
    mxyz = utils.mat_utils.spherical2cartesian(m_s.reshape((n_act, 3), order="F")).reshape((n_act, 3), order="F")
    return m_s, mxyz, history, 30


def _inc_dec(v):
    """Inclination (positive DOWN) and declination (clockwise from grid north) of (n, 3) x-east / y-north / z-up vectors; NaN for a zero
    vector, which has no direction (#5493: it read 0 / 0, a horizontal vector to the north)."""
    v = np.atleast_2d(v)
    n = np.linalg.norm(v, axis=1)
    n = np.where(n > 0, n, np.nan)
    inc = np.degrees(np.arcsin(np.clip(-v[:, 2] / n, -1, 1)))
    dec = np.where(np.isfinite(n), np.degrees(np.arctan2(v[:, 0], v[:, 1])) % 360, np.nan)
    return inc, dec


def _direction_columns(mxyz, actv, keep, n_cells):
    inc, dec = _inc_dec(mxyz)
    full_i = np.full(n_cells, np.nan)
    full_i[actv] = inc
    full_d = np.full(n_cells, np.nan)
    full_d[actv] = dec
    out = lambda a: [None if math.isnan(q) else q for q in np.round(a[keep], 1).tolist()]  # JSON has no NaN
    return {"inc": out(full_i), "dec": out(full_d)}


# TASKS.csv #5493 (Codex inversion review INV-02) — below this the strongest cells have no mean direction: what is left after they cancel is less than half of
# what they carry (two equal groups 120 degrees apart, or directions spread evenly over a half sphere, give 0.5; random ones less).
MIN_CONSISTENCY = 0.5


def _direction_summary(mxyz, amp, field, volume=None):
    """Moment-weighted mean direction of the strongest cells (|M| >= half the peak), how tightly they agree, and
    the angle to the inducing field — the number that says whether remanence matters for this body.
    volume: the cells' (#5493, INV-03: moment = magnetisation x volume; a 50 m cell counted like a 25 m one). No angles
    (None) when the directions cancel: see MIN_CONSISTENCY."""
    top = amp >= 0.5 * amp.max() if amp.max() > 0 else np.zeros(len(amp), dtype=bool)
    if not top.any():
        return None
    moment = mxyz[top] if volume is None else mxyz[top] * (volume[top] / volume[top].max())[:, None]
    s = moment.sum(axis=0)
    r = float(np.linalg.norm(s) / max(np.linalg.norm(moment, axis=1).sum(), 1e-30))  # 1 = all cells point the same way
    if r < MIN_CONSISTENCY:
        return {"inclination": None, "declinationGrid": None, "cells": int(top.sum()), "consistency": round(r, 3), "angleToInducingField": None}
    inc, dec = _inc_dec(s[None, :])
    fi, fd = np.radians(float(field["inclination"])), np.radians(float(field["declination"]))
    f = np.array([np.cos(fi) * np.sin(fd), np.cos(fi) * np.cos(fd), -np.sin(fi)])
    ang = float(np.degrees(np.arccos(np.clip(s @ f / max(np.linalg.norm(s), 1e-30), -1, 1))))
    return {"inclination": round(float(inc[0]), 1), "declinationGrid": round(float(dec[0]), 1), "cells": int(top.sum()),
            "consistency": round(r, 3), "angleToInducingField": round(ang, 1)}


# TASKS.csv #5877 — the body a cell's support is stated for: a cube of this side (m) and contrast (SI, g/cm3)
SEEN_BODY = {"mag": {"side": 100.0, "contrast": 0.02}, "grav": {"side": 100.0, "contrast": 0.2}}


def seen_support(G, std, volumes, method):
    """How many times over the noise the reference cube would stand if it lay at each cell: contrast x volume x sqrt(sum over the readings of
    (sensitivity per unit volume / that reading's error)^2). Another cube is a multiple of it (contrast x side^3), so the app can ask about any body
    without a new run. It says how well the data see a place, never that what the model draws there is right.
    Per unit VOLUME (#506): a 50 m octree cell reads as the 25 m cells beside it. It was the sensitivity over the best-seen cell's, which moved with the
    cell size and knew nothing of the noise. A vector model (#770) has three columns a cell, [x of every cell, y ..., z ...]: all three count.
    In blocks of rows, so G is never copied whole: two float64 copies once took +3.8 GB for a 1 GB matrix (#321)."""
    total, rows = np.zeros(G.shape[1]), max(1, int(16e6 // max(G.shape[1], 1)))
    for a in range(0, G.shape[0], rows):
        part = np.asarray(G[a:a + rows]) / np.asarray(std[a:a + rows], dtype=np.float32)[:, None]
        total += np.einsum("ij,ij->j", part, part, dtype=np.float64)
    body = SEEN_BODY[method]
    return np.sqrt(total.reshape(-1, len(volumes)).sum(axis=0)) / volumes * body["contrast"] * body["side"] ** 3


def _core_mask(mesh, spec, mesh_type):
    """The mesh's core cells: what a result shows (padding never is)."""
    core = spec["core"]
    if mesh_type == "octree":
        # #324 — the core box by cell CENTRE (octree cells don't line up with index ranges); each cell keeps
        # its own size, which the voxel renderer already draws per instance
        ccl = mesh.cell_centers
        return ((ccl[:, 0] >= core["x"][0]) & (ccl[:, 0] <= core["x"][1]) & (ccl[:, 1] >= core["y"][0])
                & (ccl[:, 1] <= core["y"][1]) & (ccl[:, 2] >= core["z"][0]) & (ccl[:, 2] <= core["z"][1]))
    ii, jj, kk = np.unravel_index(np.arange(mesh.n_cells), tuple(spec["n"]), order="F")
    (ix0, ix1), (iy0, iy1), (iz0, iz1) = core["ix"], core["iy"], core["iz"]
    return (ii >= ix0) & (ii < ix1) & (jj >= iy0) & (jj < iy1) & (kk >= iz0) & (kk < iz1)


# ---------------------------------------------------------------------------------------------
# Plate body (forward "does this body explain the data?" tool)
# ---------------------------------------------------------------------------------------------

def plate_cells(mesh, plate, local):
    """Boolean mask of mesh cells whose centre lies inside a rectangular plate.

    plate: {cx, cy, cz (centre, project metres), strike (deg, the plate's strike azimuth), dip (deg),
    dipDirection (deg — must be strike +/- 90; taken as authoritative), strikeLength, dipExtent, thickness}.
    """
    cc = mesh.cell_centers
    c = np.array([plate["cx"], plate["cy"], plate["cz"]]) - local
    dd = math.radians(plate["dipDirection"])
    dip = math.radians(plate["dip"])
    strike_v = np.array([math.sin(dd - math.pi / 2), math.cos(dd - math.pi / 2), 0.0])
    downdip_v = np.array([math.sin(dd) * math.cos(dip), math.cos(dd) * math.cos(dip), -math.sin(dip)])
    normal_v = np.cross(strike_v, downdip_v)
    d = cc - c
    a = d @ strike_v
    b = d @ downdip_v
    n = d @ normal_v
    return (np.abs(a) <= plate["strikeLength"] / 2) & (np.abs(b) <= plate["dipExtent"] / 2) & (np.abs(n) <= plate["thickness"] / 2)


def _plate_frame(plate, local):
    c = np.array([plate["cx"], plate["cy"], plate["cz"]]) - local
    dd = math.radians(plate["dipDirection"])
    dip = math.radians(plate["dip"])
    strike_v = np.array([math.sin(dd - math.pi / 2), math.cos(dd - math.pi / 2), 0.0])
    downdip_v = np.array([math.sin(dd) * math.cos(dip), math.cos(dd) * math.cos(dip), -math.sin(dip)])
    normal_v = np.cross(strike_v, downdip_v)
    return c, strike_v, downdip_v, normal_v


def plate_fraction(mesh, plate, local, sub=None, cut=None):
    """TASKS.csv #367 — fraction (0..1) of each mesh cell's volume inside the plate.

    plate_cells() tests cell CENTRES only, so a plate thinner than a cell is all-or-nothing: a vertical
    10 m plate on 25 m cells whose centre plane falls between cell centres gets ZERO cells (no response
    at all), and at other dips the captured mass swings +-30% with how the plate happens to cut the grid
    (48 / 36 / 36 ... / 48 / 0 cells across 10-90 deg for an ideal 38) — so a dip sweep partly measured
    grid snapping instead of geology. Each candidate cell (any cell within half a cell diagonal of the
    plate) is sampled at sub^3 points; the model value is contrast x fraction, i.e. the plate's real
    volume is kept at every dip. A cell cut at the ground (`cut`, #6083) is sampled over what is left of it.
    """
    c, sv, dv, nv = _plate_frame(plate, local)
    L2, W2, T2 = plate["strikeLength"] / 2, plate["dipExtent"] / 2, plate["thickness"] / 2
    cc, h, _ = (cut or ground_cut.Cut()).geometry(mesh)
    if sub is None:
        # Samples must be finer than the plate is thick or a thin slab aliases (4 per 25 m cell = 6.25 m
        # spacing caught a 10 m vertical plate as 1.25x its volume). ~4 samples across the thickness, 4-16
        # per axis; only cells near the plate are sampled, so this stays cheap.
        core = float(np.min(h, axis=0).max())
        sub = int(min(16, max(4, math.ceil(4 * core / max(float(plate["thickness"]), 1e-6)))))
    r = 0.5 * np.linalg.norm(h, axis=1)  # half cell diagonal
    d = cc - c
    cand = (np.abs(d @ sv) <= L2 + r) & (np.abs(d @ dv) <= W2 + r) & (np.abs(d @ nv) <= T2 + r)
    frac = np.zeros(mesh.n_cells)
    idx = np.nonzero(cand)[0]
    if not len(idx):
        return frac
    g = (np.arange(sub) + 0.5) / sub - 0.5
    offs = np.stack(np.meshgrid(g, g, g, indexing="ij"), axis=-1).reshape(-1, 3)  # (sub^3, 3) in cell units
    step = max(1, 2_000_000 // len(offs))  # bounded memory: at most ~2M sample points per chunk
    for start in range(0, len(idx), step):
        k = idx[start:start + step]
        pts = cc[k, None, :] + offs[None, :, :] * h[k, None, :] - c  # (n, sub^3, 3)
        inside = (np.abs(pts @ sv) <= L2) & (np.abs(pts @ dv) <= W2) & (np.abs(pts @ nv) <= T2)
        frac[k] = inside.mean(axis=1)
    return frac


def model_contrast(mesh, cells, local, sub=None):
    """The contrast per mesh cell: model_on_mesh's first answer."""
    return model_on_mesh(mesh, cells, local, sub)[0]


def model_on_mesh(mesh, cells, local, sub=None):
    """TASKS.csv #760 — a geology model's property contrast on the forward mesh (a TENSOR mesh: a forward run never has another, _mesh_type).

    cells: [[x, y, z, dx, dy, dz, contrast], ...] (project metres, cell centres and sizes; only cells whose unit
    differs from the background are sent). The mesh value is the contrast x share of each cell in it: a model cell smaller than a mesh
    cell, or a contact through one, keeps its share of the volume. A gap of the model (above its tops, outside its box) is background;
    where cells overlap the smallest one counts.
    TASKS.csv #5492 (Codex inversion review INV-01) - the cells are laid on the mesh exactly, by their faces (_paint_faces). They were looked up
    at sample points by the nearest centre: a sub-blocked slab lost 31 %, and a body of equal cells moved with its cell size (against the sum
    of its prisms, up to 8 % of the peak off in slabs, 17 % in a small box, all of a 1 m vein; exact: 0.1-5 %, the vein 8 %, the mesh's own error).
    Only a model whose faces cut the mesh into too many pieces is sampled, at sub^3 points per mesh cell.
    Returns (contrast per mesh cell, |contrast| per mesh cell: opposite contrasts in one cell do not cancel there, sampled?).
    """
    import discretize
    if not isinstance(mesh, discretize.TensorMesh):
        raise ValueError("A block model's response needs a tensor mesh, not an octree.")
    c = np.asarray(cells, dtype=float)
    zero = np.zeros(mesh.n_cells)
    if not len(c):
        return zero, zero.copy(), False
    ctr = c[:, :3] - local
    half = c[:, 3:6] / 2
    val = c[:, 6]
    cc = mesh.cell_centers
    h = mesh.h_gridded
    idx = np.nonzero(np.all((cc + h / 2 >= (ctr - half).min(axis=0)) & (cc - h / 2 <= (ctr + half).max(axis=0)), axis=1))[0]
    if not len(idx):
        return zero, zero.copy(), False
    exact = _paint_faces(mesh, ctr, half, val, idx)
    if exact is not None:
        return (*exact, False)
    if sub is None:
        # samples at most half the smallest model cell apart inside a core mesh cell, 4-8 per axis
        core = float(np.min(h, axis=0).max())
        sub = int(min(8, max(4, math.ceil(2 * core / max(float(c[:, 3:6].min()), 1e-6)))))
    return (*_paint_cells(mesh, ctr, half, val, idx, (np.arange(sub) + 0.5) / sub - 0.5), True)


def model_in_cut(mesh, cut, cells, local):
    """TASKS.csv #6083 — model_on_mesh's two answers for the cells cut at the ground, over what is left of each: exact, by the faces inside it, the
    largest model cell first."""
    c = np.asarray(cells, dtype=float)
    half = c[:, 3:6] / 2
    a, b = c[:, :3] - local - half, c[:, :3] - local + half
    cc, h, vol = cut.geometry(mesh)
    order = np.argsort(a[:, 0], kind="stable")
    a, b, val, size = a[order], b[order], c[order, 6], np.prod(half[order], axis=1)
    widest = 2 * half[:, 0].max()
    out, mag = np.zeros(len(cut.cells)), np.zeros(len(cut.cells))
    for n, k in enumerate(cut.cells):
        lo, hi = cc[k] - h[k] / 2, cc[k] + h[k] / 2
        i = slice(*np.searchsorted(a[:, 0], [lo[0] - widest, hi[0]]))
        near = i.start + np.flatnonzero(np.all((a[i] < hi) & (b[i] > lo), axis=1))
        if not len(near):
            continue
        near = near[np.argsort(-size[near], kind="stable")]
        f0, f1 = np.clip(a[near], lo, hi), np.clip(b[near], lo, hi)
        edges = [np.unique(np.r_[lo[x], hi[x], f0[:, x], f1[:, x]]) for x in range(3)]
        v = np.zeros([len(e) - 1 for e in edges])
        first, last = (np.stack([np.searchsorted(e, f[:, x]) for x, e in enumerate(edges)], axis=1).tolist() for f in (f0, f1))
        for (i0, j0, k0), (i1, j1, k1), q in zip(first, last, val[near].tolist()):
            v[i0:i1, j0:j1, k0:k1] = q
        piece = np.einsum("i,j,k->ijk", *(np.diff(e) for e in edges))
        out[n], mag[n] = np.sum(v * piece) / vol[k], np.sum(np.abs(v) * piece) / vol[k]
    return out, mag


MAX_PIECES = 300_000_000  # of the mesh cut at every face: seconds, and the memory is bounded


def _paint_faces(mesh, ctr, half, val, idx):
    """model_on_mesh for cells of any size, exact: the mesh is cut at every face of the cells, so each piece lies in one cell or in none.
    The largest cell is painted first. None when the faces would cut more than MAX_PIECES pieces (cells on no common grid)."""
    shape, tol = tuple(len(h) for h in mesh.h), 1e-6
    ijk = np.unravel_index(idx, shape, order="F")
    lo = [int(a.min()) for a in ijk]
    n = [int(a.max()) + 1 - l for a, l in zip(ijk, lo)]
    edges, starts, first, last = [], [], [], []
    for a, nodes in enumerate((mesh.nodes_x, mesh.nodes_y, mesh.nodes_z)):
        nodes = nodes[lo[a]:lo[a] + n[a] + 1]
        f0, f1 = (np.clip(ctr[:, a] + s * half[:, a], nodes[0], nodes[-1]) for s in (-1, 1))
        faces = np.unique(np.r_[f0, f1])
        i = np.clip(np.searchsorted(nodes, faces), 1, len(nodes) - 1)
        faces = faces[np.minimum(np.abs(faces - nodes[i - 1]), np.abs(faces - nodes[i])) > tol]  # a face on a node is the node
        faces = faces[np.r_[True, np.diff(faces) > tol]] if len(faces) else faces
        e = np.unique(np.r_[nodes, faces])
        edges.append(e)
        starts.append(np.searchsorted(e, nodes))
        near = lambda f: np.clip(np.searchsorted(e, f - 2 * tol), 0, len(e) - 1)
        first.append(near(f0))
        last.append(near(f1))
    if math.prod(len(e) - 1 for e in edges) > MAX_PIECES:
        return None
    first, last = np.stack(first, axis=1), np.stack(last, axis=1)
    order = np.argsort(-np.prod(half, axis=1), kind="stable")
    order = order[np.all(last[order] > first[order], axis=1)]
    first, last, val = first[order], last[order], val[order]
    wx, wy, wz = (np.diff(e) for e in edges)
    out, mag = np.zeros(shape), np.zeros(shape)
    plane, k0 = len(wx) * len(wy), 0
    while k0 < n[2]:  # bounded memory: at most ~20M pieces at once, or one mesh layer
        k1 = k0 + 1
        while k1 < n[2] and (starts[2][k1 + 1] - starts[2][k0]) * plane <= 20_000_000:
            k1 += 1
        z0, z1 = int(starts[2][k0]), int(starts[2][k1])
        v = np.zeros((len(wx), len(wy), z1 - z0))
        here = (first[:, 2] < z1) & (last[:, 2] > z0)
        a, b = np.maximum(first[here] - [0, 0, z0], 0), last[here] - [0, 0, z0]
        for (i0, j0, m0), (i1, j1, m1), q in zip(a.tolist(), b.tolist(), val[here].tolist()):
            v[i0:i1, j0:j1, m0:m1] = q
        v *= wx[:, None, None]
        v *= wy[None, :, None]
        v *= wz[None, None, z0:z1]
        box = (slice(lo[0], lo[0] + n[0]), slice(lo[1], lo[1] + n[1]), slice(lo[2] + k0, lo[2] + k1))
        for into in (out, mag):
            s = v if into is out else np.abs(v, out=v)
            for axis, st in enumerate((starts[0][:-1], starts[1][:-1], starts[2][k0:k1] - z0)):
                s = np.add.reduceat(s, st, axis=axis)
            into[box] = s
        k0 = k1
    return out.ravel(order="F") / mesh.cell_volumes, mag.ravel(order="F") / mesh.cell_volumes


def _paint_cells(mesh, ctr, half, val, idx, g):
    """model_on_mesh by sampling (g: the points along a mesh cell, -0.5 to 0.5). The sample points are a grid of their own, so a cell holds one run of them per axis."""
    sub, shape = len(g), tuple(len(h) for h in mesh.h)
    ijk = np.unravel_index(idx, shape, order="F")
    lo = [int(a.min()) for a in ijk]
    n = [int(a.max()) + 1 - l for a, l in zip(ijk, lo)]
    at = [(c[l:l + m, None] + g[None, :] * h[l:l + m, None]).ravel()
          for c, h, l, m in zip((mesh.cell_centers_x, mesh.cell_centers_y, mesh.cell_centers_z), mesh.h, lo, n)]
    first = np.stack([np.searchsorted(p, ctr[:, a] - half[:, a] - 1e-9, side="left") for a, p in enumerate(at)], axis=1)
    last = np.stack([np.searchsorted(p, ctr[:, a] + half[:, a] + 1e-9, side="right") for a, p in enumerate(at)], axis=1)
    order = np.argsort(-np.prod(half, axis=1), kind="stable")
    order = order[np.all(last[order] > first[order], axis=1)]
    first, last, val = first[order], last[order], val[order]
    out, mag = np.zeros(shape), np.zeros(shape)
    layers = max(1, 20_000_000 // (n[0] * n[1] * sub ** 3))  # bounded memory: at most ~20M sample points at once
    for k0 in range(0, n[2], layers):
        k1 = min(n[2], k0 + layers)
        z0, z1 = k0 * sub, k1 * sub
        v = np.zeros((n[0] * sub, n[1] * sub, z1 - z0))
        here = (first[:, 2] < z1) & (last[:, 2] > z0)
        a, b = np.maximum(first[here] - [0, 0, z0], 0), last[here] - [0, 0, z0]
        for (i0, j0, m0), (i1, j1, m1), q in zip(a.tolist(), b.tolist(), val[here].tolist()):
            v[i0:i1, j0:j1, m0:m1] = q
        v = v.reshape(n[0], sub, n[1], sub, k1 - k0, sub).transpose(0, 2, 4, 1, 3, 5).reshape(n[0], n[1], k1 - k0, sub ** 3)
        box = (slice(lo[0], lo[0] + n[0]), slice(lo[1], lo[1] + n[1]), slice(lo[2] + k0, lo[2] + k1))
        out[box] = v.mean(axis=3)
        mag[box] = np.abs(v, out=v).mean(axis=3)
    return out.ravel(order="F"), mag.ravel(order="F")


def _model_lost(mesh, actv, cells, local, mag, want, cut_mass=0.0):
    """TASKS.csv #5492 - what of the model's |contrast| x volume is not modelled, by cause, as shares of what was sent: outside the mesh
    (exact, from the boxes), above the ground (in the air, or over the mesh, whose top is the highest ground), and overlapOrThin (the rest:
    the same place in two cells counts once, and a cell much thinner than a mesh cell can fall between the samples of a sampled model). cut_mass: what the cells cut at the ground lost (#6083)."""
    if not want > 0:
        return None
    ctr, half = cells[:, :3] - local, cells[:, 3:6] / 2
    m0 = np.asarray(mesh.origin, dtype=float)
    m1 = m0 + np.array([h.sum() for h in mesh.h])
    held = np.prod(np.clip(np.minimum(ctr + half, m1) - np.maximum(ctr - half, m0), 0, None), axis=1)
    over = 4 * half[:, 0] * half[:, 1] * np.clip(ctr[:, 2] + half[:, 2] - np.maximum(ctr[:, 2] - half[:, 2], m1[2]), 0, None)
    share = lambda volume: float(np.sum(np.abs(cells[:, 6]) * volume)) / want
    over, held = share(over), share(held)
    w = mag * mesh.cell_volumes / want
    return {"outside": max(0.0, 1 - held - over), "aboveGround": over + float(w[~actv].sum()) + cut_mass / want, "overlapOrThin": max(0.0, held - float(w.sum()))}


# ---------------------------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------------------------

def drillhole_constraints(mesh, actv, points_local, tolerance, lower, upper):
    """TASKS.csv #323 — logged susceptibility / density contrast along drillholes pinned onto the mesh.

    Every [x, y, z, value] sample (local coordinates, model units) falls in one cell; a cell holding
    samples gets their MEAN as its reference value, and per-cell bounds of mean +/- tolerance (clipped to
    the global bounds). Cells without samples keep the global bounds and a zero reference, i.e. exactly the
    unconstrained inversion. Bounds rather than a large smallness weight: the projected Gauss-Newton solver
    honours them exactly, so "the model agrees with the logs where there are logs" is a guarantee, not a
    tuning outcome. Returns (lower_arr, upper_arr, mref, m_start_values, report) over ACTIVE cells.
    """
    n_act = int(actv.sum())
    act_index = np.full(mesh.n_cells, -1, dtype=np.int64)
    act_index[np.flatnonzero(actv)] = np.arange(n_act)
    pts = np.asarray(points_local, dtype=float)
    if hasattr(mesh, "get_containing_cells"):  # #324 — octree: ask the tree which cell holds each point
        lo_b = np.asarray(mesh.origin, dtype=float)
        hi_b = lo_b + np.array([mesh.h[a].sum() for a in range(3)])
        inside = np.all((pts[:, :3] >= lo_b) & (pts[:, :3] <= hi_b), axis=1)
        cell = np.zeros(len(pts), dtype=np.int64)
        if inside.any():
            cell[inside] = np.asarray(mesh.get_containing_cells(pts[inside, :3]), dtype=np.int64)
    else:
        nodes = [mesh.nodes_x, mesh.nodes_y, mesh.nodes_z]
        inside = np.ones(len(pts), dtype=bool)
        ijk = []
        for a in range(3):
            n = nodes[a]
            inside &= (pts[:, a] >= n[0]) & (pts[:, a] <= n[-1])
            ijk.append(np.clip(np.searchsorted(n, pts[:, a], side="right") - 1, 0, len(n) - 2))
        shape = (len(mesh.h[0]), len(mesh.h[1]), len(mesh.h[2]))
        cell = np.ravel_multi_index((ijk[0], ijk[1], ijk[2]), shape, order="F")
    a_idx = np.where(inside, act_index[cell], -1)
    used = a_idx >= 0
    lo = np.full(n_act, lower, dtype=float)
    up = np.full(n_act, upper, dtype=float)
    mref = np.zeros(n_act)
    report = {"points": int(len(pts)), "pointsUsed": int(used.sum()), "outsideMesh": int((~inside).sum()),
              "inAirOrInactive": int((inside & ~used).sum()), "cells": 0, "tolerance": float(tolerance)}
    if not used.any():
        return lo, up, mref, None, report
    sums = np.bincount(a_idx[used], weights=pts[used, 3], minlength=n_act)
    counts = np.bincount(a_idx[used], minlength=n_act)
    hit = counts > 0
    mean = sums[hit] / counts[hit]
    lo[hit] = np.maximum(lower, mean - tolerance)
    up[hit] = np.minimum(upper, mean + tolerance)
    # a logged value outside the global bounds (e.g. a negative susceptibility with lower=0): keep the
    # cell feasible at the nearest bound and say how many were clipped
    clipped = lo[hit] > up[hit]
    lo_h, up_h = lo[hit], up[hit]
    edge = np.clip(mean, lower, upper)
    lo_h[clipped] = edge[clipped]; up_h[clipped] = edge[clipped]
    lo[hit], up[hit] = lo_h, up_h
    mref[hit] = np.clip(mean, lower, upper)
    report.update({"cells": int(hit.sum()), "clippedToBounds": int(clipped.sum()),
                   "loggedRange": [float(mean.min()), float(mean.max())]})
    return lo, up, mref, hit, report


def _forward_nonzero(method, mesh, actv, st, field, models, cut=None):
    """TASKS.csv #1982 — the predicted data of each full-mesh model (one value per mesh cell). The integral forward is
    linear in the model, so the cells that are zero in every model add nothing: the simulation is built on the active cells
    that are non-zero in at least one model, which gives the same numbers as the whole mesh. A plate on Woodjam's
    20,000-station survey at 50 m cells walked every station against every below-ground cell and took about 6.5 minutes;
    the cost is stations x non-zero cells now (a plate is hundreds to a few thousand cells). The cells cut at the ground (#6083) are
    added as the prisms they are. Returns user-unit arrays."""
    use = actv & np.any(np.vstack([np.asarray(m) != 0 for m in models]), axis=0)
    if not use.any():  # the body is above the terrain or outside the mesh: it predicts nothing
        return [np.zeros(len(st)) for _ in models]
    beside = np.zeros((len(st), 0))
    if cut:
        held = use[cut.cells]
        cut = ground_cut.Cut(cut.cells[held], cut.top[held])
        use = use.copy()
        use[cut.cells] = False
        if cut:
            beside = ground_cut.tmi_columns(mesh, cut, st, field)[0]
    if use.any():
        _, sim = _survey_and_sim(method, mesh, use, st, field, "forward_only")
        whole = [sim.dpred(np.asarray(m)[use]) for m in models]
    else:
        whole = [np.zeros(len(st)) for _ in models]
    return [_to_user(method, w + beside @ np.asarray(m)[cut.cells] if beside.shape[1] else w) for w, m in zip(whole, models)]


def run_job(req, progress, ram_cap_bytes):
    """Runs a forward or inversion job. `progress(dict)` is called with stage/iteration updates.
    Returns a JSON-serialisable result dict."""
    t0 = time.time()
    progress({"stage": "loading", "message": "Loading SimPEG"})
    import simpeg, discretize  # noqa: F401  (import timing is part of the 'loading' stage)
    from simpeg import data as sdata, data_misfit, regularization, optimization, inverse_problem, inversion, directives, maps

    method = req["method"]
    kind = req.get("kind", "inversion")
    p = plan(req, ram_cap_bytes)
    if not p["ok"]:
        raise ValueError(" ".join(p["reasons"]))
    stations = np.asarray(req["stations"], dtype=float)
    local = np.asarray(p["localOrigin"])
    st = stations - local
    topo = _topo_local(req, local)
    mesh_type = _mesh_type(req)
    if mesh_type == "octree":  # #324 (inversions only; plan() already required a terrain)
        mesh, spec = _octree_from_req(req, st, topo)
    else:
        spec = mesh_spec(st, req["mesh"]["coreCell"], req["mesh"]["depth"], req["mesh"].get("padCells", 6),
                         req["mesh"].get("padFactor", 1.3), req["mesh"].get("marginCells", 2),
                         top_z=topo[:, 2].max() if topo is not None else None)
        mesh = build_mesh(spec)
    actv = active_cells(mesh, topo) if topo is not None else np.ones(mesh.n_cells, dtype=bool)
    cut = ground_cut.Cut()
    if method == "mag" and topo is not None:  # TASKS.csv #6083 — no sensor inside the model's rock
        actv, cut = ground_cut.cut_beside_sensors(mesh, actv, topo, st, req["mesh"]["coreCell"])
    _, cell_h, cell_vol = cut.geometry(mesh)
    n_act = int(actv.sum())
    if kind == "inversion":  # TASKS.csv #5494 (INV-04) — plan() estimates the active cells; the matrix is made for the true count
        size = len(stations) * n_act * SENS_BYTES * (3 if _is_vector(req) else 1)
        if size > ram_cap_bytes:
            raise ValueError(_too_big(size, ram_cap_bytes))
    if mesh_type == "octree":
        progress({"stage": "mesh", "message": f"Octree mesh, {spec['nCells']} cells ({', '.join(f'{h:g}' for h in spec['cellSizes'])} m), {n_act} active"})
    else:
        progress({"stage": "mesh", "message": f"Mesh {spec['n'][0]}x{spec['n'][1]}x{spec['n'][2]}, {n_act} active cells"})
    field = req.get("field") or {}
    versions = {"simpeg": simpeg.__version__, "discretize": discretize.__version__}

    if kind == "forward":
        # One or more plates in ONE job (a dip sweep is N plates): each job is a fresh process that pays the
        # SimPEG/numba import once (~9 s measured), so N separate jobs would cost N times that.
        obs = np.asarray(req.get("observed") or [], dtype=float)
        if req.get("model"):
            # TASKS.csv #760 — a geology model (unit properties entered by the user) against the survey: no inversion
            progress({"stage": "forward", "message": "Placing the geology model on the mesh", "iter": 1, "maxIter": 1})
            mc, mc_abs, sampled = model_on_mesh(mesh, req["model"]["cells"], local)
            vol, cut_mass = cell_vol, 0.0
            if cut:
                k, whole = cut.cells, float(np.sum(mc_abs[cut.cells] * mesh.cell_volumes[cut.cells]))
                mc[k], left = model_in_cut(mesh, cut, req["model"]["cells"], local)
                cut_mass = whole - float(np.sum(left * vol[k]))
            pred = _forward_nonzero(method, mesh, actv, st, field, [mc], cut)[0]
            cells = np.asarray(req["model"]["cells"], dtype=float)
            want = float(np.sum(np.abs(cells[:, 6]) * cells[:, 3] * cells[:, 4] * cells[:, 5]))
            run = {"predicted": pred.tolist(), "modelCells": int((np.abs(mc[actv]) > 0).sum()),
                   # contrast x volume the mesh holds below ground / what was sent: ~1 = the model is represented;
                   # below 1 = part of it is above the terrain (inactive) or outside the mesh
                   "volumeRatio": float(np.sum(np.abs(mc[actv]) * vol[actv]) / want) if want > 0 else None,
                   "lost": _model_lost(mesh, actv, cells, local, mc_abs, want, cut_mass), "sampled": sampled}
            if len(obs) == len(pred):
                offset = float(np.mean(obs - pred))  # #366 — the data's arbitrary base level
                r = obs - pred - offset
                run["rmsResidual"] = float(np.sqrt(np.mean(r ** 2)))
                run["baseLevel"] = offset
                if np.std(pred) > 0 and np.std(obs) > 0:
                    run["correlation"] = float(np.corrcoef(obs, pred)[0, 1])
            out = {"kind": "forward", "body": "model", "method": method, "runs": [run], "predicted": run["predicted"], "plateCells": 0,
                   "versions": versions, "seconds": time.time() - t0, "localOrigin": local.tolist(),
                   "mesh": {"shape": spec["n"], "coreCell": req["mesh"]["coreCell"], "cutAtGround": len(cut.cells), "takenOut": cut.removed}}
            if len(obs) == len(stations):
                out["rmsObserved"] = float(np.sqrt(np.mean((obs - obs.mean()) ** 2)))
                out["rmsResidual"] = run.get("rmsResidual")
                out["baseLevel"] = run.get("baseLevel")
            return out
        plates = req.get("plates") or [req["plate"]]
        runs = []
        fracs = [plate_fraction(mesh, plate, local, cut=cut) for plate in plates]  # TASKS.csv #367 — fractional occupancy, not centre-in-plate
        progress({"stage": "forward", "message": f"Forward model of {len(plates)} plate(s)", "iter": 1, "maxIter": len(plates)})
        preds = _forward_nonzero(method, mesh, actv, st, field, [float(pl["contrast"]) * f for pl, f in zip(plates, fracs)], cut)
        for k, plate in enumerate(plates):
            frac = fracs[k]
            pred = preds[k]
            vol = cell_vol
            ideal = float(plate["strikeLength"]) * float(plate["dipExtent"]) * float(plate["thickness"])
            run = {"predicted": pred.tolist(), "plateCells": int((frac[actv] > 0).sum()), "dip": plate.get("dip"),
                   # modelled plate volume / its true volume: ~1 means the mesh represents the body faithfully;
                   # well below 1 means part of it is above ground (inactive) or outside the mesh.
                   "volumeRatio": float((frac[actv] * vol[actv]).sum() / ideal) if ideal > 0 else None,
                   "thinnerThanCell": float(plate["thickness"]) < float(req["mesh"]["coreCell"])}
            if len(obs) == len(pred):
                # TASKS.csv #366 — fit the data's base level before scoring. IGRF-removed TMI and Bouguer
                # gravity always carry an arbitrary constant level (and a plate's response dies to ~0 away
                # from it), so scoring raw obs - pred mostly measured that constant: with a 150 nT offset a
                # dip whose anomaly misfit is twice as bad scored 151.3 vs 155.2 nT (2.5%) and the sweep
                # said "these data cannot tell the dip". The best constant is mean(obs - pred); it is
                # reported per run so the user sees what was removed, and rmsResidual is now comparable
                # with rmsObserved (which was already mean-removed).
                offset = float(np.mean(obs - pred))
                r = obs - pred - offset
                run["rmsResidual"] = float(np.sqrt(np.mean(r ** 2)))
                run["baseLevel"] = offset
            runs.append(run)
        out = {"kind": "forward", "method": method, "runs": runs, "predicted": runs[0]["predicted"],
               "plateCells": runs[0]["plateCells"], "versions": versions, "seconds": time.time() - t0, "localOrigin": local.tolist(),
               "mesh": {"shape": spec["n"], "coreCell": req["mesh"]["coreCell"], "cutAtGround": len(cut.cells), "takenOut": cut.removed}}
        if len(obs) == len(stations):
            out["rmsObserved"] = float(np.sqrt(np.mean((obs - obs.mean()) ** 2)))
            out["rmsResidual"] = runs[0].get("rmsResidual")
            out["baseLevel"] = runs[0].get("baseLevel")
        return out

    # ---------------- inversion ----------------
    dobs_user = np.asarray(req["observed"], dtype=float)
    # TASKS.csv #368 — IGRF-removed TMI and Bouguer gravity carry an arbitrary base level. With the default
    # positivity bound on susceptibility a positive offset can only be fitted by inventing susceptible
    # material (usually in the padding and edges) and a negative one cannot be fitted at all. Optional
    # removal of the mean or a least-squares plane (in local x, y) BEFORE inverting; what was removed is
    # returned so it can be stated in the model's provenance, and the residual maps use the same data.
    base_mode = (req.get("baseLevel") or "none").lower()
    base_removed = {"mode": "none"}
    if base_mode == "mean":
        c0 = float(np.mean(dobs_user))
        dobs_user = dobs_user - c0
        base_removed = {"mode": "mean", "constant": c0}
    elif base_mode == "plane":
        A = np.c_[np.ones(len(st)), st[:, 0], st[:, 1]]
        coef, *_ = np.linalg.lstsq(A, dobs_user, rcond=None)
        dobs_user = dobs_user - A @ coef
        # TASKS.csv #5494 (INV-05) - `constant` is the plane's value at `origin`, up to 1 km from the stations; atStationsCentre is the one to show
        base_removed = {"mode": "plane", "constant": float(coef[0]), "atStationsCentre": float(np.mean(A @ coef)), "perMetreX": float(coef[1]), "perMetreY": float(coef[2]),
                        "origin": local[:2].tolist(), "note": "value removed = constant + perMetreX*(x - originX) + perMetreY*(y - originY)"}
    elif base_mode != "none":
        raise ValueError(f"Unknown baseLevel '{base_mode}' (none, mean or plane).")
    dobs = _to_sim(method, dobs_user)
    unc = req["uncertainty"]
    std = float(unc["floor"]) + float(unc.get("percent", 0)) / 100.0 * np.abs(dobs)
    if np.any(~np.isfinite(std)) or np.any(std <= 0):
        raise ValueError("Every datum needs a positive uncertainty: set a floor above zero.")
    vector = _is_vector(req)  # TASKS.csv #770
    if vector and req.get("constraints"):
        raise ValueError("Drillhole constraints are susceptibility values, which a vector (remanence) inversion does not "
                         "model - turn the constraints off, or use the induced-only inversion.")
    survey, sim = _survey_and_sim(method, mesh, actv, st, field, "ram", "vector" if vector else "scalar")
    progress({"stage": "sensitivities", "message": f"Building the {len(dobs)} x {n_act * (3 if vector else 1)} sensitivity matrix"})
    ts = time.time()
    G = sim.G  # computed here so this stage is timed and reported, not hidden inside the first iteration
    ground_cut.put_in_matrix(G, mesh, actv, cut, st, field, vector)
    sens_seconds = time.time() - ts
    data_obj = sdata.Data(survey, dobs=dobs, standard_deviation=std)
    dmis = data_misfit.L2DataMisfit(data=data_obj, simulation=sim)
    lower = upper = None
    constraint_report = None
    choice = None
    style = "smooth"
    direction = None
    mxyz = None
    if vector:
        progress({"stage": "iterating", "iter": 0, "maxIter": 30, "message": "Vector inversion, stage 1 of 2 (Cartesian)"})
        m_sim, mxyz, history, max_iter = _vector_inversion(mesh, actv, dmis, sim, n_act, progress)
        rec = np.linalg.norm(mxyz, axis=1)
        style = "vector"
        shown = _core_mask(mesh, spec, mesh_type)[actv]  # #5493 (INV-03) — the cells the model keeps: padding is never shown, so it has no say
        direction = _direction_summary(mxyz[shown], rec[shown], field, cell_vol[actv][shown])
    else:
        # TASKS.csv #769 — "compact": SimPEG's Sparse regularisation with lp norms (Fournier & Oldenburg 2019),
        # p = 0 on the model and 1 on its gradients, solved by IRLS. On a buried 0.05 SI block (simpeg_probe_pf.py)
        # 75% of the recovered moment sat inside the true body vs 18% for smooth, depth error 23 m vs 89 m, but the
        # peak overshot (0.085 vs 0.050 SI) and the run took ~5x longer. A different assumption, not a better truth.
        style = (req["reg"].get("style") or "smooth").lower()
        if style not in ("smooth", "compact"):
            raise ValueError(f"Unknown regularisation style '{style}' (smooth or compact).")
        reg_cls = regularization.Sparse if style == "compact" else regularization.WeightedLeastSquares
        reg = reg_cls(mesh, active_cells=actv, mapping=maps.IdentityMap(nP=n_act),
                      length_scale_x=float(req["reg"].get("lengthX", 1.0)),
                      length_scale_y=float(req["reg"].get("lengthY", 1.0)),
                      length_scale_z=float(req["reg"].get("lengthZ", 1.0)),
                      **({"norms": [0, 1, 1, 1]} if style == "compact" else {}))
        lower = 0.0 if method == "mag" else -np.inf
        upper = np.inf
        b = req.get("bounds") or {}
        if b.get("lower") is not None:
            lower = float(b["lower"])
        if b.get("upper") is not None:
            upper = float(b["upper"])
        max_iter = int(req["reg"].get("maxIter", 15))
        if style == "compact":
            max_iter = max(max_iter, 60)  # IRLS needs its own iterations after the smooth stage reaches the target
        # TASKS.csv #323 — drillhole logs as a reference model + per-cell bounds (see drillhole_constraints).
        lo_opt, up_opt, constraint_report, hit = lower, upper, None, None
        con = req.get("constraints")
        if con:
            pts = np.asarray(con["points"], dtype=float)
            pts_local = np.c_[pts[:, :3] - local, pts[:, 3]]
            lo_opt, up_opt, mref, hit, constraint_report = drillhole_constraints(mesh, actv, pts_local, float(con["tolerance"]), lower, upper)
            reg.reference_model = mref
            progress({"stage": "mesh", "message": f"Drillhole constraints: {constraint_report['cells']} cells from {constraint_report['pointsUsed']} of {constraint_report['points']} log samples"})
        opt = optimization.ProjectedGNCG(maxIter=max_iter, lower=lo_opt, upper=up_opt, cg_maxiter=10, cg_rtol=1e-3)
        inv_prob = inverse_problem.BaseInvProblem(dmis, reg, opt, print_version=False)
        history = []

        class Progress(directives.InversionDirective):
            def endIter(self):
                h = {"iter": int(self.opt.iter), "beta": float(self.invProb.beta), "phi_d": float(self.invProb.phi_d),
                     "phi_m": float(self.invProb.phi_m)}
                history.append(h)
                progress({"stage": "iterating", "iter": h["iter"], "maxIter": max_iter, "phi_d": h["phi_d"],
                          "target": float(len(dobs)), "beta": h["beta"]})

        track = fit_target.Track(len(dobs))  # TASKS.csv #536
        if style == "compact":
            # IRLS owns beta (it cools to the target, then re-weights the norms while holding the fit), so no
            # BetaSchedule / TargetMisfit, and the #536 pick-the-fitting-iterate step does not apply.
            irls = directives.UpdateIRLS(max_irls_iterations=40, chifact_target=1.0, f_min_change=1e-4, misfit_tolerance=0.05)
            dir_list = [
                directives.UpdateSensitivityWeights(every_iteration=False),
                directives.BetaEstimate_ByEig(beta0_ratio=float(req["reg"].get("beta0Ratio", 10.0)), random_seed=1),
                irls, directives.UpdatePreconditioner(), Progress(),
            ]
        else:
            dir_list = [
                directives.UpdateSensitivityWeights(every_iteration=False),
                directives.BetaEstimate_ByEig(beta0_ratio=float(req["reg"].get("beta0Ratio", 10.0)), random_seed=1),
                fit_target.track_directive(directives, track),  # before BetaSchedule: sees the beta this iterate used
                directives.BetaSchedule(coolingFactor=2.0, coolingRate=1),
                directives.UpdatePreconditioner(),
                directives.TargetMisfit(chifact=1.0),
                Progress(),
            ]
        inv = inversion.BaseInversion(inv_prob, directiveList=dir_list)
        m0 = np.full(n_act, 1e-4 if method == "mag" else 0.0)
        if hit is not None:
            m0[hit] = reg.reference_model[hit]  # start where the logs are
        m0 = np.clip(m0, lo_opt, up_opt)
        progress({"stage": "iterating", "iter": 0, "maxIter": max_iter, "message": "Estimating the starting trade-off"})
        rec = inv.run(m0)

        # TASKS.csv #536 — the iterate that fits to the stated uncertainty, not the one beta-cooling overshot to
        def refine(m_start, beta):
            o = optimization.ProjectedGNCG(maxIter=1, lower=lo_opt, upper=up_opt, cg_maxiter=10, cg_rtol=1e-3)
            p = inverse_problem.BaseInvProblem(dmis, reg, o, print_version=False)
            p.beta = beta
            m = inversion.BaseInversion(p, directiveList=[directives.UpdatePreconditioner()]).run(m_start)
            return m, float(np.sum(((dobs - sim.dpred(m)) / std) ** 2))
        choice = fit_target.choose(track, refine) if style == "smooth" else None
        if choice is not None:
            rec = choice["model"]
        m_sim = rec
    pred_sim = sim.dpred(m_sim)
    phi_d = float(np.sum(((dobs - pred_sim) / std) ** 2))
    pred = _to_user(method, pred_sim)
    sens = seen_support(G, std, cell_vol[actv], method)
    # Only core, active cells go back to the renderer — padding and air are never displayed.
    core_mask = _core_mask(mesh, spec, mesh_type)
    full_model = np.full(mesh.n_cells, np.nan)
    full_model[actv] = rec
    full_sens = np.full(mesh.n_cells, np.nan)
    full_sens[actv] = sens
    keep = core_mask & actv
    # TASKS.csv #6084 — what the cells that do not go back add at each station: they are counted in the fit, and a model that is exported without them does not give the
    # predicted values again. For a vector model the cells' own magnetization vectors (G is Cartesian; the model solved for may be in angles).
    outer = np.array(mxyz if vector else rec, dtype=G.dtype)
    outer[keep[actv]] = 0
    outer_pred = _to_user(method, G @ outer.ravel(order="F")) if len(outer) > keep.sum() else None
    cc = np.round(mesh.cell_centers[keep] + local, 2)
    sizes = np.round(mesh.h_gridded[keep], 3)
    if cut:  # #6083 — the cut cells as cut: the same bottom face, and a height down to a whole 2 cm so that the centre written is exact
        row = np.full(mesh.n_cells, -1)
        row[keep] = np.arange(int(keep.sum()))
        r = row[cut.cells]
        r, high = r[r >= 0], cell_h[cut.cells[r >= 0], 2]
        bottom = cc[r, 2] - sizes[r, 2] / 2
        sizes[r, 2] = np.round(np.maximum(np.floor(high / 0.02 + 1e-6), 1) * 0.02, 3)
        cc[r, 2] = np.round(bottom + sizes[r, 2] / 2, 3)
    # Values rounded through float32 (the precision SimPEG's sensitivities have anyway) — cuts the JSON the
    # renderer has to parse (performance review: ~20-25 MB for 150k cells as full doubles).
    f32 = lambda a: np.asarray(a, dtype=np.float32).astype(float)
    return {
        "kind": "inversion", "method": method,
        "cells": {"x": cc[:, 0].tolist(), "y": cc[:, 1].tolist(), "z": cc[:, 2].tolist(),
                  "dx": sizes[:, 0].tolist(), "dy": sizes[:, 1].tolist(), "dz": sizes[:, 2].tolist(),
                  "value": f32(full_model[keep]).tolist(), "support": f32(full_sens[keep]).tolist(),
                  **(_direction_columns(mxyz, actv, keep, mesh.n_cells) if vector else {})},
        "predicted": pred.tolist(), "standardDeviation": std.tolist(),
        "outerPredicted": None if outer_pred is None else outer_pred.tolist(),  # #6084
        "phi_d": phi_d, "target": float(len(dobs)), "reachedTarget": phi_d <= 1.05 * len(dobs),
        "iterations": len(history), "maxIter": max_iter, "style": style, "magModel": "vector" if vector else "scalar", "direction": direction, "history": history, "fitChoice": fit_target.fit_report(choice),
        "mesh": {"type": mesh_type, "shape": spec["n"], "coreCell": req["mesh"]["coreCell"], "nActive": n_act, "nCoreActive": int(keep.sum()), "cutAtGround": int(keep[cut.cells].sum()), "takenOut": cut.removed,
                 **({"nCells": spec["nCells"], "cellSizes": spec["cellSizes"], "octree": {**OCTREE_DEFAULTS, **(req["mesh"].get("octree") or {})}} if mesh_type == "octree" else {}),
                 "padCells": req["mesh"].get("padCells", 6), "padFactor": req["mesh"].get("padFactor", 1.3), "depth": req["mesh"]["depth"]},
        "localOrigin": local.tolist(), "versions": versions,
        "seconds": time.time() - t0, "sensitivitySeconds": sens_seconds, "sensitivityBytes": int(G.nbytes),
        # TASKS.csv #368 — the bounds actually applied (the default lower=0 for susceptibility used to be
        # recorded as bounds: {}), and the data the model was fitted to after base-level removal.
        "boundsApplied": ({"lower": 0.0, "upper": MVI_MAX_AMPLITUDE, "note": "magnetisation amplitude; direction free"} if vector else
                          {"lower": None if not np.isfinite(lower) else float(lower), "upper": None if not np.isfinite(upper) else float(upper)}),
        "baseLevelRemoved": base_removed, "observedUsed": dobs_user.tolist(),
        "constraintsApplied": constraint_report,
        "supportReference": SEEN_BODY[method],  # #5877 — a result without it holds the older measure
    }
