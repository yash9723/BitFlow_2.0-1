"""layout/test_app.py: checks for app.py's request handling and LibreLane job outcome, no Docker needed
(python layout/test_app.py, or pytest; needs the service's requirements)."""
import json
import os
import pathlib
import tempfile
import threading
import time

from fastapi import HTTPException

import app
import flow
import goldens

COUNTER = "module counter (input clk, input rst, output reg [3:0] q);\n  always @(posedge clk) q <= rst ? 0 : q + 1;\nendmodule\n"


def submit(**kw):
    body = app.JobIn(verilog=COUNTER, top="counter", clock="clk", period_ns=10, **kw)
    try:
        return app.submit(body, {"sub": f"user-{len(app._active)}"})
    except HTTPException as e:
        return {"status": e.status_code, "detail": e.detail}


def test_submit_overrides():
    with tempfile.TemporaryDirectory() as t:
        app.JOBS, queued = pathlib.Path(t), []
        app._q.put = queued.append                      # nothing runs: only what submit() decides
        app.ENGINE, app.ENGINE_KEY = "orfs", "img|v"
        assert submit(overrides={"GPL_CELL_PADDING": 2})["status"] == 422, "settings need the LibreLane flow"
        app.ENGINE, app.ENGINE_KEY = "librelane", "ll|1"
        plain = submit()
        assert plain["id"] == flow.job_id(COUNTER, "counter", "clk", 10, "sky130hd", "ll|1"), "no settings: the id is as before"
        changed = submit(overrides={"PL_TIMING_DRIVEN": "true", "DIE_AREA": "0 0 120 120"})
        assert changed["id"] not in (plain["id"], None) and changed["state"] == "queued"
        assert json.loads((app.JOBS / changed["id"] / "request.json").read_text())["overrides"] == {"PL_TIMING_DRIVEN": True, "DIE_AREA": 120}
        bad = submit(overrides={"VERILOG_FILES": "/etc/passwd", "DIE_AREA": "0 0 9000 9000"})
        assert bad["status"] == 422 and len(bad["detail"]["problems"]) == 2, bad
        assert queued == [plain["id"], changed["id"]]


def test_jobs_are_owner_only():
    """Only users who submitted a job read its status and files; the same inputs from another user share the run."""
    def gets(jid, user):
        out = []
        for call in (lambda: app.status(jid, {"sub": user}), lambda: app.file(jid, "6_final.gds", {"sub": user})):
            try:
                call()
                out.append(200)
            except HTTPException as e:
                out.append(e.status_code)
        return out

    with tempfile.TemporaryDirectory() as t:
        app.JOBS, queued = pathlib.Path(t), []
        app._q.put = queued.append
        app.ENGINE, app.ENGINE_KEY = "orfs", "img|v"
        app._active.clear()
        body = app.JobIn(verilog=COUNTER, top="counter", clock="clk", period_ns=10)
        jid = app.submit(body, {"sub": "alice"})["id"]
        (app.JOBS / jid / "out").mkdir()
        (app.JOBS / jid / "out" / "6_final.gds").write_bytes(b"gds")
        assert gets(jid, "alice") == [200, 200]
        assert gets(jid, "bob") == [404, 404], "another user who only knows the id"
        assert "owners" not in app.status(jid, {"sub": "alice"})

        app.write_status(jid, state="done")
        assert app.submit(body, {"sub": "bob"})["cached"] is True
        assert gets(jid, "bob") == [200, 200] and gets(jid, "alice") == [200, 200], "cached run works for both"
        assert gets(jid, "mallory") == [404, 404]
        assert gets("../" + jid, "alice")[0] == 404

        app.write_status(jid, state="failed")     # a retry by a third user keeps the earlier submitters
        app._active.clear()
        app.submit(body, {"sub": "carol"})
        assert all(gets(jid, u) == [200, 404] for u in ("alice", "bob", "carol")), "retry wiped out/, status still readable"

        legacy = app.JOBS / "legacy"                 # a job written before owners were kept: request.json's user
        legacy.mkdir()
        (legacy / "request.json").write_text(json.dumps({"user": "dave"}))
        app.write_status("legacy", id="legacy", state="done")
        assert gets("legacy", "dave")[0] == 200 and gets("legacy", "alice")[0] == 404
        assert queued == [jid, jid]


def test_stopped_run_is_failed():
    """A run that stops during place-and-route is failed, even with the synthesis pass's final/ left behind."""
    with tempfile.TemporaryDirectory() as t:
        app.JOBS = pathlib.Path(t)
        jid = "stale"
        d = app.JOBS / jid
        run = d / "runs" / app.LL_TAG
        d.mkdir(parents=True)
        calls = []

        def fake_ll_docker(_jid, args, logname):
            calls.append(args)
            if "--to" in args:          # the synthesis pass: the recorded run (stopped at placement) plus a final/
                goldens.unpack(goldens.DIR / "gcd_die_overfull.tgz", run)
                (run / "final").mkdir(exist_ok=True)
                (run / "final" / "metrics.json").write_text(json.dumps({"design__instance__area": 4345.4}))
                return 0
            return 1                     # the full pass stops, as LibreLane does at GPL-0301
        app.ll_docker = fake_ll_docker
        app.ll_views = lambda *_: []    # KLayout runs in the LibreLane image: not here
        app.write_status(jid, id=jid, state="running")
        app.run_job_ll(jid, {"top": "gcd", "clock": "clk", "period_ns": 10, "overrides": {"DIE_AREA": 60}}, 0)
        st = app.read_status(jid)
        assert len(calls) == 2 and st["state"] == "failed", st
        assert "Placement ran out of room" in st["message"] and st["results"]["problems"][0]["fixes"]
        assert not (run / "final").exists()


def test_one_job_per_container():
    """RUNNER=direct: a second job waits while the first is wanted, then gets a new container; a poll can wait for news."""
    def post(user, code=COUNTER):
        try:
            r = app.submit(app.JobIn(verilog=code, top="counter", clock="clk", period_ns=10), {"sub": user})
            return (r.status_code, r.background.func) if isinstance(r, app.JSONResponse) else r
        except HTTPException as e:
            return e.status_code

    with tempfile.TemporaryDirectory() as t:
        app.JOBS, app.DIRECT = pathlib.Path(t), True
        app._q.put = lambda _: None
        app.ENGINE, app.ENGINE_KEY = "librelane", "ll|1"
        app._active.clear()
        app._only.clear()
        try:
            other, fresh = COUNTER + "// v2\n", (503, os._exit)
            jid = post("alice")["id"]
            assert post("alice")["id"] == jid, "the same inputs are the same job"
            assert post("bob", other) == 429 and post("alice", other) == 429, "busy"
            app._only["seen"] -= app.ABANDONED_S + 1
            assert post("bob", other) == fresh, "nobody waits for it any more"

            t0 = time.time()
            threading.Timer(0.7, lambda: app.write_status(jid, state="running", stage="routing")).start()
            assert app.status(jid, {"sub": "alice"}, wait=20)["stage"] == "routing" and 0.5 < time.time() - t0 < 5, "answers at the news"
            assert time.time() - app._only["seen"] < 2 and post("bob", other) == 429, "asking keeps it"

            app.write_status(jid, state="done")
            assert app.status(jid, {"sub": "alice"}, wait=20)["state"] == "done", "a finished job answers at once"
            assert post("bob", other) == 429 and post("alice", other) == fresh, "time to load the pictures, unless it's their own next one"
            app._only["seen"] -= app.GRACE_S + 1
            assert post("bob", other) == fresh
            app.write_status(jid, state="failed")
            assert post("alice") == fresh, "never a second job, not even the same one after a failure"
        finally:
            app.DIRECT = False
            app._only.clear()


def test_run_here():
    """RUNNER=direct: folders by their own names, the tools don't see the service's settings, and a timeout ends all of them."""
    if os.name == "nt":
        return
    with tempfile.TemporaryDirectory() as t:
        d = pathlib.Path(t)
        app.WORK_LINK, os.environ["JWT_PUBLIC_KEY"] = str(d / "link"), "k"
        (d / "a").mkdir()
        (d / "a" / "f").write_text("hello")
        assert app._run_here([f"{d}/a:/run:ro"], "cat /run/f; echo x/run/f; echo [$JWT_PUBLIC_KEY]", 5) == (0, "hellox/run/f\n[]\n")
        assert app._run_here([f"{d}/a:/work"], f"cat {d}/link/f; exit 3", 5) == (3, "hello")
        t0 = time.time()
        assert app._run_here([], f"(sleep 3; touch {d}/late) & sleep 30", 1) == (124, "") and time.time() - t0 < 3
        time.sleep(3)
        assert not (d / "late").exists(), "a tool outlived its time"


def test_token():
    """Only the site's layout tokens."""
    import jwt
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    key, other = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())
    app.PUBLIC_KEY = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()

    def tries(token):
        try:
            return app.auth(type("C", (), {"credentials": token}))["sub"]
        except HTTPException as e:
            return e.status_code
    good = {"purpose": "layout", "sub": "u1", "exp": time.time() + 60}
    assert tries(jwt.encode(good, key, "ES256")) == "u1"
    for bad in (jwt.encode(good, other, "ES256"), jwt.encode(good, None, "none"), jwt.encode(good, "secret" * 8, "HS256"), "x.y.z", "",
                *(jwt.encode(good | c, key, "ES256") for c in ({"purpose": "simulate"}, {"aud": "bitflow-pair"}, {"exp": time.time() - 5}))):
        assert tries(bad) == 401, bad


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("layout app: ok")
