"""
layout/flow.py: the pure parts of the RTL-to-GDS service (no Docker, no HTTP), so they can be tested anywhere.

  check_request(verilog, top, clock, period_ns, platform)  -> list of problems (empty = OK)
  job_id(...)                     the cache key: same code, settings and tool image -> same job
  config_mk(...), sdc(...)        written by the server; learners never supply Tcl or make syntax
  die_for_area(area_um2)          chip size from synthesized cell area, never below the power-grid minimum
  read_results(work)              area, utilization, timing, DRC count from the ORFS reports
  explain(log)                    an ORFS error code -> a plain-English message
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path

PLATFORMS = {"sky130hd": "SkyWater 130 nm", "gf180": "GlobalFoundries 180 nm", "ihp-sg13g2": "IHP 130 nm SiGe"}
MAX_VERILOG_BYTES = 100_000
MIN_CORE_UM = 80        # below this the power grid can't fit its straps (PDN-0185 on sky130hd)
MARGIN_UM = 10          # die edge to core edge, room for the pins
TARGET_UTIL = 0.35      # cell area / core area for the first try

IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_$]{0,63}$")
# File access, system calls and includes: the synthesis tools would act on them.
FORBIDDEN = [
    (re.compile(r"`\s*include\b"), "`include is not allowed: put every module in one file."),
    (re.compile(r"\$(readmem[bh]|fopen|fread|fscanf|fgets|system|dumpfile|writemem[bh])\b"), "File and system tasks ($readmemh, $fopen, $system…) are not allowed in a design for layout."),
    (re.compile(r"\$\s*`"), "A system task's name can't come from a macro."),
    (re.compile(r"\(\*[^)]*\*\)"), "Attributes (* … *) are not allowed."),
]


def strip_comments(src: str) -> str:
    """Comments out, strings kept whole: "/*" in a string doesn't start a comment, so it can't hide code from check_request."""
    return re.sub(r'("(?:\\.|[^"\\\n])*")|/\*.*?\*/|//[^\n]*', lambda m: m.group(1) or " ", src, flags=re.S)


def modules(src: str) -> list[str]:
    return re.findall(r"\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)", strip_comments(src))


def ports(src: str, top: str) -> list[str]:
    """Port names of `top` (ANSI or non-ANSI header), best effort."""
    m = re.search(rf"\bmodule\s+{re.escape(top)}\b(.*?);", strip_comments(src), flags=re.S)
    if not m:
        return []
    header = re.sub(r"#\s*\(.*?\)\s*(?=\()", "", m.group(1), flags=re.S)   # drop a parameter list
    return re.findall(r"([A-Za-z_][A-Za-z0-9_$]*)\s*(?=[,)])", header)


def guess_clock(src: str, top: str) -> str | None:
    for p in ports(src, top):
        if p.lower() in ("clk", "clock", "clk_i", "i_clk", "aclk", "sys_clk"):
            return p
    return None


def check_request(verilog: str, top: str, clock: str | None, period_ns: float, platform: str) -> list[str]:
    errs: list[str] = []
    if not verilog.strip():
        return ["The design is empty."]
    if len(verilog.encode()) > MAX_VERILOG_BYTES:
        errs.append(f"The design is over {MAX_VERILOG_BYTES // 1000} KB.")
    code = strip_comments(verilog)
    errs += [msg for rx, msg in FORBIDDEN if rx.search(code)]
    if not IDENT.match(top or ""):
        errs.append("The top module name isn't a plain Verilog identifier.")
    elif top not in modules(verilog):
        errs.append(f"There is no module named {top}.")
    if clock is not None:
        if not IDENT.match(clock):
            errs.append("The clock port name isn't a plain Verilog identifier.")
        elif IDENT.match(top or "") and clock not in ports(verilog, top):
            errs.append(f"{top} has no port named {clock}.")
    if not (1.0 <= period_ns <= 1000.0):
        errs.append("The clock period must be between 1 and 1000 ns.")
    if platform not in PLATFORMS:
        errs.append(f"Unknown process {platform}.")
    return errs


def job_id(verilog: str, top: str, clock: str | None, period_ns: float, platform: str, image: str) -> str:
    key = json.dumps([verilog, top, clock, float(round(period_ns, 3)), platform, image], separators=(",", ":"))
    return hashlib.sha256(key.encode()).hexdigest()[:24]


def die_for_area(area_um2: float, util: float = TARGET_UTIL) -> tuple[float, float]:
    """(core side, die side) in um for a square chip holding `area_um2` of cells at `util`."""
    core = max(MIN_CORE_UM, math.ceil(math.sqrt(max(area_um2, 1.0) / util)))
    return core, core + 2 * MARGIN_UM


def config_mk(top: str, platform: str, core_um: float | None = None, density: float = 0.6) -> str:
    lines = [
        f"export DESIGN_NAME = {top}",
        f"export PLATFORM = {platform}",
        "export VERILOG_FILES = /work/design.v",
        "export SDC_FILE = /work/constraint.sdc",
        f"export PLACE_DENSITY = {density:.2f}",
    ]
    if core_um:
        die = core_um + 2 * MARGIN_UM
        lines += [f"export DIE_AREA = 0 0 {die:g} {die:g}", f"export CORE_AREA = {MARGIN_UM} {MARGIN_UM} {core_um + MARGIN_UM:g} {core_um + MARGIN_UM:g}"]
    return "\n".join(lines) + "\n"


def sdc(clock: str | None, period_ns: float) -> str:
    io = round(period_ns * 0.2, 3)
    clk = f"[get_ports {clock}]" if clock else ""   # no clock port: a virtual clock times the input-to-output paths
    inputs = f"[delete_from_list [all_inputs] [get_ports {clock}]]" if clock else "[all_inputs]"
    return (f"create_clock -name core_clock -period {period_ns:g} {clk}\n"
            f"set_input_delay {io:g} -clock core_clock {inputs}\n"
            f"set_output_delay {io:g} -clock core_clock [all_outputs]\n")


def synth_area(stat_text: str) -> float | None:
    m = re.findall(r"Chip area for (?:top )?module '\\?[^']*':\s*([0-9.]+)", stat_text)
    return float(m[-1]) if m else None


def _num(rx: str, text: str) -> float | None:
    m = re.search(rx, text, flags=re.M)
    return float(m.group(1)) if m else None


def _last_int(rx: str, text: str) -> int | None:
    m = re.findall(rx, text)
    return int(m[-1]) if m else None


def read_results(base: Path, platform: str, top: str) -> dict:
    """Numbers from an ORFS work dir (WORK_HOME). A check whose report is missing gives None ("not run"), never a
    pass: the UI shows None as unchecked."""
    rep, log = base / "reports" / platform / top / "base", base / "logs" / platform / top / "base"
    read = lambda p: p.read_text(errors="replace") if p.exists() else ""
    fin, rpt, route = read(rep / "6_finish.rpt"), read(log / "6_report.log"), read(log / "5_2_route.log")
    lec = read(log / "6_final_lec_check.log")
    m = re.search(r"Design area ([0-9.]+) um\^2 ([0-9.]+)% utilization", rpt)
    # "  37  339.075  37  339.075 cells", bigger designs "  172 1.46E+03  172 1.46E+03 cells"
    num = r"[0-9.]+(?:[eE][+-]?[0-9]+)?"
    cells = _num(rf"^\s*([0-9]+)\s+{num}(?:\s+[0-9]+\s+{num})?\s+cells\s*$", read(rep / "synth_stat.txt"))
    return {
        "area_um2": float(m.group(1)) if m else None,
        "utilization_pct": float(m.group(2)) if m else None,
        "wns_ns": _num(r"^wns max\s+(-?[0-9.]+)", fin),
        "tns_ns": _num(r"^tns max\s+(-?[0-9.]+)", fin),
        # wns stops at 0 once timing is met; worst slack is the real margin (ORFS report_worst_slack)
        "slack_ns": _num(r"^worst slack(?: max)?\s+(-?[0-9.]+)", fin),
        "cells": int(cells) if cells is not None else None,
        # the detailed router's own check (5_route_drc.rpt is empty when clean); last count is after the final pass
        "drc_violations": _last_int(r"Number of violations = (\d+)", route),
        "antenna_violations": _last_int(r"Found (\d+) net violations", route),
        # the finished netlist proven equivalent to the synthesized one (ORFS 6_final_lec_check)
        "lec": None if "Circuits are" not in lec else "Circuits are IDENTICAL" in lec,
    }


# Sign-off timing corners for sky130hd: ORFS ships tt; ss/ff come from the OpenROAD repo's test/sky130hd libraries
# (installed into LIBS_DIR by user-data.sh). Label shown to learners.
CORNERS = {
    "ss": ("sky130_fd_sc_hd__ss_n40C_1v40.lib", "slow: −40 °C, 1.40 V"),
    "tt": ("sky130_fd_sc_hd__tt_025C_1v80.lib", "typical: 25 °C, 1.80 V"),
    "ff": ("sky130_fd_sc_hd__ff_n40C_1v95.lib", "fast: −40 °C, 1.95 V"),
}


def read_klayout(drc_log: str, lvs_log: str) -> dict:
    """ORFS `make drc` / `make lvs` (KLayout, sky130hd decks). make exits 0 even when LVS fails, so read the text:
    'Total violations: N' and 'Congratulations! Netlists match.' / 'ERROR : Netlists don't match'. Missing -> None."""
    lvs = True if "Netlists match" in lvs_log else False if "Netlists don't match" in lvs_log else None
    return {"drc_deck_violations": _last_int(r"Total violations: (\d+)", drc_log), "lvs": lvs}


def logic_area(out: str) -> float | None:
    """layout/logic_area.tcl's 'logic area <um2> cells <n>' -> um2, None if missing."""
    return _num(r"^logic area\s+([0-9.]+)\s+cells", out)


def worst_slack(sta_out: str) -> dict | None:
    """OpenSTA's report_worst_slack lines -> {"setup": ns, "hold": ns}, None if either is missing."""
    setup, hold = _num(r"^worst slack max\s+(-?[0-9.]+)", sta_out), _num(r"^worst slack min\s+(-?[0-9.]+)", sta_out)
    return None if setup is None or hold is None else {"setup": setup, "hold": hold}


# ORFS error codes we have seen -> what the learner should do. Anything else falls back to the raw line.
EXPLAIN = {
    "PDN-0185": "The chip is too small for the power grid. (The service retries with a bigger chip.)",
    "GRT-0116": "Routing is too congested: the cells are packed too tightly for the wires.",
    "DRT-": "Detailed routing could not finish cleanly.",
    "GPL-0302": "Placement could not spread the cells: the design may be too dense for the chip.",
    "SYN-": "Synthesis failed: check the Verilog for constructs the synthesizer doesn't support.",
}


def explain(log: str) -> str:
    errors = re.findall(r"\[ERROR ([A-Z]+-[0-9]+)\]\s*(.*)", log)
    if not errors:
        m = re.search(r"(?i)\bERROR:\s*(.*)", log)
        if m:
            return f"Synthesis failed: {m.group(1).strip()[:300]}"
        return "The flow stopped without an error message (it may have run out of time)."
    code, text = errors[0]
    for prefix, msg in EXPLAIN.items():
        if code.startswith(prefix):
            return f"{msg} ({code})"
    return f"{code}: {text.strip()[:300]}"


# ── LibreLane (ENGINE=librelane): the same job, run by LibreLane's Classic flow, read from its run folder ──────────
# Calibrated on LibreLane 3.0.4 with counter, gcd, mul16 (2026-11-29). Its sky130 corners are named for the PVT point;
# the nominal-RC variant of each is used, so slack_ns == corners["tt"]["setup"] as with ORFS.
LL_CORNERS = {"ss": "nom_ss_100C_1v60", "tt": "nom_tt_025C_1v80", "ff": "nom_ff_n40C_1v95"}
# physical-only cell classes, left out of the logic area as layout/logic_area.tcl does (OpenROAD's "Fill cell", "Tap
# cell", "Endcap cell", "Antenna cell" labels, snake-cased into the metric key; fill includes decaps). Tie cells count.
LL_NOT_LOGIC = {"fill_cell", "tap_cell", "endcap_cell", "antenna_cell"}
LL_STAGES = [("openroad-floorplan", "floorplan"), ("openroad-globalplacement", "placement"), ("openroad-cts", "clock tree"),
             ("openroad-globalrouting", "routing"), ("openroad-fillinsertion", "finishing")]


# Settings a learner may change from the fix sheet (LanEx's fixes, layout/lanex/problems.py): type and range. Anything
# else LanEx suggests is shown without Apply. FP_CORE_UTIL and DIE_AREA feed BitFlow's own sizing (die_for_area);
# the clock period is the job's period_ns, so CLOCK_PERIOD is never an override. Each name is read by a LibreLane
# 3.0.4 step or script (checked 2026-11-29); MAX_FANOUT_CONSTRAINT is left out: it acts through LibreLane's own SDC,
# which BitFlow replaces (sdc()), so changing it would do almost nothing.
MAX_DIE_UM = 400      # a learner's die can't grow past this (or past BitFlow's own sizing): one worker, 3 GB server
OVERRIDES: dict[str, tuple] = {
    "FP_CORE_UTIL": ("num", 15, 80),                   # % of the core the cells fill
    "DIE_AREA": ("die", 40, MAX_DIE_UM),               # "0 0 W H", µm; the die stays square at max(W, H)
    "PL_TARGET_DENSITY_PCT": ("num", 10, 95),
    "GPL_CELL_PADDING": ("int", 0, 4),
    "PL_TIMING_DRIVEN": ("bool",),
    "RUN_POST_GRT_RESIZER_TIMING": ("bool",),
    "SYNTH_STRATEGY": ("enum", "AREA 0", "AREA 1", "AREA 2", "AREA 3", "DELAY 0", "DELAY 1", "DELAY 2", "DELAY 3", "DELAY 4"),
    "DESIGN_REPAIR_MAX_SLEW_PCT": ("num", 0, 50),
    "DESIGN_REPAIR_MAX_CAP_PCT": ("num", 0, 50),
    "PL_RESIZER_SETUP_SLACK_MARGIN": ("num", 0, 2),
    "PL_RESIZER_HOLD_SLACK_MARGIN": ("num", 0, 2),
    "GRT_RESIZER_HOLD_SLACK_MARGIN": ("num", 0, 2),
    "GRT_ANTENNA_REPAIR_ITERS": ("int", 1, 10),
    "GRT_ANTENNA_REPAIR_MARGIN": ("num", 0, 50),
    "DRT_OPT_ITERS": ("int", 1, 64),
}
MAX_OVERRIDES = 6


def check_overrides(ov: dict) -> tuple[dict, list[str]]:
    """(normalized settings, problems). Values may come as LanEx writes them ("true", "0 0 120 120", "35")."""
    out, errs = {}, []
    if len(ov) > MAX_OVERRIDES:
        return {}, [f"At most {MAX_OVERRIDES} changed settings."]
    for var, raw in ov.items():
        spec = OVERRIDES.get(var)
        if not spec:
            errs.append(f"{var} can't be changed here.")
            continue
        kind, s = spec[0], str(raw).strip()
        try:
            if kind == "bool":
                if s.lower() not in ("true", "false", "1", "0"):
                    raise ValueError
                out[var] = s.lower() in ("true", "1")
            elif kind == "enum":
                if s not in spec[1:]:
                    raise ValueError
                out[var] = s
            elif kind == "die":
                n = [float(x) for x in s.replace(",", " ").split()]
                side = max(n[2] - n[0], n[3] - n[1]) if len(n) == 4 else (n[0] if len(n) == 1 else float("nan"))
                if not spec[1] <= side <= spec[2]:
                    raise ValueError
                out[var] = math.ceil(side)
            else:
                v = float(s)
                if not spec[1] <= v <= spec[2] or (kind == "int" and v != int(v)):
                    raise ValueError
                out[var] = int(v) if kind == "int" else v
        except (ValueError, IndexError):
            rng = "true or false" if kind == "bool" else ", ".join(spec[1:]) if kind == "enum" else f"{spec[1]} to {spec[2]}"
            errs.append(f"{var} must be {rng}" + (" µm across" if kind == "die" else "") + ".")
    return out, errs


def ll_core(area_um2: float | None, ov: dict) -> float:
    """Core side: the learner's die (DIE_AREA, already a side) or BitFlow's sizing at their utilization, never past
    MAX_DIE_UM unless BitFlow's own sizing already needs more."""
    default = die_for_area(area_um2 or 1.0)[0]
    if "DIE_AREA" in ov:
        core = ov["DIE_AREA"] - 2 * MARGIN_UM
    else:
        core = die_for_area(area_um2 or 1.0, ov.get("FP_CORE_UTIL", TARGET_UTIL * 100) / 100)[0]
    return max(10, min(core, max(default, MAX_DIE_UM - 2 * MARGIN_UM)))


def ll_config(top: str, clock: str | None, period_ns: float, core_um: float | None = None, ov: dict | None = None) -> dict:
    """LibreLane config.json. Constraints come from the server's own SDC (sdc()), the die from ll_core()."""
    c = {"DESIGN_NAME": top, "VERILOG_FILES": ["dir::design.v"], "CLOCK_PORT": clock, "CLOCK_PERIOD": period_ns,
         "PNR_SDC_FILE": "dir::constraint.sdc", "SIGNOFF_SDC_FILE": "dir::constraint.sdc"}
    if core_um:
        die, hi = core_um + 2 * MARGIN_UM, core_um + MARGIN_UM
        c |= {"FP_SIZING": "absolute", "DIE_AREA": [0, 0, die, die], "CORE_AREA": [MARGIN_UM, MARGIN_UM, hi, hi]}
    c |= {k: v for k, v in (ov or {}).items() if k not in ("FP_CORE_UTIL", "DIE_AREA")}
    return c


def fix_sheet(run_problems: dict) -> list[dict]:
    """LanEx's problems (problems.run_problems), worst first, as the site shows them: cause, the tool's words, and the
    setting fixes, each marked whether Apply can run it. Its links into LanEx's own UI are dropped."""
    out = []
    for p in (run_problems or {}).get("problems") or []:
        fixes = [{"var": f["var"], "from": f.get("from"), "to": f.get("to"), "label": f.get("label") or f["var"], "why": f.get("why"),
                  "apply": f["var"] in OVERRIDES or f["var"] == "CLOCK_PERIOD"}
                 for f in p.get("fixes") or [] if f.get("kind") == "setting" and f.get("var")]
        out.append({"id": p.get("id"), "severity": p.get("severity"), "title": p.get("title"), "plain": p.get("plain"),
                    "evidence": (p.get("evidence") or [])[:3], "fixes": fixes[:4]})
    return out[:5]


def ll_stage(step_dirs: list[str]) -> str:
    """The stage a LibreLane run is in, from the step folders it has made so far."""
    return next((label for marker, label in reversed(LL_STAGES) if any(marker in d for d in step_dirs)), "synthesis")


def _json(p: Path) -> dict:
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return {}


def ll_synth(run: Path) -> tuple[float | None, int | None]:
    """(cell area µm², cell count) after synthesis, from the synthesis step's state."""
    d = next(iter(sorted(run.glob("*-yosys-synthesis"))), None)
    m = _json(d / "state_out.json").get("metrics", {}) if d else {}
    n = m.get("design__instance__count")
    return m.get("design__instance__area"), int(n) if n is not None else None


def read_librelane(run: Path) -> dict:
    """Today's result keys from a finished LibreLane run (final/metrics.json). Missing -> None ("not run")."""
    m = _json(run / "final" / "metrics.json")
    corners = {}
    for c, pvt in LL_CORNERS.items():
        s, h = m.get(f"timing__setup__ws__corner:{pvt}"), m.get(f"timing__hold__ws__corner:{pvt}")
        corners[c] = None if s is None or h is None else {"setup": round(s, 3), "hold": round(h, 3)}
    classes = {k.split(":", 1)[1]: v for k, v in m.items() if k.startswith("design__instance__area__class:")}
    kl, mg = m.get("klayout__drc_error__count"), m.get("magic__drc_error__count")
    lvs = m.get("design__lvs_error__count")
    util = m.get("design__instance__utilization")
    rnd = lambda v: round(v, 3) if isinstance(v, (int, float)) else None
    tt = LL_CORNERS["tt"]
    return {
        "area_um2": rnd(m.get("design__instance__area__stdcell")),     # without fill, as ORFS's "Design area"
        "utilization_pct": round(util * 100, 1) if util is not None else None,
        "wns_ns": rnd(m.get(f"timing__setup__wns__corner:{tt}")),
        "tns_ns": rnd(m.get(f"timing__setup__tns__corner:{tt}")),
        "slack_ns": corners["tt"]["setup"] if corners["tt"] else None,
        "cells": ll_synth(run)[1],
        "drc_violations": m.get("route__drc_errors"),
        "antenna_violations": m.get("antenna__violating__nets"),
        "drc_deck_violations": None if kl is None or mg is None else kl + mg,      # KLayout and Magic, sky130 decks
        "lvs": None if lvs is None else lvs == 0,
        "xor_differences": m.get("design__xor_difference__count"),                 # Magic vs KLayout GDS
        "corners": corners if any(corners.values()) else None,
        "logic_area_um2": rnd(sum(v for k, v in classes.items() if k not in LL_NOT_LOGIC)) if classes else None,
    }


# one row of a LibreLane report_checks path: [fanout cap] slew delay time edge pin (cell); the net on the line below
_ROW = re.compile(r"(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+([\^v])\s+(\S+)\s+\((\S+)\)\s*$")
_NETLINE = re.compile(r"^\s*(\S+)\s+\(net\)\s*$")


def path_from_report(text: str) -> dict | None:
    """One OpenSTA path (LanEx timing.parse_report_checks path_text) in the ASIC panel's shape (api/routes/asic.py
    parse_path): stages from the startpoint on, so the clock tree before it isn't drawn as logic."""
    start = re.search(r"Startpoint:\s+(\S+)\s+\((.*?)\)", text)
    end = re.search(r"Endpoint:\s+(\S+)\s+\((.*?)\)", text)
    if not start:
        return None
    stages: list[dict] = []
    for line in text.partition("data arrival time")[0].splitlines():
        if m := _ROW.search(line):
            pin, kind = m.group(4), m.group(5)
            if not stages and pin != start.group(1) and not pin.startswith(start.group(1) + "/"):
                continue                      # clock source and clock tree, before the launching pin
            cell = {"in": "input port", "out": "output port"}.get(kind, kind.replace("sky130_fd_sc_hd__", ""))
            stages.append({"pin": pin, "cell": cell, "edge": "rise" if m.group(3) == "^" else "fall",
                           "delay": float(m.group(1)), "arrival": float(m.group(2)), "net": None})
        elif (n := _NETLINE.match(line)) and stages:
            stages[-1]["net"] = n.group(1)
    arrival = re.search(r"(-?\d+\.\d+)\s+data arrival time", text)
    slack = re.search(r"(-?\d+\.\d+)\s+slack \((MET|VIOLATED)\)", text)
    return {"startpoint": start.group(1), "startKind": start.group(2), "endpoint": end.group(1) if end else None,
            "endKind": end.group(2) if end else None, "stages": stages,
            "arrival": float(arrival.group(1)) if arrival else None, "slack": float(slack.group(1)) if slack else None,
            "met": bool(slack and slack.group(2) == "MET")}


def ll_timing(run: Path) -> dict:
    """Timing by stage (LanEx timing.sta_history) at the typical corner, every analysis having timed it, and the worst
    setup path after routing there, with LanEx's delay budget. Empty lists / None where the run didn't get that far."""
    from lanex import timing
    tt = LL_CORNERS["tt"]
    r3 = lambda v: round(v, 3) if isinstance(v, (int, float)) else None
    timeline = []
    for h in timing.sta_history(run):
        c = (h.get("corners") or {}).get(tt)
        if c:
            timeline.append({"when": h.get("when"), "signoff": bool(h.get("signoff")), "setup": r3(c.get("setup_ws")), "hold": r3(c.get("hold_ws"))})
    worst = None
    rpt = next(iter(sorted(run.glob(f"*-openroad-stapostpnr/{tt}/max.rpt"))), None)
    if rpt:
        paths = [p for p in timing.parse_report_checks(rpt.read_text(errors="replace")) if p.get("slack") is not None]
        if paths:
            p = min(paths, key=lambda x: x["slack"])
            worst = path_from_report(p.get("path_text") or "")
            if worst:
                b = timing.path_budget(p.get("path_text") or "") or {}
                worst["budget"] = {k: r3(b.get(k)) for k in ("launch", "io_in", "clk_q", "cells", "wires", "io_out", "setup", "capture", "period")} | {"levels": b.get("levels")}
    return {"timeline": timeline, "worst_path": worst}


CONTEXT = 2          # lines kept either side of a source line


def ll_sources(run: Path) -> dict[str, dict]:
    """Where each shown number came from, in the file LibreLane or the tool wrote (LanEx provenance: the exact line,
    never a guess): {result key: {file, line, text, writer, context: [[n, text], ...]}}. Kept with the results so the
    run folder can still be deleted. A number that can't be located has no entry (the site shows no link)."""
    from lanex import provenance
    out: dict[str, dict] = {}

    def keep(key: str, hit: dict) -> None:
        if not hit.get("ok") or not hit.get("line"):
            return
        try:
            with (run / hit["rel"]).open(errors="replace") as f:
                lines = f.read(provenance._MAX_BYTES).splitlines()
        except OSError:
            return
        n = hit["line"]
        out[key] = {"file": hit["rel"], "line": n, "text": hit["text"].strip()[:200], "writer": hit.get("writer"),
                    "context": [[i, lines[i - 1][:200]] for i in range(max(1, n - CONTEXT), min(len(lines), n + CONTEXT) + 1)]}

    metric = lambda key, m: keep(key, provenance.metric_provenance(run, m))
    tt = LL_CORNERS["tt"]
    sta = next(iter(sorted(run.glob(f"*-openroad-stapostpnr/{tt}/max.rpt"))), None)
    if sta:     # the worst path's own slack line, as OpenSTA printed it
        keep("slack_ns", provenance.report_provenance(run, sta.relative_to(run).as_posix(), "slack ("))
    else:
        metric("slack_ns", f"timing__setup__ws__corner:{tt}")
    for c, pvt in LL_CORNERS.items():
        metric(f"corners.{c}.setup", f"timing__setup__ws__corner:{pvt}")
        metric(f"corners.{c}.hold", f"timing__hold__ws__corner:{pvt}")
    metric("area_um2", "design__instance__area__stdcell")
    metric("drc_violations", "route__drc_errors")
    metric("drc_deck_violations.klayout", "klayout__drc_error__count")
    metric("drc_deck_violations.magic", "magic__drc_error__count")
    metric("antenna_violations", "antenna__violating__nets")
    lvs = next(iter(sorted(run.glob("*-netgen-lvs/reports/lvs.netgen.rpt"))), None)
    if lvs:     # Netgen prints a result per subcircuit; the last "Final result" is the one that counts
        keep("lvs", provenance.report_provenance(run, lvs.relative_to(run).as_posix(), "Final result", last=True))
    synth = next(iter(sorted(run.glob("*-yosys-synthesis"))), None)
    if synth:
        keep("cells", provenance.metric_provenance(run, "design__instance__count", step=synth.name))
    return out


def lec_script(top: str, synth_nl: str, final_nl: str, pdk_models: str) -> str:
    """Yosys equivalence check, synthesized netlist vs finished netlist (what ORFS's 6_final_lec_check proves).
    LibreLane's own Yosys.EQY compares RTL instead, needs make (missing from the image) and fails on sky130.
    opt_clean -purge drops the names of nets nothing needs, so far fewer internal nets are paired (gcd: 451 pairs, 1975
    without): timing repair restructures logic under kept net names, which gave gcd at 1.5 ns 57 false 'unproven'.
    Measured 2026-11-29: counter, gcd (10 and 1.5 ns), mul16 proven; one and2->or2 swap in gcd still caught."""
    read = lambda nl, name: (f"read_verilog -formal -sv {pdk_models} {nl}\nprep -flatten -top {top}\nasync2sync\nopt_clean -purge\n"
                             f"rename {top} {name}\ndesign -stash {name}\n")
    return (read(synth_nl, "gold") + read(final_nl, "gate") +
            "design -copy-from gold -as gold gold\ndesign -copy-from gate -as gate gate\n"
            "equiv_make gold gate equiv\nhierarchy -top equiv\nequiv_simple\nequiv_induct\nequiv_status -assert\n")


def read_lec(log: str) -> bool | None:
    """True when proven; anything else (unproven, timed out, crashed) is None, never False: unproven isn't 'differs'."""
    return True if "Equivalence successfully proven!" in log else None


def recovery(log: str, core_um: float, density: float) -> tuple[float, float] | None:
    """A changed (core size, density) worth one more try, or None."""
    if "PDN-0185" in log:
        return core_um * 1.5, density
    if "GRT-0116" in log or "GPL-0302" in log:
        return core_um * 1.3, max(0.4, density - 0.1)
    return None
