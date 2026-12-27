"""TASKS.csv #321 — long-running job manager for the sidecar (SimPEG inversions).

Why not the synchronous request pattern /implicit-model uses (TASKS #231): there, "Cancel" only aborts the
renderer's fetch — the sync FastAPI handler keeps computing in its threadpool, holding the CPU and its RAM
until it finishes. For an inversion holding a sensitivity matrix of up to ~6 GB that is not acceptable
on an 8 GB laptop. So each job runs in its OWN PROCESS (multiprocessing, spawn): progress comes back over a
queue, and cancel terminates the process, which hands every byte back to the OS at once.

One job at a time (a second submission gets 409): two concurrent inversions — or an inversion plus a GemPy
run — would compete for the same RAM budget the plan step promised.

The child is the only process that imports SimPEG/numba (measured: 2.4-6.1 s from source, 4.1-4.4 s frozen,
plus ~1.5 s of choclo JIT per job — choclo keeps no on-disk cache), so the sidecar parent's
start-up and idle footprint are unchanged for users who never run an inversion.
"""
import ctypes
import multiprocessing as mp
import os
import pickle
import queue
import sys
import threading
import time
import traceback
import uuid
from collections import OrderedDict

# TASKS.csv #3124 (Matt's decision 2026-11-12, "keep warm a few minutes"; measured in #2955: a 1,701-station equivalent-source grid spent 19-24 s
# importing Harmonica / Verde and 3-4 s fitting) — the gridding jobs (kind "pfields": equivalent sources, Euler, spline, gravity reductions)
# keep their process after the job: it waits up to WARM_IDLE_S for the next gridding job, then exits and hands its memory back. Inversions and
# the other kinds keep #321's one process per job, and starting one retires an idle warm worker first.
# TASKS.csv #3281 (review #3195, Galore Creek: a 14-point surface took 33-41 s) — the implicit model (GemPy) too: measured on this machine, a
# 14-point surface spent 2.5-14 s importing GemPy (warm / cold disk), 9.3 s on its first solve and 3.7 s on a second solve in the same process.
WARM_KINDS = {"pfields", "implicit"}
WARM_IDLE_S = float(os.environ.get("GEOSTRIX_WARM_IDLE_S", "180"))
WARM_MARGIN_S = min(15.0, WARM_IDLE_S / 3)  # the parent reuses a warm worker only while it is clearly still waiting


# #4654 — once the next job starts, a finished one still answers: its result waits to be collected for KEEP_TTL_S, pickled (about a quarter of
# the lists' memory), at most KEEP_JOBS jobs and KEEP_BYTES together. The newest is kept even when it alone is larger than that.
KEEP_TTL_S = 900.0
KEEP_JOBS = 8
KEEP_BYTES = 200_000_000


def memory_status():
    """(physical memory, free now, what Windows can still promise, all it can promise), bytes; the last two None elsewhere."""
    if sys.platform == "win32":
        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        st = MEMORYSTATUSEX()
        st.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st))
        return int(st.ullTotalPhys), int(st.ullAvailPhys), int(st.ullAvailPageFile), int(st.ullTotalPageFile)
    page = os.sysconf("SC_PAGE_SIZE")
    return int(page * os.sysconf("SC_PHYS_PAGES")), int(page * os.sysconf("SC_AVPHYS_PAGES")), None, None


def total_ram_bytes():
    try:
        return memory_status()[0]
    except Exception:
        return 8 * 1024 ** 3


def available_ram_bytes():
    try:
        return memory_status()[1]
    except Exception:
        return total_ram_bytes() // 2


def page_file_max_bytes():
    """TASKS.csv #5862 — how large Windows' page file may become when its size is fixed, 0 with none; None when Windows sizes it itself (it was seen
    to grow from 3.2 to 6.6 GB in one day as programs asked for more) and off Windows."""
    if sys.platform != "win32":
        return None
    try:
        import shutil
        import winreg
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management") as k:
            files = [f for f in winreg.QueryValueEx(k, "PagingFiles")[0] if f.strip()]
        sizes = [int(f.rsplit(None, 2)[2]) if len(f.rsplit(None, 2)) == 3 and f.rsplit(None, 2)[2].isdigit() else 0 for f in files]  # "C:\pagefile.sys 4096 8192" (MB); "?:\pagefile.sys" or 0 0: by Windows
        if not files:
            return 0
        if all(sizes):
            return sum(sizes) * 1024 ** 2
        room = shutil.disk_usage(os.environ.get("SystemDrive", "C:") + "\\").free
        if room > 20e9:
            return None
        promised = memory_status()[3]
        return int(max(0, promised - total_ram_bytes()) + max(0, room - 4e9))  # by Windows, on a disk that is almost full
    except Exception:
        return None


def promise_left_bytes():
    """What Windows can still promise to programs, a fixed page file at its largest; None when that is no limit (page_file_max_bytes)."""
    try:
        top = page_file_max_bytes()
        if top is None:
            return None
        total, _, left, limit = memory_status()
        return int(left + max(0, top - (limit - total)))
    except Exception:
        return None


def matrix_ceiling_bytes(total):
    """TASKS.csv #5862 — 1.5 GB on a computer with 8 GB (as on every computer until then), in proportion above it, and 6 GB at most: about what
    could be measured (a 32 GB computer)."""
    return min(6e9, 1.5e9 * max(1.0, total / (8 * 1024 ** 3)))


# The memory an inversion may use, asked ONCE per click and used by the estimate, by the start and by the run itself (TASKS.csv #5862: the 3D DC/IP
# estimate allowed 60 % of the free memory and the start 2.3 GB on every computer, so Estimate accepted runs that Invert refused).
#   matrix  the sensitivity matrix: a ceiling set by the computer (matrix_ceiling_bytes, and 20 % of its memory), AND bounded by what is FREE right
#           now (performance review): a 1.5 GB matrix is fine on an idle 8 GB laptop and not with a browser holding 5 GB. A magnetic or gravity
#           run's peak is ~1.25 x the matrix + 0.4 GB (measured), so the matrix may take at most ~60 % of the free memory.
#   run     a whole run's peak: 60 % of the free memory, and never less than that rule gives at the matrix ceiling (#972)
#   matrixBy  what set the matrix's limit: "free" (closing programs raises it) or "computer"
def memory_limits():
    total, free, left = total_ram_bytes(), available_ram_bytes(), promise_left_bytes()
    if left is not None and 1.25 * left < free:  # what is promised is up to a third more than what is used: 0.6 x 1.25 = 0.75 of what is left
        free = int(1.25 * left)
    fixed, by_free = min(matrix_ceiling_bytes(total), 0.20 * total), 0.6 * (free - 0.4e9) / 1.25
    matrix = int(max(50e6, min(fixed, by_free)))
    return {"matrix": matrix, "run": int(max(1.25 * matrix + 0.4e9, 0.6 * free)), "matrixBy": "free" if by_free < fixed else "computer", "matrixCeiling": int(fixed), "total": int(total), "free": int(free)}


def sensitivity_cap_bytes():
    return memory_limits()["matrix"]


def _watch_parent():
    # If the sidecar dies (app quit, crash, or Electron's kill() — TerminateProcess on Windows, which does NOT
    # take child processes with it), this job must not live on as an orphan holding gigabytes of memory.
    parent = mp.parent_process()
    while True:
        time.sleep(2)
        if parent is None or not parent.is_alive():
            os._exit(0)


def _child(kind, req, q, cap, inbox=None, idle_s=0.0):
    threading.Thread(target=_watch_parent, daemon=True).start()
    # Leave headroom for the UI and the renderer: numba defaults to every LOGICAL core (8 on a 4-core
    # hyper-threaded laptop), which starves them. Physical cores minus one (approximated as logical/2 - 1,
    # at least 2) — building the matrix still gets most of its measured 2.6x parallel speed-up.
    logical = os.cpu_count() or 2
    n = max(2, logical // 2 - 1) if logical >= 4 else 1
    os.environ.setdefault("NUMBA_NUM_THREADS", str(n))
    os.environ.setdefault("OMP_NUM_THREADS", str(n))
    warm = False
    while True:
        _run_once(kind, req, q, cap, warm)
        if inbox is None:
            return
        # #3124 — a warm worker: the next gridding job, or exit after WARM_IDLE_S idle (None: retire now)
        try:
            req = inbox.get(timeout=idle_s)
        except queue.Empty:
            return
        if req is None:
            return
        warm = True


def _run_once(kind, req, q, cap, warm=False):
    try:
        if kind == "potential":
            from app.geophys.potential import run_job
            out = run_job(req, lambda ev: q.put(("progress", ev)), cap)
        elif kind == "dcip2d":  # TASKS.csv #322
            from app.geophys.dcip2d import run_job as run_dcip
            out = run_dcip(req, lambda ev: q.put(("progress", ev)))
        elif kind == "dcip3d":  # TASKS.csv #643
            from app.geophys.dcip3d import run_job as run_dcip3d
            out = run_dcip3d(req, lambda ev: q.put(("progress", ev)), cap)
        elif kind == "pfields":  # TASKS.csv #1985 — Harmonica: Euler deconvolution, equivalent sources
            from app.geophys.pfields import run_job as run_pfields
            out = run_pfields(req, lambda ev: q.put(("progress", ev)))
            if isinstance(out, dict):
                out = {**out, "warmEngine": warm}  # #3124 — the engine was still loaded from a recent run
        elif kind == "em1d":  # TASKS.csv #1986 — 1D inversion of loop-loop FDEM soundings
            from app.geophys.em1d import run_job as run_em1d
            out = run_em1d(req, lambda ev: q.put(("progress", ev)))
        elif kind == "structfit":  # TASKS.csv #2640 Stage 1 — which contacts a gravity / magnetic survey can see (GemPy + SimPEG)
            from app.geophys.structfit import run_job as run_structfit
            out = run_structfit(req, lambda ev: q.put(("progress", ev)))
        elif kind == "tem1d":  # TASKS.csv #3440 — 1D inversion of TEM decays (airborne dipole or ground central loop)
            from app.geophys.tem1d import run_job as run_tem1d
            out = run_tem1d(req, lambda ev: q.put(("progress", ev)))
        elif kind == "implicit":
            # TASKS.csv #355 — the same implicit_model() the synchronous endpoint runs, in this process.
            from fastapi import HTTPException
            from app.main import implicit_model, ImplicitModelRequest
            q.put(("progress", {"stage": "modelling", "message": "Solving the implicit model (GemPy)…"}))
            try:
                out = implicit_model(ImplicitModelRequest(**req)).model_dump()
                out = {**out, "warmEngine": warm}  # #3281 — GemPy was still loaded from a recent run
            except HTTPException as exc:  # a handled, user-facing message (too few points, etc.)
                q.put(("error", str(exc.detail), ""))
                return
        else:
            raise ValueError(f"Unknown job kind {kind!r}")
        q.put(("result", out))
    except Exception as exc:  # the parent turns this into the job's error state
        q.put(("error", f"{type(exc).__name__}: {exc}", traceback.format_exc()))


class JobManager:
    def __init__(self):
        self._lock = threading.Lock()
        self._settle = threading.Lock()  # #4652 — a job leaves "running" once: finish and cancel take this
        self._job = None
        self._kept = OrderedDict()  # #4654 — id -> a finished job the current one replaced
        self._kept_lock = threading.Lock()
        self._warm = None  # #3124 — { kind, proc, queue, inbox, idleSince } of a gridding worker waiting for its next job

    def stopping(self):
        """#4819 — cancelled, but the worker process is not confirmed gone: it still holds its memory."""
        j = self._job
        return bool(j and j["state"] == "cancelled" and j["proc"].is_alive())

    def busy(self):
        j = self._job
        return bool(j and j["state"] in ("queued", "running")) or self.stopping()

    def running_id(self):
        """TASKS.csv #515 — the id of the job holding the slot (None when free), so a 409 can name it."""
        j = self._job
        return j["id"] if self.busy() else None

    def start(self, kind, req, cap=None):
        """cap: the matrix limit the caller's plan was judged by, so the run is judged by the same one (#5862); None: read now."""
        with self._lock:
            if self.busy():
                return None
            w = self._warm
            if w and w["kind"] == kind and w["proc"].is_alive() and w["idleSince"] is not None and time.time() - w["idleSince"] < WARM_IDLE_S - WARM_MARGIN_S:
                proc, q = w["proc"], w["queue"]  # #3124 — the engine is still loaded: hand it the job
                w["idleSince"] = None
                w["inbox"].put(req)
            else:
                self._retire_warm()  # an inversion, another kind, or an expired worker: its memory back first
                ctx = mp.get_context("spawn")
                q = ctx.Queue()
                cap = cap or sensitivity_cap_bytes()
                inbox = ctx.Queue() if kind in WARM_KINDS else None
                proc = ctx.Process(target=_child, args=(kind, req, q, cap, inbox, WARM_IDLE_S), daemon=True)
                proc.start()
                if inbox is not None:
                    self._warm = {"kind": kind, "proc": proc, "queue": q, "inbox": inbox, "idleSince": None}
            job = {"id": uuid.uuid4().hex[:12], "kind": kind, "state": "running", "startedAt": time.time(),
                   "progress": {"stage": "starting"}, "history": [], "result": None, "error": None, "proc": proc, "queue": q}
            self._keep(self._job)  # #4654 — before it is replaced, so its id never stops answering
            self._job = job
            threading.Thread(target=self._drain, args=(job,), daemon=True).start()
            return job["id"]

    def _retire_warm(self):
        w, self._warm = self._warm, None
        if not w:
            return
        p = w["proc"]
        if p.is_alive():
            try:
                w["inbox"].put(None)
                p.join(2)
            except Exception:
                pass
            if p.is_alive():
                self._stop(p)

    @staticmethod
    def _stop(p):
        """#4819 — terminate, then kill, each with a bounded wait."""
        p.terminate()
        p.join(5)
        if p.is_alive():
            p.kill()
            p.join(5)

    def _drain(self, job):
        q, proc = job["queue"], job["proc"]
        while True:
            try:
                msg = q.get(timeout=0.5)
            except queue.Empty:
                if not proc.is_alive():
                    # Drain anything that raced the exit, then settle the state.
                    try:
                        while True:
                            self._apply(job, q.get_nowait())
                    except queue.Empty:
                        pass
                    with self._settle:
                        if job["state"] == "running":
                            job["state"] = "failed"
                            job["error"] = f"The {'modelling' if job['kind'] == 'implicit' else 'inversion'} process exited unexpectedly (exit code {proc.exitcode}). It may have run out of memory."
                    return
                continue
            self._apply(job, msg)
            if job["state"] != "running":
                w = self._warm
                if w and w["proc"] is proc and job["state"] in ("done", "failed"):
                    w["idleSince"] = time.time()  # #3124 — waiting for the next gridding job
                return

    def _apply(self, job, msg):
        with self._settle:
            if job["state"] == "running":  # #4652 — after a cancel (or a finish) a late message is dropped
                self._take(job, msg)

    def _take(self, job, msg):
        if msg[0] == "progress":
            ev = msg[1]
            job["progress"] = ev
            if ev.get("stage") == "iterating" and "phi_d" in ev:
                job["history"].append({k: ev.get(k) for k in ("iter", "phi_d", "beta")})
        elif msg[0] == "result":
            job["result"] = msg[1]
            job["state"] = "done"
        elif msg[0] == "error":
            job["error"] = msg[1]
            job["trace"] = msg[2]
            job["state"] = "failed"

    def _keep(self, job):
        if not job or job.get("collected"):
            return
        rec = {k: job[k] for k in ("id", "kind", "state", "startedAt", "progress", "history", "error")}
        rec["blob"] = pickle.dumps(job["result"], pickle.HIGHEST_PROTOCOL) if job["state"] == "done" else b""
        rec["until"] = time.time() + KEEP_TTL_S
        with self._kept_lock:
            self._kept[rec["id"]] = rec
            self._trim()
        t = threading.Timer(KEEP_TTL_S + 1, self._purge)  # the memory goes back even if nobody asks again
        t.daemon = True
        t.start()

    def _trim(self):  # with _kept_lock held
        now = time.time()
        for k in [k for k, r in self._kept.items() if r["until"] <= now]:
            del self._kept[k]
        while len(self._kept) > 1 and (len(self._kept) > KEEP_JOBS or sum(len(r["blob"]) for r in self._kept.values()) > KEEP_BYTES):
            self._kept.popitem(last=False)

    def _purge(self):
        with self._kept_lock:
            self._trim()

    def _find(self, job_id):
        j = self._job
        if j and j["id"] == job_id:
            return j
        with self._kept_lock:
            self._trim()
            return self._kept.get(job_id)

    def status(self, job_id):
        j = self._find(job_id)
        if not j:
            return None
        return {"id": j["id"], "kind": j["kind"], "state": j["state"], "progress": j["progress"],
                "history": j["history"], "error": j["error"], "elapsed": time.time() - j["startedAt"]}

    def result(self, job_id):
        j = self._job
        if j and j["id"] == job_id:
            if j["state"] != "done":
                return None
            j["collected"] = True
            return j["result"]
        with self._kept_lock:  # #4654 — an earlier job: handed over once, then released
            self._trim()
            rec = self._kept.get(job_id)
            if not rec or rec["state"] != "done":
                return None
            del self._kept[job_id]
        return pickle.loads(rec["blob"])

    def cancel(self, job_id):
        """The job's state afterwards: "cancelled", or "done" / "failed" when it had already finished (#4652); None for an unknown id."""
        j = self._job
        if not j or j["id"] != job_id:
            kept = self._find(job_id)
            return kept["state"] if kept else None
        with self._settle:
            won = j["state"] == "running"
            if won:
                j["state"] = "cancelled"
        if won:  # the kill is outside the lock: it can take seconds
            p = j["proc"]
            if self._warm and self._warm["proc"] is p:
                self._warm = None  # #3124 — a cancelled warm worker is not reused
            self._stop(p)  # #4819 — busy() holds the slot until the process is gone
        return j["state"]


manager = JobManager()
