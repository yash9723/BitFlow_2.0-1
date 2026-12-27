"""
tests/test_firmware.py — C for the little RISC-V computer (api/routes/firmware.py, api/firmware).

Whether the programs do the right thing is checked where they run, scripts/firmware.check.ts. Here: what comes out of the
compiler, what it says when something is wrong, and that no byte instruction is left for a CPU without them.
"""
from __future__ import annotations

import base64
import os
import shutil
import struct
import time

import jwt
import pytest
from fastapi.testclient import TestClient

TEST_JWT_SECRET = "test-secret-0123456789abcdef0123456789abcdef"
os.environ["JWT_SECRET"] = TEST_JWT_SECRET

from api.firmware import words  # noqa: E402
from api.main import create_app  # noqa: E402
from api.routes.firmware import explain_link, parse_messages  # noqa: E402

needs_gcc = pytest.mark.skipif(shutil.which("riscv64-unknown-elf-gcc") is None, reason="needs gcc-riscv64-unknown-elf")

BLINK = '#include "board.h"\nint main(void) {\n  while (1) {\n    LEDS ^= 1;\n    wait(TICKS_PER_SECOND / 2);\n  }\n}\n'
BYTES = ('#include "board.h"\nstatic char text[8] = "hello"; static int8_t low = -5; static uint16_t half = 9; float x = 2.5f;\n'
         'int main(void) { for (int i = 0; text[i]; i++) text[i] -= 32; low = (int8_t)(low * 3); half++; print(text); print_int(low + half);\n'
         '  print_int((int)(x * x)); print_int((int)(100000000000LL / (half + 1))); return 0; }\n')


@pytest.fixture(scope="module")
def client() -> TestClient:
    token = jwt.encode({"iss": "test", "exp": int(time.time()) + 60}, TEST_JWT_SECRET, algorithm="HS256")
    return TestClient(create_app(), raise_server_exceptions=False, headers={"Authorization": f"Bearer {token}"})


def opcodes(code: bytes):
    return [(w & 0x7F, (w >> 12) & 7) for (w,) in struct.iter_unpack("<I", code)]


def test_words_replaces_every_kind_of_byte_access():
    out = words("\tlbu a0,3(a1)\n\tlb\ta0, %lo(x+1)(a5)\n\tsh a2,0(sp)\n\tlw a3,4(sp)\n\tcall lbu\n")
    assert "\taddi gp,a1,3\n\tslli gp,gp,2\n\tlw a0,0(gp)" in out
    assert "\taddi gp,a5,%lo(x+1)\n\tslli gp,gp,2\n\tlw a0,0(gp)\n\tslli a0,a0,24\n\tsrai a0,a0,24" in out
    assert "\taddi gp,sp,0\n\tslli gp,gp,1\n\tsw a2,0(gp)" in out
    assert "\tlw a3,4(sp)\n\tcall lbu\n" in out


@pytest.mark.parametrize("line", ["lb a0," + " " * 300_000, "lb a0,0(a)" + " " * 300_000 + "x", "lb a0," + "(a" * 150_000, " " * 300_000 + "lb a0"])
def test_no_line_can_stall_the_server(line):
    start = time.monotonic()
    words(line)
    parse_messages("main.c:1:2: error: " + " [-W" * 75_000)
    assert time.monotonic() - start < 1


def test_messages_and_link_errors_are_read():
    out = "main.c: In function 'main':\nmain.c:4:3: error: 'x' undeclared (first use in this function)\nmain.c:4:3: note: each undeclared\nmain.c:9:1: warning: unused variable 'y' [-Wunused-variable]\n"
    assert parse_messages(out) == [{"line": 4, "col": 3, "severity": "error", "message": "'x' undeclared (first use in this function)"},
                                   {"line": 9, "col": 1, "severity": "warning", "message": "unused variable 'y'"}]
    assert explain_link("start.S: undefined reference to `main'") == "Every program needs a function called main."
    assert "blnk" in explain_link("main.c:3: undefined reference to `blnk'")
    assert explain_link("ld: region `CODE' overflowed by 120 bytes") == "The program is 120 bytes too big. 16,384 fit."


def build(client, source, **more):
    r = client.post("/firmware/build", json={"source": source, **more})
    assert r.status_code == 200, r.text
    return r.json()


@needs_gcc
class TestBuild:
    def test_a_small_program(self, client):
        r = build(client, BLINK)
        assert r["ok"] and r["messages"] == [] and r["size"][0] < 600 and r["size"][2] == 0
        assert {4, 5} <= {line for _, line in r["lines"]}, "every line of the loop has an address"

    @pytest.mark.parametrize("with_bytes", [False, True])
    def test_byte_instructions_only_where_asked(self, client, with_bytes):
        r = build(client, BYTES, bytes=with_bytes)
        assert r["ok"], r
        narrow = [f for op, f in opcodes(base64.b64decode(r["code"])) if op in (0x03, 0x23) and f != 2]
        assert bool(narrow) is with_bytes
        assert base64.b64decode(r["rom"]).find(b"hello") >= 0

    @pytest.mark.parametrize("source,says", [
        ('int main(void) { return x; }', "Line 1: 'x' undeclared"),
        ('int man(void) { return 0; }', "Every program needs a function called main."),
        ('void go(void); int main(void) { go(); }', "Nothing here is called go."),
        ('int a[9000]; int main(void) { return a[a[0]]; }', "The variables are"),
        ('int main(void) { __asm__("lbu a0,0(a0)\\n frobnicate"); }', "The assembly in this program isn't right."),
        ('#include <stdio.h>\nint main(void) { return 0; }', "Line 1: stdio.h: No such file"),
        ('#error stop\n', "Line 1: #error stop"),
        ('#include "board.h"\nint main(void) {\n  int on = 1\n  LEDS = on;\n}\n', "Line 4: expected ',' or ';' before 'LEDS'"),
        ('#include "board.h"\nint main(void) {\n  int on = 1;\n  on = !on\n  LEDS = on;\n}\n', "Line 4: expected ';' before 'LEDS'"),
    ])
    def test_what_it_says_when_something_is_wrong(self, client, source, says):
        r = build(client, source)
        assert not r["ok"] and r["error"].startswith(says), r["error"]

    def test_the_whole_library_is_there(self, client):
        r = build(client, 'volatile double d = 1.5; volatile float f = 2; volatile long long l = 7; volatile unsigned u = 3;\n'
                          'int main(void) { d = d * f / l + u; f = (float)(d - 0.25) * (int)f; l = l / u % 5 + (long long)f; u = (unsigned)d >> 1; return __builtin_popcount(u) + __builtin_ctz(u) + (d > f); }')
        assert r["ok"], r["error"]

    def test_written_assembly_gets_the_byte_treatment_too(self, client):
        r = build(client, 'int main(void) { int v; __asm__ volatile("lbu %0, 1(%1)" : "=r"(v) : "r"(0x30000000)); return v; }')
        assert r["ok"] and all(f == 2 for op, f in opcodes(base64.b64decode(r["code"])) if op in (0x03, 0x23))


def test_needs_a_token():
    anon = TestClient(create_app(), raise_server_exceptions=False)
    assert anon.post("/firmware/build", json={"source": BLINK}).status_code in (401, 403)
