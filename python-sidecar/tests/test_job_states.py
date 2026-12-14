"""TASKS.csv #4652 — a job settles once: after a cancel, a late result or error is dropped; after a finish, a cancel reports the real state.

Plain script (no pytest in the venv), run from python-sidecar/:  python tests/test_job_states.py
No child process and no server: a fake process stands in for the worker, so both orders are deterministic.
"""
import os
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import jobs  # noqa: E402


class FakeProc:
    def __init__(self, hold=None):
        self.alive = True
        self.exitcode = None
        self.hold = hold  # an Event: terminate() waits for it (a slow kill, so another thread can arrive meanwhile)
        self.terminating = threading.Event()

    def is_alive(self):
        return self.alive

    def terminate(self):
        self.terminating.set()
        if self.hold:
            self.hold.wait(10)
        self.alive = False

    def join(self, timeout=None):
        pass

    def kill(self):
        self.alive = False


def fake_job(m, job_id="j1", proc=None):
    job = {"id": job_id, "kind": "potential", "state": "running", "startedAt": 0.0, "progress": {"stage": "starting"}, "history": [],
           "result": None, "error": None, "proc": proc or FakeProc(), "queue": None}
    m._job = job
    return job


def state(m, job_id="j1"):
    return m.status(job_id)["state"]


def main():
    # a normal cancel
    m = jobs.JobManager()
    job = fake_job(m)
    assert m.cancel("j1") == "cancelled"
    assert state(m) == "cancelled" and not job["proc"].alive and not m.busy()
    print("ok normal cancel: cancelled, process terminated, slot free")

    # late messages after a cancel are dropped
    for msg in (("result", {"cells": 1}), ("error", "boom", "trace"), ("progress", {"stage": "iterating", "phi_d": 1, "iter": 9, "beta": 1})):
        m._apply(job, msg)
    assert state(m) == "cancelled", state(m)
    assert m.result("j1") is None and m.status("j1")["error"] is None and m.status("j1")["history"] == []
    print("ok late result / error / progress after cancel: dropped")

    # completion wins: cancel says so and leaves the result
    for msg, end in ((("result", {"cells": 2}), "done"), (("error", "boom", "trace"), "failed")):
        m = jobs.JobManager()
        job = fake_job(m)
        m._apply(job, msg)
        assert m.cancel("j1") == end, end
        assert state(m) == end and job["proc"].alive
    m = jobs.JobManager()
    job = fake_job(m)
    m._apply(job, ("result", {"cells": 2}))
    m._apply(job, ("error", "late", ""))
    assert state(m) == "done" and m.result("j1") == {"cells": 2} and m.status("j1")["error"] is None
    print("ok finished first: cancel returns done / failed, a later error does not overwrite a result")

    # both at once: a result arriving while the cancel is still terminating the process
    release = threading.Event()
    m = jobs.JobManager()
    job = fake_job(m, proc=FakeProc(hold=release))
    out = {}
    t = threading.Thread(target=lambda: out.setdefault("cancel", m.cancel("j1")))
    t.start()
    assert job["proc"].terminating.wait(10)
    late = threading.Thread(target=m._apply, args=(job, ("result", {"cells": 3})))
    late.start()
    late.join(10)
    assert not late.is_alive(), "a late message does not wait on the terminate"
    release.set()
    t.join(10)
    assert out["cancel"] == "cancelled" and state(m) == "cancelled" and m.result("j1") is None
    print("ok a result during the terminate: still cancelled")

    # a barrier race of the two, many times: whichever wins, the answer and the state agree
    wins = {"done": 0, "cancelled": 0}
    for i in range(400):
        lag = (i % 5) * 0.0005  # one side or the other starts late, so both win some
        m = jobs.JobManager()
        job = fake_job(m)
        gate = threading.Barrier(2)
        got = {}

        def cancel():
            gate.wait()
            time.sleep(lag if i % 2 else 0)
            got["cancel"] = m.cancel("j1")

        def deliver():
            gate.wait()
            time.sleep(0 if i % 2 else lag)
            m._apply(job, ("result", {"cells": 4}))

        ts = [threading.Thread(target=cancel), threading.Thread(target=deliver)]
        for x in ts:
            x.start()
        for x in ts:
            x.join(10)
        end = state(m)
        assert got["cancel"] == end, (got, end)
        assert (m.result("j1") is not None) == (end == "done"), end
        wins[end] += 1
    assert wins["done"] and wins["cancelled"], wins
    print("ok barrier race x400:", wins)

    # the worker exiting after a cancel does not turn it into failed
    m = jobs.JobManager()
    job = fake_job(m)
    m.cancel("j1")
    import queue
    job["queue"] = queue.Queue()
    m._drain(job)
    assert state(m) == "cancelled"
    print("ok process exit after cancel: stays cancelled")

    # the route says which happened
    from app import main as api
    for first, want in ((None, {"cancelled": True, "state": "cancelled"}), (("result", {}), {"cancelled": False, "state": "done"})):
        job = fake_job(jobs.manager, "api1")
        if first:
            jobs.manager._apply(job, first)
        assert api.job_cancel("api1") == want
    jobs.manager._job = None
    print("ok route: cancelled true only when the cancel won")

    # #4819 - the slot is held while the old process is still going down: no new job beside it
    release = threading.Event()
    m = jobs.JobManager()
    job = fake_job(m, proc=FakeProc(hold=release))
    t = threading.Thread(target=m.cancel, args=("j1",))
    t.start()
    assert job["proc"].terminating.wait(10)
    assert state(m) == "cancelled" and job["proc"].alive
    assert m.busy() and m.running_id() == "j1" and m.stopping(), "cancelled but still alive: busy"
    assert m.start("potential", {}) is None
    release.set()
    t.join(10)
    assert not m.busy() and m.running_id() is None and not m.stopping()
    print("ok concurrent start stays busy until the old process exits")

    # a worker that ignores terminate is killed; one that survives the kill keeps the slot until it is gone
    class Stubborn(FakeProc):
        def __init__(self, dies_on_kill):
            super().__init__()
            self.dies_on_kill = dies_on_kill
            self.killed = False

        def terminate(self):
            pass

        def kill(self):
            self.killed = True
            self.alive = not self.dies_on_kill

    m = jobs.JobManager()
    job = fake_job(m, proc=Stubborn(True))
    m.cancel("j1")
    assert job["proc"].killed and not job["proc"].alive and not m.busy()
    m = jobs.JobManager()
    job = fake_job(m, proc=Stubborn(False))
    assert m.cancel("j1") == "cancelled"
    assert job["proc"].killed and m.busy() and m.start("potential", {}) is None
    job["proc"].alive = False
    assert not m.busy()
    print("ok forced kill: slot free only once the process is gone")

    # the slot is reusable, and an unknown id is None
    assert not m.busy() and m.running_id() is None and m.cancel("nope") is None
    fake_job(m, "j2")
    assert m.busy() and m.running_id() == "j2"
    print("ok slot reused; unknown id -> None")
    print("ALL OK")


if __name__ == "__main__":
    main()
