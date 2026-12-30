"""TASKS.csv #6083 — the cells beside a magnetic sensor end at the ground.

A cell is rock when its CENTRE is below the ground, so its top can stand up to half a cell above it (more on a slope), and a sensor 2 m up is
then inside the model's rock: 38-49 % of the sensors of a made-up hill of 100 m, all of them on flat ground at an unlucky height. Magnetics has no
answer there (choclo refuses the point, SimPEG's own route gives an ordinary-looking number): the forward tool was 91 nT off where the hill itself
varies by 53, and an inversion put a body half a cell to a cell too deep, with a fit that gave no warning.

Beside a sensor such a column is lowered to the lowest ground over it. The cut fades out: whole up to half a core cell from the sensor, none from
one core cell on, so nothing jumps when a sensor is a little higher or a rule's limit is crossed, and a survey clear of the rock is untouched.
Station heights are never changed. Gravity is finite inside rock and measured no better for it, so it is left alone.

The forward tool and the inversions (tensor, octree, vector) all come through here.
"""
import numpy as np

THIN = 0.02  # of a core cell: what is left of a cut cell under this is taken out
SAMPLES = 5  # of the ground along each side of a cell


class Cut:
    """`cells`: the cut cells' mesh indices; `top`: their new tops; `removed`: cells that went altogether."""
    def __init__(self, cells=(), top=(), removed=0):
        self.cells = np.asarray(cells, dtype=np.int64)
        self.top = np.asarray(top, dtype=float)
        self.removed = int(removed)

    def __bool__(self):
        return len(self.cells) > 0

    def geometry(self, mesh):
        """every cell's centre, size and volume, the cut ones as cut (the mesh's own arrays when nothing is cut)"""
        cc, h, vol = mesh.cell_centers, mesh.h_gridded, mesh.cell_volumes
        if self:
            cc, h, vol, k = cc.copy(), h.copy(), vol.copy(), self.cells
            bottom = cc[k, 2] - h[k, 2] / 2
            h[k, 2] = self.top - bottom
            cc[k, 2] = (self.top + bottom) / 2
            vol[k] = np.prod(h[k], axis=1)
        return cc, h, vol


def _ground(topo):
    """the ground as active_from_xyz sees it: linear between the terrain's nodes, the nearest node outside them"""
    from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
    linear, nearest = LinearNDInterpolator(topo[:, :2], topo[:, 2]), NearestNDInterpolator(topo[:, :2], topo[:, 2])

    def at(xy):
        z = linear(xy)
        gap = np.isnan(z)
        if gap.any():
            z[gap] = nearest(xy[gap])
        return z
    return at


def _gaps(lo, hi, st, reach):
    """each box's distance to its nearest sensor (inf when none is within `reach`), and the (box, sensor) pairs where the sensor is over it"""
    from scipy.spatial import cKDTree
    gap = np.full(len(lo), np.inf)
    if not len(lo):
        return gap, np.zeros((0, 2), dtype=np.int64)
    mid, r = (lo + hi) / 2, np.linalg.norm(hi - lo, axis=1) / 2
    near = cKDTree(st).query_ball_point(mid, r + reach)
    box = np.repeat(np.arange(len(lo)), [len(n) for n in near])
    if not len(box):
        return gap, np.zeros((0, 2), dtype=np.int64)
    sensor = np.concatenate([np.asarray(n, dtype=np.int64) for n in near if len(n)])
    out = np.maximum(np.maximum(lo[box] - st[sensor], st[sensor] - hi[box]), 0)
    np.minimum.at(gap, box, np.linalg.norm(out, axis=1))
    over = np.all(out[:, :2] <= 1e-6, axis=1)
    return gap, np.c_[box[over], sensor[over]]


def cut_beside_sensors(mesh, actv, topo, st, core):
    """(active cells, Cut) with every column beside a sensor ended at the ground. topo, st: local coordinates; core: the core cell's size."""
    from scipy.spatial import cKDTree
    core = float(core)
    idx = np.flatnonzero(actv)
    if not len(idx) or not len(st) or topo is None:
        return actv, Cut()
    cc, h = mesh.cell_centers[idx], mesh.h_gridded[idx]
    close = cKDTree(st).query(cc)[0] < np.linalg.norm(h, axis=1) / 2 + core
    idx, cc, h = idx[close], cc[close], h[close]
    lo, hi = cc - h / 2, cc + h / 2
    gap, over = _gaps(lo, hi, st, core)
    if not (gap < core).any():
        return actv, Cut()

    # the lowest ground over each column (cells of one footprint), the sensors' own ground with it
    ground = _ground(topo)
    _, first, col = np.unique(np.round(np.c_[cc[:, :2], h[:, 0]], 3), axis=0, return_index=True, return_inverse=True)
    col = col.ravel()
    u = np.linspace(0, 1, SAMPLES)
    ux, uy = (g.ravel() for g in np.meshgrid(u, u))
    at = np.stack([lo[first, 0, None] + h[first, 0, None] * ux, lo[first, 1, None] + h[first, 1, None] * uy], axis=-1)
    low = ground(at.reshape(-1, 2)).reshape(len(first), -1).min(axis=1)
    if len(over):
        np.minimum.at(low, col[over[:, 0]], ground(st[over[:, 1], :2]))

    out = hi[:, 2] > low[col] + 1e-6 * core  # stands above the lowest ground over it
    share = np.zeros(len(first))
    np.maximum.at(share, col[out], np.clip((core - gap[out]) / (core / 2), 0, 1))
    top = np.full(len(first), -np.inf)
    np.maximum.at(top, col, hi[:, 2])
    level = (top - (top - low) * share)[col]  # one new surface a column: two cells that both stand out leave no air between them
    touched = out & (share[col] > 0) & (level < hi[:, 2] - 1e-6 * core)
    gone = touched & (level <= lo[:, 2] + THIN * core)
    cut = touched & ~gone
    if not touched.any():
        return actv, Cut()
    actv = actv.copy()
    actv[idx[gone]] = False
    order = np.argsort(idx[cut])
    return actv, Cut(idx[cut][order], level[cut][order], gone.sum())


_kernel = None


def _tmi_kernel():
    """choclo's prism (what SimPEG's own matrix is made of), for boxes that are on no mesh; compiled on first use, as SimPEG's is"""
    global _kernel
    if _kernel is None:
        import choclo
        from numba import njit, prange
        field = choclo.prism.magnetic_field

        @njit(parallel=True)
        def kernel(st, boxes, along, m, out):
            for i in prange(len(st)):
                for j in range(len(boxes)):
                    b = boxes[j]
                    e, n, u = field(st[i, 0], st[i, 1], st[i, 2], b[0], b[1], b[2], b[3], b[4], b[5], m[0], m[1], m[2])
                    out[i, j] = along[0] * e + along[1] * n + along[2] * u
        _kernel = kernel
    return _kernel


def tmi_columns(mesh, cut, st, field, vector=False):
    """the total-field anomaly (nT) of each cut cell at every station: (n stations, n cut) a unit of susceptibility, or for a vector model the
    same for its three components in turn, as SimPEG orders them"""
    cc, h, _ = cut.geometry(mesh)
    k = cut.cells
    lo, hi = cc[k] - h[k] / 2, cc[k] + h[k] / 2
    boxes = np.ascontiguousarray(np.stack([lo[:, 0], hi[:, 0], lo[:, 1], hi[:, 1], lo[:, 2], hi[:, 2]], axis=1))
    from scipy.constants import mu_0
    inc, dec = np.radians(float(field["inclination"])), np.radians(float(field["declination"]))
    along = np.array([np.cos(inc) * np.sin(dec), np.cos(inc) * np.cos(dec), -np.sin(inc)])
    strength = float(field["strength"]) / mu_0
    out = []
    for m in (np.eye(3) * strength if vector else [along * strength]):
        a = np.empty((len(st), len(k)))
        _tmi_kernel()(np.ascontiguousarray(st, dtype=float), boxes, along, np.ascontiguousarray(m), a)
        out.append(a)
    return out


def put_in_matrix(G, mesh, actv, cut, st, field, vector=False):
    """the cut cells' columns of an inversion's sensitivity matrix, in place"""
    if cut:
        at, n = np.searchsorted(np.flatnonzero(actv), cut.cells), int(actv.sum())
        for k, columns in enumerate(tmi_columns(mesh, cut, st, field, vector)):
            G[:, at + k * n] = columns
