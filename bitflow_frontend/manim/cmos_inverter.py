"""manim/cmos_inverter.py — the Academy's CMOS inverter video (ManimGX), rendered to
public/academy/video/cmos-inverter.mp4:

    manimgx render manim/cmos_inverter.py -r 1280x720 --fps 30 -o public/academy/video/cmos-inverter.mp4

Every number it shows comes from FACTS, which restates the transistor model in lib/analog/mos.ts and
lib/figures/cmos.ts; scripts/academy-video.check.ts checks the two agree.
"""
import manimgx as m

FACTS = {
    "vdd": 1.8, "vtn": 0.45, "vtp": 0.45, "kn": 200e-6, "kp": 80e-6,
    "wn": 0.42, "wp": 1.05, "l": 0.15, "lam": 0.1,
}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG


def ids(kind: str, vg: float, vd: float, vs: float) -> float:
    """Square-law drain current, d → s for NMOS (source the lower end), s → d for PMOS."""
    f = FACTS
    n = kind == "n"
    if n:
        vov, vds, k, w = vg - vs - f["vtn"], vd - vs, f["kn"], f["wn"]
    else:
        vov, vds, k, w = vs - vg - f["vtp"], vs - vd, f["kp"], f["wp"]
    if vov <= 0 or vds <= 0:
        return 0.0
    beta = k * w / f["l"]
    if vds < vov:
        return beta * (vov * vds - vds * vds / 2) * (1 + f["lam"] * vds)
    return beta / 2 * vov * vov * (1 + f["lam"] * vds)


def settle(vin: float) -> tuple[float, float]:
    """DC output and supply current: the vout where the PMOS supplies what the NMOS sinks."""
    lo, hi = 0.0, FACTS["vdd"]
    for _ in range(60):
        mid = (lo + hi) / 2
        if ids("p", vin, mid, FACTS["vdd"]) > ids("n", vin, mid, 0.0):
            lo = mid
        else:
            hi = mid
    v = (lo + hi) / 2
    return v, ids("n", vin, v, 0.0)


VTC = [(i / 180 * FACTS["vdd"], *settle(i / 180 * FACTS["vdd"])) for i in range(181)]
PEAK_UA = max(i for _, _, i in VTC) * 1e6
VM = min(VTC, key=lambda p: abs(p[0] - p[1]))[0]


def label(text: str, size: int = 26, color: str = INK) -> m.Text:
    return m.Text(text, font_size=size, color=color, font="sans")


def ticks(axes: m.Axes, xs: list, ys: list, size: int = 24) -> m.VGroup:
    """Axis numbers in the scene's sans face (the default numbers are set in the math font)."""
    g = m.VGroup(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(v, 0), m.DOWN, buff=0.15) for v in xs])
    return g.add(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(0, v), m.LEFT, buff=0.15) for v in ys])


def transistor(kind: str) -> m.VGroup:
    """A MOSFET drawn as its symbol: channel bar, gate plate, and a bubble on the PMOS gate."""
    channel = m.Line([0, -0.45, 0], [0, 0.45, 0], stroke_width=7, color=DIM)
    gate = m.Line([-0.22, -0.32, 0], [-0.22, 0.32, 0], stroke_width=4, color=INK)
    parts = [channel, gate]
    if kind == "p":
        parts.append(m.Circle(radius=0.09, color=INK, stroke_width=3).move_to([-0.36, 0, 0]))
    return m.VGroup(*parts)


def place(t: m.VGroup, x: float, y: float) -> m.VGroup:
    """Put a transistor so its channel sits on the vertical wire at x."""
    t.move_to([x, y, 0])
    return t.shift((x - t[0].get_center()[0]) * m.RIGHT)


class CmosInverter(m.Scene):
    def construct(self) -> None:
        title = label("A CMOS inverter", 44).to_edge(m.UP, buff=0.5)
        sub = label("Two transistors that never agree", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(0.6)
        self.play(m.FadeOut(sub))

        # ── the circuit ─────────────────────────────────────────────────────
        cx = -3.2
        vdd = m.Line([cx - 1, 2.3, 0], [cx + 1, 2.3, 0], stroke_width=5, color=INK)
        gnd = m.Line([cx - 1, -2.3, 0], [cx + 1, -2.3, 0], stroke_width=5, color=INK)
        p = place(transistor("p"), cx, 1.1)
        n = place(transistor("n"), cx, -1.1)
        wires = m.VGroup(
            m.Line([cx, 2.3, 0], [cx, 1.55, 0], color=INK), m.Line([cx, 0.65, 0], [cx, -0.65, 0], color=INK),
            m.Line([cx, -1.55, 0], [cx, -2.3, 0], color=INK),
            m.Line([cx - 0.5, 1.1, 0], [cx - 1.3, 1.1, 0], color=INK), m.Line([cx - 0.22, -1.1, 0], [cx - 1.3, -1.1, 0], color=INK),
            m.Line([cx - 1.3, 1.1, 0], [cx - 1.3, -1.1, 0], color=INK), m.Line([cx - 1.3, 0, 0], [cx - 2.2, 0, 0], color=INK),
            m.Line([cx, 0, 0], [cx + 1.6, 0, 0], color=INK),
        )
        out_dot = m.Dot([cx, 0, 0], radius=0.07, color=INK)
        names = m.VGroup(
            label("VDD", 22).next_to(vdd, m.UP, buff=0.12), label("GND", 22).next_to(gnd, m.DOWN, buff=0.12),
            label("PMOS", 22, SOFT).next_to(p, m.RIGHT, buff=0.3), label("NMOS", 22, SOFT).next_to(n, m.RIGHT, buff=0.3),
            label("A", 26).next_to([cx - 2.2, 0, 0], m.LEFT, buff=0.15), label("Y", 26).next_to([cx + 1.6, 0, 0], m.RIGHT, buff=0.15),
        )
        circuit = m.VGroup(vdd, gnd, p, n, wires, out_dot, names)
        self.play(m.Create(vdd), m.Create(gnd), run_time=0.8)
        self.play(m.LaggedStart(m.Create(wires), m.FadeIn(p), m.FadeIn(n), m.FadeIn(out_dot), lag_ratio=0.2), run_time=1.6)
        self.play(m.LaggedStart(*[m.FadeIn(t) for t in names], lag_ratio=0.12), run_time=1.2)

        ain = label("A = 0", 30, INFO).move_to([3.3, 0.6, 0])
        yout = label("Y = 1", 30, ON).move_to([3.3, -0.2, 0])

        def path(points: list, color: str) -> m.VMobject:
            return m.VMobject(stroke_color=color, stroke_width=9, stroke_opacity=0.7).set_points_as_corners(points)

        up = path([[cx, 2.3, 0], [cx, 0, 0], [cx + 1.6, 0, 0]], ON)
        down = path([[cx + 1.6, 0, 0], [cx, 0, 0], [cx, -2.3, 0]], ON)

        # ── input low: the PMOS conducts, the output is pulled up ─────────────
        self.play(m.FadeIn(ain), p[0].animate.set_color(ON), run_time=0.8)
        self.play(m.Create(up), m.FadeIn(yout), run_time=1.0)
        note1 = label("Input low: the PMOS is on,\nthe output joins VDD", 24, SOFT).move_to([3.3, -1.6, 0])
        self.play(m.FadeIn(note1))
        self.wait(1.6)

        # ── input high: the NMOS conducts, the output is pulled down ──────────
        ain2 = label("A = 1", 30, INFO).move_to(ain)
        yout2 = label("Y = 0", 30, ON).move_to(yout)
        note2 = label("Input high: the NMOS is on,\nthe output joins ground", 24, SOFT).move_to(note1)
        self.play(m.FadeOut(up), p[0].animate.set_color(DIM), n[0].animate.set_color(ON),
                  m.Transform(ain, ain2), m.Transform(yout, yout2), m.Transform(note1, note2), run_time=1.0)
        self.play(m.Create(down), run_time=1.0)
        self.wait(1.6)
        self.play(m.FadeOut(down), m.FadeOut(ain), m.FadeOut(yout), m.FadeOut(note1), n[0].animate.set_color(DIM))

        # ── the transfer curve, traced live ───────────────────────────────────
        self.play(circuit.animate.scale(0.8).move_to([-4.5, -0.4, 0]), run_time=1.0)
        axes = m.Axes(x_range=[0, 1.8, 0.6], y_range=[0, 1.8, 0.6], x_length=5.4, y_length=4.2,
                      axis_config={"color": DIM},
                      tips=False).move_to([2.2, -0.2, 0])
        nums = ticks(axes, [0.6, 1.2, 1.8], [0.6, 1.2, 1.8])
        xl = label("input A (V)", 22, SOFT).next_to(axes, m.DOWN, buff=0.6)
        yl = label("output Y (V)", 22, SOFT).rotate(m.PI / 2).next_to(axes, m.LEFT, buff=0.75)
        self.play(m.Create(axes), m.FadeIn(nums), m.FadeIn(xl), m.FadeIn(yl), run_time=1.2)

        vin = m.ValueTracker(0.0)

        def out_of(v: float) -> float:
            x = min(max(v / FACTS["vdd"] * 180, 0), 180)
            i = min(int(x), 179)
            return VTC[i][1] + (VTC[i + 1][1] - VTC[i][1]) * (x - i)

        def traced() -> m.VMobject:
            v = max(vin.get_value(), 0.001)
            pts = [axes.c2p(x, o) for x, o, _ in VTC if x <= v] + [axes.c2p(v, out_of(v))]
            return m.VMobject(stroke_color=INFO, stroke_width=4).set_points_as_corners(pts if len(pts) > 1 else pts * 2)

        curve = m.always_redraw(traced)
        dot = m.always_redraw(lambda: m.Dot(axes.c2p(vin.get_value(), out_of(vin.get_value())), radius=0.08, color=WARN))
        p[0].add_updater(lambda c: c.set_color(ON if vin.get_value() < FACTS["vdd"] - FACTS["vtp"] else DIM))
        n[0].add_updater(lambda c: c.set_color(ON if vin.get_value() > FACTS["vtn"] else DIM))
        self.add(curve, dot)
        self.play(vin.animate.set_value(FACTS["vdd"]), run_time=6, rate_func=m.linear)
        p[0].clear_updaters()
        n[0].clear_updaters()

        vm_line = m.DashedLine(axes.c2p(VM, 0), axes.c2p(VM, VM), color=WARN, stroke_width=2)
        vm_tag = label(f"switches at {VM:.2f} V", 22, WARN).next_to(axes.c2p(VM + 0.12, 1.62), m.RIGHT, buff=0)
        self.play(m.Create(vm_line), m.FadeIn(vm_tag))
        self.wait(1.4)

        # ── the current that flows only while switching ───────────────────────
        cur = m.VMobject(stroke_color=ON, stroke_width=3).set_points_as_corners([axes.c2p(x, i * 1e6 / PEAK_UA * 1.2) for x, _, i in VTC])
        cur_tag = label(f"green: current from VDD, peak {PEAK_UA:.0f} µA", 22, ON).next_to(axes, m.UP, buff=0.2).align_to(axes, m.RIGHT)
        self.play(m.Create(cur), m.FadeIn(cur_tag), run_time=2)
        both_tag = label("Both on: current runs straight through", 24, INK).to_edge(m.DOWN, buff=0.4)
        self.play(m.FadeIn(both_tag, shift=0.2 * m.UP))
        self.wait(2.2)
        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.8)
        end = label("Input up, output down. Current only while it switches.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
