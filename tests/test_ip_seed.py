"""
tests/test_ip_seed.py — every first-party IP block in ip/ (published to the BitFlow IP library) passes its own
testbenches under Icarus Verilog, the same simulator the check runs use. Each testbench prints ALL TESTS PASSED
only when every check in it held.
"""
import json
import os
import shutil
import subprocess

import pytest

ROOT = os.path.join(os.path.dirname(__file__), "..", "ip")
BLOCKS = sorted(d for d in os.listdir(ROOT) if os.path.isfile(os.path.join(ROOT, d, "bitflow.json"))) if os.path.isdir(ROOT) else []
needs_iverilog = pytest.mark.skipif(shutil.which("iverilog") is None, reason="iverilog not installed")


def test_there_are_seed_blocks():
    assert BLOCKS, "no ip/<name>/bitflow.json found"


@needs_iverilog
@pytest.mark.parametrize("block", BLOCKS)
def test_block_passes_its_testbenches(block, tmp_path):
    folder = os.path.join(ROOT, block)
    with open(os.path.join(folder, "bitflow.json"), encoding="utf-8") as f:
        manifest = json.load(f)
    assert manifest["tests"], f"{block} has no tests"
    sources = [os.path.join(folder, s) for s in manifest["sources"]]
    for t in manifest["tests"]:
        out = str(tmp_path / "sim.vvp")
        compiled = subprocess.run(["iverilog", "-g2012", "-Wall", "-o", out, *sources, os.path.join(folder, t["testbench"])],
                                  capture_output=True, text=True, timeout=60)
        assert compiled.returncode == 0, compiled.stderr
        ran = subprocess.run(["vvp", "-n", out], capture_output=True, text=True, timeout=60, cwd=tmp_path)
        assert "ALL TESTS PASSED" in ran.stdout and "FAIL" not in ran.stdout, f"{block} / {t['name']}:\n{ran.stdout}\n{ran.stderr}"
