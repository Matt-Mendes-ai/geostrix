"""TASKS.csv #5528 — the tops of a faulted stack, broken at the fault instead of ramped across it.

GemPy meshes each surface by dual contouring on its own octree (62 m voxels for a 1 km box at the default detail). A voxel the fault runs through gets one
vertex for both sides, so a top came back as one sheet that bends down through the fault: 11-14 m off on average within 50 m of it, up to 38 m.
The field itself is right on both sides: GemPy adds a constant to it on one side of each fault. So here, for each side: take that constant out (measured from
the field), which leaves a field that runs smoothly on past the fault, mesh it on a regular grid of nodes solved with the block (mesh_grid), and cut the sheet at the fault
surface. The erosion between groups (each younger group's lowest surface) cuts it the same way. TASKS.csv #6108: so an older top that a younger unconformity cuts
off inside the box is meshed here too: GemPy drops or keeps whole voxels there, and the top ended up to a voxel past the unconformity or short of it.
Pure numpy; coordinates are the request's own."""
from itertools import product

import numpy as np


def _pad(f):
    """One more layer on every side, straight on from the last two: the cells' centres stop half a cell inside the box."""
    for ax in range(3):
        a = np.moveaxis(f, ax, 0)
        lo, hi = (2 * a[0] - a[1])[None], (2 * a[-1] - a[-2])[None]
        f = np.moveaxis(np.concatenate([lo, a, hi]), 0, ax)
    return f


def _net(f, near=None):
    """The zero surface of f on its grid (surface nets: one vertex per cube, two triangles per crossed edge), only at the nodes of near when given. -> vertices
    in grid units, triangles whose normals point to the positive side."""
    n = np.array(f.shape)
    up = f > 0
    c = n - 1
    flat = lambda i: np.ravel_multi_index(tuple(i.T), tuple(c))  # noqa: E731
    cubes, places, quads = [], [], []
    for ax in range(3):
        o1, o2 = (ax + 1) % 3, (ax + 2) % 3
        s0, s1 = [slice(None)] * 3, [slice(None)] * 3
        s0[ax], s1[ax] = slice(0, -1), slice(1, None)
        s0, s1 = tuple(s0), tuple(s1)
        hit = up[s0] != up[s1]
        if near is not None:
            hit &= near[s0] | near[s1]
        e = np.argwhere(hit)
        if not len(e):
            continue
        a, b = f[s0][hit], f[s1][hit]
        P = e.astype(float)
        P[:, ax] += a / (a - b)
        q, whole = [], np.ones(len(e), bool)
        for d1, d2 in ((1, 1), (0, 1), (0, 0), (1, 0)):  # the four cubes round the edge
            k = e.copy()
            k[:, o1] -= d1
            k[:, o2] -= d2
            ok = ((k >= 0) & (k < c)).all(1)
            whole &= ok
            cubes.append(flat(k[ok]))
            places.append(P[ok])
            q.append(np.where(ok, flat(np.clip(k, 0, c - 1)), -1))
        q = np.array(q).T
        falls = up[s0][hit]  # else the field grows along the axis and the normal points that way
        q[falls] = q[falls][:, ::-1]
        quads.append(q[whole])
    if not cubes:
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    ids, at = np.unique(np.concatenate(cubes), return_inverse=True)
    P = np.concatenate(places)
    m = np.bincount(at)
    V = np.stack([np.bincount(at, P[:, a]) / m for a in range(3)], axis=1)
    q = np.searchsorted(ids, np.concatenate(quads))
    return V, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def _at(f, P):
    """f at grid positions P, linear between the nodes."""
    i = np.clip(np.floor(P).astype(int), 0, np.array(f.shape) - 2)
    t = P - i
    out = 0.0
    for d in product((0, 1), (0, 1), (0, 1)):
        w = np.prod([t[:, a] if d[a] else 1 - t[:, a] for a in range(3)], axis=0)
        out = out + w * f[i[:, 0] + d[0], i[:, 1] + d[1], i[:, 2] + d[2]]
    return out


def _cut(V, F, keep):
    """The part of the mesh where keep (a value at every vertex) is >= 0; new vertices where it is 0. #6108: a triangle that only touches the line from
    outside leaves nothing (they came out as triangles without area, all along the box's sides), and a corner on the line is its own cut. On the line: to a ten-millionth of the mesh's reach (0.1 mm in 1 km), as the
    solver's rounding leaves the box's sides."""
    k = np.where(np.abs(keep) <= 1e-7 * np.abs(keep).max(), 0.0, keep)
    inside = k[F] >= 0
    n = inside.sum(1)
    if (n == 3).all():
        return V, F
    n = np.where((n < 3) & ~(k[F] > 0).any(1), 0, n)
    one, two = n == 1, n == 2
    turn = lambda T, first: T[np.arange(len(T))[:, None], (first[:, None] + np.arange(3)) % 3]  # noqa: E731
    A, B = turn(F[one], np.argmax(inside[one], 1)), turn(F[two], np.argmin(inside[two], 1))  # A: its first corner is in; B: its first is out
    e = np.concatenate([A[:, [0, 1]], A[:, [0, 2]], B[:, [0, 1]], B[:, [0, 2]]])
    e.sort(axis=1)
    e, at = np.unique(e, axis=0, return_inverse=True)
    at = at.reshape(-1) + len(V)
    t = (k[e[:, 0]] / (k[e[:, 0]] - k[e[:, 1]]))[:, None]
    own = np.where(k[e[:, 0]] == 0, e[:, 0], np.where(k[e[:, 1]] == 0, e[:, 1], len(V) + np.arange(len(e))))
    a1, a2, b1, b2 = np.split(own[at - len(V)], np.cumsum([len(A), len(A), len(B)]))
    G = np.concatenate([F[n == 3], np.stack([A[:, 0], a1, a2], 1), np.stack([b1, B[:, 1], B[:, 2]], 1), np.stack([b1, B[:, 2], b2], 1)])
    return np.vstack([V, V[e[:, 0]] + t * (V[e[:, 1]] - V[e[:, 0]])]), G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]


def _area(V, F):
    return 0.5 * float(np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum())


def _jump(f, side, others):
    """The constant a fault adds to f on its positive side: the step across every grid edge the fault crosses, less the field's own slope beside it.
    None when it is not one constant."""
    J = []
    for ax in range(3):
        a, s = np.moveaxis(f, ax, 0), np.moveaxis(side, ax, 0)
        o = [np.moveaxis(x, ax, 0) for x in others]
        if a.shape[0] < 4:
            continue
        ok = (s[:-3] == s[1:-2]) & (s[1:-2] != s[2:-1]) & (s[2:-1] == s[3:])
        for x in o:
            ok &= (x[:-3] == x[1:-2]) & (x[1:-2] == x[2:-1]) & (x[2:-1] == x[3:])
        step = (a[2:-1] - a[1:-2]) - 0.5 * ((a[1:-2] - a[:-3]) + (a[3:] - a[2:-1]))
        J.append((step * np.where(s[2:-1], 1.0, -1.0))[ok])
    J = np.concatenate(J) if J else np.zeros(0)
    if len(J) < 8:
        return None
    m = float(np.median(J))
    return m if np.percentile(np.abs(J - m), 75) <= 0.1 * max(abs(m), 0.05 * float(np.ptp(f))) else None


def _steps(groups, fields, relations, cell):
    """-> side { fault: which side each node is on }, hit { group: the faults that move it }, jump { (fault, group): the step, None when it is not one }."""
    faults = [i for i, g in enumerate(groups) if g["fault"]]
    side = {i: fields[i] > groups[i]["iso"][0] for i in faults}
    hit = {j: [i for i in faults if relations[i][j] and side[i].any() and not side[i].all()] for j in range(len(groups))}
    jump = {}
    for j in range(len(groups)):
        for i in hit[j]:
            jump[i, j] = _jump(fields[j], side[i], [side[k] for k in hit[j] if k != i])
        slope = np.median(np.sqrt(sum(g ** 2 for g in np.gradient(fields[j], *cell))))
        for i in list(hit[j]):  # a fault that leaves this group where it was (under a fiftieth of a cell): one sheet
            if jump[i, j] is not None and abs(jump[i, j]) < 0.02 * min(cell) * slope:
                hit[j].remove(i)
    return side, hit, jump


def _grown(a):
    """a, two nodes wider each way."""
    for ax in range(3):
        b = np.moveaxis(a, ax, 0)
        g = b.copy()
        for d in (1, 2):
            g[d:] |= b[:-d]
            g[:-d] |= b[d:]
        a = np.moveaxis(g, 0, ax)
    return a


def _young_first(groups, j):
    return [k for k in range(j) if not groups[k]["fault"]]


def torn_surfaces(groups, extent, resolution, meshes, moved=()):
    """TASKS.csv #5529 — the names of the surfaces GemPy's own mesh has a hole in: a fold crest that rises into an octree voxel between its corners is not
    seen there, and the top came back with 1.5 ha missing over holes that log it. On the dense grid's columns: the field crosses the surface's value (not
    eroded) and the mesh has nothing over a patch of them that is closed in on all sides. Not for a group a fault moves: its tops have a gap there.
    meshes: { name: (vertices, triangles) }; moved: the groups' numbers."""
    ext, res = np.asarray(extent, float).reshape(3, 2), np.asarray(resolution, int)
    cell = (ext[:, 1] - ext[:, 0]) / res
    fields = [np.asarray(g["field"], float).reshape(tuple(res)) for g in groups]
    out = []
    for j, g in enumerate(groups):
        if g["fault"] or j in moved:
            continue
        gone = np.zeros(tuple(res), bool)
        for k in _young_first(groups, j):
            gone |= fields[k] > min(groups[k]["iso"])
        for name, iso in zip(g["names"], g["iso"]):
            if name not in meshes or not len(meshes[name][1]):
                continue
            up = fields[j] > iso
            runs = ((up[..., 1:] != up[..., :-1]) & ~gone[..., 1:] & ~gone[..., :-1]).any(2)
            open_ = runs & ~_covered(*meshes[name], ext, cell, res)
            if _inner_patch(open_) >= 4:
                out.append(name)
    return out


def _covered(V, F, ext, cell, res):
    """The columns (x, y) with a triangle over their centre."""
    P = (np.asarray(V, float)[:, :2] - ext[:2, 0]) / cell[:2] - 0.5
    hit = np.zeros(tuple(res[:2]), bool)
    for tri in P[np.asarray(F, int)]:
        lo, hi = np.maximum(np.ceil(tri.min(0) - 1e-9), 0).astype(int), np.minimum(np.floor(tri.max(0) + 1e-9), res[:2] - 1).astype(int)
        if (hi < lo).any():
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1), indexing="ij")
        (x0, y0), (x1, y1), (x2, y2) = tri
        det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(det) < 1e-12:
            continue
        a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / det
        b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / det
        hit[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1] |= (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
    return hit


def _inner_patch(a):
    """The size of the largest patch of a (side by side) that does not reach the grid's edge band (GemPy's mesh stops half a voxel inside the box)."""
    from scipy import ndimage
    lab, n = ndimage.label(a)
    if not n:
        return 0
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    size = np.bincount(lab.ravel())
    size[edge] = 0
    size[0] = 0
    return int(size.max())


def faulted_meshes(groups, relations, extent, resolution, also=()):
    """groups: in GemPy's order, [{ "fault": bool, "names": [...], "field": the scalar field on the dense grid (x, y, z), "iso": one value per name }].
    relations[i][j]: group i (a fault) offsets group j; also: names of surfaces to mesh here without one (#5529).
    -> { surface name: (vertices, triangles) } for the surfaces a fault offsets and those a younger group cuts off inside the box (#6108), and the names of
    those whose faults' steps cannot be read from the field (the caller keeps GemPy's own mesh)."""
    ext = np.asarray(extent, float).reshape(3, 2)
    res = np.asarray(resolution, int)
    if min(res) < 4:
        return {}, []
    cell = (ext[:, 1] - ext[:, 0]) / res
    fields = [np.asarray(g["field"], float).reshape(tuple(res)) for g in groups]
    side, hit, jump = _steps(groups, fields, relations, cell)
    padded = {}

    def smooth(j, combo):  # group j's field as this side of the faults has it, everywhere
        key = (j, tuple((i, combo[i]) for i in hit[j]))
        if key not in padded:
            f = fields[j]
            for i in hit[j]:
                f = f + jump[i, j] * (float(combo[i]) - side[i])
            padded[key] = _pad(_pad(f))
        return padded[key]

    out, unread = {}, []
    for j, g in enumerate(groups):
        younger = _young_first(groups, j)
        asked = bool(hit[j] or set(also) & set(g["names"]))
        if g["fault"] or not (asked or younger):
            continue
        need = set(hit[j]).union(*[hit[k] for k in younger]) if younger else set(hit[j])
        while True:  # the faults that offset those faults
            more = need.union(*[hit[i] for i in need])
            if more == need:
                break
            need = more
        need = sorted(need)
        if any(jump[i, k] is None for k in [j, *younger, *need] for i in hit[k]):
            unread += g["names"] if asked else []
            continue
        codes = sum(side[i].astype(int) << b for b, i in enumerate(need))
        combos = []
        for c in np.unique(codes):  # with the nodes on or beside this side of the faults
            combos.append(({i: bool(c >> b & 1) for b, i in enumerate(need)}, _grown(np.pad(codes == c, 2, mode="edge")) if need else None))
        for name, iso in zip(g["names"], g["iso"]):
            Vs, Fs, at, lost = [], [], 0, 0.0
            for combo, near in combos:
                V, F = _net(smooth(j, combo) - iso, near)
                for a in range(3):  # to the faces of the box: 1.5 nodes in from the padding's edge
                    for sign, face in ((1, 1.5), (-1, res[a] + 1.5)):
                        if len(F):
                            V, F = _cut(V, F, sign * (V[:, a] - face))
                for i in need:
                    if len(F):
                        d = _at(smooth(i, combo), V) - groups[i]["iso"][0]
                        V, F = _cut(V, F, d if combo[i] else -d)
                whole = _area(V, F)
                for k in younger:
                    if len(F):
                        V, F = _cut(V, F, min(groups[k]["iso"]) - _at(smooth(k, combo), V))
                lost += whole - _area(V, F)
                if not len(F):
                    continue
                used, F = np.unique(F, return_inverse=True)
                F = F.reshape(-1, 3)
                F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
                Vs.append(V[used])
                Fs.append(F + at)
                at += len(used)
            if Vs and (hit[j] or name in also or lost > 0.1):  # a tenth of a cell: more than a top that just touches the younger one
                out[name] = (ext[:, 0] + (np.concatenate(Vs) - 1.5) * cell, np.concatenate(Fs))
    return out, unread


def mesh_grid(extent, resolution, detail):
    """The grid the surfaces are meshed on here: finer than GemPy's voxels (16 a side at detail 4, 32 and 64 above), whatever the block's Resolution: at its
    default of 12 the cells were 85 m and every top stayed a ramp. Fewer cells in height, where the field runs nearly straight; under 32 across, a 1.5 ha
    hole was too few columns to see. -> (cells per axis, their centres to solve at, or None when the block is that fine)."""
    n = [32, 32, 20] if detail <= 4 else [48, 48, 30]
    if all(r >= k for r, k in zip(resolution, n)):
        return [int(r) for r in resolution], None
    e = np.asarray(extent, float).reshape(3, 2)
    x, y, z = np.meshgrid(*[a + (b - a) * (np.arange(k) + 0.5) / k for (a, b), k in zip(e, n)], indexing="ij")
    return n, np.stack([x.ravel(), y.ravel(), z.ravel()], axis=1)


def remesh(outputs, at, groups, relations, extent, resolution, meshes):
    """The surfaces of a solved model that are better meshed here than by GemPy: those a fault offsets (#5528), those with a hole (#5529) and
    those a younger unconformity cuts off (#6108); a top nothing cuts, and every top of a conformable stack (one group), stays GemPy's.
    outputs: the solution's first octree level, one per group; at: where the nodes of mesh_grid lie in its fields; groups: [(is a fault, [names])] in GemPy's
    order. -> ({ name: (vertices, triangles) }, { "split": [names], "filled": [names], "cut": [names], "ramped": [names] }); ramped: offset by a fault, but left as GemPy
    drew it because the fault's step could not be read."""
    res = np.asarray(resolution, int)
    gs = [{"fault": f, "names": names, "field": np.asarray(o.exported_fields.scalar_field, float)[at], "iso": [float(v) for v in np.asarray(o.scalar_field_at_sp)]}
          for (f, names), o in zip(groups, outputs)]
    if any(len(g["names"]) != len(g["iso"]) or len(g["field"]) != int(np.prod(res)) for g in gs):
        raise ValueError("the solution's fields do not match its groups")
    ext = np.asarray(extent, float).reshape(3, 2)
    hit = _steps(gs, [g["field"].reshape(tuple(res)) for g in gs], relations, (ext[:, 1] - ext[:, 0]) / res)[1]
    torn = torn_surfaces(gs, extent, res, meshes, [j for j in hit if hit[j]])
    new, unread = faulted_meshes(gs, relations, extent, res, also=torn)
    moved = {n for j in hit if hit[j] for n in gs[j]["names"]}
    return new, {"split": [n for n in new if n in moved], "filled": [n for n in torn if n in new], "cut": [n for n in new if n not in moved and n not in torn],
                 "ramped": [n for n in unread if n in meshes]}
