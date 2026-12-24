"""
layout/app.py: BitFlow's RTL-to-GDS service. Learner Verilog in, a placed-and-routed chip out
(OpenROAD-flow-scripts in Docker), one job at a time per worker.

  POST /jobs                {verilog, top, clock?, period_ns?, platform?}  -> {id, state}
  GET  /jobs/{id}           state (queued|running|done|failed), stage, message, results
  GET  /jobs/{id}/files/{n} one of FILES (layout pictures, the GDS)
  GET  /health

Every route but /health needs the site's ES256 JWT (same key pair as the simulator). Each job runs in a
fresh container: no network, non-root, no capabilities, read-only image, memory/CPU/process/time limits.
The server writes the config and constraints itself; the learner only supplies Verilog and a few checked
numbers. A job's id is a hash of its inputs and the tool image, so a resubmit returns the cached result. Each job
keeps the users who submitted it (status "owners"); only they can read its status and files, anyone else gets 404.

Settings (env): JWT_PUBLIC_KEY, ORFS_IMAGE (pin a digest), JOBS_DIR, WORKERS, MAX_QUEUE, JOB_TIMEOUT_S,
JOB_MEMORY, JOB_CPUS, KEEP_DAYS, LIBS_DIR (slow/fast corner libraries for sign-off timing).
ENGINE=librelane runs LibreLane's Classic flow instead (LIBRELANE_IMAGE, PDK_DIR holding sky130A, LEC_TIMEOUT_S): same
API and result keys, read by flow.read_librelane, failures explained by LanEx (layout/lanex).

RUNNER=direct is for Google Cloud Run (layout/cloudrun), where a container can't start containers: the service runs inside
the LibreLane image and starts the tools itself. The container is the sandbox then, so it takes ONE job in its life. A
second one ends it (make_room) and gets a new container. The machine only has a processor while a request is open, which
is what GET /jobs/{id}?wait= is for: a job nobody waits for stands still, costs nothing, and gives way after ABANDONED_S.
"""
from __future__ import annotations

import json
import logging
import os
import queue
import re
import shlex
import shutil
import signal
import subprocess
import threading
import time
from pathlib import Path

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

import flow

log = logging.getLogger("layout")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

IMAGE = os.environ.get("ORFS_IMAGE", "openroad/orfs:latest")
JOBS = Path(os.environ.get("JOBS_DIR", "/var/lib/bitflow-layout/jobs"))
WORKERS = int(os.environ.get("WORKERS", "1"))
MAX_QUEUE = int(os.environ.get("MAX_QUEUE", "20"))
TIMEOUT_S = int(os.environ.get("JOB_TIMEOUT_S", "420"))
MEMORY = os.environ.get("JOB_MEMORY", "2g")
CPUS = os.environ.get("JOB_CPUS", "2")
KEEP_DAYS = float(os.environ.get("KEEP_DAYS", "7"))
UID = os.environ.get("JOB_UID", "1000:1000")
PUBLIC_KEY = os.environ.get("JWT_PUBLIC_KEY", "").replace("\\n", "\n")
LIBS_DIR = Path(os.environ.get("LIBS_DIR", "/opt/bitflow-layout/libs"))      # ss/ff Liberty files for sign-off timing
CHECKS_VERSION = "signoff-3"      # in the cache key: bump when the checks change so old results are recomputed
TT_LIB = "/OpenROAD-flow-scripts/flow/platforms/sky130hd/lib/" + flow.CORNERS["tt"][0]
ENGINE = os.environ.get("ENGINE", "orfs")                                     # orfs | librelane
LL_IMAGE = os.environ.get("LIBRELANE_IMAGE", "ghcr.io/librelane/librelane:3.0.4")
PDK_DIR = Path(os.environ.get("PDK_DIR", "/opt/bitflow-layout/pdk"))          # holds sky130A, the open_pdks build for LL_IMAGE
LEC_TIMEOUT_S = int(os.environ.get("LEC_TIMEOUT_S", "120"))
LL_CHECKS = "ll-1"
DIRECT = os.environ.get("RUNNER") == "direct"
MAX_WAIT_S = 25          # one waiting poll; the site's own time limit is longer (lib/layout.ts)
ABANDONED_S = 90         # a running job nobody has asked about for this long: the tab is gone. A hidden tab asks once a minute.
GRACE_S = 30             # how long a finished job keeps the container for its own learner to load the pictures
KEEP_RUNS = os.environ.get("KEEP_RUNS") == "1"      # calibration only: keep the tool run folders
ENGINE_KEY = f"{LL_IMAGE}|{LL_CHECKS}" if ENGINE == "librelane" else f"{IMAGE}|{CHECKS_VERSION}"   # in the job id

FILES = {
    "final_all.webp": "image/webp", "final_placement.webp": "image/webp", "final_routing.webp": "image/webp",
    "final_clocks.webp": "image/webp", "final_worst_path.webp": "image/webp", "final_congestion.webp": "image/webp",
    "final_all.png": "image/png", "6_final.gds": "application/octet-stream",
    "final.nl.v": "text/plain", "final.def": "text/plain",      # the finished cells, their wiring and places (the Living Chip)
} | {f"view_{v}.png": "image/png" for v in ("final", "floorplan", "pdn", "placement", "cts", "routing")}   # render_views.py
STAGES = [("1_", "synthesis"), ("2_", "floorplan"), ("3_", "placement"), ("4_", "clock tree"), ("5_", "routing"), ("6_", "finishing")]

app = FastAPI(title="BitFlow layout", docs_url=None, redoc_url=None)
_bearer = HTTPBearer()
WORK_LINK = "/tmp/work"                                       # where the image's /work points
NO_NETWORK = shlex.split(os.environ.get("NO_NETWORK", ""))     # a prefix that takes the network away, where there is one
_q: "queue.Queue[str]" = queue.Queue()
_lock = threading.Lock()
_active: dict[str, str] = {}      # user -> job id while queued or running
_only: dict = {}                  # RUNNER=direct: this container's one job, {"id", "user", "seen"}


def auth(c: HTTPAuthorizationCredentials = Depends(_bearer)) -> dict:
    if not PUBLIC_KEY:
        raise HTTPException(503, "Server has no JWT_PUBLIC_KEY.")
    try:
        # ES256 only (no algorithm confusion); tokens with an audience (pair mode) are refused, as in api/jwt_auth.py.
        claims = jwt.decode(c.credentials, PUBLIC_KEY, algorithms=["ES256"], options={"verify_aud": False})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid or expired token.")
    if claims.get("aud") or claims.get("purpose") != "layout":
        raise HTTPException(401, "This token can't use the layout service.")
    return claims


def _user(claims: dict) -> str:
    return str(claims.get("sub") or claims.get("userId") or "anon")


def owners(jid: str, st: dict) -> list[str]:
    """Who submitted this job. Jobs from before owners were kept fall back to request.json's submitter."""
    if "owners" in st:
        return st["owners"]
    try:
        return [json.loads((JOBS / jid / "request.json").read_text())["user"]]
    except (OSError, ValueError, KeyError):
        return []


def owned_status(jid: str, claims: dict) -> dict:
    """The job's status if this token's user submitted it; 404 otherwise (same answer as a missing job, so ids can't be probed)."""
    st = read_status(jid) if jid.isalnum() else None
    if not st or _user(claims) not in owners(jid, st):
        raise HTTPException(404, "No such job.")
    return st


def _status_path(jid: str) -> Path:
    return JOBS / jid / "status.json"


def read_status(jid: str) -> dict | None:
    try:
        return json.loads(_status_path(jid).read_text())
    except (OSError, ValueError):
        return None


def write_status(jid: str, **kv) -> dict:
    st = (read_status(jid) or {}) | kv | {"updated": time.time()}
    tmp = _status_path(jid).with_suffix(".tmp")
    tmp.write_text(json.dumps(st))
    tmp.replace(_status_path(jid))
    return st


def seen(jid: str) -> None:
    if _only.get("id") == jid:
        _only["seen"] = time.time()


def make_room(user: str) -> JSONResponse | None:
    """RUNNER=direct: None if this container hasn't had its job yet. Otherwise it's busy (429), or nobody needs it any
    more: it answers 503 and ends, and the same request sent again gets a new one."""
    if not _only:
        return None
    running = (read_status(_only["id"]) or {}).get("state") in ("queued", "running")
    quiet = time.time() - _only["seen"]
    if running and quiet < ABANDONED_S:
        raise HTTPException(429, "You already have a layout running. Wait for it to finish." if user == _only["user"]
                            else "Someone else's layout is running. There is one machine, so yours has to wait.")
    if not running and user != _only["user"] and quiet < GRACE_S:
        raise HTTPException(429, "Someone else's layout has just finished. Yours can start in a moment.")
    return JSONResponse({"detail": "Starting a clean machine. Ask again."}, 503, background=BackgroundTask(os._exit, 0))


class JobIn(BaseModel):
    verilog: str = Field(..., max_length=flow.MAX_VERILOG_BYTES)
    top: str
    clock: str | None = None         # None: guess from the ports; "": no clock (combinational)
    period_ns: float = 10.0
    platform: str = "sky130hd"
    overrides: dict[str, str | float | int | bool] | None = None    # fix-sheet settings (flow.OVERRIDES), LibreLane only


@app.get("/health")
def health():
    return {"ok": True, "queued": _q.qsize(), "engine": ENGINE, "image": LL_IMAGE if ENGINE == "librelane" else IMAGE}


@app.post("/jobs")
def submit(body: JobIn, claims: dict = Depends(auth)):
    clock = flow.guess_clock(body.verilog, body.top) if body.clock is None else (body.clock or None)
    problems = flow.check_request(body.verilog, body.top, clock, body.period_ns, body.platform)
    if problems:
        raise HTTPException(422, {"problems": problems})
    if ENGINE == "librelane" and body.platform != "sky130hd":
        raise HTTPException(422, {"problems": ["Only SkyWater 130 nm is set up for this flow."]})
    ov: dict = {}
    if body.overrides:
        if ENGINE != "librelane":
            raise HTTPException(422, {"problems": ["Changing flow settings needs the LibreLane flow."]})
        ov, errs = flow.check_overrides(body.overrides)
        if errs:
            raise HTTPException(422, {"problems": errs})
    # changed settings are part of the job: the same code with other settings is another layout
    key = ENGINE_KEY + ("|" + json.dumps(ov, sort_keys=True) if ov else "")
    jid = flow.job_id(body.verilog, body.top, clock, body.period_ns, body.platform, key)
    user = _user(claims)
    with _lock:
        st = read_status(jid)
        prev = owners(jid, st) if st else []
        if st and st["state"] in ("queued", "running", "done"):
            if user not in prev:      # same inputs from another user: share the cached run, and let them read it
                write_status(jid, owners=prev + [user])
            return {"id": jid, "state": st["state"], "cached": True}      # nothing new was started
        if DIRECT and (answer := make_room(user)):
            return answer
        if user in _active:
            raise HTTPException(429, "You already have a layout running. Wait for it to finish.")
        if _q.qsize() >= MAX_QUEUE:
            raise HTTPException(429, "The layout queue is full. Try again in a few minutes.")
        d = JOBS / jid
        shutil.rmtree(d, ignore_errors=True)         # a failed earlier try of the same inputs
        d.mkdir(parents=True)
        (d / "design.v").write_text(body.verilog)
        (d / "constraint.sdc").write_text(flow.sdc(clock, body.period_ns))
        (d / "request.json").write_text(json.dumps({"top": body.top, "clock": clock, "period_ns": body.period_ns, "platform": body.platform,
                                                    "user": user, "overrides": ov}))
        write_status(jid, id=jid, state="queued", stage=None, message=None, results=None, created=time.time(),
                     top=body.top, clock=clock, period_ns=body.period_ns, platform=body.platform, overrides=ov,
                     owners=prev + [user] if user not in prev else prev)   # a failed try's submitters keep access to the retry
        _active[user] = jid
        if DIRECT:
            _only.update(id=jid, user=user, seen=time.time())
        _q.put(jid)
    return {"id": jid, "state": "queued", "cached": False}


@app.get("/jobs/{jid}")
def status(jid: str, claims: dict = Depends(auth), wait: float = 0):
    """`wait`: hold the answer for up to that many seconds, until the job's state or stage changes."""
    st = owned_status(jid, claims)
    before, until = (st["state"], st.get("stage")), time.time() + min(wait, MAX_WAIT_S)
    seen(jid)
    while st["state"] in ("queued", "running") and (st["state"], st.get("stage")) == before and time.time() < until:
        time.sleep(0.5)
        st = owned_status(jid, claims)
    seen(jid)
    st.pop("owners", None)      # other users' ids are not this user's business
    if st["state"] == "queued":
        st["position"] = list(_q.queue).index(jid) + 1 if jid in _q.queue else None
    st["files"] = sorted(n for n in FILES if (JOBS / jid / "out" / n).exists())
    return st


@app.get("/jobs/{jid}/files/{name}")
def file(jid: str, name: str, claims: dict = Depends(auth)):
    if name not in FILES:
        raise HTTPException(404)
    owned_status(jid, claims)
    seen(jid)
    p = JOBS / jid / "out" / name
    if not p.exists():
        raise HTTPException(404)
    return FileResponse(p, media_type=FILES[name], filename=name if name.endswith(".gds") else None)


# ── the runner ────────────────────────────────────────────────────────────────

def _run(name: str, image: str, mounts: list[str], script: str, timeout: int, tmp: str = "512m", pids: int = 1024,
         env: dict | None = None) -> tuple[int, str]:
    """Run `script` in a locked-down container (no network, non-root, no capabilities, read-only image, limits);
    (exit code, stdout). On timeout the container is killed by name and the code is 124."""
    if DIRECT:
        return _run_here(mounts, script, timeout, env)
    cmd = ["docker", "run", "--rm", "--name", name, "--network", "none", "--user", UID, "--cap-drop", "ALL",
           "--security-opt", "no-new-privileges", "--read-only", "--tmpfs", f"/tmp:rw,size={tmp}", "-e", "HOME=/tmp",
           "--memory", MEMORY, "--memory-swap", MEMORY, "--cpus", CPUS, "--pids-limit", str(pids),
           *(a for m in mounts for a in ("-v", m)), *(a for k, v in (env or {}).items() for a in ("-e", f"{k}={v}")),
           image, "bash", "-c", script]
    try:
        p = subprocess.run(cmd, timeout=timeout, capture_output=True, text=True, errors="replace")
        return p.returncode, p.stdout
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "kill", name], capture_output=True)
        return 124, ""


def _run_here(mounts: list[str], script: str, timeout: int, env: dict | None = None) -> tuple[int, str]:
    """RUNNER=direct: the same script on this machine, with the folders under their own paths. /work is a link in the image
    (config files name it), so it is set once: a container has one job. The tools don't get the service's own settings."""
    for m in mounts:
        src, dst = m.split(":")[:2]
        if dst == "/work":
            if not os.path.lexists(WORK_LINK):
                os.symlink(src, WORK_LINK)
        elif src != dst:
            script = re.sub(rf"(?<![\w/.-]){re.escape(dst)}(?=[/\s]|$)", lambda _: src, script)
    mine = {k: v for k, v in os.environ.items() if k not in ("PYTHONPATH", "LD_LIBRARY_PATH", "JWT_PUBLIC_KEY")}
    p = subprocess.Popen([*NO_NETWORK, "bash", "-c", script], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                         errors="replace", env=mine | {"HOME": "/tmp"} | (env or {}), start_new_session=True)
    try:
        out = p.communicate(timeout=timeout)[0]
        return p.returncode, out
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)      # the tools it started too, not just the shell
        p.wait()
        return 124, ""


def _read(p: Path) -> str:
    return p.read_text(errors="replace") if p.exists() else ""


def docker(jid: str, target: str, logname: str) -> tuple[int, str]:
    """Run one `make <target>` in a locked-down container; returns (exit code, log text)."""
    d = JOBS / jid
    rc, _ = _run(f"layout-{jid}", IMAGE, [f"{d}:/work"],
                 f"cd /OpenROAD-flow-scripts/flow && source ../env.sh >/dev/null 2>&1; "
                 f"make DESIGN_CONFIG=/work/config.mk WORK_HOME=/work/run {target} > /work/{logname} 2>&1", TIMEOUT_S)
    return rc, _read(d / logname)


def signoff_timing(jid: str, plat: str, top: str) -> dict | None:
    """Worst setup/hold slack of the finished layout at each corner (layout/corners.tcl, one OpenSTA run per corner,
    same lockdown as the flow). A corner whose library is missing or whose run fails is None, shown as not run."""
    if plat != "sky130hd":
        return None
    res = JOBS / jid / "run" / "results" / plat / top / "base"
    if not (res / "6_final.odb").exists():
        return None
    out: dict = {}
    for corner, (lib, _) in flow.CORNERS.items():
        path = TT_LIB if corner == "tt" else f"/libs/{lib}"
        if corner != "tt" and not (LIBS_DIR / lib).exists():
            out[corner] = None
            continue
        stdout = openroad_script(jid, res, "corners.tcl", {"LIB": path}, corner)
        out[corner] = flow.worst_slack(stdout) if stdout is not None else None
    return out


def logic_area(jid: str, plat: str, top: str) -> float | None:
    """Routed area of the design's own cells (layout/logic_area.tcl): what the after-layout leaderboard ranks."""
    res = JOBS / jid / "run" / "results" / plat / top / "base"
    if not (res / "6_final.odb").exists():
        return None
    stdout = openroad_script(jid, res, "logic_area.tcl", {})
    return flow.logic_area(stdout) if stdout is not None else None


def openroad_script(jid: str, res: Path, script: str, env: dict, label: str = "") -> str | None:
    """Run one of this directory's OpenROAD scripts on a finished layout, read-only, same lockdown as the flow.
    `label` keeps container names distinct between runs of the same script (one per corner)."""
    rc, out = _run(f"layout-{jid}-{Path(script).stem}{'-' + label if label else ''}", IMAGE,
                   [f"{res}:/r:ro", f"{LIBS_DIR}:/libs:ro", f"{Path(__file__).parent / script}:/script.tcl:ro"],
                   "source /OpenROAD-flow-scripts/env.sh >/dev/null 2>&1; openroad -no_init -no_splash -exit /script.tcl 2>&1",
                   120, tmp="64m", pids=256, env={"RESULTS": "/r", **env})
    return None if rc == 124 else out


def stage_watch(jid: str, req: dict, stop: threading.Event):
    """Report the stage as ORFS writes each step's result file (LibreLane: as it makes each step's folder)."""
    res = JOBS / jid / "run" / "results" / req["platform"] / req["top"] / "base"
    llrun = JOBS / jid / "runs" / LL_TAG
    while not stop.wait(2):
        if ENGINE == "librelane":
            current = flow.ll_stage([p.name for p in llrun.iterdir()] if llrun.exists() else [])
        else:
            done = {p.name[:2] for p in res.glob("[1-6]_*")} if res.exists() else set()
            current = next((label for prefix, label in STAGES if prefix not in done), "finishing")
        with _lock:
            if (read_status(jid) or {}).get("state") == "running":
                write_status(jid, stage=current)


def finish(jid: str, **kv) -> dict:
    with _lock:      # the stage watcher writes under the same lock, so it can't overwrite a final state
        return write_status(jid, **kv)


# ── LibreLane (ENGINE=librelane) ───────────────────────────────────────────────

LL_TAG = "r"
LL_CMD = "librelane --manual-pdk --pdk-root /pdk --pdk sky130A --run-tag " + LL_TAG


def ll_docker(jid: str, args: str, logname: str) -> int:
    d = JOBS / jid
    rc, _ = _run(f"layout-{jid}", LL_IMAGE, [f"{d}:/work", f"{PDK_DIR}:/pdk:ro"],
                 f"cd /work && {LL_CMD} {args} config.json > /work/{logname} 2>&1", TIMEOUT_S)
    return rc


def ll_lec(jid: str, run: Path, top: str) -> bool | None:
    """Synthesized vs finished netlist (flow.lec_script), in its own container; None if it can't prove it in time."""
    synth = next(iter(sorted(run.glob("*-yosys-synthesis"))), None)
    models = flow._json(run / "resolved.json").get("CELL_VERILOG_MODELS") or []
    if not synth or not (synth / f"{top}.nl.v").exists() or not (run / "final" / "nl" / f"{top}.nl.v").exists() or not models:
        return None
    w = f"/work/runs/{LL_TAG}"
    (JOBS / jid / "lec.ys").write_text(flow.lec_script(top, f"{w}/{synth.name}/{top}.nl.v", f"{w}/final/nl/{top}.nl.v", "/tmp/pdk.v"))
    rc, out = _run(f"layout-{jid}-lec", LL_IMAGE, [f"{JOBS / jid}:/work:ro", f"{PDK_DIR}:/pdk:ro"],
                   f"eqy.formal_pdk_proc --output /tmp/pdk.v {' '.join(shlex.quote(m) for m in models)} >/dev/null 2>&1; "
                   "yosys -q -l /tmp/lec.log /work/lec.ys >/dev/null 2>&1; cat /tmp/lec.log", LEC_TIMEOUT_S)
    return None if rc == 124 else flow.read_lec(out)


def ll_explain(run: Path, text: str) -> tuple[dict, str]:
    """LanEx's reading of the run, and the learner's message: its card, else the first error, else our own."""
    try:
        from lanex import runexplain      # only the LibreLane path needs it: ORFS start-up can't depend on it
        ex = runexplain.explain_run(run)
    except Exception:      # a reader bug must not lose the job
        log.exception("explain_run %s", run)
        ex = {}
    card = ex.get("card") or {}
    msg = f"{card['title']}. {card.get('plain', '')}".strip() if card.get("title") else (
        (ex.get("errors") or [None])[0] or flow.explain(text))
    return ex, msg


def ll_timing(run: Path) -> dict:
    """Timing by stage and the worst path (flow.ll_timing); empty if the reader fails."""
    try:
        return flow.ll_timing(run)
    except Exception:
        log.exception("ll_timing %s", run)
        return {"timeline": [], "worst_path": None}


def ll_sources(run: Path) -> dict:
    """The tool's own line behind each number (flow.ll_sources); empty if the reader fails."""
    try:
        return flow.ll_sources(run)
    except Exception:
        log.exception("ll_sources %s", run)
        return {}


def ll_views(jid: str, run: Path) -> list[dict]:
    """KLayout's pictures of the run (render_views.py, LanEx layoutview) into out/: the final chip at 2048 px and each
    stage the run reached; [] if none could be drawn. Same lockdown as the flow; the run folder is read-only."""
    out = JOBS / jid / "out"
    out.mkdir(exist_ok=True)
    rc, _ = _run(f"layout-{jid}-views", LL_IMAGE,
                 [f"{run}:/run:ro", f"{out}:/out", f"{Path(__file__).parent}:/app:ro", f"{PDK_DIR}:/pdk:ro"],
                 "python3 /app/render_views.py /run /out", 120, tmp="256m")
    views = flow._json(out / "views.json")
    return views if rc == 0 and isinstance(views, list) else []


def ll_problems(run: Path) -> list[dict]:
    """The fix sheet (flow.fix_sheet over LanEx's run_problems); empty for a clean run or if the reader fails."""
    try:
        from lanex import problems
        return flow.fix_sheet(problems.run_problems(run))
    except Exception:
        log.exception("run_problems %s", run)
        return []


def run_job_ll(jid: str, req: dict, t0: float):
    """Synthesis, then the rest of LibreLane's Classic flow on a die sized from the synthesized area (flow.die_for_area),
    then the equivalence check. A run that reaches the end is done (a timing miss or a failed check shows in the
    numbers, as with ORFS); one that stops partway is failed, explained by LanEx."""
    d = JOBS / jid
    top, clock, period, ov = req["top"], req["clock"], req["period_ns"], req.get("overrides") or {}
    run = d / "runs" / LL_TAG
    cfg = lambda core=None: (d / "config.json").write_text(json.dumps(flow.ll_config(top, clock, period, core, ov), indent=1))
    cfg()
    rc = ll_docker(jid, "--to Yosys.Synthesis", "synth.log")
    if rc:
        return finish(jid, state="failed", message="Synthesis took too long." if rc == 124 else ll_explain(run, _read(d / "synth.log"))[1],
                      results={"problems": ll_problems(run), "overrides": ov, "engine": "librelane"} if rc != 124 else None)
    area, _ = flow.ll_synth(run)
    core = flow.ll_core(area, ov)
    cfg(core)
    # the synthesis-only pass saved its views to final/; left there, a run that stops during place-and-route would
    # read as finished (LanEx: complete_with_errors), so only the full pass may write final/
    shutil.rmtree(run / "final", ignore_errors=True)
    rc = ll_docker(jid, "--from Checker.YosysUnmappedCells", "flow.log")
    ex, msg = ll_explain(run, _read(d / "flow.log"))
    complete = rc == 0 or (rc != 124 and ex.get("kind") in ("clean", "checks-failed"))   # deferred checker errors exit non-zero
    out = d / "out"
    out.mkdir(exist_ok=True)
    pics = sorted(run.glob(f"*-klayout-render/{top}.png"))
    for src, name in ((run / "final" / "gds" / f"{top}.gds", "6_final.gds"), (pics[-1] if pics else None, "final_all.png"),
                      (run / "final" / "nl" / f"{top}.nl.v", "final.nl.v"), (run / "final" / "def" / f"{top}.def", "final.def")):
        if src and src.exists():
            shutil.copy(src, out / name)
    results = flow.read_librelane(run) | {
        "lec": ll_lec(jid, run, top) if complete else None, "synth_area_um2": area, "core_um": core,
        "problems": ll_problems(run), "overrides": ov, **ll_timing(run), "sources": ll_sources(run), "views": ll_views(jid, run),
        "seconds": round(time.time() - t0, 1), "image": LL_IMAGE, "engine": "librelane"}
    if complete:
        return finish(jid, state="done", stage=None, results=results)
    return finish(jid, state="failed", results=results,
                  message="The layout took too long (over the time limit)." if rc == 124 else msg)


def run_job(jid: str):
    d = JOBS / jid
    req = json.loads((d / "request.json").read_text())
    top, plat = req["top"], req["platform"]
    t0 = time.time()
    with _lock:      # submit() adds owners under the lock: an unlocked read-modify-write here could drop one
        write_status(jid, state="running", stage="synthesis", started=t0)
    stop = threading.Event()
    threading.Thread(target=stage_watch, args=(jid, req, stop), daemon=True).start()
    try:
        if ENGINE == "librelane":
            return run_job_ll(jid, req, t0)
        (d / "config.mk").write_text(flow.config_mk(top, plat))
        rc, text = docker(jid, "synth", "synth.log")
        if rc:
            return finish(jid, state="failed", message=flow.explain(text) if rc != 124 else "Synthesis took too long.")
        stat = d / "run" / "reports" / plat / top / "base" / "synth_stat.txt"
        area = flow.synth_area(stat.read_text()) if stat.exists() else None
        core, density = flow.die_for_area(area or 1.0)[0], 0.6
        for attempt in range(3):
            (d / "config.mk").write_text(flow.config_mk(top, plat, core, density))
            rc, text = docker(jid, "", f"flow{attempt}.log")
            if rc == 0:
                break
            nxt = flow.recovery(text, core, density) if rc != 124 else None
            if not nxt:
                break
            core, density = nxt
            for p in (d / "run" / "results" / plat / top / "base").glob("[2-6]_*"):
                p.unlink()
        out = d / "out"
        out.mkdir(exist_ok=True)
        rep = d / "run" / "reports" / plat / top / "base"
        for n in FILES:
            src = (d / "run" / "results" / plat / top / "base" / n) if n.endswith(".gds") else rep / n
            if src.exists():
                shutil.copy(src, out / n)
        corners = signoff_timing(jid, plat, top) if rc == 0 else None
        if rc == 0 and plat == "sky130hd":     # KLayout DRC + LVS (needs the orfs-klayout image; else they read as not run)
            docker(jid, "drc", "drc.log")
            docker(jid, "lvs", "lvs.log")
        rd = lambda n: (d / n).read_text(errors="replace") if (d / n).exists() else ""
        results = flow.read_results(d / "run", plat, top) | flow.read_klayout(rd("drc.log"), rd("lvs.log")) | {
                                                            "corners": corners, "logic_area_um2": logic_area(jid, plat, top) if rc == 0 else None,
                                                            "synth_area_um2": area, "core_um": core,
                                                             "seconds": round(time.time() - t0, 1), "image": IMAGE}
        if rc:
            msg = "The layout took too long (over the time limit)." if rc == 124 else flow.explain(text)
            finish(jid, state="failed", message=msg, results=results)
        else:
            finish(jid, state="done", stage=None, results=results)
    except Exception as e:      # the service must keep running whatever one job does
        log.exception("job %s", jid)
        finish(jid, state="failed", message=f"Internal error: {type(e).__name__}")
    finally:
        stop.set()
        if not KEEP_RUNS:      # keep only the inputs, the logs and out/
            shutil.rmtree(d / "run", ignore_errors=True)
            shutil.rmtree(d / "runs", ignore_errors=True)
        with _lock:
            for u, j in list(_active.items()):
                if j == jid:
                    del _active[u]


def worker():
    while True:
        run_job(_q.get())


def housekeeping():
    """Fail jobs a restart interrupted; delete jobs older than KEEP_DAYS."""
    JOBS.mkdir(parents=True, exist_ok=True)
    for d in JOBS.iterdir():
        st = read_status(d.name)
        if st and st["state"] in ("queued", "running"):
            write_status(d.name, state="failed", message="The layout server restarted. Submit again.")
        if not st or time.time() - st.get("updated", 0) > KEEP_DAYS * 86400:
            shutil.rmtree(d, ignore_errors=True)


@app.on_event("startup")
def start():
    housekeeping()
    for _ in range(WORKERS):
        threading.Thread(target=worker, daemon=True).start()
