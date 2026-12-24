"""layout/test_flow.py: checks for layout/flow.py (python layout/test_flow.py, or pytest)."""
import flow

COUNTER = """// counter
module counter (input clk, input rst, input en, output reg [7:0] q);
  always @(posedge clk) if (rst) q <= 0; else if (en) q <= q + 1;
endmodule"""


def bad(v, top="counter", clock="clk", p=10, plat="sky130hd"):
    return flow.check_request(v, top, clock, p, plat)


def test_request_checks():
    assert bad(COUNTER) == []
    assert flow.guess_clock(COUNTER, "counter") == "clk"
    assert flow.ports("module m #(parameter W=8) (a, b, c); endmodule", "m") == ["a", "b", "c"]
    assert any("include" in e for e in bad('`include "x.v"\n' + COUNTER))
    assert any("$readmemh" in e for e in bad(COUNTER.replace("endmodule", 'initial $readmemh("/etc/passwd", q);\nendmodule')))
    assert bad("// `include in a comment is fine\n" + COUNTER) == []
    hidden = 'module x; localparam A = "/*"; endmodule\n`include "/etc/passwd"\nmodule y; localparam B = "*/"; endmodule\n'
    assert any("include" in e for e in bad(hidden + COUNTER)), "a comment mark in a string hides nothing"
    assert any("macro" in e for e in bad("`define R readmemh\n" + COUNTER.replace("endmodule", "initial $`R(\"f\", q);\nendmodule")))
    assert any("no module" in e for e in bad(COUNTER, top="nope"))
    assert any("identifier" in e for e in bad(COUNTER, top="x; touch y"))
    assert any("no port" in e for e in bad(COUNTER, clock="clk2"))
    assert any("period" in e for e in bad(COUNTER, p=0.1))
    assert any("process" in e for e in bad(COUNTER, plat="tsmc5"))
    assert any("KB" in e for e in bad(COUNTER + " " * 100_001))


def test_ids_and_config():
    a = flow.job_id(COUNTER, "counter", "clk", 10, "sky130hd", "img@1")
    assert a == flow.job_id(COUNTER, "counter", "clk", 10.0, "sky130hd", "img@1") and a.isalnum() and len(a) == 24
    assert a != flow.job_id(COUNTER, "counter", "clk", 10, "sky130hd", "img@2"), "a new tool image is a new job"
    assert flow.die_for_area(339) == (80, 100), "small designs get the power-grid minimum"
    assert flow.die_for_area(20_000)[0] == 240
    cfg = flow.config_mk("counter", "sky130hd", 80)
    assert "DIE_AREA = 0 0 100 100" in cfg and "CORE_AREA = 10 10 90 90" in cfg
    assert "[get_ports clk]" in flow.sdc("clk", 10) and "delete_from_list" in flow.sdc("clk", 10)
    assert "get_ports" not in flow.sdc(None, 5).splitlines()[0], "combinational: a virtual clock"


def test_reports_and_errors():
    import pathlib, tempfile
    with tempfile.TemporaryDirectory() as t:
        rep, log = pathlib.Path(t, "reports/sky130hd/c/base"), pathlib.Path(t, "logs/sky130hd/c/base")
        rep.mkdir(parents=True); log.mkdir(parents=True)
        (log / "6_report.log").write_text("Design area 503 um^2 8% utilization.\n")
        (rep / "synth_stat.txt").write_text("      37  339.075       37  339.075 cells\n")
        (rep / "6_finish.rpt").write_text("wns max -1.26\ntns max -56.04\nworst slack max -1.26\n")
        r = flow.read_results(pathlib.Path(t), "sky130hd", "c")
        assert (r["area_um2"], r["utilization_pct"], r["cells"], r["wns_ns"], r["tns_ns"], r["slack_ns"]) == (503, 8, 37, -1.26, -56.04, -1.26), r
        (rep / "6_finish.rpt").write_text("wns max 0.00\ntns max 0.00\nworst slack max 8.95\n")   # met: wns clamps at 0
        assert flow.read_results(pathlib.Path(t), "sky130hd", "c")["slack_ns"] == 8.95
        # no route or LEC log yet: the checks read as not run, never as clean
        r = flow.read_results(pathlib.Path(t), "sky130hd", "c")
        assert (r["drc_violations"], r["antenna_violations"], r["lec"]) == (None, None, None), r
        # lines as written by the pinned ORFS image (counter run on the layout server, 2026-11-23)
        (log / "5_2_route.log").write_text("[INFO DRT-0199]   Number of violations = 1.\n[INFO ANT-0002] Found 3 net violations.\n"
                                           "[INFO DRT-0199]   Number of violations = 0.\n[INFO ANT-0002] Found 0 net violations.\n")
        (log / "6_final_lec_check.log").write_text("[2026-11-23 16:10:36.597] [miter_logger] [info] Circuits are IDENTICAL\n")
        (rep / "synth_stat.txt").write_text("      172 1.46E+03      172 1.46E+03 cells\n")
        r = flow.read_results(pathlib.Path(t), "sky130hd", "c")
        assert (r["drc_violations"], r["antenna_violations"], r["lec"], r["cells"]) == (0, 0, True, 172), r
        (log / "6_final_lec_check.log").write_text("[info] Circuits are NOT IDENTICAL\n")
        assert flow.read_results(pathlib.Path(t), "sky130hd", "c")["lec"] is False
    assert flow.worst_slack("OpenROAD v\nworst slack max -0.785\nworst slack min 0.352\n") == {"setup": -0.785, "hold": 0.352}
    assert flow.worst_slack("[ERROR ORD-2010] no technology has been read.\n") is None
    # logic_area.tcl output on the 4-bit counter layout (server, 2026-11-24)
    assert flow.logic_area("OpenROAD v\nlogic area 236.477 cells 25\n") == 236.477
    assert flow.logic_area("[ERROR ORD-0002] x\n") is None
    # KLayout DRC/LVS lines from the calibration runs (clean counter, then a broken copy)
    assert flow.read_klayout("    1.3s Total violations: 0\n", "INFO : Congratulations! Netlists match.\n") == {"drc_deck_violations": 0, "lvs": True}
    assert flow.read_klayout("    1.4s Total violations: 3\n", "ERROR : Netlists don't match\n") == {"drc_deck_violations": 3, "lvs": False}
    assert flow.read_klayout("", "make: klayout: No such file or directory\n") == {"drc_deck_violations": None, "lvs": None}
    assert flow.synth_area("   Chip area for module '\\counter': 339.075200\n") == 339.0752
    assert "power grid" in flow.explain("[ERROR PDN-0185] Insufficient width")
    assert flow.explain("ERROR: syntax error, unexpected TOK_ID").startswith("Synthesis failed")
    assert flow.recovery("[ERROR PDN-0185] x", 80, 0.6) == (120, 0.6)
    assert flow.recovery("[ERROR GRT-0116] x", 100, 0.6) == (130, 0.5)
    assert flow.recovery("something else", 80, 0.6) is None


def test_librelane():
    import json, pathlib, tempfile
    c = flow.ll_config("counter", "clk", 10, 80)
    assert c["DIE_AREA"] == [0, 0, 100, 100] and c["CORE_AREA"] == [10, 10, 90, 90] and c["FP_SIZING"] == "absolute"
    assert c["PNR_SDC_FILE"] == c["SIGNOFF_SDC_FILE"] == "dir::constraint.sdc" and "DIE_AREA" not in flow.ll_config("a", None, 5)
    assert flow.ll_stage([]) == "synthesis" and flow.ll_stage(["06-yosys-synthesis", "13-openroad-floorplan"]) == "floorplan"
    assert flow.ll_stage(["28-openroad-globalplacement", "35-openroad-cts"]) == "clock tree"
    assert flow.ll_stage(["39-openroad-globalrouting", "52-openroad-fillinsertion", "64-magic-drc"]) == "finishing"
    with tempfile.TemporaryDirectory() as t:
        run = pathlib.Path(t)
        assert flow.read_librelane(run)["lvs"] is None and flow.read_librelane(run)["corners"] is None, "no metrics: not run"
        (run / "06-yosys-synthesis").mkdir(); (run / "final").mkdir()
        (run / "06-yosys-synthesis" / "state_out.json").write_text(json.dumps({"metrics": {"design__instance__area": 171.4144, "design__instance__count": 14}}))
        # the 4-bit counter's final/metrics.json from LibreLane 3.0.4 (2026-11-29), the keys read
        m = {"design__instance__area": 6277.27, "design__instance__area__stdcell": 422.906, "design__instance__utilization": 0.0661,
             "design__instance__area__class:sequential_cell": 85.082, "design__instance__area__class:multi_input_combinational_cell": 86.333,
             "design__instance__area__class:fill_cell": 5854.36, "design__instance__area__class:tap_cell": 116.362,
             "design__instance__area__class:timing_repair_buffer": 60.058, "design__instance__area__class:clock_buffer": 75.072,
             "route__drc_errors": 0, "antenna__violating__nets": 0, "klayout__drc_error__count": 0, "magic__drc_error__count": 2,
             "design__lvs_error__count": 0, "design__xor_difference__count": 0, "timing__setup__wns__corner:nom_tt_025C_1v80": 0,
             "timing__setup__ws__corner:max_ss_100C_1v60": 6.334}
        for c, (s, h) in {"tt": (7.137, 0.482), "ss": (6.342, 1.006), "ff": (7.437, 0.3)}.items():
            m[f"timing__setup__ws__corner:{flow.LL_CORNERS[c]}"], m[f"timing__hold__ws__corner:{flow.LL_CORNERS[c]}"] = s, h
        (run / "final" / "metrics.json").write_text(json.dumps(m))
        r = flow.read_librelane(run)
        assert r["logic_area_um2"] == 306.545, "classes minus fill and taps, as logic_area.tcl"
        assert (r["area_um2"], r["utilization_pct"], r["cells"]) == (422.906, 6.6, 14)
        assert r["slack_ns"] == r["corners"]["tt"]["setup"] == 7.137, "typical corner, nominal RC; not the worst over corners"
        assert r["corners"]["ss"] == {"setup": 6.342, "hold": 1.006}
        assert (r["drc_violations"], r["antenna_violations"], r["drc_deck_violations"], r["lvs"]) == (0, 0, 2, True)
        assert flow.ll_synth(run) == (171.4144, 14)
    s = flow.lec_script("gcd", "/a/gcd.nl.v", "/b/gcd.nl.v", "/tmp/pdk.v")
    assert "rename gcd gold" in s and "rename gcd gate" in s and s.rstrip().endswith("equiv_status -assert")
    assert s.count("opt_clean -purge") == 2, "pair only ports and registers (timing repair reuses internal net names)"
    assert flow.read_lec("  Equivalence successfully proven!\n") is True
    assert flow.read_lec("ERROR: Found 66 unproven $equiv cells in 'equiv_status -assert'.\n") is None, "unproven is not 'differs'"
    assert flow.read_lec("") is None


def test_fix_sheet_and_overrides():
    import pathlib, tempfile
    import goldens
    from lanex import problems
    ok, errs = flow.check_overrides({"PL_TIMING_DRIVEN": "true", "DIE_AREA": "0 0 135 130", "SYNTH_STRATEGY": "DELAY 0", "GPL_CELL_PADDING": "2"})
    assert errs == [] and ok == {"PL_TIMING_DRIVEN": True, "DIE_AREA": 135, "SYNTH_STRATEGY": "DELAY 0", "GPL_CELL_PADDING": 2}, (ok, errs)
    _, errs = flow.check_overrides({"CLOCK_PERIOD": 5, "GPL_CELL_PADDING": 2.5, "FP_CORE_UTIL": 99, "SYNTH_STRATEGY": "FAST", "VERILOG_FILES": "/etc/passwd"})
    assert len(errs) == 5, errs
    assert flow.check_overrides({f"x{i}": 1 for i in range(7)})[1], "too many"
    assert flow.ll_core(171, {}) == 80 and flow.ll_core(171, {"DIE_AREA": 135}) == 115
    assert flow.ll_core(20_000, {"FP_CORE_UTIL": 20}) == 317, "lower utilization, bigger core"
    assert flow.ll_core(20_000, {"FP_CORE_UTIL": 15}) == 366, "under the cap: as asked"
    assert flow.ll_core(60_000, {"FP_CORE_UTIL": 15}) == 415 == flow.die_for_area(60_000)[0], "past the cap: BitFlow's own size"
    assert flow.ll_core(1_000, {"FP_CORE_UTIL": 15}) == 82 and flow.ll_core(200_000, {}) == 756, "no override: unchanged"
    assert flow.check_overrides({"DIE_AREA": "0 0 2000 2000"})[1] and flow.check_overrides({"FP_CORE_UTIL": 5})[1]
    c = flow.ll_config("gcd", "clk", 10, 115, {"PL_TIMING_DRIVEN": True, "DIE_AREA": 135, "FP_CORE_UTIL": 20})
    assert c["PL_TIMING_DRIVEN"] is True and c["DIE_AREA"] == [0, 0, 135, 135] and "FP_CORE_UTIL" not in c
    with tempfile.TemporaryDirectory() as t:     # the recorded gcd timing miss (goldens)
        sheet = flow.fix_sheet(problems.run_problems(goldens.unpack(goldens.DIR / "gcd_timing_miss.tgz", pathlib.Path(t))))
    assert sheet[0]["id"] == "timing-setup" and sheet[0]["severity"] == "fail" and sheet[0]["evidence"]
    fixes = {f["var"]: f for f in sheet[0]["fixes"]}
    assert fixes["CLOCK_PERIOD"]["apply"] and fixes["CLOCK_PERIOD"]["to"] == "6.4" and fixes["PL_TIMING_DRIVEN"]["apply"]
    assert all(f["var"] for p in sheet for f in p["fixes"]), "links into LanEx's own UI are dropped"
    assert flow.fix_sheet({"problems": []}) == [] and flow.fix_sheet({}) == []


def test_goldens():
    """Recorded LibreLane runs (goldens.py) still read as they did when recorded."""
    import json, pathlib, tempfile
    import goldens
    cases = sorted(goldens.DIR.glob("*.tgz"))
    assert cases, "no recorded runs in layout/tests/goldens"
    for tgz in cases:
        with tempfile.TemporaryDirectory() as t:
            got = goldens.snapshot(goldens.unpack(tgz, pathlib.Path(t)))
        want = json.loads(tgz.with_suffix(".json").read_text())
        for k in want:
            assert got[k] == want[k], f"{tgz.stem}: {k} changed\n  was {want[k]}\n  now {got[k]}"


def test_a_chip_tile_gets_its_square():
    """The Living Chip (bitflow_frontend/lib/chip) asks for this die, whatever the design's size."""
    ov, errs = flow.check_overrides({"DIE_AREA": "0 0 120 120"})
    assert not errs
    for area in (50.0, 3000.0, 8000.0):
        assert flow.ll_core(area, ov) == 100
        assert flow.ll_config("tile", "clk", 20.0, flow.ll_core(area, ov), ov)["DIE_AREA"] == [0, 0, 120, 120]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("layout flow: ok")
