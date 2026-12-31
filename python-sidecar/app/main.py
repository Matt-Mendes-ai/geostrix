"""GeoStrix Python sidecar.

Optional local FastAPI server for geoprocessing that's a better fit for Python's scientific stack
than reimplementing in JS — scipy today, GemPy later for implicit lithology modelling (see
TASKS.csv). Spawned and killed automatically by electron/main.js (startPythonSidecar /
stopPythonSidecar) on 127.0.0.1:8765; the renderer talks to it over plain HTTP, not IPC, since it's
just a local network service (see src/lib/desktop.js pythonHealth / pythonInterpolate).

Run standalone for testing (see python-sidecar/README.md):
    uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
"""

from typing import Dict, List, Literal, Optional  # Dict, Optional: TASKS.csv #1054
import base64  # TASKS.csv #325
import hashlib
import hmac
import importlib.metadata
import importlib.util
import math
import os
import re
import threading

import numpy as np
from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse  # TASKS.csv #314 — unhandled-exception handler below
from pydantic import BaseModel, Field

app = FastAPI(title="GeoStrix Python sidecar", version="0.1.0")

# This server only ever binds to 127.0.0.1 (see electron/main.js), so it's unreachable from outside
# this machine regardless of CORS policy — permissive CORS here just lets the Electron renderer
# (origin file:// in a packaged build, http://localhost:5173 in dev) actually read the response.
# Without this, the browser's same-origin policy would block it even though both sides are local.
# TASKS.csv #745 — only the app's own origins (app://geostrix packaged, the vite dev server in development), not "*":
# with "*" any web page in the user's browser could read the token-free /health (installed, busy, library versions).
# The renderer's origin is fixed, so the wildcard bought nothing. Requests from the main process carry no Origin.
_ORIGIN_RE = r"^(app://geostrix|http://(localhost|127\.0\.0\.1):517\d)$"
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=_ORIGIN_RE,
    allow_methods=["*"],
    allow_headers=["*"],
)

# TASKS.csv #321 (security review) — hardening that matters now the sidecar can run jobs that hold
# gigabytes of RAM for minutes. Binding to 127.0.0.1 keeps OTHER machines out, but not other things on
# THIS machine: with permissive CORS, any web page the user has open could POST to 127.0.0.1:8765.
#  * Per-launch token: electron/main.js generates a random secret each launch and passes it here in
#    GEOSTRIX_SIDECAR_TOKEN; the renderer gets it over IPC and sends it as X-GeoStrix-Token. Every request
#    except /health and CORS preflights must carry it. When the variable is unset (a developer running
#    `uvicorn` by hand for the browser-only vite preview) no token is required — same as before.
#  * Host check (TrustedHostMiddleware): defeats DNS-rebinding, where a hostile domain re-points itself at
#    127.0.0.1 to make the browser treat the sidecar as same-origin.
#  * Body-size cap: uvicorn has no request size limit of its own, and pydantic limits only apply after the
#    whole body has been read and parsed.
_TOKEN = os.environ.get("GEOSTRIX_SIDECAR_TOKEN") or None
MAX_BODY_BYTES = 30 * 1024 * 1024
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


# TASKS.csv #594 — _guard is registered AFTER CORSMiddleware, so it runs OUTSIDE it: its early answers never got
# Access-Control-Allow-Origin, and the renderer's cross-origin fetch saw an opaque failure ("engine not reachable")
# instead of the 400 / 413 / 401 message. They carry the header themselves, like the 500 handler below.
def _cors(request):
    """The CORS header for an early or error answer: the caller's origin when it is the app's own (#745), else none."""
    origin = request.headers.get("origin", "")
    return {"Access-Control-Allow-Origin": origin, "Vary": "Origin"} if re.match(_ORIGIN_RE, origin) else {}


@app.middleware("http")
async def _guard(request: Request, call_next):
    if request.method == "OPTIONS":
        return await call_next(request)
    cl = request.headers.get("content-length")
    # TASKS.csv #353 — a non-numeric Content-Length used to raise inside int() (HTTP 500); now a clean 400
    try:
        cl_n = int(cl) if cl is not None else None
    except ValueError:
        return JSONResponse(status_code=400, content={"detail": "Content-Length is not a number."}, headers=_cors(request))
    if request.method in ("POST", "PUT") and (cl_n is None or cl_n > MAX_BODY_BYTES):
        return JSONResponse(status_code=413, content={"detail": f"Request body missing a length or larger than {MAX_BODY_BYTES // (1024 * 1024)} MB."}, headers=_cors(request))
    if _TOKEN and request.url.path != "/health":
        sent = request.headers.get("x-geostrix-token", "")
        if not hmac.compare_digest(sent, _TOKEN):
            return JSONResponse(status_code=401, content={"detail": "Missing or wrong sidecar token."}, headers=_cors(request))
    return await call_next(request)

# TASKS.csv #62 — background gempy warm-up. Root cause of "why is modelling so slow / times out
# the first time": /implicit-model's own `import gempy` (further down this file) used to be the
# FIRST time that module — and everything numba compiles on import for — ever got loaded, which
# means that cost landed entirely on the user's first actual "Run" click, synchronously, inside the
# HTTP request. Numba JIT-compiling gempy's compute kernels on a cold cache can genuinely take past
# a minute; a *warm* numba cache (after the first import this machine has ever done) is much faster,
# but even a warm cache's plain Python import graph is still real work best not paid for on-demand.
# Fix: kick off the import in a background thread as soon as the server starts, in parallel with
# whatever else is happening right after launch (Electron window paint, the user importing CSVs,
# picking structure data, etc. — all of which take at least tens of seconds anyway). Python caches
# modules in sys.modules, so by the time /implicit-model's own `import gempy` runs, it's typically
# an instant no-op. This does NOT eliminate the numba JIT cost on a machine's very first-ever gempy
# run (nothing can — that compilation has to happen sometime), it just moves *where* that cost lands
# for both the first run and every run after it. The 300s client-side timeout (src/lib/desktop.js)
# stays as a safety margin for a still-cold cache or a genuinely large/complex model.
def _warm_up_gempy():
    try:
        import gempy  # noqa: F401
    except ImportError:
        pass  # not installed — /implicit-model will report that clearly when actually called


@app.on_event("startup")
def _on_startup():
    threading.Thread(target=_warm_up_gempy, daemon=True).start()


# TASKS.csv #314 — make an unexpected failure say what it was.
#
# A real user hit "Top of V1 failed: Sidecar returned HTTP 500" with no further information, and there
# was no way to find out more: /implicit-model guards the GemPy SOLVE (returning a readable 400,
# "GemPy could not solve this model: ..."), but everything BEFORE it — building the surface-point and
# orientation tables, the structural elements, the frame — was unguarded, so anything failing there
# escaped as an unhandled exception. FastAPI renders that as a bare 500 whose body carries no `detail`
# field at all, and src/lib/desktop.js then correctly falls back to reporting just the status code.
# Meanwhile electron/main.js spawned the sidecar with stdio "ignore" in packaged builds, so the Python
# traceback was discarded too (also fixed). Net effect: a failure with no message, no log, and no way
# for either the user or whoever is fixing it to learn anything.
#
# Registering a handler for Exception catches whatever the per-endpoint guards miss, ANYWHERE in this
# service, and puts the exception type and message into the `detail` field the renderer already knows
# how to render. Deliberately not a redesign of each endpoint's error handling — the existing
# HTTPExceptions still take their own paths untouched; this is the safety net under them.
#
# Returning internals in an error body is normally something to think twice about; here the service
# binds to 127.0.0.1 only and its sole client is this app's own renderer, so the exception text is
# going straight back to the person who triggered it, which is exactly who needs it.
@app.exception_handler(Exception)
async def _unhandled_exception_handler(request, exc):
    # TASKS.csv #324 follow-up — Starlette runs this catch-all handler in ServerErrorMiddleware, OUTSIDE the
    # CORS middleware, so the 500 went out without Access-Control-Allow-Origin: the renderer's fetch() then
    # failed as a network error and the app said "Python engine isn't reachable" instead of showing this
    # message (reproduced live: an invalid octree setting in /v1/geophys/plan). The header is added here.
    return JSONResponse(
        status_code=500,
        content={"detail": f"Unhandled sidecar error ({type(exc).__name__}): {exc}"},
        headers=_cors(request),
    )


# TASKS.csv #321 — api_version + capabilities so the renderer can tell "sidecar too old for this
# feature" apart from "sidecar not reachable". Checked WITHOUT importing SimPEG (that costs 2.4-6.1 s,
# measured, and is only ever done inside a job's own process — see app/jobs.py).
API_VERSION = 2


def _dist_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None


def _dcip3d_solver():
    from app.geophys.dcip3d import solver_name  # numpy only at import
    return solver_name()


@app.get("/health")
def health(nonce: str | None = None):
    simpeg_v = _dist_version("simpeg")
    # TASKS.csv #353 — identity proof. The app sends a random nonce and checks this HMAC (keyed with the
    # per-launch token it gave THIS process) before it sends the token or any project data: a different
    # program that happens to hold the port cannot produce it, so it never receives either.
    proof = hmac.new(_TOKEN.encode(), nonce.encode(), hashlib.sha256).hexdigest() if (_TOKEN and nonce and len(nonce) <= 128) else None
    # Availability is decided by whether the modules can be FOUND (no import), not by metadata alone — a
    # frozen build without copied metadata once reported SimPEG missing while it ran jobs fine (#321).
    available = bool(importlib.util.find_spec("simpeg") and importlib.util.find_spec("choclo"))
    return {
        "status": "ok", "service": "geostrix-sidecar", "version": "0.1.0", "api_version": API_VERSION,
        **({"proof": proof} if proof else {}),
        "capabilities": {
            "potentialFields": {"available": available,
                                "simpeg": simpeg_v, "discretize": _dist_version("discretize"), "choclo": _dist_version("choclo")},
            # TASKS.csv #322 — 2D DC resistivity / IP (SimPEG static; no choclo needed)
            "dcip2d": {"available": bool(importlib.util.find_spec("simpeg")), "simpeg": simpeg_v},
            # TASKS.csv #643 — 3D DC / IP of several lines (reciprocity + SciPy SuperLU in symmetric mode)
            "dcip3d": {"available": bool(importlib.util.find_spec("simpeg")), "solver": _dcip3d_solver()},
        },
    }


# ---------------------------------------------------------------------------------------------
# TASKS.csv #321 — SimPEG potential-field forward modelling and inversion (jobs run in their own process)
# ---------------------------------------------------------------------------------------------
MAX_STATIONS = 20_000
MAX_TOPO = 60_000
MAX_CONSTRAINTS = 200_000  # TASKS.csv #323 — drillhole log samples


def _finite_rows(rows, width, name, limit):
    if not isinstance(rows, list) or len(rows) > limit:
        raise HTTPException(400, f"{name}: expected a list of at most {limit} rows.")
    for r in rows:
        if not isinstance(r, list) or len(r) != width or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in r):
            raise HTTPException(400, f"{name}: every row must be {width} finite numbers.")


def _validate_potential(req):
    if req.get("method") not in ("mag", "grav"):
        raise HTTPException(400, "method must be 'mag' or 'grav'.")
    if req.get("kind") not in ("forward", "inversion"):
        raise HTTPException(400, "kind must be 'forward' or 'inversion'.")
    _finite_rows(req.get("stations"), 3, "stations", MAX_STATIONS)
    if not req["stations"]:
        raise HTTPException(400, "No stations.")
    if req.get("topo") is not None:
        _finite_rows(req["topo"], 3, "topo", MAX_TOPO)
    m = req.get("mesh") or {}
    try:
        cell, depth = float(m["coreCell"]), float(m["depth"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "mesh.coreCell and mesh.depth are required numbers.")
    if not (1.0 <= cell <= 1000.0) or not (cell <= depth <= 20_000.0):
        raise HTTPException(400, "mesh.coreCell must be 1-1000 m and mesh.depth between the cell size and 20 km.")
    # Refuse an absurd mesh BEFORE it is built: the cell count is known analytically.
    xs = [r[0] for r in req["stations"]]; ys = [r[1] for r in req["stations"]]
    n_core = ((max(xs) - min(xs)) / cell + 5) * ((max(ys) - min(ys)) / cell + 5) * (depth / cell + 5)
    if n_core > 3_000_000:
        raise HTTPException(400, f"That mesh would have ≈ {int(n_core):,} core cells — use a larger core cell.")  # ≈: #4104
    if req["method"] == "mag":
        f = req.get("field") or {}
        for k in ("strength", "inclination", "declination"):
            if not isinstance(f.get(k), (int, float)) or not math.isfinite(f[k]):
                raise HTTPException(400, f"field.{k} is required for magnetics — GeoStrix never assumes the inducing field.")
    if req["kind"] == "inversion":
        obs = req.get("observed")
        if not isinstance(obs, list) or len(obs) != len(req["stations"]) or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in obs):
            raise HTTPException(400, "observed must hold one finite value per station.")
        u = req.get("uncertainty") or {}
        if not isinstance(u.get("floor"), (int, float)) or not (u["floor"] > 0):
            raise HTTPException(400, "uncertainty.floor is required and must be above zero — GeoStrix never assumes it.")
        if not isinstance(req.get("reg"), dict):
            req["reg"] = {}
        req["reg"]["maxIter"] = int(min(40, max(1, int(req["reg"].get("maxIter", 15)))))
        # TASKS.csv #323 — optional drillhole constraints: [x, y, z, value] in project CRS / model units,
        # and the +/- tolerance the model may depart from them (entered by the user, never assumed).
        c = req.get("constraints")
        if c is not None:
            if not isinstance(c, dict):
                raise HTTPException(400, "constraints must be an object.")
            _finite_rows(c.get("points"), 4, "constraints.points", MAX_CONSTRAINTS)
            if not c["points"]:
                raise HTTPException(400, "constraints.points is empty.")
            t = c.get("tolerance")
            if not isinstance(t, (int, float)) or not math.isfinite(t) or t < 0:
                raise HTTPException(400, "constraints.tolerance is required (0 or more, in model units).")
    elif req.get("model") is not None:
        # TASKS.csv #760 — a geology model against the survey: [x, y, z, dx, dy, dz, contrast] per cell
        m = req["model"]
        if not isinstance(m, dict):
            raise HTTPException(400, "model must be an object.")
        _finite_rows(m.get("cells"), 7, "model.cells", MAX_MODEL_CELLS)
        if not m["cells"]:
            raise HTTPException(400, "model.cells is empty: every unit has the background value, so there is nothing to model.")
        if any(r[3] <= 0 or r[4] <= 0 or r[5] <= 0 for r in m["cells"]):
            raise HTTPException(400, "model.cells: cell sizes must be above zero.")
    else:
        plates = req.get("plates") or ([req["plate"]] if req.get("plate") else [])
        if not plates or len(plates) > 40:
            raise HTTPException(400, "A forward model needs 1-40 plates.")
        for pl in plates:
            for k in ("cx", "cy", "cz", "dip", "dipDirection", "strikeLength", "dipExtent", "thickness", "contrast"):
                if not isinstance(pl.get(k), (int, float)) or not math.isfinite(pl[k]):
                    raise HTTPException(400, f"plate.{k} is required.")


MAX_DC_READINGS = 5000
MAX_MODEL_CELLS = 500_000  # TASKS.csv #760 — a 79^3 block; GeoStrix's own models are at most 100^3 below their tops


def _validate_dcip2d(req):
    """TASKS.csv #322 — a 2D DC/IP request: readings [a, b|null, m, n|null] (metres along the line),
    rho (apparent resistivity, ohm.m, > 0), optional chargeability (mV/V), optional topo [[s, z]], mesh
    {cell, depth}, uncertainty {percent, floor} — nothing physical is defaulted here."""
    r = req.get("readings")
    if not isinstance(r, list) or not r or len(r) > MAX_DC_READINGS:
        raise HTTPException(400, f"readings: 1-{MAX_DC_READINGS} rows expected.")
    for row in r:
        if not isinstance(row, list) or len(row) != 4 or not all(v is None or (isinstance(v, (int, float)) and math.isfinite(v)) for v in row) \
                or row[0] is None or row[2] is None:
            raise HTTPException(400, "readings: every row is [a, b, m, n] in metres; only b or n may be empty (a pole).")
    rho = req.get("rho")
    if not isinstance(rho, list) or len(rho) != len(r) or not all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in rho):
        raise HTTPException(400, "rho must hold one positive apparent resistivity (ohm.m) per reading.")
    ch = req.get("chargeability")
    if ch is not None and (not isinstance(ch, list) or len(ch) != len(r) or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in ch)):
        raise HTTPException(400, "chargeability must hold one value (mV/V) per reading, or be left out.")
    c = req.get("chain")  # TASKS.csv #969 — the file's along-ground positions of a slope-chained line
    if c is not None and (not isinstance(c, list) or len(c) != len(r) or not all(isinstance(row, list) and len(row) == 4 and all(v is None or (isinstance(v, (int, float)) and math.isfinite(v)) for v in row) for row in c)):
        raise HTTPException(400, "chain must hold [a, b, m, n] along-line distances per reading, or be left out.")
    if req.get("topo") is not None:
        _finite_rows(req["topo"], 2, "topo", 20000)
    m = req.get("mesh") or {}
    try:
        cell, depth = float(m["cell"]), float(m["depth"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "mesh.cell and mesh.depth are required numbers.")
    if not (0.25 <= cell <= 200) or not (cell <= depth <= 5000):
        raise HTTPException(400, "mesh.cell must be 0.25-200 m and mesh.depth between the cell and 5 km.")
    pos = [v for row in r for v in row if v is not None]
    n_core = ((max(pos) - min(pos)) / cell + 4) * (depth / (cell / 2) + 1)
    if n_core > 200_000:
        raise HTTPException(400, f"That section would have ≈ {int(n_core):,} core cells — use a larger cell.")  # ≈: #4104
    u = req.get("uncertainty") or {}
    if not ((isinstance(u.get("percent"), (int, float)) and u["percent"] > 0) or (isinstance(u.get("floor"), (int, float)) and u["floor"] > 0)):
        raise HTTPException(400, "uncertainty needs a percent or a floor above zero — GeoStrix never assumes it.")
    # TASKS.csv #564 — chargeability uncertainty validated like resistivity's; a 0 mV/V reading needs a floor
    # (a percent of 0 is 0: infinite weight, phi_d inf/NaN)
    if req.get("chargeability") is not None:
        iu = req.get("ipUncertainty") or {}
        pct_ok = isinstance(iu.get("percent"), (int, float)) and iu["percent"] > 0
        floor_ok = isinstance(iu.get("floor"), (int, float)) and iu["floor"] > 0
        if not (pct_ok or floor_ok):
            raise HTTPException(400, "chargeability uncertainty needs a percent or a floor above zero — GeoStrix never assumes it.")
        # TASKS.csv #2704 — ipUse (as dcip3d's, #1967): the readings the IP model uses; the others are resistivity-only (no chargeability)
        u_ip = req.get("ipUse")
        if u_ip is not None and (not isinstance(u_ip, list) or len(u_ip) != len(r) or not all(isinstance(v, bool) for v in u_ip) or not any(u_ip)):
            raise HTTPException(400, "ipUse must hold true / false per reading, with at least one true.")
        used = [c for c, k in zip(req["chargeability"], u_ip or [True] * len(r)) if k]
        if not floor_ok and any((c is None) or (not isinstance(c, (int, float))) or c == 0 for c in used):
            raise HTTPException(400, "some chargeability readings are 0 mV/V: a percent alone gives them no uncertainty — add a floor in mV/V.")
    elif req.get("ipUse") is not None:
        raise HTTPException(400, "ipUse goes with chargeability.")
    # TASKS.csv #683 — optional per-reading floors from the file's own error column (null = none for that reading)
    for key, arr in (("uncertainty.floorPerReadingPercent", u.get("floorPerReadingPercent")),
                     ("ipUncertainty.floorPerReadingMvV", (req.get("ipUncertainty") or {}).get("floorPerReadingMvV"))):
        if arr is None:
            continue
        if not isinstance(arr, list) or len(arr) != len(r) or not all(v is None or (isinstance(v, (int, float)) and math.isfinite(v) and v >= 0) for v in arr):
            raise HTTPException(400, f"{key} must hold one non-negative value (or null) per reading.")
    req["maxIter"] = int(min(40, max(1, int(req.get("maxIter", 20)))))
    if req.get("doi") not in (None, True, False):  # TASKS.csv #772
        raise HTTPException(400, "doi must be true or false.")
    if req.get("geometricFactor") not in (None, "flat", "draped"):  # TASKS.csv #580
        raise HTTPException(400, 'geometricFactor must be "flat" (the data used nominal flat-ground spacings) or "draped".')


MAX_DC3D_READINGS = 20_000


def _validate_dcip3d(req):
    """TASKS.csv #643 — a 3D DC/IP request (see app/geophys/dcip3d.py): readings as 12 world coordinates (B / N null =
    pole), chain as 4 along-line distances, rho > 0, optional chargeability, uncertainties stated, mesh core / depth."""
    r = req.get("readings")
    if not isinstance(r, list) or not r or len(r) > MAX_DC3D_READINGS:
        raise HTTPException(400, f"readings: 1-{MAX_DC3D_READINGS} rows expected.")
    for row in r:
        if not isinstance(row, list) or len(row) != 12 or not all(v is None or (isinstance(v, (int, float)) and math.isfinite(v)) for v in row)                 or any(row[k] is None for k in (0, 1, 2, 6, 7, 8)) or len({row[k] is None for k in (3, 4, 5)}) != 1 or len({row[k] is None for k in (9, 10, 11)}) != 1:
            raise HTTPException(400, "readings: every row is A, B, M, N as x, y, z (12 numbers); only B or N may be empty (a pole).")
    rho = req.get("rho")
    if not isinstance(rho, list) or len(rho) != len(r) or not all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in rho):
        raise HTTPException(400, "rho must hold one positive apparent resistivity (ohm.m) per reading.")
    ch = req.get("chargeability")
    if ch is not None and (not isinstance(ch, list) or len(ch) != len(r) or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in ch)):
        raise HTTPException(400, "chargeability must hold one value (mV/V) per reading, or be left out.")
    c = req.get("chain")
    if c is not None and (not isinstance(c, list) or len(c) != len(r) or not all(isinstance(row, list) and len(row) == 4 for row in c)):
        raise HTTPException(400, "chain must hold [a, b, m, n] along-line distances per reading, or be left out.")
    if req.get("topo") is not None:
        _finite_rows(req["topo"], 3, "topo", MAX_TOPO)
    m = req.get("mesh") or {}
    try:
        core, depth = float(m["core"]), float(m["depth"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "mesh.core and mesh.depth are required numbers.")
    if not (5 <= core <= 500) or not (core <= depth <= 3000):
        raise HTTPException(400, "mesh.core must be 5-500 m and mesh.depth between the core cell and 3 km.")
    s = req.get("spacing")  # TASKS.csv #5411 — optional
    if s is not None and not (isinstance(s, (int, float)) and math.isfinite(s) and s > 0):
        raise HTTPException(400, "spacing must be the electrode spacing in metres, or be left out.")
    u = req.get("uncertainty") or {}
    if not ((isinstance(u.get("percent"), (int, float)) and u["percent"] > 0) or (isinstance(u.get("floor"), (int, float)) and u["floor"] > 0)):
        raise HTTPException(400, "uncertainty needs a percent or a floor above zero — GeoStrix never assumes it.")
    if ch is not None:
        iu = req.get("ipUncertainty") or {}
        if not ((isinstance(iu.get("percent"), (int, float)) and iu["percent"] > 0) or (isinstance(iu.get("floor"), (int, float)) and iu["floor"] > 0)):
            raise HTTPException(400, "chargeability uncertainty needs a percent or a floor above zero — GeoStrix never assumes it.")
    # TASKS.csv #929 — optional per-reading floors, as the 2D request takes them (#683)
    for key, arr in (("uncertainty.floorPerReadingPercent", u.get("floorPerReadingPercent")),
                     ("ipUncertainty.floorPerReadingMvV", (req.get("ipUncertainty") or {}).get("floorPerReadingMvV"))):
        if arr is None:
            continue
        if not isinstance(arr, list) or len(arr) != len(r) or not all(v is None or (isinstance(v, (int, float)) and math.isfinite(v) and v >= 0) for v in arr):
            raise HTTPException(400, f"{key} must hold one non-negative value (or null) per reading.")
    req["maxIter"] = int(min(30, max(1, int(req.get("maxIter", 12)))))
    if req.get("geometricFactor") not in (None, "flat", "draped", "perReading"):
        raise HTTPException(400, 'geometricFactor must be "flat", "draped" or "perReading".')
    # TASKS.csv #1967 — a 3D array file gives each reading's geometric factor (negative for some diamond dipoles; never zero)
    if req.get("geometricFactor") == "perReading":
        g = req.get("geometricFactorPerReading")
        if not isinstance(g, list) or len(g) != len(r) or not all(isinstance(v, (int, float)) and math.isfinite(v) and v != 0 for v in g):
            raise HTTPException(400, "geometricFactorPerReading must hold one non-zero geometric factor per reading.")
    u_ip = req.get("ipUse")
    if u_ip is not None and (not isinstance(u_ip, list) or len(u_ip) != len(r) or not all(isinstance(v, bool) for v in u_ip) or not any(u_ip)):
        raise HTTPException(400, "ipUse must hold true / false per reading, with at least one true.")
    start = req.get("ipStart")  # TASKS.csv #6113 — optional, mV/V: where the chargeability starts in place of the readings' median
    if start is not None and (isinstance(start, bool) or not isinstance(start, (int, float)) or not 0 < start <= 1000):
        raise HTTPException(400, "ipStart must be above 0 and at most 1000 mV/V.")
    t = req.get("lineTest")  # TASKS.csv #6112 — optional: each line's chargeability left out in turn (dcip3d.py line_test)
    if t is not None:
        on, hide = (t.get("lineOf"), t.get("hide")) if isinstance(t, dict) else (None, None)
        whole = lambda v: isinstance(v, list) and all(isinstance(k, int) and not isinstance(k, bool) for k in v)
        if ch is None or not whole(on) or len(on) != len(r) or not whole(hide) or not hide or len(hide) > len(set(on)) or not isinstance(t.get("cut", 0), (int, float)):
            raise HTTPException(400, "lineTest needs a chargeability, one line number per reading (lineOf) and the lines to hide.")
        used = [k for i, k in enumerate(on) if u_ip is None or u_ip[i]]
        if any(set(used) <= {k} or k not in set(used) for k in hide):
            raise HTTPException(400, "lineTest: a hidden line needs chargeability readings, on it and on another line.")


# TASKS.csv #1985 — Euler deconvolution of a grid / equivalent-source gridding of a point survey (Harmonica, app/geophys/pfields.py)
PFIELDS_MAX_GRID = 4_000_000
PFIELDS_MAX_POINTS = 500_000


def _validate_pfields(req):
    op = req.get("op")
    if op == "euler":
        try:
            nx, ny, dx, dy = int(req["nx"]), int(req["ny"]), float(req["dx"]), float(req["dy"])
            win = float(req["window"])
            float(req["x0"]); float(req["yTop"])
        except (KeyError, TypeError, ValueError):
            raise HTTPException(422, "Euler needs nx, ny, dx, dy, x0, yTop, values and window.")
        if not (2 <= nx and 2 <= ny and nx * ny <= PFIELDS_MAX_GRID and dx > 0 and dy > 0):
            raise HTTPException(400, f"The grid must be 2 x 2 to {PFIELDS_MAX_GRID:,} nodes with positive cells.")
        if not (win >= 3 * max(dx, dy) and win <= 0.5 * max(nx * dx, ny * dy)):
            raise HTTPException(400, "The window must be at least 3 cells and at most half the grid wide.")
        if float(req.get("structural_index", 1)) not in (0.0, 0.5, 1.0, 2.0, 3.0):
            raise HTTPException(400, "The structural index must be 0, 0.5, 1, 2 or 3.")
        if not isinstance(req.get("values"), str):
            raise HTTPException(422, "values must be base64 float32.")
        return
    if op == "eqs":
        try:
            n = len(req["x"])
            # TASKS.csv #4107 — "draped" (the readings' own surface, the default since #2839, pfields.py) was refused here: the
            # default Grid with equivalent sources answered "Equivalent sources need x, y, z, value, cell, elevation and region."
            cell = float(req["cell"])
            if req.get("elevation") != "draped":
                float(req["elevation"])
            w, e, s, nn = (float(v) for v in req["region"])
        except (KeyError, TypeError, ValueError):
            raise HTTPException(422, "Equivalent sources need x, y, z, value, cell, elevation and region.")
        if not (10 <= n <= PFIELDS_MAX_POINTS) or any(len(req[k]) != n for k in ("y", "z", "value")):
            raise HTTPException(400, f"Between 10 and {PFIELDS_MAX_POINTS:,} readings, with x, y, z and value of the same length.")
        if not (cell > 0 and e > w and nn > s and ((e - w) / cell + 1) * ((nn - s) / cell + 1) <= PFIELDS_MAX_GRID):
            raise HTTPException(400, f"The output grid must have positive cells and at most {PFIELDS_MAX_GRID:,} nodes.")
        return
    if op == "gravred":  # TASKS.csv #1985
        try:
            n = len(req["g"])
            if any(len(req[k]) != n for k in ("lon", "lat", "height")):
                raise ValueError
            dens = float(req.get("density", 2670))
        except (KeyError, TypeError, ValueError):
            raise HTTPException(422, "Gravity reductions need lon, lat, height and g of the same length.")
        if not (1 <= n <= PFIELDS_MAX_POINTS) or not (1000 <= dens <= 4000):
            raise HTTPException(400, f"1 to {PFIELDS_MAX_POINTS:,} stations, and a density of 1,000-4,000 kg/m3.")
        if req.get("input", "observed") not in ("observed", "freeair") or req.get("correction", "none") not in ("none", "plate", "topo"):
            raise HTTPException(400, "input must be 'observed' or 'freeair'; correction 'none', 'plate' or 'topo'.")
        if req.get("correction") == "topo":
            t = req.get("terrain") or {}
            try:
                if int(t["nx"]) * int(t["ny"]) > PFIELDS_MAX_GRID or len(req["easting"]) != n or len(req["northing"]) != n:
                    raise ValueError
            except (KeyError, TypeError, ValueError):
                raise HTTPException(422, "A topographic correction needs the terrain grid and each station's easting and northing.")
        return
    if op == "spline":  # TASKS.csv #1985
        try:
            n = len(req["x"])
            if len(req["y"]) != n or len(req["value"]) != n:
                raise ValueError
            nx, ny, cell = int(req["nx"]), int(req["ny"]), float(req["cell"])
            float(req["x0"]); float(req["yTop"])
        except (KeyError, TypeError, ValueError):
            raise HTTPException(422, "A spline needs x, y, value and the grid (nx, ny, cell, x0, yTop).")
        if not (10 <= n <= PFIELDS_MAX_POINTS) or cell <= 0 or nx * ny > 1_000_000:
            raise HTTPException(400, f"Between 10 and {PFIELDS_MAX_POINTS:,} readings, a positive cell and at most 1,000,000 nodes.")
        return
    raise HTTPException(400, "op must be 'euler', 'eqs', 'gravred' or 'spline'.")


# TASKS.csv #1986 — 1D inversion of loop-loop FDEM soundings (DUALEM, GEM-2, EM31 / EM34; app/geophys/em1d.py)
EM1D_MAX_SOUNDINGS = 200_000


def _validate_em1d(req):
    coils = req.get("coils")
    if not isinstance(coils, list) or not (1 <= len(coils) <= 20):
        raise HTTPException(422, "coils must list 1 to 20 coil pairs.")
    try:
        for c in coils:
            if c.get("geom") not in ("HCP", "VCP", "PRP") or not (0 < float(c["sep"]) <= 100) or not (10 <= float(c["freq"]) <= 1e6):
                raise ValueError
        h = float(req["height"])
    except (KeyError, TypeError, ValueError, AttributeError):
        raise HTTPException(422, "Each coil needs geom (HCP, VCP or PRP), sep (0-100 m) and freq (10 Hz-1 MHz); the request a height.")
    if not (0 <= h <= 100):
        raise HTTPException(400, "The sensor height must be 0-100 m.")
    kind = req.get("kind")
    if kind not in ("eca", "ppm"):
        raise HTTPException(400, "kind must be 'eca' or 'ppm'.")
    data = req.get("data")
    width = len(coils) if kind == "eca" else 2 * len(coils)
    if not isinstance(data, list) or not (1 <= len(data) <= EM1D_MAX_SOUNDINGS):
        raise HTTPException(400, f"Between 1 and {EM1D_MAX_SOUNDINGS:,} soundings.")
    if any(not isinstance(r, list) or len(r) != width or any(v is not None and not isinstance(v, (int, float)) for v in r) for r in data):
        raise HTTPException(422, f"Each sounding must hold {width} numbers (null = missing).")
    n = len(data)
    for k in ("line", "x", "y"):
        if req.get(k) is not None and (not isinstance(req[k], list) or len(req[k]) != n):
            raise HTTPException(422, f"{k} must have one value per sounding.")
    lay = req.get("layers") or {}
    try:
        nl, first, bottom = int(lay.get("n", 20)), float(lay.get("first", 0.2)), float(lay.get("bottom", 15.0))
        rel, ab, lat = float(req.get("errRel", 0.1)), float(req.get("errAbs", 0.5)), float(req.get("lateral", 0.0))
    except (TypeError, ValueError):
        raise HTTPException(422, "layers, errRel, errAbs and lateral must be numbers.")
    if not (2 <= nl <= 40 and 0 < first < bottom <= 500):
        raise HTTPException(400, "2 to 40 layers, the first thinner than the bottom depth (at most 500 m).")
    if not (0 <= rel <= 1 and ab >= 0 and (rel > 0 or ab > 0) and 0 <= lat <= 100):
        raise HTTPException(400, "The relative error must be 0-1 and the absolute error >= 0 (not both 0); lateral 0-100.")


# TASKS.csv #3440 — 1D inversion of TEM decays (app/geophys/tem1d.py): an airborne system (a dipole at height h, the receiver at offset r)
# or a ground central loop (radius a), its gates (s after the turn-off), an optional current waveform, the decays in pV / (A m^4)
TEM1D_MAX_STATIONS = 50_000


def _validate_structfit(req):
    """TASKS.csv #2640 Stage 1 — the structure-fit sensitivity request: the model (an /implicit-model request), the survey, the unit
    properties, and the movable points: interpreted points only (a drillhole contact, sent with its hole_id, is an observation and never
    moves), each with the distance the user allows it (never assumed)"""
    from app.geophys.structfit import MAX_POINTS
    m = req.get("model")
    try:
        parsed = ImplicitModelRequest(**(m or {}))
    except Exception as exc:
        raise HTTPException(422, getattr(exc, "errors", lambda: str(exc))())
    if req.get("method") not in ("grav", "mag"):
        raise HTTPException(422, "method must be 'grav' or 'mag'.")
    st = req.get("stations")
    if not isinstance(st, list) or not (1 <= len(st) <= 20000) or any(not isinstance(p, list) or len(p) != 3 or any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in p) for p in st):
        raise HTTPException(422, "stations must list 1 to 20,000 [x, y, z] points.")
    obs = req.get("observed")
    if obs is not None and (not isinstance(obs, list) or len(obs) != len(st) or any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in obs)):
        raise HTTPException(422, "observed must give one finite reading per station.")
    u = req.get("uncertainty") or {}
    if not isinstance(u.get("floor"), (int, float)) or not (u["floor"] > 0) or not (0 <= float(u.get("percent", 0) or 0) <= 100):
        raise HTTPException(400, "uncertainty.floor is required and must be above zero — GeoStrix never assumes it.")
    if req["method"] == "mag":
        f = req.get("field") or {}
        if any(not isinstance(f.get(k), (int, float)) for k in ("strength", "inclination", "declination")):
            raise HTTPException(422, "field needs strength, inclination and declination for a magnetic survey.")
    props = req.get("properties")
    if not isinstance(props, dict) or not props or any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in props.values()):
        raise HTTPException(422, "properties must give each unit's density or susceptibility contrast.")
    mv = req.get("movable")
    if not isinstance(mv, list) or not (1 <= len(mv) <= MAX_POINTS):
        raise HTTPException(422, f"movable must list 1 to {MAX_POINTS} points.")
    raw = {s.get("name"): s for s in (m.get("surfaces") or []) if isinstance(s, dict)}
    for p in mv:
        s = raw.get(p.get("surface")) if isinstance(p, dict) else None
        k = p.get("index") if isinstance(p, dict) else None
        if s is None or not isinstance(k, int) or not (0 <= k < len(s.get("points") or [])):
            raise HTTPException(422, "Each movable point must name a surface of the model and one of its points.")
        if s["points"][k].get("hole_id") is not None:
            raise HTTPException(400, f"Point {k} of {p['surface']} is a drillhole contact ({s['points'][k]['hole_id']}): an observation, so it never moves.")
        if not isinstance(p.get("maxM"), (int, float)) or not (0 < p["maxM"] <= 5000):
            raise HTTPException(422, "Each movable point needs the distance it may move (above 0, at most 5,000 m): GeoStrix never assumes it.")
    rs = req.get("resolve")
    if rs is not None and (not isinstance(rs, dict) or any(not isinstance(v, list) or len(v) != 2 or not (v[0] < v[1]) for v in rs.values())):
        raise HTTPException(422, "resolve must give each unit's [lowest, highest] property.")
    if rs is not None and obs is None:
        raise HTTPException(422, "Re-solving the unit properties needs the observed readings.")
    # TASKS.csv #2640 Stage 2 — the fit: the readings are what it fits, so they are required; a smaller cap on the points (each round costs a solve a point)
    if req.get("mode") is not None and req.get("mode") not in ("sensitivity", "fit"):
        raise HTTPException(422, "mode must be 'sensitivity' or 'fit'.")
    if req.get("mode") == "fit":
        from app.geophys.structfit import MAX_FIT_POINTS, MAX_FIT_ITER
        if obs is None:
            raise HTTPException(422, "The fit needs the observed readings.")
        if len(mv) > MAX_FIT_POINTS:
            raise HTTPException(422, f"The fit moves at most {MAX_FIT_POINTS} points: mark the ones the sensitivity pass says the survey sees.")
        mi = req.get("maxIter")
        if mi is not None and (not isinstance(mi, int) or not (1 <= mi <= MAX_FIT_ITER)):
            raise HTTPException(422, f"maxIter must be 1 to {MAX_FIT_ITER}.")
    del parsed


def _validate_tem1d(req):
    sysm = req.get("system")
    try:
        g = sysm.get("geom")
        h = float(sysm.get("h", 0.0))
        if g == "vmd":
            ok = 0 < float(sysm["r"]) <= 200
        elif g == "loop":
            ok = 0 < float(sysm["a"]) <= 500
        elif g == "cloop":  # TASKS.csv #3485: a loop of the frame's area with the receiver at an offset
            ok = 0 < float(sysm["a"]) <= 100 and 0 < float(sysm["r"]) <= 200
        else:
            ok = False
        if not ok or not (0 <= h <= 200):
            raise ValueError
    except (KeyError, TypeError, ValueError, AttributeError):
        raise HTTPException(422, "system needs geom 'vmd' with an offset r (0-200 m), 'cloop' with a radius a (0-100 m) and an offset r, or 'loop' with a radius a (0-500 m), and a height h (0-200 m).")
    # TASKS.csv #4132 — what the receiver reads: dB/dt (a coil) or B (a fluxgate / SQUID, read after the turn-off only)
    if sysm.get("quantity", "dBdt") not in ("dBdt", "B"):
        raise HTTPException(422, "system quantity must be 'dBdt' or 'B'.")
    # TASKS.csv #4140 — a fixed loop's receivers each at their own distance from its centre (m), one a station
    rxo = req.get("rxOffset")
    if rxo is not None and (sysm.get("geom") != "loop" or not isinstance(rxo, list) or len(rxo) != len(req.get("data") or [])
                            or any(v is not None and (not isinstance(v, (int, float)) or not (0 <= v <= 5000)) for v in rxo)):
        raise HTTPException(422, "rxOffset needs geom 'loop' and one distance (0-5,000 m, or null) a station.")
    # TASKS.csv #3485 — the receiver above the transmitter (m), and the receiver's low-pass filters (cut-offs, Hz)
    try:
        rz = float(sysm.get("rz", 0.0))
        filters = sysm.get("filters") or []
        # a cut-off (first order) or [cut-off, order 1 or 2] (TASKS.csv #3501: a receiver coil, second order)
        def _ok(f):
            if isinstance(f, (list, tuple)):
                return len(f) == 2 and 1e3 <= float(f[0]) <= 1e8 and f[1] in (1, 2)
            return 1e3 <= float(f) <= 1e8
        if not (-20 <= rz <= 20) or not isinstance(filters, list) or len(filters) > 3 or not all(_ok(f) for f in filters):
            raise ValueError
    except (TypeError, ValueError):
        raise HTTPException(422, "rz must be -20 to 20 m and filters list at most 3 cut-offs of 1 kHz to 100 MHz (or [cut-off, order 1 or 2]).")
    # TASKS.csv #3440 step 3 — one moment (gates, widths, waveform) or several (moments: SkyTEM's low and high moment, each its own)
    moments = req.get("moments")
    if moments is None:
        moments = [{"gates": req.get("gates"), "widths": req.get("widths"), "waveform": req.get("waveform")}]
    if not isinstance(moments, list) or not (1 <= len(moments) <= 3):
        raise HTTPException(422, "moments must list 1 to 3 moments, each with its gates.")
    total = 0
    for mo in moments:
        gates = mo.get("gates") if isinstance(mo, dict) else None
        wf = mo.get("waveform") if isinstance(mo, dict) else None
        # TASKS.csv #3485 — with a waveform a gate may sit inside the turn-off (a negative time, after the waveform's start)
        lo = 1e-7 if not wf else (float(wf[0][0]) if isinstance(wf, list) and wf and isinstance(wf[0], list) and wf[0] else 1e-7)
        if not isinstance(gates, list) or not (3 <= len(gates) <= 80) or any(not isinstance(t, (int, float)) or not (lo < t <= 1.0) for t in gates) \
                or any(b <= a for a, b in zip(gates, gates[1:])):
            raise HTTPException(422, "gates must list 3 to 80 increasing times up to 1 s, after the turn-off (or after the waveform's start).")
        bf = mo.get("baseFreq")
        if bf is not None and (not isinstance(bf, (int, float)) or not (1 <= bf <= 10000) or (wf and 0.5 / bf <= -float(wf[0][0]))):
            raise HTTPException(422, "baseFreq must be 1-10,000 Hz, its half-period longer than the waveform.")
        total += len(gates)
        w = mo.get("widths")
        if w is not None and (not isinstance(w, list) or len(w) != len(gates) or any(not isinstance(v, (int, float)) or v < 0 for v in w)):
            raise HTTPException(422, "widths must give one non-negative width (s) per gate.")
        wf = mo.get("waveform")
        if wf is not None:
            if not isinstance(wf, list) or not (2 <= len(wf) <= 50) or any(not isinstance(p, list) or len(p) != 2 for p in wf):
                raise HTTPException(422, "waveform must list 2 to 50 [time (s), current 0-1] points.")
            ts = [float(p[0]) for p in wf]
            if any(b <= a for a, b in zip(ts, ts[1:])) or abs(ts[-1]) > 1e-12 or abs(float(wf[-1][1])) > 1e-12 or ts[0] < -1.0:
                raise HTTPException(422, "The waveform's times must increase and end at t = 0 with the current off (I = 0).")
    gates = [0] * total  # the row width below: every moment's gates, one after the other
    data = req.get("data")
    if not isinstance(data, list) or not (1 <= len(data) <= TEM1D_MAX_STATIONS):
        raise HTTPException(400, f"Between 1 and {TEM1D_MAX_STATIONS:,} stations.")
    if any(not isinstance(r, list) or len(r) != len(gates) or any(v is not None and not isinstance(v, (int, float)) for v in r) for r in data):
        raise HTTPException(422, f"Each station must hold {len(gates)} numbers (null = missing), one per gate.")
    std = req.get("std")
    if std is not None and (not isinstance(std, list) or len(std) != len(data) or any(not isinstance(r, list) or len(r) != len(gates) for r in std)):
        raise HTTPException(422, "std must give one row of relative uncertainties per station, one per gate.")
    n = len(data)
    for k in ("line", "x", "y", "heights", "rz", "tilt"):
        if req.get(k) is not None and (not isinstance(req[k], list) or len(req[k]) != n):
            raise HTTPException(422, f"{k} must have one value per station.")
    if req.get("heights") is not None and any(v is not None and (not isinstance(v, (int, float)) or not (0 <= v <= 300)) for v in req["heights"]):
        raise HTTPException(422, "heights must be 0-300 m (null: the system's height).")
    if req.get("rz") is not None and any(v is not None and (not isinstance(v, (int, float)) or not (-20 <= v <= 20)) for v in req["rz"]):
        raise HTTPException(422, "rz must be -20 to 20 m per station (null: the system's rz).")
    # TASKS.csv #3502 — the frame's tilt factor per station, cos(pitch) cos(roll): 0.5 is a 60 degree tilt, past any survey's
    if req.get("tilt") is not None and any(v is not None and (not isinstance(v, (int, float)) or not (0.5 <= v <= 1.0)) for v in req["tilt"]):
        raise HTTPException(422, "tilt must be cos(pitch) cos(roll) per station, 0.5-1 (null: level).")
    # TASKS.csv #3486 — the neighbour tie's largest gap along a line (m): the app sends 3 x the stations' spacing
    g = req.get("gapM")
    if g is not None and (not isinstance(g, (int, float)) or not (1 <= g <= 100000)):
        raise HTTPException(422, "gapM must be 1-100,000 m.")
    lay = req.get("layers") or {}
    try:
        nl, first, bottom = int(lay.get("n", 20)), float(lay.get("first", 3.0)), float(lay.get("bottom", 300.0))
        rel, ab, lat = float(req.get("errRel", 0.05)), float(req.get("errAbs", 0.0)), float(req.get("lateral", 0.0))
    except (TypeError, ValueError):
        raise HTTPException(422, "layers, errRel, errAbs and lateral must be numbers.")
    if not (2 <= nl <= 40 and 0 < first < bottom <= 2000):
        raise HTTPException(400, "2 to 40 layers, the first thinner than the bottom depth (at most 2,000 m).")
    if not (0 <= rel <= 1 and ab >= 0 and (rel > 0 or ab > 0 or std is not None) and 0 <= lat <= 100):
        raise HTTPException(400, "The relative error must be 0-1 and the absolute error >= 0 (not both 0 without std); lateral 0-100.")
    # TASKS.csv #1987 — a reference model per layer with its uncertainty (decades), and the height / rz solved for with a typed sd
    pr = req.get("prior")
    if pr is not None:
        def _row(r, ok):
            return isinstance(r, list) and len(r) == nl and all(v is None or (isinstance(v, (int, float)) and ok(v)) for v in r)
        cond_ok = lambda v: 0.01 <= v <= 10000  # mS/m: the engine's bounds
        sd_ok = lambda v: 0 < v <= 10
        c = pr.get("condMs") if isinstance(pr, dict) else None
        sdl = pr.get("sdLog") if isinstance(pr, dict) else None
        c_ok = _row(c, cond_ok) or (isinstance(c, list) and len(c) == n and all(_row(r, cond_ok) for r in c))
        s_ok = (isinstance(sdl, (int, float)) and sd_ok(sdl)) or _row(sdl, sd_ok) or (isinstance(sdl, list) and len(sdl) == n and all(_row(r, sd_ok) for r in sdl))
        if not (c_ok and s_ok):
            raise HTTPException(422, f"prior needs condMs (0.01-10,000 mS/m, null = none) and sdLog (decades, above 0 and at most 10): one value, {nl} (one a layer, the half-space last) or one such row per station.")
    fr = req.get("free")
    if fr is not None:
        if not isinstance(fr, dict) or not set(fr) <= {"height", "rz"} or any(
                not isinstance(v, dict) or not isinstance(v.get("sd"), (int, float)) or not (0.01 <= v["sd"] <= 50) for v in fr.values()):
            raise HTTPException(422, "free may hold height and rz, each with its prior uncertainty sd of 0.01-50 m.")


@app.post("/v1/geophys/dcip3d/plan")
def dcip3d_plan(req: dict = Body(...)):
    """TASKS.csv #643 — the mesh, matrix size, peak memory and a time estimate, before anything is started."""
    _validate_dcip3d(req)
    from app.geophys.dcip3d import plan  # numpy + discretize only: no SimPEG import in this process
    from app.jobs import memory_limits
    lim = memory_limits()  # #5862 — the one rule, start_job's too
    return plan(req, lim["matrix"], lim["run"], lim)


@app.post("/v1/geophys/plan")
def geophys_plan(req: dict = Body(...)):
    _validate_potential(req)
    from app.geophys.potential import plan  # numpy/scipy only — no SimPEG import in the parent
    from app.jobs import memory_limits
    try:
        lim = memory_limits()
        return plan(req, lim["matrix"], lim)
    except ValueError as exc:  # #324 follow-up — a request the plan can't use (e.g. octree settings) is the caller's to fix
        raise HTTPException(400, str(exc))


@app.post("/v1/jobs")
def start_job(req: dict = Body(...)):
    # TASKS.csv #355 — GemPy implicit models run as jobs too, in their own process: /implicit-model is a
    # synchronous handler, so "Cancel" in the app only abandoned the HTTP request while the 80-120 s solve
    # kept running (and a re-run after cancelling meant two solves competing for RAM on an 8 GB laptop).
    # A job is terminated on cancel, and the one-job-at-a-time rule also stops GemPy running beside a
    # SimPEG inversion.
    if req.get("jobKind") == "implicit":
        payload = req.get("request") or {}
        try:
            parsed = ImplicitModelRequest(**payload)
        except Exception as exc:  # pydantic ValidationError -> the same 422 shape /implicit-model gives
            raise HTTPException(422, getattr(exc, "errors", lambda: str(exc))())
        res = [max(4, min(96, r)) for r in parsed.resolution]
        if res[0] * res[1] * res[2] > MAX_RESOLUTION_CELLS:
            raise HTTPException(400, f"Resolution {res} exceeds the sidecar's cap ({MAX_RESOLUTION_CELLS} cells) — use a coarser grid.")
        from app.jobs import manager
        job_id = manager.start("implicit", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") == "dcip2d":  # TASKS.csv #322
        payload = req.get("request") or {}
        _validate_dcip2d(payload)
        from app.jobs import manager
        job_id = manager.start("dcip2d", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") == "dcip3d":  # TASKS.csv #643
        payload = req.get("request") or {}
        _validate_dcip3d(payload)
        from app.geophys.dcip3d import plan
        from app.jobs import manager, memory_limits
        lim = memory_limits()  # #5862 — as dcip3d_plan: this had 2.3 GB on every computer where the estimate had 60 % of the free memory
        p = plan(payload, lim["matrix"], lim["run"], lim)
        if not p["ok"]:
            return JSONResponse(status_code=400, content={"detail": " ".join(p["reasons"]), "limit": p["limit"]})
        job_id = manager.start("dcip3d", payload, lim["matrix"])
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id, "plan": p}
    if req.get("jobKind") == "pfields":  # TASKS.csv #1985
        payload = req.get("request") or {}
        _validate_pfields(payload)
        from app.jobs import manager
        job_id = manager.start("pfields", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") == "em1d":  # TASKS.csv #1986
        payload = req.get("request") or {}
        _validate_em1d(payload)
        from app.jobs import manager
        job_id = manager.start("em1d", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") == "structfit":  # TASKS.csv #2640 Stage 1 — which contacts a gravity / magnetic survey can see
        payload = req.get("request") or {}
        _validate_structfit(payload)
        from app.jobs import manager
        job_id = manager.start("structfit", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") == "tem1d":  # TASKS.csv #3440
        payload = req.get("request") or {}
        _validate_tem1d(payload)
        from app.jobs import manager
        job_id = manager.start("tem1d", payload)
        if job_id is None:
            return _job_slot_busy(manager)
        return {"id": job_id}
    if req.get("jobKind") != "potential":
        raise HTTPException(400, "jobKind must be 'potential', 'implicit', 'dcip2d', 'dcip3d', 'pfields', 'em1d' or 'tem1d'.")
    payload = req.get("request") or {}
    _validate_potential(payload)
    from app.geophys.potential import plan
    from app.jobs import manager, memory_limits
    lim = memory_limits()
    p = plan(payload, lim["matrix"], lim)
    if not p["ok"]:
        return JSONResponse(status_code=400, content={"detail": " ".join(p["reasons"]), "limit": p["limit"], "reasons": p["reasons"]})  # reasons: #5910, the memory one last
    job_id = manager.start("potential", payload, lim["matrix"])
    if job_id is None:
        return _job_slot_busy(manager)
    return {"id": job_id, "plan": p}


@app.get("/v1/jobs/{job_id}")
def job_status(job_id: str):
    from app.jobs import manager
    st = manager.status(job_id)
    if st is None:
        raise HTTPException(404, "No such job.")
    return st


# TASKS.csv #325 — an inversion result's per-cell columns (up to ~10^5-10^6 numbers each) as base64 binary
# instead of JSON number lists: FastAPI's JSON encoding of those lists and the app's JSON.parse were most
# of the transfer cost. Each column is float32 OFFSETS from its first value, plus the number of decimals it
# was rounded to (coordinates to the cm / mm, support to 4 places...), so the app rounds back to exactly the
# numbers the plain JSON carried. That is checked here, column by column: a column that would not come back
# identical (a raw float64, or an extent beyond float32's reach at that rounding) goes as exact float64
# instead. 3D cell centres are WORLD coordinates (~6e6 m northings), hence the offsets. Only when the app
# asks (?binary=1), so the plain-JSON result the test scripts read is unchanged; the app decodes on receipt
# (desktop.js decodeBinaryCells) and nothing past that point sees a difference.
def _encode_column(v):
    a = np.asarray(v, dtype=float)
    finite = a[np.isfinite(a)]
    base = float(finite[0]) if finite.size else 0.0
    for d in range(0, 7):  # the fewest decimals that reproduce every value
        if np.all(np.abs(finite * 10 ** d - np.round(finite * 10 ** d)) < 1e-9 * np.maximum(1, np.abs(finite * 10 ** d))):
            break
    else:
        d = None
    # base 0 first: a column that is already float32 (model values) goes as-is; then offsets from the first value
    for b in (0.0, base):
        off = (a - b).astype("<f4")
        back = off.astype(float) + b
        if d is not None:
            back = np.floor(back * 10 ** d + 0.5) / 10 ** d  # exactly what the app does (Math.round(x * p) / p)
        if np.array_equal(back, a, equal_nan=True):
            return {"dtype": "f4", "n": int(a.size), "base": b, "decimals": d, "b64": base64.b64encode(off.tobytes()).decode("ascii")}
    return {"dtype": "f8", "n": int(a.size), "b64": base64.b64encode(a.astype("<f8").tobytes()).decode("ascii")}


def binary_cells(r):
    cells = r.get("cells") if isinstance(r, dict) else None
    if not isinstance(cells, dict):
        return r
    out = {}
    for k, v in cells.items():
        if isinstance(v, list) and v and all(x is None or isinstance(x, (int, float)) for x in v[:64]):
            out[k] = _encode_column(v)
        else:
            out[k] = v
    return {**r, "cells": out}


@app.get("/v1/jobs/{job_id}/result")
def job_result(job_id: str, binary: int = 0):
    from app.jobs import manager
    r = manager.result(job_id)
    if r is None:
        raise HTTPException(404, "No finished result for that job.")
    return binary_cells(r) if binary else r


@app.post("/v1/jobs/{job_id}/cancel")
def job_cancel(job_id: str):
    from app.jobs import manager
    state = manager.cancel(job_id)
    if state is None:
        raise HTTPException(404, "No such job.")
    return {"cancelled": state == "cancelled", "state": state}  # #4652 — a job that finished first says so


# TASKS.csv #406 — the general /interpolate endpoint (full RBF, up to 50,000 points with no neighbour
# limit: a ~20 GB dense matrix, and an unclamped thin-plate spline could return negative grades) had no
# caller in the app and was removed, together with pythonInterpolate in src/lib/desktop.js.


# TASKS.csv #29 — implicit surface generation via GemPy (gempy.org). First pass: a single
# structural group (one erosion/onlap stack, no faults yet) of named surfaces, each built from
# interface points (e.g. lithology contact picks along drillholes) and orientation data (e.g. the
# structure layer's dip/azimuth), returned as a triangle mesh per surface ready for a three.js
# BufferGeometry on the client. Verified end-to-end against a synthetic 2-surface model before
# wiring this endpoint (see python-sidecar/README.md).
# ---------------------------------------------------------------------------------------------


class SurfacePoint(BaseModel):
    x: float
    y: float
    z: float
    # TASKS.csv #88 — geological architecture layer 7, "soft" constraint type. GemPy's own
    # SurfacePointsTable already supports a per-point `nugget` (verified directly against the installed
    # gempy>=2026.0.3 package: its own default is ~2e-5, i.e. "pass through almost exactly" — a higher
    # value genuinely loosens how tightly the fitted surface is pulled toward this one point). None here
    # means "use GemPy's own default", so a request from an older client that never sends this field
    # behaves identically to before #88.
    nugget: float | None = None


class Orientation(BaseModel):
    x: float
    y: float
    z: float
    dip: float  # degrees, 0 = horizontal, 90 = vertical
    azimuth: float  # degrees, dip-direction azimuth (0 = north, clockwise)
    polarity: int = 1  # 1 or -1 — flips which side of the surface is "younger"; rarely needed


class SurfaceInput(BaseModel):
    name: str
    points: List[SurfacePoint] = Field(..., min_length=1)
    orientations: List[Orientation] = Field(
        ..., min_length=1,
        description="GemPy needs at least one orientation to constrain each surface's dip — "
                    "without it the interpolator has no way to know which way the surface tilts.",
    )
    # TASKS.csv #1054 — on a FAULT only: the names of the surfaces (stack units, and faults listed after this one) it
    # offsets. None = GemPy's default OFFSET_FORMATIONS (every unit, no fault). Sent to GemPy as its list form of
    # fault_relations, so a cover laid down after the fault is left whole and one fault can displace another.
    offsets: Optional[List[str]] = None
    # TASKS.csv #1309 — conformable packages: surfaces with one number share a field, and each package truncates the ones after it.
    # None on every surface: the whole stack follows `relation`, as it always has.
    package: Optional[int] = None


class ImplicitModelRequest(BaseModel):
    extent: List[float] = Field(..., min_length=6, max_length=6, description="[xmin,xmax,ymin,ymax,zmin,zmax]")
    # TASKS.csv #3162 — 16 units (was 12; Mount Raymond's map has 13 in order). An erosional stack is one solve per unit, so its time grows
    # with the count (12 units, 1,426 points: 967 s onlap, 1,981 s erode on a busy CPU). Keep equal to src/lib/gempyLimits.js.
    surfaces: List[SurfaceInput] = Field(..., min_length=1, max_length=16)
    resolution: List[int] = Field(default=[40, 40, 40], min_length=3, max_length=3)
    relation: Literal["erode", "onlap"] = "erode"
    # TASKS.csv #360 — fault surfaces that OFFSET the stack, solved in the same model: each is its own GemPy
    # group with StackRelationType.FAULT placed ahead of the stratigraphy (gp.set_is_fault, OFFSET_FORMATIONS),
    # so contacts either side are fitted as offset blocks instead of one surface ramped across the fault.
    faults: List[SurfaceInput] = Field(default_factory=list, max_length=6)
    # TASKS.csv #356 — also return the lithology block (unit id per regular-grid cell) for model-vs-log
    # checks and unit volumes. Off by default: at 64^3 it is ~260k integers.
    return_block: bool = False
    # TASKS.csv #274 — GemPy's potential-field RANGE, the actual curvature/"tightness" lever of the
    # co-kriging interpolation (gempy's own InterpolationOptions.kernel_options.range, expressed in its
    # INTERNAL rescaled space, default 1.7 — verified directly against the installed gempy 2026.0.3:
    # create_geomodel() leaves it at a constant 1.7 regardless of extent, and overriding it demonstrably
    # changes the returned mesh). This was never set OR reported, so a user re-running the same job and
    # seeing a differently-shaped surface had no parameter to point at. Sent as a MULTIPLIER of GemPy's
    # own default rather than an absolute number, because the absolute value lives in a normalized space
    # no geologist can reason about: 1.0 = exactly what GemPy would have done on its own (so the default
    # here is a strict no-op), <1 = tighter/more locally-controlled surfaces, >1 = smoother/stiffer.
    range_multiplier: float | None = Field(default=None, ge=0.1, le=10.0)
    # TASKS.csv #767 — engine precision. float32 measured 27-31 % faster than float64 with the same surfaces (Harry-sized
    # synthetic, 88 points / 317 orientations / 36^3: 81.5 -> 59.4 s; mesh vertices 0.11 m apart on average, 1.0 m at most,
    # 3 of 46,656 block cells different). GemPy rescales its inputs to unit space before solving, which is why single
    # precision holds; its own gravity tutorial runs float32. float64 stays available for comparison.
    precision: Literal["float32", "float64"] = "float32"
    # TASKS.csv #756 — points [x, y, z] (the request's frame) where the unit is wanted EXACTLY, evaluated in the same
    # solve as the block (GemPy custom grid alongside the dense grid): the model check and the modelled-unit layer read
    # these instead of the block cell the point falls in (measured: the 36^3 block put 1.3 % of 2 m drillhole samples in
    # the wrong unit on a 1 km box; cells are 50-110 m on real extents). ~3 s extra per 5,000 points.
    evaluate_at: List[List[float]] | None = Field(default=None, max_length=200_000)
    # TASKS.csv #766 — how finely the surfaces are triangulated: GemPy's octree level for dual contouring (4 = GemPy's
    # floor, what every run used). MEASURED (1 km box): 4 = 14.0 s, 348 vertices; 5 = 30.6 s, 1,392; 6 = 102 s, 5,575 -
    # the surface's placement does not change (mean |dz| 1.58 / 1.57 / 1.57 m), only how finely it follows tight folds
    # and fault steps. The block (model check, volumes) is set by `resolution`, not by this.
    surface_detail: int = Field(default=4, ge=4, le=6)


class MeshOut(BaseModel):
    name: str
    vertices: List[List[float]]
    faces: List[List[int]]


class ImplicitModelResponse(BaseModel):
    surfaces: List[MeshOut]
    # TASKS.csv #274 — always reported, whether or not the caller asked for an override, so the client
    # can put the effective interpolation parameters in its run notice and in the exported surface's
    # provenance. Optional (default None) so an older client that ignores them is unaffected.
    range_used: float | None = None
    range_default: float | None = None
    c_o: float | None = None
    # TASKS.csv #356 — {resolution, extent, ids (z fastest, then y, then x), labels (unit name per id, id 1
    # = above every modelled top -> None)} when return_block was set.
    block: dict | None = None
    # TASKS.csv #512 — orientations dropped as exact repeats inside the one ONLAP group (see _dedupe_onlap_orientations)
    orientations_deduplicated: int | None = None
    # TASKS.csv #655 — GemPy's per-axis input scale relative to its smallest (1, 1, 1 = isotropic, as it must be)
    input_scale_ratios: List[float] | None = None
    precision: str | None = None  # TASKS.csv #767 — the engine precision actually used
    surface_detail: int | None = None  # TASKS.csv #766 — the surface octree level actually used
    # TASKS.csv #756 — unit id at each evaluate_at point, numbered like block["ids"] (id 1 = above every modelled top)
    evaluated: List[int] | None = None
    # TASKS.csv #1054 — for each fault, the surfaces it offsets as GemPy applied them (from its fault-relations matrix)
    fault_offsets: Dict[str, List[str]] | None = None
    # TASKS.csv #5528 / #5529 / #6108 — surfaces meshed on a grid of our own instead of GemPy's octree: "split" at the faults that offset them, "cut" on the younger
    # unconformity that ends them, "filled" where GemPy's mesh had a hole; "ramped": still one sheet through the fault (its step could not be read)
    remeshed: Dict[str, List[str]] | None = None


MAX_RESOLUTION_CELLS = 64 * 64 * 64  # keeps a single request from blocking the sidecar for too long
# GemPy requires each StructuralElement to have an explicit color (raises if None) — cycled per
# surface here since the client (three.js side) assigns its own display colors anyway.
_SURFACE_PALETTE = ["#c98a5a", "#4a6b4a", "#6b7a8a", "#c0392b", "#8a3a3a", "#d4b06a", "#3a8a8a", "#7a9e6a"]
# TASKS.csv #88 — matches gempy's own SurfacePointsTable default nugget (confirmed by inspecting an
# instance created via from_arrays() with no nugget argument, on the installed gempy>=2026.0.3) — used
# to fill in the "hard" points of a surface that has at least one explicit (soft) nugget elsewhere, so
# every point ends up with a value GemPy actually receives rather than mixing None into the array.
DEFAULT_NUGGET = 2e-05


def _job_slot_busy(manager):
    """TASKS.csv #515 — 409 for a second job, naming the one that holds the slot. If the app had lost track of
    that job (it gave up polling and its cancel could not get through), it can recognise the id as one it
    abandoned and cancel it, instead of being told "cancel it first" with nothing to cancel. Returned (not
    raised) so it passes through CORSMiddleware like any other response."""
    return JSONResponse(status_code=409, content={
        "detail": "The cancelled job is still stopping — try again in a moment." if manager.stopping()  # #4819
        else "Another modelling or inversion job is already running — wait for it or cancel it first.",
        "running_job": manager.running_id(),
    })


def _dedupe_onlap_orientations(surfaces):
    """TASKS.csv #512 — in ONLAP mode every surface sits in ONE StructuralGroup, i.e. one scalar field, and
    the client sends the same structural picks on every unit (nothing ties a pick to a unit). GemPy then
    receives each gradient k times at the same position: identical information, but 3 x k x N gradient rows
    in the kriging system. Measured with this endpoint (review494/leapfrog/dup_orient.py: 2 planes, 300
    orientations, 36^3): 227 s duplicated vs 91 s sent once, same meshes. So within the group, an orientation
    already given on an earlier surface (same position, dip, azimuth, polarity) is dropped. A surface left with
    none keeps its first one, so every element still carries an orientation as before. ERODE is untouched:
    there each surface is its own group / field and needs its own copy.
    Returns (list of orientation lists, one per surface, number dropped)."""
    seen = set()
    out, dropped = [], 0
    for surf in surfaces:
        kept = []
        for o in surf.orientations:
            k = (round(o.x, 3), round(o.y, 3), round(o.z, 3), round(o.dip, 4), round(o.azimuth, 4), o.polarity)
            if k in seen:
                continue
            seen.add(k)
            kept.append(o)
        if not kept and surf.orientations:
            kept = [surf.orientations[0]]
        dropped += len(surf.orientations) - len(kept)
        out.append(kept)
    return out, dropped


def _implicit_frame(req):
    """TASKS.csv #2640 — the GemPy structural frame of an implicit-model request (the surfaces' points and orientations, packages #1309,
    the shared onlap orientations #512, faults #360 with what they offset #1054), as /implicit-model builds it; shared with the
    structure-fit job (app/geophys/structfit.py), which re-solves the model with a point moved. -> (frame, fault group names,
    fault elements, orientations deduplicated)"""
    import gempy as gp
    from gempy.core.data import SurfacePointsTable, OrientationsTable, StructuralFrame, StructuralGroup, StructuralElement
    from gempy_engine.core.data.stack_relation_type import StackRelationType

    elements = []
    fault_elements = []  # TASKS.csv #360
    deduped = None
    # TASKS.csv #4842 — a surface without a package number among packaged ones fell out of the frame, and of two surfaces with one name
    # only one stayed: every requested surface is in the frame exactly once, or the request is refused
    unassigned = [s.name for s in req.surfaces if s.package is None]
    if unassigned and len(unassigned) < len(req.surfaces):
        raise HTTPException(400, f"Give every surface a package number, or none: {', '.join(unassigned)} have none.")
    names = [s.name for s in list(req.faults) + list(req.surfaces)]
    twice = sorted({n for n in names if names.count(n) > 1})
    if twice:
        raise HTTPException(400, f"Surface names must differ: {', '.join(twice)} is used more than once.")
    # TASKS.csv #1309 — runs of surfaces with one package number, in request order
    packaged = []
    for surf in req.surfaces:
        if surf.package is None:
            continue
        if not packaged or packaged[-1][0] != surf.package:
            packaged.append((surf.package, []))
        packaged[-1][1].append(surf)
    if packaged:  # #512 inside each package: it is one field, and the client may send a pick on all its surfaces
        by_id, deduped = {}, 0
        for _, members in packaged:
            kept, dropped = _dedupe_onlap_orientations(members)
            deduped += dropped
            by_id.update({id(s): k for s, k in zip(members, kept)})
        strat_orients = [by_id.get(id(s), s.orientations) for s in req.surfaces]
    elif req.relation != "erode":  # #512 — one shared field: send each shared orientation once
        strat_orients, deduped = _dedupe_onlap_orientations(req.surfaces)
    for i, surf in enumerate(list(req.faults) + list(req.surfaces)):
        orients = surf.orientations if (deduped is None or i < len(req.faults)) else strat_orients[i - len(req.faults)]
        sx = np.array([p.x for p in surf.points])
        sy = np.array([p.y for p in surf.points])
        sz = np.array([p.z for p in surf.points])
        # TASKS.csv #88 — only pass an explicit nugget array when at least one point in this surface
        # actually set one; otherwise call from_arrays exactly as before #88 existed, so a run with no
        # soft points is byte-for-byte the same request GemPy has always seen (avoids relying on
        # GemPy's own None-vs-explicit-default handling matching what we'd otherwise hardcode here).
        if any(p.nugget is not None for p in surf.points):
            nuggets = np.array([p.nugget if p.nugget is not None else DEFAULT_NUGGET for p in surf.points])
            sp = SurfacePointsTable.from_arrays(x=sx, y=sy, z=sz, names=surf.name, nugget=nuggets)
        else:
            sp = SurfacePointsTable.from_arrays(x=sx, y=sy, z=sz, names=surf.name)

        ox = np.array([o.x for o in orients])
        oy = np.array([o.y for o in orients])
        oz = np.array([o.z for o in orients])
        gxs, gys, gzs = [], [], []
        for o in orients:
            dip_r, az_r = np.radians(o.dip), np.radians(o.azimuth)
            gxs.append(o.polarity * np.sin(dip_r) * np.sin(az_r))
            gys.append(o.polarity * np.sin(dip_r) * np.cos(az_r))
            gzs.append(o.polarity * np.cos(dip_r))
        ot = OrientationsTable.from_arrays(
            x=ox, y=oy, z=oz,
            G_x=np.array(gxs), G_y=np.array(gys), G_z=np.array(gzs),
            names=surf.name,
        )
        color = _SURFACE_PALETTE[i % len(_SURFACE_PALETTE)]
        el = StructuralElement(name=surf.name, surface_points=sp, orientations=ot, id=i + 1, color=color)
        (fault_elements if i < len(req.faults) else elements).append(el)

    # TASKS.csv #271 — HOW the relation is applied, which is not obvious and was originally wrong here.
    # Verified directly against the installed gempy 2026.0.3 (see that row's notes for the experiment):
    # setting structural_relation on ONE group containing every surface has NO effect on the meshes this
    # endpoint returns — ERODE and ONLAP came back byte-identical, because all elements of a single group
    # share one scalar field and are simply its ordered iso-surfaces. The relation only bites BETWEEN
    # groups. So the two cases are expressed structurally, not just by a flag:
    #   onlap  = one group holding every surface. Shared scalar field => parallel, non-crossing,
    #            conformable surfaces. This is the geometry this endpoint has always produced, and it is
    #            the right model for a conformable volcanic/sedimentary pile (GeoStrix's own VMS target).
    #   erode  = one group PER surface, ordered youngest-first, each ERODE. Each younger surface then
    #            genuinely truncates the ones below it (same experiment: the lower surface came back with
    #            267 vertices instead of 370, cut by the one above) — a real erosional unconformity.
    if packaged:  # TASKS.csv #1309 — one field per package; a younger package truncates the older ones
        el_of = {el.name: el for el in elements}
        groups = [
            StructuralGroup(name=f"package_{i}", elements=[el_of[s.name] for s in members], structural_relation=StackRelationType.ERODE)
            for i, (_, members) in enumerate(packaged)
        ]
    elif req.relation == "erode":
        groups = [
            StructuralGroup(name=f"group_{i}_{el.name}", elements=[el], structural_relation=StackRelationType.ERODE)
            for i, el in enumerate(elements)
        ]
    else:
        groups = [StructuralGroup(name="stack", elements=elements, structural_relation=StackRelationType.ONLAP)]
    # TASKS.csv #360 — faults first (a fault group offsets every group AFTER it). Verified on the installed
    # gempy 2026.0.3 with a synthetic 100 m throw: without the fault the contact ramps smoothly across it
    # (z 598 -> 567 -> 557 -> 526 -> 503 m); with it the east block is flat at 500.0 m right up to the fault
    # and the west side near 600 m, a step at the fault plane.
    fault_group_names = [f"fault_{i}_{el.name}" for i, el in enumerate(fault_elements)]
    groups = [StructuralGroup(name=n, elements=[el], structural_relation=StackRelationType.FAULT) for n, el in zip(fault_group_names, fault_elements)] + groups
    frame = StructuralFrame(structural_groups=groups, color_gen=gp.data.ColorsGenerator())
    return frame, fault_group_names, fault_elements, deduped


def _implicit_geomodel(req, res, frame, fault_group_names):
    """TASKS.csv #2640 — the GemPy model from that frame: the extent and resolution, faults and their offsets, and the isotropic
    rescale (#655); evaluation options are the caller's"""
    import gempy as gp
    from gempy.core.data.structural_group import FaultsRelationSpecialCase  # TASKS.csv #1054
    from app.gempy_threads import install as threaded_evaluation  # TASKS.csv #4027 — the field evaluation on half the cores, max 4

    threaded_evaluation()
    model = gp.create_geomodel(project_name="geostrix_implicit", extent=req.extent, resolution=res, structural_frame=frame)
    if fault_group_names:
        gp.set_is_fault(model, fault_group_names)  # #360
        # TASKS.csv #1054 — a fault that names what it offsets: GemPy's list form of fault_relations (groups AFTER it
        # in the frame only: the stack, and faults listed after it). An empty selection offsets nothing.
        sg = model.structural_frame.structural_groups
        for gname, f in zip(fault_group_names, req.faults):
            if f.offsets is None:
                continue
            i = next(k for k, g in enumerate(sg) if g.name == gname)
            # TASKS.csv #4831 — GemPy offsets a group whole: a selection inside a shared group (a package) is refused
            targets = []
            for g in sg[i + 1:]:
                names = [e.name for e in g.elements]
                chosen = [n for n in names if n in f.offsets]
                if chosen and len(chosen) < len(names):
                    raise HTTPException(400, f"{f.name} cannot offset only {', '.join(chosen)}: it shares a package with "
                                             f"{', '.join(n for n in names if n not in f.offsets)}. Mark an unconformity between them, or choose another unit.")
                if chosen:
                    targets.append(g)
            sg[i].fault_relations = targets if targets else FaultsRelationSpecialCase.OFFSET_NONE
    # TASKS.csv #655 — GemPy's input rescale is NOT isotropic as built: transforms.py computes its per-axis
    # ratios once and rewrites them with a stale list, so whenever the vertical span lies between the two
    # horizontal spans the shorter horizontal axis is stretched (control points 500 x 1000 x 700 m -> scale
    # ratios 1.429 : 1 : 1; a 300 x 2000 x 350 m fence 5.7 : 1; a third of random data boxes, worst 22 : 1)
    # — a hidden anisotropy on top of the one the user chose. Re-running the transform with NONE (what
    # GemPy's own examples_generator does) gives 1 : 1 : 1 for every span (checked on 20,000 random boxes).
    model.update_transform(gp.data.GlobalAnisotropy.NONE)
    return model


@app.post("/implicit-model", response_model=ImplicitModelResponse)
def implicit_model(req: ImplicitModelRequest) -> ImplicitModelResponse:
    res = [max(4, min(96, r)) for r in req.resolution]
    if res[0] * res[1] * res[2] > MAX_RESOLUTION_CELLS:
        raise HTTPException(
            status_code=400,
            detail=f"Resolution {res} exceeds the sidecar's cap ({MAX_RESOLUTION_CELLS} cells) — "
                   "use a coarser grid (this is a local single-process server; a very fine grid "
                   "would block it for a long time on one request).",
        )
    try:
        import gempy as gp
        from gempy.core.data import SurfacePointsTable, OrientationsTable, StructuralFrame, StructuralGroup, StructuralElement
        from gempy_engine.core.data.stack_relation_type import StackRelationType
        from gempy.core.data.structural_group import FaultsRelationSpecialCase  # TASKS.csv #1054
    except ImportError as err:
        raise HTTPException(
            status_code=503,
            detail=f"gempy is not installed in this sidecar's environment ({err}). "
                   "Run: pip install -r python-sidecar/requirements.txt",
        )

    frame, fault_group_names, fault_elements, deduped = _implicit_frame(req)  # TASKS.csv #2640 — shared with the structure-fit job

    try:
        model = _implicit_geomodel(req, res, frame, fault_group_names)
        pts = np.asarray(req.evaluate_at, dtype=float) if req.evaluate_at else np.zeros((0, 3))
        if pts.ndim != 2 or pts.shape[1] != 3 or not np.all(np.isfinite(pts)):
            raise ValueError("evaluate_at must be finite [x, y, z] points")
        exact_n = len(pts)
        # TASKS.csv #756 — the exact points, in the SAME solve as the block (dense + custom grids); #5528 — and after them the nodes the faulted tops are meshed on
        from app.faultmesh import mesh_grid
        mesh_res, mesh_pts = mesh_grid(req.extent, res, req.surface_detail)
        if mesh_pts is not None:
            pts = np.concatenate([pts, mesh_pts])
        if len(pts):
            from gempy.core.data import Grid
            gp.set_custom_grid(model.grid, pts, reset=False)
            gp.set_active_grid(model.grid, [Grid.GridTypes.DENSE, Grid.GridTypes.CUSTOM])
        _sc = np.asarray(model.input_transform.scale, dtype=float)
        input_scale_ratios = [round(float(v), 4) for v in (_sc / _sc.min())]
        # TASKS.csv #274 — capture GemPy's own default range BEFORE any override, so the response can
        # report both what GemPy would have used and what was actually used.
        kernel = model.interpolation_options.kernel_options
        range_default = float(kernel.range)
        if req.range_multiplier is not None:
            kernel.range = range_default * req.range_multiplier
        range_used = float(kernel.range)
        c_o = float(kernel.c_o)
        if req.surface_detail != 4:  # #766 — the getter caps this at number_octree_levels, so raise that too if needed
            ev = model.interpolation_options.evaluation_options
            if ev.number_octree_levels < req.surface_detail:
                ev.number_octree_levels = req.surface_detail
            ev.number_octree_levels_surface = req.surface_detail
        surface_level_used = int(model.interpolation_options.evaluation_options.number_octree_levels_surface)
        sol = gp.compute_model(model, engine_config=gp.data.GemPyEngineConfig(backend=gp.data.AvailableBackends.numpy, dtype=req.precision))  # #767
    except HTTPException:
        raise  # #4831 — a refusal already worded for the user
    except Exception as err:  # GemPy raises a variety of exception types depending on what's ill-posed
        raise HTTPException(status_code=400, detail=f"GemPy could not solve this model: {err}")

    # Real bug found here (via a live client report — meshes were generating "successfully" per the
    # API but were invisible in the 3D viewer): sol.raw_arrays.vertices/.edges are the dual-contouring
    # mesh in GemPy's INTERNAL normalized computation space, not the real-world extent coordinates
    # this endpoint's docstring/callers assume — confirmed empirically (a 500-unit-wide input extent
    # came back with vertex coordinates spanning well under 1 unit). GemPy's own geo_model.py applies
    # `input_transform.apply_inverse()` (+ grid transform) when populating each StructuralElement's
    # OWN .vertices/.edges attributes, which — unlike raw_arrays — end up correctly back in the
    # extent's real coordinate system (verified the same way: a request against a known extent came
    # back with vertex ranges matching that extent). So: read from
    # model.structural_frame.structural_elements instead of sol.raw_arrays. This also sidesteps the
    # previous fragile "GemPy reverses surface order, so reverse our own name list to match by
    # position" hack — each StructuralElement carries its own .name, so surfaces are matched back to
    # the caller's names directly instead of assuming a specific reversal always holds.
    by_name = {el.name: el for el in model.structural_frame.structural_elements if el.vertices is not None}
    # TASKS.csv #5528 / #5529 — the tops a fault offsets, broken at the fault, and a top GemPy's own mesh left a hole in (app/faultmesh.py); #6108 — and an older top, ended on the unconformity that cuts it. GemPy's mesh
    # stays wherever that cannot be done; it never fails the run.
    better, meshed = {}, {}
    try:
        from app.faultmesh import remesh
        sg = model.structural_frame.structural_groups
        rel = model.structural_frame.fault_relations
        faults_n = len(fault_group_names or [])
        level = sol.octrees_output[0]
        if mesh_pts is None:
            at = level.grid.dense_grid_slice
        else:
            at = slice(level.grid.custom_grid_slice.start + exact_n, level.grid.custom_grid_slice.stop)
        better, meshed = remesh(level.outputs, at, [(k < faults_n, [e.name for e in g.elements]) for k, g in enumerate(sg)],
                                np.asarray(rel) if rel is not None else np.zeros((len(sg), len(sg)), bool), list(req.extent), mesh_res,
                                {n: (np.asarray(el.vertices), np.asarray(el.edges)) for n, el in by_name.items()})
    except Exception as err:  # noqa: BLE001
        print(f"[implicit] surfaces kept as GemPy meshed them: {err!r}", flush=True)
        meshed = {"split": [], "filled": [], "cut": [], "ramped": [s.name for s in req.surfaces] if req.faults else []}
    out = []
    for surf in list(req.faults) + list(req.surfaces):  # #360: fault meshes come back too
        el = by_name.get(surf.name)
        if el is None:
            continue  # GemPy produced no mesh for this surface (e.g. ill-posed / outside the resolved extent)
        if surf.name in better:
            out.append(MeshOut(name=surf.name, vertices=better[surf.name][0].tolist(), faces=better[surf.name][1].tolist()))
            continue
        out.append(MeshOut(name=surf.name, vertices=np.asarray(el.vertices).tolist(), faces=np.asarray(el.edges).tolist()))
    block = None
    if req.return_block:
        # GemPy numbers lithologies by structural-element order (checked: request order, in both erode and
        # onlap modes) and labels the volume ABOVE each surface with that surface's name. GeoStrix surfaces
        # are unit TOPS, so id k is the unit whose top is surface k-1; id 1 lies above the first top.
        # #360 — fault elements take the first ids (checked: with one fault the units come back as 2 and 3
        # instead of 1 and 2), so shift them back to the unit numbering the labels below describe.
        ids = (np.rint(np.asarray(sol.raw_arrays.lith_block)).astype(int) - len(fault_elements)).tolist()
        labels = [None] + [sf.name for sf in req.surfaces]
        block = {"resolution": res, "extent": list(req.extent), "ids": ids, "labels": labels}
    evaluated = None
    if req.evaluate_at:  # #756 — same id shift as the block (fault elements take the first ids)
        evaluated = (np.rint(np.asarray(sol.raw_arrays.custom)[:exact_n]).astype(int) - len(fault_elements)).tolist()
    # TASKS.csv #1054 — what each fault offsets, read back from GemPy's own matrix (rows: offsetting group)
    fault_offsets = None
    if fault_group_names:
        sg = model.structural_frame.structural_groups
        fr = model.structural_frame.fault_relations
        fault_offsets = {}
        for gname in fault_group_names:
            i = next(k for k, g in enumerate(sg) if g.name == gname)
            fault_offsets[sg[i].elements[0].name] = [e.name for j, g in enumerate(sg) if fr[i, j] for e in g.elements]
    return ImplicitModelResponse(fault_offsets=fault_offsets, remeshed=meshed or None, evaluated=evaluated, surfaces=out, range_used=range_used, range_default=range_default, c_o=c_o, block=block, orientations_deduplicated=deduped,
                                 input_scale_ratios=input_scale_ratios, precision=req.precision, surface_detail=surface_level_used)
