"""
routes/firmware.py — C for the little RISC-V computer of /firmware.

  POST /firmware/build  {source, bytes?} -> {ok: true, code, rom, size: [code, rom, ram], messages, lines}
                                          | {ok: false, error, messages}

`code` and `rom` are base64: what goes into the program memory, and the constants beside it. `bytes` is for a computer
with a byte unit; without it no byte instruction is left in the program (api/firmware/__init__.py). `lines` is
[address, line] for main.c. Nothing is run here: the program runs in the browser, or on the site's server for a grade.
The compiler runs under the same limits as everything else (sandbox._run_limited), with its own small pool.
"""

from __future__ import annotations

import asyncio
import base64
import os
import re
import struct
import subprocess

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from api.firmware import ARCH, FLAGS, LINK, P, ready, words
from api.jwt_auth import verify_jwt
from api.sandbox import _run_limited
from api.utils import check_source_size, cleanup_workspace, create_workspace

router = APIRouter(prefix="/firmware", tags=["Firmware"])

TIMEOUT_SECONDS = 10
MAX_SOURCE_BYTES = 64 * 1024
MAX_MESSAGES = 40
MAX_LINE = 600                         # of a message; the rest of a longer one is cut off
MAX_ASSEMBLY_BYTES = 4 * 1024 * 1024   # macros can make a short program endless
CODE_BYTES = ROM_BYTES = 16 * 1024
RAM_BYTES = 8 * 1024

_slots = asyncio.Semaphore(2)

# main.c:5:3: error: 'x' undeclared (first use in this function)
_MESSAGE = re.compile(r"^main\.c:(\d+):(?:(\d+):)? (fatal error|error|warning): (.*?)(?: \[-W[^\]]*\])?$")
_MISSING = re.compile(r"undefined reference to [`'](\w+)'")
_FULL = re.compile(r"region [`'](\w+)' overflowed by (\d+) bytes")
_LINE = re.compile(r"^main\.c\s+(\d+)\s+(0x[0-9a-f]+|0)\b")


class BuildRequest(BaseModel):
    source: str = Field(..., min_length=1)
    bytes: bool = Field(False, description="The computer has a byte unit: keep lb, sb and the like.")


def parse_messages(output: str) -> list[dict]:
    """GCC's lines about main.c. The "each undeclared identifier..." note and the like are left out."""
    out: list[dict] = []
    for line in output.splitlines():
        m = _MESSAGE.match(line[:MAX_LINE])
        if m:
            out.append({"line": int(m[1]), "col": int(m[2] or 1), "severity": "warning" if m[3] == "warning" else "error",
                        "message": m[4].replace("\u2018", "'").replace("\u2019", "'")})
    return out[:MAX_MESSAGES]


def explain_link(output: str) -> str:
    """What the linker complains about, for someone who has never met one."""
    missing = sorted(set(_MISSING.findall(output)))
    if "main" in missing:
        return "Every program needs a function called main."
    if missing:
        return f"Nothing here is called {' or '.join(missing[:4])}. It's used, but never written."
    full = _FULL.search(output)
    if full:
        what = {"CODE": ("program", CODE_BYTES), "ROM": ("constants", ROM_BYTES), "RAM": ("variables", RAM_BYTES)}.get(full[1], ("program", CODE_BYTES))
        return f"The {what[0]} are {full[2]} bytes too big. {what[1]:,} fit." if what[0] != "program" else f"The program is {full[2]} bytes too big. {what[1]:,} fit."
    lines = [x for x in output.splitlines() if x.strip()]
    return "\n".join(lines[-6:])[:800] or "The program couldn't be put together."


def _read(path: str) -> bytes:
    if not os.path.exists(path):
        return b""
    with open(path, "rb") as f:
        return f.read()


def build_sync(source: str, with_bytes: bool) -> dict:
    tmpdir, _ = create_workspace()

    def step(*cmd: str) -> tuple[int, str]:
        rc, out = _run_limited(list(cmd), cwd=tmpdir, timeout=TIMEOUT_SECONDS, extra_env={"TMPDIR": tmpdir, "LC_ALL": "C"})
        return rc, out.replace(tmpdir + os.sep, "")

    try:
        kit = ready()
        with open(os.path.join(tmpdir, "main.c"), "w", encoding="utf-8") as f:
            f.write(source)
        os.chmod(os.path.join(tmpdir, "main.c"), 0o644)
        rc, out = step(P + "gcc", *FLAGS, "-S", "main.c", "-o", "main.s")
        messages = parse_messages(out)
        if rc != 0:
            first = next((m for m in messages if m["severity"] == "error"), None)
            return {"ok": False, "error": f"Line {first['line']}: {first['message']}" if first else out.strip()[-800:] or "The compiler stopped.", "messages": messages}
        if os.path.getsize(os.path.join(tmpdir, "main.s")) > MAX_ASSEMBLY_BYTES:
            return {"ok": False, "error": "This program is far too big for the board.", "messages": messages}
        if not with_bytes:
            with open(os.path.join(tmpdir, "main.s"), encoding="utf-8", errors="replace") as f:
                asm = words(f.read())
            with open(os.path.join(tmpdir, "words.s"), "w", encoding="utf-8") as f:
                f.write(asm)
        rc, out = step(P + "as", *ARCH, "main.s" if with_bytes else "words.s", "-o", "main.o")
        if rc != 0:                                                        # only assembly written by hand can do this
            return {"ok": False, "error": "The assembly in this program isn't right.\n" + out.strip()[-800:], "messages": messages}
        libs = ["-lgcc"] if with_bytes else [f"{kit}/libwords.a"]
        rc, out = step(P + "gcc", *LINK, f"{kit}/start.o", "main.o", f"{kit}/lib-{'bytes' if with_bytes else 'words'}.o", *libs, "-o", "a.elf")
        if rc != 0:
            return {"ok": False, "error": explain_link(out), "messages": messages}
        step(P + "objcopy", "-O", "binary", "-j", ".text", "a.elf", "code.bin")
        step(P + "objcopy", "-O", "binary", "-j", ".rodata", "-j", ".data", "a.elf", "rom.bin")
        _rc, table = step(P + "objdump", "--dwarf=decodedline", "a.elf")
        _rc, parts = step(P + "objdump", "-h", "a.elf")
        code, rom = _read(os.path.join(tmpdir, "code.bin")), _read(os.path.join(tmpdir, "rom.bin"))
        if not code:
            return {"ok": False, "error": "The program came out empty.", "messages": messages}
        if not with_bytes:
            left = [i * 4 for i, (w,) in enumerate(struct.iter_unpack("<I", code)) if w & 0x7F in (0x03, 0x23) and (w >> 12) & 7 != 2]
            if left:
                return {"ok": False, "error": "This program has byte instructions the compiler can't replace, probably in assembly written by hand.", "messages": messages}
        ram = sum(int(m[1], 16) for m in re.finditer(r"^\s*\d+ \.(?:data|bss)\s+([0-9a-f]{8})", parts, re.M))
        lines = [[int(m[2], 16), int(m[1])] for m in filter(None, map(_LINE.match, table.splitlines()))]
        return {"ok": True, "code": base64.b64encode(code).decode(), "rom": base64.b64encode(rom).decode(),
                "size": [len(code), len(rom), ram], "messages": messages, "lines": lines}
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"The compiler took more than {TIMEOUT_SECONDS} seconds, so it was stopped.", "messages": []}
    except FileNotFoundError:
        return {"ok": False, "error": "C isn't available (the RISC-V compiler is not installed on the server).", "messages": []}
    finally:
        cleanup_workspace(tmpdir)


@router.post("/build", dependencies=[Depends(verify_jwt)], summary="Compile C for the little RISC-V computer")
async def build(body: BuildRequest) -> dict:
    check_source_size(body.source, MAX_SOURCE_BYTES, "main.c")
    async with _slots:
        return await asyncio.to_thread(build_sync, body.source, body.bytes)
