"""manim/cmos_nand.py — the Academy's CMOS NAND video (ManimGX), rendered to public/academy/video/cmos-nand.mp4:

    manimgx render manim/cmos_nand.py -r 1280x720 --fps 30 --crf 26 -o public/academy/video/cmos-nand.mp4

Every number it shows comes from FACTS, which restates the transistor model in lib/analog/mos.ts and
lib/figures/cmos.ts (stepNand); scripts/academy-video.check.ts checks the two agree.
"""
import math

import manimgx as m

FACTS = {
    "vdd": 1.8, "vtn": 0.45, "vtp": 0.45, "kn": 200e-6, "kp": 80e-6,
    "wp": 1.05, "nand_wn": 0.84, "l": 0.15, "lam": 0.1, "load_ff": 20, "node_ff": 1.5,
}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG


def mos(kind: str, w: float, va: float, vg: float, vb: float) -> float:
    """Current from terminal a to terminal b, as lib/analog/mos.ts mosCurrent: square law, source picked by voltage."""
    f, n = FACTS, kind == "n"
    swap = va < vb if n else va > vb
    vd, vs = (vb, va) if swap else (va, vb)
    vov = vg - vs - f["vtn"] if n else vs - vg - f["vtp"]
    vds = vd - vs if n else vs - vd
    beta = (f["kn"] if n else f["kp"]) * w / f["l"]
    i = 0.0
    if vov > 0:
        i = beta * (vov * vds - vds * vds / 2) * (1 + f["lam"] * vds) if vds < vov else beta / 2 * vov * vov * (1 + f["lam"] * vds)
    return (-i if swap else i) if n else (i if swap else -i)


def step(v: float, x: float, a: float, b: float, ps: float) -> tuple[float, float]:
    """lib/figures/cmos.ts stepNand: two PMOS in parallel to the output, two NMOS in series out → x → ground."""
    f = FACTS
    n = max(1, math.ceil(ps / 0.25))
    dt = ps * 1e-12 / n
    for _ in range(n):
        ip = mos("p", f["wp"], f["vdd"], a, v) + mos("p", f["wp"], f["vdd"], b, v)
        i1 = mos("n", f["nand_wn"], v, a, x)
        i2 = mos("n", f["nand_wn"], x, b, 0.0)
        v = min(f["vdd"], max(0.0, v + (ip - i1) / (f["load_ff"] * 1e-15) * dt))
        x = min(f["vdd"], max(0.0, x + (i1 - i2) / (f["node_ff"] * 1e-15) * dt))
    return v, x


def fall() -> list[tuple[float, float, float, float]]:
    """A held high, B rising at 10 ps: (t, b, x, out) every half picosecond to 120 ps."""
    v, x = FACTS["vdd"], 0.0
    for _ in range(800):
        v, x = step(v, x, FACTS["vdd"], 0.0, 5)
    out = []
    for i in range(241):
        t = i / 2
        b = FACTS["vdd"] if t >= 10 else 0.0
        out.append((t, b, x, v))
        v, x = step(v, x, FACTS["vdd"], b, 0.5)
    return out


FALL = fall()
X0 = FALL[0][2]
T50 = next(t for t, _, _, v in FALL if v < FACTS["vdd"] / 2) - 10


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def ticks(axes: m.Axes, xs: list, ys: list, size: int = 24) -> m.VGroup:
    """Axis numbers in the scene's sans face (the default numbers are set in the math font)."""
    g = m.VGroup(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(v, 0), m.DOWN, buff=0.15) for v in xs])
    return g.add(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(0, v), m.LEFT, buff=0.15) for v in ys])


def transistor(kind: str) -> m.VGroup:
    channel = m.Line([0, -0.45, 0], [0, 0.45, 0], stroke_width=7, color=DIM)
    gate = m.Line([-0.22, -0.32, 0], [-0.22, 0.32, 0], stroke_width=4, color=INK)
    parts = [channel, gate]
    if kind == "p":
        parts.append(m.Circle(radius=0.09, color=INK, stroke_width=3).move_to([-0.36, 0, 0]))
    return m.VGroup(*parts)


def place(t: m.VGroup, x: float, y: float) -> m.VGroup:
    t.move_to([x, y, 0])
    return t.shift((x - t[0].get_center()[0]) * m.RIGHT)


def path(points: list, color: str = ON) -> m.VMobject:
    return m.VMobject(stroke_color=color, stroke_width=9, stroke_opacity=0.7).set_points_as_corners([[px, py, 0] for px, py in points])


class CmosNand(m.Scene):
    def construct(self) -> None:
        title = label("A CMOS NAND", 44).to_edge(m.UP, buff=0.45)
        sub = label("Low only when both inputs are high", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(0.8)
        self.play(m.FadeOut(sub))

        # ── the circuit: two PMOS in parallel, two NMOS in series ─────────────
        cx, top, bus, gnd = -3.4, 2.55, 0.85, -2.65
        pax, pbx, py, nay, nby, nx = cx - 1.1, cx + 1.1, 1.75, -0.05, -1.55, -0.8
        yx = cx + 2.4
        rails = m.VGroup(m.Line([cx - 1.7, top, 0], [cx + 1.7, top, 0], stroke_width=5, color=INK),
                         m.Line([cx - 1.0, gnd, 0], [cx + 1.0, gnd, 0], stroke_width=5, color=INK))
        pa, pb = place(transistor("p"), pax, py), place(transistor("p"), pbx, py)
        na, nb = place(transistor("n"), cx, nay), place(transistor("n"), cx, nby)
        seg = lambda a, b: m.Line([a[0], a[1], 0], [b[0], b[1], 0], color=INK)
        wires = m.VGroup(
            seg((pax, top), (pax, py + 0.45)), seg((pax, py - 0.45), (pax, bus)),
            seg((pbx, top), (pbx, py + 0.45)), seg((pbx, py - 0.45), (pbx, bus)),
            seg((pax, bus), (yx, bus)), seg((cx, bus), (cx, nay + 0.45)), seg((cx, nay - 0.45), (cx, nby + 0.45)),
            seg((cx, nby - 0.45), (cx, gnd)),
            seg((pax - 0.45, py), (pax - 0.85, py)), seg((pbx - 0.45, py), (pbx - 0.8, py)),
            seg((cx - 0.22, nay), (cx - 1.0, nay)), seg((cx - 0.22, nby), (cx - 1.0, nby)),
        )
        dots = m.VGroup(*[m.Dot([px_, py_, 0], radius=0.065, color=INK) for px_, py_ in [(cx, bus), (pbx, bus), (cx, nx)]])
        names = m.VGroup(
            label("VDD", 22).next_to([cx, top, 0], m.UP, buff=0.12), label("GND", 22).next_to([cx, gnd, 0], m.DOWN, buff=0.12),
            label("A", 26, INFO).next_to([pax - 0.85, py, 0], m.LEFT, buff=0.12), label("B", 26, INFO).next_to([pbx - 0.8, py, 0], m.LEFT, buff=0.12),
            label("A", 26, INFO).next_to([cx - 1.0, nay, 0], m.LEFT, buff=0.12), label("B", 26, INFO).next_to([cx - 1.0, nby, 0], m.LEFT, buff=0.12),
            label("Y", 26).next_to([yx, bus, 0], m.RIGHT, buff=0.12), label("x", 28, DIM).next_to([cx, nx, 0], m.RIGHT, buff=0.14),
            label("in parallel", 20, SOFT).next_to([pbx, py, 0], m.RIGHT, buff=0.35), label("in series", 20, SOFT).next_to([cx, (nay + nby) / 2, 0], m.RIGHT, buff=0.5),
        )
        circuit = m.VGroup(rails, pa, pb, na, nb, wires, dots, names)
        self.play(m.Create(rails), run_time=0.8)
        self.play(m.LaggedStart(m.Create(wires), m.FadeIn(pa), m.FadeIn(pb), m.FadeIn(na), m.FadeIn(nb), m.FadeIn(dots), lag_ratio=0.15), run_time=1.8)
        self.play(m.LaggedStart(*[m.FadeIn(t) for t in names], lag_ratio=0.08), run_time=1.4)

        # ── the truth table, one row at a time ────────────────────────────────
        cols = [2.0, 2.9, 3.8]
        head = m.VGroup(*[label(t, 30, SOFT, "mono").move_to([c, 2.0, 0]) for t, c in zip("ABY", cols)])
        rule = m.Line([1.6, 1.68, 0], [4.2, 1.68, 0], color=DIM, stroke_width=2)
        rows = [(0, 0), (0, 1), (1, 0), (1, 1)]
        ry = [1.25, 0.65, 0.05, -0.55]
        cells = m.VGroup(*[m.VGroup(label(str(a), 30, INK, "mono").move_to([cols[0], y, 0]), label(str(b), 30, INK, "mono").move_to([cols[1], y, 0]))
                           for (a, b), y in zip(rows, ry)])
        self.play(m.FadeIn(head), m.Create(rule), m.FadeIn(cells), run_time=1.0)

        notes = [
            "Both PMOS on: the output\njoins VDD",
            "B's NMOS is on, but A's\nblocks the way down: still 1",
            "A's NMOS is on, but B's\nblocks the way down: still 1",
            "Both NMOS on, both PMOS off:\nthe output drains to ground",
        ]
        up_a = [(pax, top), (pax, bus), (yx, bus)]
        up_b = [(pbx, top), (pbx, bus), (yx, bus)]
        down = [(yx, bus), (cx, bus), (cx, gnd)]
        box = m.Rectangle(width=2.9, height=0.52, color=INFO, stroke_width=2).move_to([2.9, ry[0], 0])
        note = label(notes[0], 22, SOFT).move_to([2.9, -1.75, 0])
        shown: list[m.Mobject] = []
        ys = m.VGroup()
        for i, ((a, b), y) in enumerate(zip(rows, ry)):
            high = not (a and b)
            lit = []
            if not a: lit.append(path(up_a))
            if not b: lit.append(path(up_b))
            if not high: lit.append(path(down))
            if a and not b: lit.append(path([(cx, bus), (cx, nx)], WARN))
            if b and not a: lit.append(path([(cx, nx), (cx, gnd)], WARN))
            colours = [pa[0].animate.set_color(DIM if a else ON), pb[0].animate.set_color(DIM if b else ON),
                       na[0].animate.set_color(ON if a else DIM), nb[0].animate.set_color(ON if b else DIM)]
            yv = label("1" if high else "0", 30, ON if high else WARN, "mono").move_to([cols[2], y, 0])
            ys.add(yv)
            new_note = label(notes[i], 22, SOFT).move_to([2.9, -1.75, 0])
            if i == 0:
                self.play(m.Create(box), *colours, m.FadeIn(note), run_time=0.8)
            else:
                self.play(box.animate.move_to([2.9, y, 0]), *colours, *[m.FadeOut(p) for p in shown], m.Transform(note, new_note), run_time=0.8)
            self.play(*[m.Create(p) for p in lit], m.FadeIn(yv, scale=1.3), run_time=0.9)
            shown = lit
            self.wait(1.6)

        # ── what the fall looks like, from the model ───────────────────────────
        self.play(*[m.FadeOut(p) for p in shown], m.FadeOut(head), m.FadeOut(rule), m.FadeOut(cells), m.FadeOut(ys), m.FadeOut(box), m.FadeOut(note), m.FadeOut(names[8]), m.FadeOut(names[9]),
                  na[0].animate.set_color(DIM), nb[0].animate.set_color(DIM), pa[0].animate.set_color(DIM), pb[0].animate.set_color(DIM), run_time=0.8)
        self.play(m.VGroup(*[o for o in circuit if o is not names], *[n for j, n in enumerate(names) if j < 8]).animate.scale(0.8).move_to([-4.55, -0.35, 0]), run_time=1.0)
        axes = m.Axes(x_range=[0, 120, 20], y_range=[0, 1.8, 0.6], x_length=6.4, y_length=3.7,
                      axis_config={"color": DIM}, tips=False).move_to([2.35, -0.15, 0])
        nums = ticks(axes, [20, 40, 60, 80, 100, 120], [0.6, 1.2, 1.8])
        xl = label("time (ps)", 22, SOFT).next_to(axes, m.DOWN, buff=0.6)
        yl = label("volts", 22, SOFT).rotate(m.PI / 2).next_to(axes, m.LEFT, buff=0.75)
        head2 = label("A high, B rises", 24, INK).next_to(axes, m.UP, buff=0.3).align_to(axes, m.LEFT)
        self.play(m.Create(axes), m.FadeIn(nums), m.FadeIn(xl), m.FadeIn(yl), m.FadeIn(head2), run_time=1.2)

        t = m.ValueTracker(0.0)

        def trace(k: int, colour: str, width: float) -> m.VMobject:
            now = max(t.get_value(), 0.5)
            pts = [axes.c2p(s[0], s[k]) for s in FALL if s[0] <= now]
            return m.VMobject(stroke_color=colour, stroke_width=width).set_points_as_corners(pts if len(pts) > 1 else pts * 2)

        tb, tx, ty = (m.always_redraw(lambda: trace(1, INFO, 3)), m.always_redraw(lambda: trace(2, WARN, 3)), m.always_redraw(lambda: trace(3, ON, 4)))
        lights = [(na[0], lambda: True), (pa[0], lambda: False), (nb[0], lambda: t.get_value() >= 10), (pb[0], lambda: t.get_value() < 10)]
        for chan, on in lights:
            chan.add_updater(lambda c, on=on: c.set_color(ON if on() else DIM))
        self.add(tb, tx, ty)
        self.play(t.animate.set_value(120), run_time=6, rate_func=m.linear)
        for chan, _ in lights:
            chan.clear_updaters()
        keys = m.VGroup(label("B", 22, INFO), label("node x", 22, WARN), label("output Y", 22, ON)).arrange(m.RIGHT, buff=0.45)
        keys.next_to(axes, m.UP, buff=0.3).align_to(axes, m.RIGHT)
        self.play(m.FadeIn(keys), run_time=0.6)
        half = m.DashedLine(axes.c2p(10 + T50, 0), axes.c2p(10 + T50, FACTS["vdd"] / 2), color=SOFT, stroke_width=2)
        tag = label(f"half way {T50:.0f} ps after B rises", 22, SOFT).next_to(axes.c2p(10 + T50, FACTS["vdd"] / 2), m.UR, buff=0.12)
        self.play(m.Create(half), m.FadeIn(tag), run_time=0.8)
        why = label(f"Node x empties first (it held {X0:.2f} V), then the output follows", 22, INK).to_edge(m.DOWN, buff=0.35)
        self.play(m.FadeIn(why, shift=0.2 * m.UP))
        self.wait(2.4)

        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.8)
        end = label("Parallel up, series down: low only when both are high.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
