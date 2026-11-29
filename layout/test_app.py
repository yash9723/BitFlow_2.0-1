"""layout/test_app.py: checks for app.py's request handling and LibreLane job outcome, no Docker needed
(python layout/test_app.py, or pytest; needs the service's requirements)."""
import json
import pathlib
import tempfile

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


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("layout app: ok")
