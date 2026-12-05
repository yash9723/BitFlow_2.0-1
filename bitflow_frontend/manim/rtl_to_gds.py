"""manim/rtl_to_gds.py — the Academy's RTL-to-GDS video (ManimGX), rendered to public/academy/video/rtl-to-gds.mp4:

    manimgx render manim/rtl_to_gds.py RtlToGds -r 1280x720 --fps 30 --crf 26 -o public/academy/video/rtl-to-gds.mp4

The back half of the flow on the 2-bit counter of lib/figures/gantry.ts (the same layout Fig 25.1 plots): floorplan,
placement, clock tree, routing and signoff. The placement and every routed segment come from rtl_to_gds.json, which
scripts/academy-video.check.ts keeps equal to the model's layoutData(); FACTS restates its numbers, and the scene
asserts its own sums against them. Slight colour by layer, as in the figure: metal 1 blue, metal 2 amber, clock green.
"""
import json
import pathlib

import manimgx as m
import numpy as np

FACTS = {"rows": 3, "sites": 28, "cells": 5, "nets": 6, "used_sites": 51, "util_pct": 61,
         "signal_um": 34, "total_um": 49, "drc": 0, "lvs_opens": 0}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
CELL_FILL = "#141824"
m.config.background_color = BG

L = json.loads((pathlib.Path(__file__).parent / "rtl_to_gds.json").read_text())
CORE, CELLS, SEGS, VIAS = L["core"], L["cells"], L["segs"], L["vias"]
UM = 0.46 / CORE["sw"]   # µm per drawing unit: one 0.46 µm site is sw units


def wire_um(segs: list) -> float:
    """Routed length, overlapping pieces of one net on one track counted once (as gantry.ts wireUm)."""
    groups: dict = {}
    for s in segs:
        horiz = s["layer"] == "m1"
        key = (s["net"], s["layer"], round(s["a"][1] if horiz else s["a"][0], 3))
        lo, hi = sorted((s["a"][0], s["b"][0]) if horiz else (s["a"][1], s["b"][1]))
        groups.setdefault(key, []).append((lo, hi))
    total = 0.0
    for ivs in groups.values():
        ivs.sort()
        lo, hi = ivs[0]
        for a, b in ivs[1:]:
            if a > hi:
                total += hi - lo
                lo, hi = a, b
            else:
                hi = max(hi, b)
        total += hi - lo
    return total * UM


SIGNAL = [s for s in SEGS if not s["clock"]]
USED = sum(round(c["w"] / CORE["sw"]) for c in CELLS)
assert (CORE["rows"], CORE["sites"], len(CELLS)) == (FACTS["rows"], FACTS["sites"], FACTS["cells"])
assert len({s["net"] for s in SEGS}) == FACTS["nets"]
assert USED == FACTS["used_sites"] and round(100 * USED / (CORE["rows"] * CORE["sites"])) == FACTS["util_pct"]
assert round(wire_um(SIGNAL)) == FACTS["signal_um"] and round(wire_um(SEGS)) == FACTS["total_um"]

# ── layout: the core on the left, a panel of stages and numbers on the right ─
S, X0, Y0 = 0.118, -6.3, 2.45


def pt(x: float, y: float) -> np.ndarray:
    return np.array([X0 + x * S, Y0 - y * S, 0.0])


CW, CH, RH = CORE["w"], CORE["h"], CORE["rh"]
PANEL_X, NOTE_Y = 2.1, -3.3
STAGES = ["Floorplan", "Placement", "Clock tree", "Routing", "Signoff"]


def label(text: str, size: int = 24, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def cell_box(c: dict) -> m.VGroup:
    a, b = pt(c["site"] * CORE["sw"], c["row"] * RH + 0.05 * RH), pt(c["site"] * CORE["sw"] + c["w"], (c["row"] + 1) * RH - 0.05 * RH)
    clock = c["type"].startswith("clkbuf")
    box = m.Rectangle(width=b[0] - a[0], height=a[1] - b[1], stroke_color=ON if clock else SOFT, stroke_width=2,
                      fill_color=CELL_FILL, fill_opacity=1).move_to((a + b) / 2)
    name = label(c["type"], 14, ON if clock else SOFT, "mono")
    if name.width > box.width - 0.1:
        name.scale_to_fit_width(box.width - 0.12)
    name.move_to(box.get_top() + 0.17 * m.DOWN)
    return m.VGroup(box, name)


def seg_line(s: dict) -> m.Line:
    color = ON if s["clock"] else INFO if s["layer"] == "m1" else WARN
    return m.Line(pt(*s["a"]), pt(*s["b"]), color=color, stroke_width=3.2)


def via_dot(v: dict) -> m.Dot:
    return m.Dot(pt(*v["at"]), radius=0.045, color=ON if v["clock"] else INK)


class RtlToGds(m.Scene):
    def construct(self) -> None:
        title = label("From RTL to GDS", 44).to_edge(m.UP, buff=0.45)
        sub = label("The back half of the flow: from a netlist of cells to the shapes a fab prints", 24, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.4)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── the netlist: what synthesis hands over ───────────────────────────────
        boxes = {c["id"]: cell_box(c) for c in CELLS}
        order = ["ff0", "ff1", "inv", "xor", "clkbuf"]
        def bare(cid: str) -> m.VGroup:
            b = boxes[cid].copy()
            b[1].set_opacity(0)
            return b

        # Waiting cells: bare shapes in two rows, flip-flops on top; each grows into its slot when placed.
        queue = m.VGroup(*[bare(i) for i in order]).scale(0.45)
        m.VGroup(*queue[:2]).arrange(m.RIGHT, buff=0.15)
        m.VGroup(*queue[2:]).arrange(m.RIGHT, buff=0.15)
        m.VGroup(m.VGroup(*queue[:2]), m.VGroup(*queue[2:])).arrange(m.DOWN, buff=0.15, aligned_edge=m.LEFT).move_to([PANEL_X, -1.75, 0], aligned_edge=m.LEFT)
        intro = m.VGroup(*[bare(i) for i in order]).arrange(m.RIGHT, buff=0.3)
        if intro.width > 12.6:
            intro.scale_to_fit_width(12.6)
        intro.move_to([0, 0.5, 0])
        names = m.VGroup(*[label(next(c["type"] for c in CELLS if c["id"] == i), 20, ON if i == "clkbuf" else SOFT, "mono").next_to(b, m.DOWN, buff=0.18)
                           for i, b in zip(order, intro)])
        note = label("Synthesis gave a netlist: a 2-bit counter in five sky130 standard cells, joined by six nets", 21).move_to([0, NOTE_Y, 0])
        self.play(m.LaggedStart(*[m.FadeIn(m.VGroup(b, n), shift=0.2 * m.UP) for b, n in zip(intro, names)], lag_ratio=0.12), m.FadeIn(note), run_time=1.4)
        self.wait(2.6)

        # ── the panel: the five stages, and the numbers each one decides ──────────
        steps = m.VGroup(*[label(f"{i + 1}  {s}", 22, DIM, "mono") for i, s in enumerate(STAGES)]).arrange(m.DOWN, buff=0.2, aligned_edge=m.LEFT)
        steps.move_to([PANEL_X + 2.2, 1.6, 0]).align_to([PANEL_X, 0, 0], m.LEFT)
        stat = label(" ", 20, SOFT, "mono").move_to([PANEL_X, -0.15, 0], aligned_edge=m.LEFT)

        def stage(i: int, text: str, numbers: str) -> list:
            anims = [steps[j].animate.set_color(ON if j == i else SOFT if j < i else DIM) for j in range(len(STAGES))]
            new = label(numbers, 20, SOFT, "mono").move_to([PANEL_X, -0.15, 0], aligned_edge=m.LEFT)
            anims += [m.Transform(note, label(text, 21).move_to(note)), m.Transform(stat, new)]
            return anims

        self.play(m.ReplacementTransform(intro, queue), m.FadeOut(names), m.FadeIn(steps), m.FadeIn(stat), run_time=1.2)

        # ── floorplan: the core, its rows and the power rails between them ───────
        core = m.Rectangle(width=CW * S, height=CH * S, stroke_color=INK, stroke_width=2.5).move_to((pt(0, 0) + pt(CW, CH)) / 2)
        rails = m.VGroup(*[m.Line(pt(0, r * RH), pt(CW, r * RH), color=SOFT, stroke_width=2) for r in range(1, CORE["rows"])])
        ticks = m.VGroup(*[m.Line(pt(i * CORE["sw"], 0), pt(i * CORE["sw"], 0.9), color=DIM, stroke_width=1.5) for i in range(1, CORE["sites"])])
        power = m.VGroup(*[label("VDD" if r % 2 == 0 else "VSS", 17, WARN if r % 2 == 0 else INFO, "mono").next_to(pt(0, r * RH), m.LEFT, buff=0.12)
                           for r in range(CORE["rows"] + 1)])
        self.play(*stage(0, "Floorplan: three standard-cell rows of 28 sites each, with VDD and VSS rails between them",
                         "3 rows × 28 sites = 84"), m.Create(core), run_time=1.0)
        self.play(m.Create(rails), m.FadeIn(ticks), m.FadeIn(power), run_time=1.0)
        self.wait(2.8)

        # ── placement: each cell into a legal row slot ───────────────────────────
        self.play(*stage(1, "Placement: every cell snaps into a row slot, no overlaps, connected cells kept close", "cells 0 of 84 sites"), run_time=0.6)
        used = 0
        for i, cid in enumerate(order[:4]):
            used += round(next(c for c in CELLS if c["id"] == cid)["w"] / CORE["sw"])
            new = label(f"cells {used} of 84 sites", 20, SOFT, "mono").move_to(stat, aligned_edge=m.LEFT)
            self.play(m.ReplacementTransform(queue[i], boxes[cid]), m.Transform(stat, new), run_time=0.8)
        self.wait(0.6)

        # ── clock tree: a buffer, and the clock to both flip-flops ───────────────
        port = m.Dot(pt(*L["port"]), radius=0.07, color=ON)
        clk_tag = label("clk", 16, ON, "mono").next_to(port, m.LEFT, buff=0.12)
        self.play(*stage(2, "Clock tree: a clock buffer goes in, and the clock is routed from the input pin to both flip-flops",
                         "clkbuf_1 → 2 flip-flops"), m.FadeOut(power), m.FadeIn(port), m.FadeIn(clk_tag), run_time=0.7)
        self.play(m.ReplacementTransform(queue[4], boxes["clkbuf"]), run_time=0.8)
        self.play(m.Transform(note, label(f"All five placed: {USED} of 84 sites, {FACTS['util_pct']}% utilization. The rest is room for the router", 21).move_to(note)),
                  m.Transform(stat, label(f"utilization {FACTS['util_pct']}%", 20, ON, "mono").move_to(stat, aligned_edge=m.LEFT)), run_time=0.6)
        self.wait(2.2)
        pins = m.VGroup(*[m.Dot(pt(*p), radius=0.03, color=SOFT) for c in CELLS for p in c["pins"]])
        self.play(m.FadeIn(pins), *[boxes[c["id"]][1].animate.set_opacity(0) for c in CELLS],
                  m.Transform(note, label("The clock net: from the clk pin to the buffer, and from the buffer to both flip-flops", 21).move_to(note)), run_time=0.5)
        clock = [s for s in SEGS if s["clock"]]
        self.play(m.LaggedStart(*[m.Create(seg_line(s)) for s in clock], lag_ratio=0.6), run_time=1.8)
        self.play(m.FadeIn(m.VGroup(*[via_dot(v) for v in VIAS if v["clock"]])), run_time=0.3)
        self.wait(1.6)

        # ── routing: metal 1 along the rows, metal 2 across, a via at each bend ──
        self.play(*stage(3, "Routing: metal 1 (blue) runs along the rows, metal 2 (amber) across them, with a via at every bend",
                         "wire 0 µm"), run_time=0.6)
        done: list = []
        for net in dict.fromkeys(s["net"] for s in SIGNAL):
            mine = [s for s in SIGNAL if s["net"] == net]
            done += mine
            new = label(f"net {net} · wire {round(wire_um(done))} µm", 20, SOFT, "mono").move_to(stat, aligned_edge=m.LEFT)
            self.play(m.LaggedStart(*[m.Create(seg_line(s)) for s in mine], lag_ratio=0.7), m.Transform(stat, new), run_time=1.3)
            self.play(m.FadeIn(m.VGroup(*[via_dot(v) for v in VIAS if v["net"] == net])), run_time=0.25)
        self.play(m.Transform(stat, label(f"wire {FACTS['signal_um']} µm, {FACTS['total_um']} with clock", 20, ON, "mono").move_to(stat, aligned_edge=m.LEFT)), run_time=0.5)
        self.wait(2.0)

        # ── signoff: the checks ───────────────────────────────────────────────────
        checks = m.VGroup(label(f"DRC  {FACTS['drc']} violations", 20, ON, "mono"), label(f"LVS  {FACTS['lvs_opens']} opens, matches", 20, ON, "mono"))
        checks.arrange(m.DOWN, buff=0.14, aligned_edge=m.LEFT).move_to([PANEL_X, -0.3, 0], aligned_edge=m.LEFT)
        self.play(*stage(4, "Signoff: the design rule check finds no spacing errors, and the layout matches the netlist (LVS)", " "),
                  run_time=0.6)
        self.play(m.LaggedStart(*[m.FadeIn(c, shift=0.15 * m.RIGHT) for c in checks], lag_ratio=0.5), run_time=0.9)
        self.wait(2.6)

        # ── GDS: the shapes are the deliverable ───────────────────────────────────
        self.play(m.Transform(note, label("Stream out GDSII: these shapes, layer by layer, are what the fab prints", 21).move_to(note)),
                  m.FadeOut(ticks), m.FadeOut(pins), run_time=0.8)
        self.wait(2.6)
        self.play(*[m.FadeOut(mob) for mob in list(self.mobjects)], run_time=0.7)
        end = label("Floorplan, place, clock, route, sign off: RTL becomes GDS.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.8)
