"""Trial for the Living Chip: lay out one tile in Google's builder and keep the finished netlist and positions."""
import json, os, pathlib, shutil, sys, time, types
os.environ.update(RUNNER="direct", ENGINE="librelane", JOBS_DIR="/tmp/jobs", PDK_DIR="/pdk", KEEP_RUNS="1", HOME="/tmp", JOB_TIMEOUT_S="420")
class Any_:
    def __init__(self, *a, **k): pass
    def __call__(self, *a, **k): return a[0] if len(a) == 1 and callable(a[0]) else Any_()
    def __getattr__(self, n): return Any_()
for name, attrs in {"fastapi": ["Depends", "FastAPI"], "fastapi.responses": ["FileResponse", "JSONResponse"], "fastapi.security": ["HTTPAuthorizationCredentials", "HTTPBearer"], "pydantic": ["Field"], "jwt": ["decode"], "starlette": [], "starlette.background": ["BackgroundTask"]}.items():
    m = types.ModuleType(name)
    for a in attrs: setattr(m, a, Any_)
    if name == "pydantic": m.BaseModel = type("BaseModel", (), {})
    if name == "jwt": m.InvalidTokenError = Exception
    if name == "fastapi": m.HTTPException = type("HTTPException", (Exception,), {})
    sys.modules[name] = m
sys.path.insert(0, "/workspace/app")
import app, flow
name, die = sys.argv[1], int(sys.argv[2])
if not os.path.lexists("/work"): os.symlink("/tmp/work", "/work")
app.WORK_LINK = "/tmp/work-" + name; os.symlink(app.WORK_LINK, "/tmp/work.new"); os.replace("/tmp/work.new", "/tmp/work")      # two jobs in one box: each its own folder
d = app.JOBS / name; d.mkdir(parents=True)
(d / "design.v").write_text(pathlib.Path(f"/workspace/{name}.v").read_text()); (d / "constraint.sdc").write_text(flow.sdc("clk", 20.0))
ov, errs = flow.check_overrides({"DIE_AREA": f"0 0 {die} {die}"}); print("OVERRIDES", ov, errs, flush=True)
(d / "request.json").write_text(json.dumps({"top": "tile", "clock": "clk", "period_ns": 20.0, "platform": "sky130hd", "user": "t", "overrides": ov}))
app.write_status(name, id=name, state="queued"); t = time.time(); app.run_job(name); s = app.read_status(name); r = s.get("results") or {}
print("ALL", json.dumps({k: v for k, v in r.items() if k not in ('problems','timeline','worst_path','sources','views')}), 'files', s.get('files'), flush=True)
print("RESULT", name, s["state"], s.get("message"), round(time.time() - t), "s", {k: r.get(k) for k in ("cells", "area_um2", "utilization_pct", "slack_ns", "drc_violations", "drc_deck_violations", "lvs", "lec", "core_um")}, flush=True)
if s["state"] != "done": print((d / "flow.log").read_text()[-1500:] if (d / "flow.log").exists() else "")
f = d / "runs" / "r" / "final"; out = pathlib.Path("/workspace/out"); out.mkdir(exist_ok=True)
for p in sorted(f.rglob("*")):
    if p.is_file(): print("FINAL", p.relative_to(f), p.stat().st_size, flush=True)
for p in d.rglob("final.nl.v"): shutil.copy(p, out / f"{name}.nl.v"); print("HANDED", p, flush=True)      # what the service itself hands over
for p in d.rglob("final.def"): shutil.copy(p, out / f"{name}.def"); print("HANDED", p, flush=True)
