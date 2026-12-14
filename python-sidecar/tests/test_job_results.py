"""TASKS.csv #4654 — a finished job's result survives the next job's start, until it is collected or expires, within a memory cap.

Plain script (no pytest in the venv), run from python-sidecar/:  python tests/test_job_results.py
The real JobManager.start and its drain thread, with a fake process in place of the spawned worker.
"""
import os
import queue
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import jobs  # noqa: E402


class FakeProc:
    exitcode = None

    def __init__(self, target=None, args=(), daemon=True):
        self.alive = False

    def start(self):
        self.alive = True

    def is_alive(self):
        return self.alive

    def terminate(self):
        self.alive = False

    def join(self, timeout=None):
        pass

    def kill(self):
        self.alive = False


class FakeCtx:
    Queue = queue.Queue
    Process = FakeProc


jobs.mp.get_context = lambda method: FakeCtx()


def settle(m, job_id, msg):
    m._job["queue"].put(msg)
    deadline = time.time() + 10
    while m.status(job_id)["state"] == "running":
        assert time.time() < deadline
        time.sleep(0.01)


def finished(m, result=None, error=None):
    jid = m.start("potential", {})
    assert jid
    settle(m, jid, ("error", error, "") if error else ("result", result))
    return jid


def main():
    # A finishes, B starts, A is read and collected while B runs
    m = jobs.JobManager()
    a = finished(m, {"cells": {"x": [1.5, 2.5]}})
    b = m.start("potential", {})
    assert b and m.busy() and m.running_id() == b
    assert m.status(a)["state"] == "done", "a poll that comes after B started still finds A"
    assert m.result(a) == {"cells": {"x": [1.5, 2.5]}}
    assert m.result(a) is None and m.status(a) is None, "collected: released"
    assert m.status(b)["state"] == "running" and m.start("potential", {}) is None, "still one running job"
    print("ok A collected while B runs; released afterwards")

    # a failed and a cancelled job keep their answer too, with nothing to collect
    settle(m, b, ("error", "boom", ""))
    c = m.start("potential", {})
    assert m.status(b)["state"] == "failed" and m.status(b)["error"] == "boom" and m.result(b) is None and m.cancel(b) == "failed"
    assert m.cancel(c) == "cancelled"
    d = m.start("potential", {})
    assert m.status(c)["state"] == "cancelled" and m.result(c) is None
    m.cancel(d)
    print("ok failed / cancelled jobs still answer after the next start")

    # an already collected result is not kept
    m = jobs.JobManager()
    a = finished(m, {"v": 1})
    assert m.result(a) == {"v": 1} and m.result(a) == {"v": 1}, "the current job's result can be read again"
    m.start("potential", {})
    assert m.status(a) is None and not m._kept
    print("ok collected before the next start: not kept")

    # a large result comes back whole; older ones are dropped to stay under the cap
    big = {"cells": {k: [i * 0.5 for i in range(300_000)] for k in ("x", "y", "z")}}
    cap, jobs.KEEP_BYTES = jobs.KEEP_BYTES, 1_000_000
    m = jobs.JobManager()
    old = finished(m, {"v": "old"})
    large = finished(m, big)
    nxt = m.start("potential", {})
    assert m.status(old) is None, "over the cap: the oldest goes"
    assert m.result(large) == big, "the newest is kept even when it alone is over the cap"
    m.cancel(nxt)
    jobs.KEEP_BYTES = cap
    print("ok a large result is collected whole; the memory cap drops the older one")

    # the number kept is bounded as well
    m = jobs.JobManager()
    ids = [finished(m, {"v": i}) for i in range(jobs.KEEP_JOBS + 3)]
    m.start("potential", {})
    assert len(m._kept) == jobs.KEEP_JOBS and m.result(ids[0]) is None and m.result(ids[-1]) == {"v": jobs.KEEP_JOBS + 2}
    print("ok at most", jobs.KEEP_JOBS, "kept")

    # expiry, also with nobody asking
    ttl, jobs.KEEP_TTL_S = jobs.KEEP_TTL_S, 0.3
    m = jobs.JobManager()
    a = finished(m, {"v": 1})
    m.start("potential", {})
    assert m.status(a)["state"] == "done"
    time.sleep(1.8)
    assert not m._kept, "purged by its timer"
    assert m.status(a) is None and m.result(a) is None
    jobs.KEEP_TTL_S = ttl
    print("ok expired results are dropped")
    print("ALL OK")


if __name__ == "__main__":
    main()
