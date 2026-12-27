"""
C for the little RISC-V computer of /firmware (bitflow_frontend/lib/firmware/board.ts), which runs it on the CPU a
learner built. That CPU loads and stores whole words only, and the compiler assumes one that also does bytes. So
every byte has a second address on the board, four times its own, where it is a word by itself (the Cortex-M3 does the
same with bits), and words() turns the compiler's byte accesses into a shift and a word access there. GCC's own
library is treated the same way once, when the container is built (libwords.py).

    python -m api.firmware <folder>      makes what every build needs: start-up code and libraries, both ways
"""
from __future__ import annotations

import os
import re
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
READY = "/opt/firmware"                       # made by Dockerfile.api
P = "riscv64-unknown-elf-"
ARCH = ["-march=rv32i", "-mabi=ilp32"]
FLAGS = [*ARCH, "-Os", "-g", "-std=gnu17", "-ffreestanding", "-ffunction-sections", "-fdata-sections", "-mstrict-align",
         "-Wall", "-Wextra", "-fdiagnostics-color=never", "-fno-diagnostics-show-caret", "-ftabstop=1", "-iquote", HERE, "-I", HERE]
LINK = [*ARCH, "-nostdlib", "-nostartfiles", "-fno-use-linker-plugin", "-Wl,--gc-sections", "-Wl,--no-relax-gp", f"-T{HERE}/board.ld"]

# One way to match, however long the line: `,\s*(.*)` would try every split of a run of spaces, and people can write assembly.
_MEM = re.compile(r"^\s*(lb|lbu|lh|lhu|sb|sh)\s+(\w+)\s*,(.*)\((\w+)\)\s*(#.*)?$")


def words(asm: str) -> str:
    """Byte and half-word accesses as word accesses. gp is ours to use: the compiler never touches it."""
    out: list[str] = []
    for line in asm.splitlines():
        m = _MEM.match(line)
        if not m:
            out.append(line)
            continue
        op, reg, off, base, _ = m.groups()
        byte = op[1] == "b"
        out += [f"\taddi gp,{base},{off.strip() or 0}", f"\tslli gp,gp,{2 if byte else 1}",
                f"\t{'sw' if op[0] == 's' else 'lw'} {reg},0(gp)"]
        if op in ("lb", "lh"):                # the signed ones
            n = 24 if byte else 16
            out += [f"\tslli {reg},{reg},{n}", f"\tsrai {reg},{reg},{n}"]
    return "\n".join(out) + "\n"


def run(*args: str) -> str:
    """For our own files only. What people write goes through api.sandbox."""
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return r.stdout


def prepare(folder: str) -> str:
    """start.o, lib-bytes.o, lib-words.o and libwords.a, for the linker."""
    from api.firmware.libwords import rewrite

    os.makedirs(folder, exist_ok=True)
    run(P + "gcc", *ARCH, "-c", f"{HERE}/start.S", "-o", f"{folder}/start.o")
    run(P + "gcc", *FLAGS, "-S", f"{HERE}/lib.c", "-o", f"{folder}/lib.s")
    with open(f"{folder}/lib.s", encoding="utf-8") as f:
        asm = f.read()
    for kind, text in (("bytes", asm), ("words", words(asm))):
        with open(f"{folder}/lib.s", "w", encoding="utf-8") as f:
            f.write(text)
        run(P + "as", *ARCH, f"{folder}/lib.s", "-o", f"{folder}/lib-{kind}.o")
    os.remove(f"{folder}/lib.s")
    rewrite(run(P + "gcc", *ARCH, "-print-libgcc-file-name").strip(), f"{folder}/libwords.a")
    for name in os.listdir(folder):
        os.chmod(os.path.join(folder, name), 0o644)
    return folder


_made: str | None = None


def ready() -> str:
    """The folder prepare() filled: the container's, or on a developer's machine one made on first use."""
    global _made
    if os.path.exists(f"{READY}/libwords.a"):
        return READY
    if _made is None:
        _made = prepare(tempfile.mkdtemp(prefix="firmware_"))
        os.chmod(_made, 0o755)
    return _made
