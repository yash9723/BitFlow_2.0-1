"""SkyWater's two 1.8 V transistors at the typical corner, with every formula worked out: python tools/spice/models.py <sky130A of an installed PDK>,
which writes public/analog/models.bin (gzipped). The formulas only hold constants and the random spread between
transistors (MC_MM_SWITCH, 0 here as in the library's own `tt`), so nothing depends on the circuit any more and all transistors can share one set of models."""
import gzip, math, re, sys
ROOT = sys.argv[1]; P = ROOT + "/libs.ref/sky130_fd_pr/spice/sky130_fd_pr__"; text = lambda p: open(p, encoding="utf8").read()
env = {"mc_mm_switch": 0.0, "sqrt": math.sqrt, "agauss": lambda *a: 0.0, "l": 1.0, "w": 1.0, "mult": 1.0}
def number(s):
    m = re.fullmatch(r"([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(meg|[fpnumkgt])?", s.strip().lower())
    return float(m[1]) * {None: 1, "f": 1e-15, "p": 1e-12, "n": 1e-9, "u": 1e-6, "m": 1e-3, "k": 1e3, "meg": 1e6, "g": 1e9, "t": 1e12}[m[2]]
def value(s):
    s = s.strip().strip("{}'").lower()
    try: return number(s)
    except TypeError: return float(eval(s, {"__builtins__": {}}, env))
for p in [ROOT + "/libs.tech/ngspice/parameters/lod.spice", P + "nfet_01v8__mismatch.corner.spice", P + "pfet_01v8__mismatch.corner.spice", P + "pfet_01v8__tt.corner.spice"]:
    for k, v in re.findall(r"(\w+)\s*=\s*(\{[^}]*\}|[-+.\w]+)", re.sub(r"(?m)^\*.*$", "", text(p))): env[k.lower()] = value(v)
out = ["* SkyWater SKY130 nfet_01v8 and pfet_01v8, typical corner, formulas worked out. Copyright 2020 The SkyWater PDK Authors, Apache License 2.0; changed: names shortened, constants inserted."]; used = 0
for kind, short in (("nfet_01v8", "n"), ("pfet_01v8", "p")):
    body = re.sub(r"(?m)^\*.*\n", "", text(P + kind + "__tt.pm3.spice")); n = 0
    for m in re.finditer(r"(?m)^\.model sky130_fd_pr__" + kind + r"__model\.(\d+) (\w+)\n((?:\+.*\n)+)", body):
        params = re.findall(r"(\w+)\s*=\s*(\{[^}]*\}|[-+.\w]+)", m[3]); used += sum(v[0] == "{" for _, v in params); n += 1
        out.append(f".model {short}.{m[1]} {m[2]} " + "\n+ ".join(" ".join(f"{k}={value(v):.10g}" for k, v in params[i:i + 12]) for i in range(0, len(params), 12)))
    print(kind, n, "sizes", len(params), "numbers each", file=sys.stderr)
open("public/analog/models.bin", "wb").write(gzip.compress(("\n".join(out) + "\n").encode(), 9, mtime=0)); print(used, "formulas worked out", file=sys.stderr)
