"""layout/goldens.py: recorded LibreLane runs as test fixtures (layout/tests/goldens/), so a new LibreLane image or
LanEx update can't silently change what learners see.

  python goldens.py record NAME RUN_DIR    trim a finished run folder, pack it, and pin what is read from it

Each case is NAME.tgz (the slice of the run folder the readers need) and NAME.json (what they read from the full run).
test_flow.py unpacks every case and checks snapshot() still gives NAME.json. Recording checks the slice reads the same
as the full run first, so a reader that starts needing another file fails loudly here, not in the test.
"""
from __future__ import annotations

import fnmatch
import json
import shutil
import sys
import tarfile
import tempfile
from pathlib import Path

import flow

DIR = Path(__file__).parent / "tests" / "goldens"
# what the readers open (LanEx verify/runexplain/timing, flow.read_librelane), found by trimming until outputs changed
KEEP = ["resolved.json", "*.log", "final/metrics.json", "*/state_out.json", "*max.rpt", "*min.rpt", "*violator_list.rpt",
        "*-openroad-stapostpnr/*/checks.rpt",       # slew/cap violators: LanEx orders its slew fixes by them
        "*-netgen-lvs/reports/lvs.netgen.rpt"]      # LVS's "Final result" line, a source (flow.ll_sources)
WHOLE = {"checks.rpt", "lvs.netgen.rpt"}            # reports read past their first RPT_LINES lines
MAX_LOG = 100_000          # bigger logs (KLayout DRC, OpenROAD routing) aren't read for these outputs
RPT_LINES = 400            # timing reports: the worst paths come first


def snapshot(run: Path) -> dict:
    """What learners are shown from a run: BitFlow's results, LanEx's explanation, the fix sheet, its sign-off checks,
    timing by stage."""
    from lanex import problems, runexplain, timing, verify
    ex, v = runexplain.explain_run(run), verify.verify_report(run)
    card = ex.get("card") or {}
    r3 = lambda x: round(x, 3) if isinstance(x, (int, float)) else x
    snap = {
        "results": flow.read_librelane(run),
        "explain": {"kind": ex.get("kind"), "state": ex.get("state"), "title": card.get("title"), "code": card.get("code"),
                    "fixes": [(f.get("var"), f.get("to")) for f in card.get("fixes") or []],
                    "errors": (ex.get("errors") or [])[:1], "checkers": [c.get("id") for c in ex.get("raised_checkers") or []]},
        "fix_sheet": flow.fix_sheet(problems.run_problems(run)),      # what the layout panel shows (app.ll_problems)
        "timing": flow.ll_timing(run),                               # timeline and worst path (app.ll_timing)
        "sources": flow.ll_sources(run),                             # the tool's own line behind each number
        "checks": {c["id"]: c["status"] for c in v["checks"]},
        "stages": [{"id": h["id"], "when": h.get("when"), "signoff": h.get("signoff"),
                    "corners": {k: [r3(c.get("setup_ws")), r3(c.get("hold_ws"))] for k, c in sorted((h.get("corners") or {}).items())}}
                   for h in timing.sta_history(run)],
    }
    return json.loads(json.dumps(snap))      # tuples -> lists, as read back from NAME.json


def trim(src: Path, dst: Path) -> None:
    for p in sorted(src.rglob("*")):
        rel = p.relative_to(src).as_posix()
        if p.is_dir() and "/" not in rel:
            (dst / rel).mkdir(parents=True, exist_ok=True)       # every step folder, empty or not: the step list
        if not p.is_file() or (p.suffix == ".log" and p.stat().st_size > MAX_LOG):
            continue
        stopped = p.name == "state_in.json" and not (p.parent / "state_out.json").exists()   # marks the step that stopped
        if stopped or any(fnmatch.fnmatch(rel, k) for k in KEEP):
            (dst / rel).parent.mkdir(parents=True, exist_ok=True)
            if p.suffix == ".rpt" and p.name not in WHOLE:
                with p.open(errors="replace") as f:
                    (dst / rel).write_text("".join(f.readlines()[:RPT_LINES]))
            else:
                shutil.copy(p, dst / rel)


def unpack(tgz: Path, into: Path) -> Path:
    with tarfile.open(tgz) as t:
        t.extractall(into, filter="data")
    return into


def record(name: str, run: Path) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    full = snapshot(run)
    with tempfile.TemporaryDirectory() as t:
        trim(run, Path(t))
        if snapshot(Path(t)) != full:
            sys.exit(f"{name}: the trimmed run reads differently from the full one; widen KEEP")
        with tarfile.open(DIR / f"{name}.tgz", "w:gz") as tar:
            tar.add(t, arcname=".")
    (DIR / f"{name}.json").write_text(json.dumps(full, indent=1) + "\n")
    print(f"{name}: {(DIR / f'{name}.tgz').stat().st_size // 1024} KB, kind {full['explain']['kind']}")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] != "record":
        sys.exit(__doc__)
    record(sys.argv[2], Path(sys.argv[3]))
