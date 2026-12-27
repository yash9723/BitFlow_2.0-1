"""
GCC's own library (division, floating point) for a CPU that only has lw and sw. Members with byte loads are taken
apart (objdump), their byte loads become word loads (api.firmware.words), and they are assembled again. Every jump goes
by its relocation, so nothing depends on a distance that changed. Runs once, when the container is built.
"""
from __future__ import annotations

import os
import re
import tempfile

from api.firmware import ARCH, P, run, words

BYTE = re.compile(r"\t(lb|lbu|lh|lhu|sb|sh)\t")
INSN = re.compile(r"^\s*([0-9a-f]+):\t([0-9a-f]{8})\s+\t(\S+)(?:\t(.*?))?(?:\s+<.*>)?\s*(?:#.*)?$")
REL = re.compile(r"^([0-9a-f]{8})\s+[0-9a-f]+\s+R_RISCV_(\w+)\s+([0-9a-f]{8})\s+(\S*)")
SYM = re.compile(r"^\s*\d+: ([0-9a-f]{8})\s+\d+ (\w+)\s+(\w+)\s+\w+\s+(\S+) (\S+)$")
TEXT = re.compile(r"^\s*\[\s*(\d+)\] \.text\s")


def _name(s: str) -> str:
    return re.sub(r"[^\w.$+]", "_", s)


def _labels(o: str) -> tuple[dict[int, list[str]], list[str]]:
    text = next(m[1] for m in map(TEXT.match, run(P + "readelf", "-SW", o).splitlines()) if m)
    at: dict[int, list[str]] = {}
    shared = []
    for m in filter(None, map(SYM.match, run(P + "readelf", "-sW", o).splitlines())):
        if m[4] == text and m[2] != "SECTION" and not m[5].startswith("$"):
            at.setdefault(int(m[1], 16), []).append(_name(m[5]))
            if m[3] == "GLOBAL":
                shared.append(_name(m[5]))
    return at, shared


def _relocations(o: str) -> dict[int, tuple[str, str, int]]:
    out, inside = {}, False
    for line in run(P + "readelf", "-rW", o).splitlines():
        if line.startswith("Relocation section"):
            inside = "'.rela.text'" in line
        m = REL.match(line)
        if inside and m and m[2] != "RELAX":
            out[int(m[1], 16)] = (m[2], m[4], int(m[3], 16))
    return out


def convert(o: str) -> str:
    """One member as assembly, byte loads and all, before words()."""
    labels, shared = _labels(o)
    rel = _relocations(o)
    high = {at: r[1] for at, r in rel.items() if r[0] == "PCREL_HI20"}     # the other half of a pair only names its auipc
    out = ["\t.option norvc", "\t.text"] + [f"\t.globl {g}\n\t.type {g},@function" for g in shared]
    end = 0
    for m in filter(None, map(INSN.match, run(P + "objdump", "-d", "-M", "no-aliases", "-j", ".text", o).splitlines())):
        at, raw, op, args = int(m[1], 16), m[2], m[3], m[4] or ""
        end = at + 4
        out += [f"{x}:" for x in labels.get(at, [])]
        kind, to, value = rel.get(at, ("", "", 0))
        to = _name(high[value] if kind.startswith("PCREL_LO") else to)
        kind = kind.replace("PCREL_", "")
        first, _, rest = args.partition(",")
        if kind in ("BRANCH", "JAL"):
            out.append(f"\t{op}\t{args.rsplit(',', 1)[0]},{to}")
        elif kind in ("CALL", "CALL_PLT"):
            out.append(f"\t.reloc ., R_RISCV_CALL_PLT, {to}\n\t.word 0x{raw}")
        elif kind == "HI20":                                               # everything has a fixed address: lui will do
            out.append(f"\tlui\t{first},%hi({to})")
        elif kind == "LO12_I" and op == "addi":
            out.append(f"\taddi\t{first},{rest.split(',')[0]},%lo({to})")
        elif kind in ("LO12_I", "LO12_S"):
            out.append(f"\t{op}\t{first},%lo({to}){rest[rest.index('('):]}")
        elif kind:
            raise RuntimeError(f"{o}: a relocation nobody expected, {kind}")
        elif BYTE.search(f"\t{op}\t"):
            out.append(f"\t{op}\t{args}")
        else:
            out.append(f"\t.word 0x{raw}")
    return "\n".join(out + [f"{x}:" for x in labels.get(end, [])]) + "\n"


def _has_bytes(o: str) -> bool:
    return bool(BYTE.search(run(P + "objdump", "-d", "-M", "no-aliases", o)))


def rewrite(lib: str, dst: str) -> list[str]:
    """Writes `dst`, and returns the members left out: 128-bit numbers and exceptions, which have tables of their own."""
    lib, dst, home, left = os.path.abspath(lib), os.path.abspath(dst), os.getcwd(), []
    with tempfile.TemporaryDirectory() as d:
        os.chdir(d)
        try:
            run(P + "ar", "x", lib)
            for o in sorted(os.listdir(".")):
                if not _has_bytes(o):
                    continue
                if re.search(r"^\s*\d+ \.(?:rodata|data|bss)\S*\s+(?!\s|0{8})", run(P + "objdump", "-h", o), re.M):
                    os.remove(o)
                    left.append(o)
                    continue
                with open("x.s", "w", encoding="utf-8") as f:
                    f.write(words(convert(o)))
                run(P + "as", *ARCH, "x.s", "-o", o)
                os.remove("x.s")
                if _has_bytes(o):
                    raise RuntimeError(f"{o} still has byte accesses")
            if os.path.exists(dst):
                os.remove(dst)
            run(P + "ar", "rcs", dst, *sorted(os.listdir(".")))
        finally:
            os.chdir(home)
    return left
