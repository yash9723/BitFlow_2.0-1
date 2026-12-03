"""manim/mosfet.py — the Academy's MOSFET video (ManimGX), rendered to public/academy/video/mosfet.mp4:

    manimgx render manim/mosfet.py Mosfet -r 1280x720 --fps 30 --crf 26 -o public/academy/video/mosfet.mp4

An NMOS in cross-section beside its I–V curve. The gate rises past threshold and a channel forms; the drain rises and
the channel thins toward it (its depth along the channel follows the gradual-channel law, the same profile as
Fig 22.1's flume), until at V_DS = V_GS − V_T it pinches off and the current stops growing. FACTS restates the chapter's
transistor (lib/analog/mos.ts SKY130_TEACH, 0.42 × 0.15 µm) and its worked example's saturated current;
scripts/academy-video.check.ts checks them, and the scene asserts the example.
"""
import math

import manimgx as m

FACTS = {"vdd": 1.8, "vt": 0.45, "kn": 200e-6, "w": 0.42, "l": 0.15, "lam": 0.1, "isat_ua": 510}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG

VT, BETA, LAM = FACTS["vt"], FACTS["kn"] * FACTS["w"] / FACTS["l"], FACTS["lam"]


def ids_ua(vgs: float, vds: float) -> float:
    """Square-law drain current in µA, with channel-length modulation (lib/analog's mosCurrent)."""
    vov = vgs - VT
    if vov <= 0 or vds <= 0:
        return 0.0
    i = BETA * (vov * vds - vds * vds / 2) if vds < vov else BETA / 2 * vov * vov
    return i * (1 + LAM * vds) * 1e6


def depth(vgs: float, vds: float, u: float) -> float:
    """The channel's charge along it, in volts of overdrive: q(u)² = q_S² − u·(q_S² − q_D²)."""
    qs = max(0.0, vgs - VT)
    qd = max(0.0, qs - vds)
    return math.sqrt(max(0.0, qs * qs - u * (qs * qs - qd * qd)))


assert round(BETA / 2 * (FACTS["vdd"] - VT) ** 2 * 1e6) == FACTS["isat_ua"], "the chapter's example: about 0.51 mA saturated"


def label(text: str, size: int = 26, color: str = INK) -> m.Text:
    return m.Text(text, font_size=size, color=color, font="sans")


def ticks(axes: m.Axes, xs: list, ys: list, size: int = 22) -> m.VGroup:
    """Axis numbers in the scene's sans face (the default numbers are set in the math font)."""
    g = m.VGroup(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(v, 0), m.DOWN, buff=0.15) for v in xs])
    return g.add(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(0, v), m.LEFT, buff=0.15) for v in ys])


# ── layout: the cross-section on the left, the curve on the right ─────────────
XS, XD, CH = -4.6, -2.2, 0.36                       # the channel's ends, and its drawn depth per volt


class Mosfet(m.Scene):
    def construct(self) -> None:
        title = label("Inside a transistor", 44).to_edge(m.UP, buff=0.45)
        sub = label("How the channel forms, and why the current stops growing", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.0)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── the NMOS in cross-section ────────────────────────────────────────
        vgs, vds = m.ValueTracker(0.0), m.ValueTracker(0.0)
        sub_rect = m.Rectangle(width=5.6, height=2.2, stroke_color=DIM, stroke_width=2).move_to([-3.4, -1.1, 0])
        wells = m.VGroup(*[m.RoundedRectangle(corner_radius=0.18, width=1.4, height=0.8, stroke_color=INK, stroke_width=2.5).move_to([x, -0.4, 0]) for x in (-5.3, -1.5)])
        cover = m.Rectangle(width=5.6, height=0.12, stroke_width=0, fill_color=BG, fill_opacity=1).move_to([-3.4, 0.06, 0])
        oxide = m.Rectangle(width=2.7, height=0.1, stroke_color=SOFT, stroke_width=1.5).move_to([-3.4, 0.05, 0])
        gate = m.Rectangle(width=2.7, height=0.5, stroke_color=INFO, stroke_width=2.5, fill_color=INFO, fill_opacity=0.15).move_to([-3.4, 0.35, 0])
        gate.add_updater(lambda g: g.set_fill(INFO, opacity=0.12 + 0.45 * vgs.get_value() / FACTS["vdd"]))
        leads = m.VGroup(
            m.Line([-5.3, 0, 0], [-5.3, 1.25, 0], color=INK, stroke_width=2.5),
            m.Line([-3.4, 0.6, 0], [-3.4, 1.25, 0], color=INFO, stroke_width=2.5),
            m.Line([-1.5, 0, 0], [-1.5, 1.25, 0], color=INK, stroke_width=2.5),
        )
        names = m.VGroup(label("source", 22, SOFT).move_to([-5.3, 1.5, 0]), label("gate", 22, INFO).move_to([-3.4, 1.5, 0]), label("drain", 22, SOFT).move_to([-1.5, 1.5, 0]),
                         label("n+", 20, SOFT).move_to([-5.3, -0.45, 0]), label("n+", 20, SOFT).move_to([-1.5, -0.45, 0]),
                         label("p-type silicon", 20, DIM).move_to([-3.4, -1.85, 0]))

        def channel() -> m.VMobject:
            g, d = vgs.get_value(), vds.get_value()
            if g <= VT + 1e-3:
                return m.VMobject()
            n = 32
            top = [[XS + (XD - XS) * i / n, 0, 0] for i in range(n + 1)]
            bottom = [[XS + (XD - XS) * i / n, -CH * depth(g, d, i / n), 0] for i in range(n, -1, -1)]
            return m.Polygon(*top, *bottom, stroke_color=ON, stroke_width=1.5, fill_color=ON, fill_opacity=0.75)

        chan = m.always_redraw(channel)
        self.play(m.Create(sub_rect), m.Create(wells), run_time=1.0)
        self.add(chan)
        self.play(m.FadeIn(cover), m.Create(oxide), m.Create(gate), m.Create(leads), m.LaggedStart(*[m.FadeIn(x) for x in names], lag_ratio=0.08), run_time=1.4)
        note = label("An NMOS: two n-type islands in p-type silicon, and a gate above the gap between them", 22).move_to([0, 3.3, 0])
        self.play(m.FadeIn(note), run_time=0.6)
        self.wait(1.6)

        def readout() -> m.Text:
            g, d = vgs.get_value(), vds.get_value()
            return label(f"V_GS {g:.2f} V     V_DS {d:.2f} V     I_D {ids_ua(g, d):.0f} µA", 22, INK).move_to([-3.4, -2.8, 0])

        meter = m.always_redraw(readout)
        self.play(m.FadeIn(meter), m.Transform(note, label("Raise the gate past V_T = 0.45 V and electrons gather under it: a channel", 22).move_to(note)), run_time=0.6)
        self.play(vgs.animate.set_value(1.2), run_time=2.4, rate_func=m.smooth)
        self.wait(0.8)

        # ── the curve: I_D against V_DS ──────────────────────────────────────
        axes = m.Axes(x_range=[0, 1.8, 0.3], y_range=[0, 700, 100], x_length=5.0, y_length=3.7, axis_config={"color": DIM}, tips=False).move_to([3.6, -0.55, 0])
        nums = ticks(axes, [0.6, 1.2, 1.8], [200, 400, 600])
        xl = label("V_DS (V)", 20, SOFT).next_to(axes, m.DOWN, buff=0.5)
        yl = label("I_D (µA)", 20, SOFT).rotate(m.PI / 2).next_to(axes, m.LEFT, buff=0.7)
        self.play(m.Create(axes), m.FadeIn(nums), m.FadeIn(xl), m.FadeIn(yl), run_time=1.0)

        def traced(g: float, color: str, upto=None) -> m.VMobject:
            end = vds.get_value() if upto is None else upto
            if end <= 0.005:
                return m.VMobject()
            return axes.plot(lambda v: ids_ua(g, v), x_range=[0, end, end / 60], color=color, stroke_width=3.5)

        curve = m.always_redraw(lambda: traced(1.2, ON))
        dot = m.always_redraw(lambda: m.Dot(axes.c2p(vds.get_value(), ids_ua(1.2, vds.get_value())), radius=0.07, color=WARN))
        self.add(curve, dot)
        self.play(m.Transform(note, label("Raise the drain: current flows, and the channel thins toward the drain", 22).move_to(note)), run_time=0.5)
        self.play(vds.animate.set_value(0.75), run_time=4.0, rate_func=m.linear)
        pinch = m.SurroundingRectangle(m.VGroup(m.Dot([XD - 0.3, -0.05, 0]), m.Dot([XD + 0.1, 0.05, 0])), color=WARN, buff=0.12, stroke_width=2.5)
        self.play(m.Create(pinch), m.Transform(note, label("At V_DS = V_GS − V_T = 0.75 V the channel just reaches zero at the drain: pinch-off", 22).move_to(note)), run_time=0.7)
        self.wait(2.2)
        self.play(m.FadeOut(pinch), m.Transform(note, label("Beyond it, more drain voltage barely adds current: the transistor is saturated", 22).move_to(note)), run_time=0.5)
        self.play(vds.animate.set_value(1.8), run_time=3.6, rate_func=m.linear)
        edge = m.DashedVMobject(axes.plot(lambda v: BETA / 2 * v * v * (1 + LAM * v) * 1e6, x_range=[0, 1.35, 0.02], color=WARN, stroke_width=2), num_dashes=26)
        edge_name = label("pinch-off", 18, WARN).move_to(axes.c2p(0.95, 670))
        lin, sat = label("linear", 18, SOFT).move_to(axes.c2p(0.32, 520)), label("saturation", 18, SOFT).move_to(axes.c2p(1.45, 120))
        self.play(m.Create(edge), m.FadeIn(edge_name), m.FadeIn(lin), m.FadeIn(sat), run_time=1.0)
        self.wait(1.6)

        # ── one curve per gate voltage ───────────────────────────────────────
        self.play(m.Transform(note, label("Each gate voltage sets its own ceiling, growing as the square of the overdrive", 22).move_to(note)), run_time=0.5)
        family = m.VGroup()
        for g, c in [(0.9, DIM), (1.5, INFO), (1.8, INFO)]:
            fam = traced(g, c, 1.8)
            tag = label(f"{g:g} V", 18, c).next_to(axes.c2p(1.8, ids_ua(g, 1.8)), m.RIGHT, buff=0.12)
            family.add(fam, tag)
            self.play(vgs.animate.set_value(g), m.Create(fam), m.FadeIn(tag), run_time=1.1)
        tag12 = label("1.2 V", 18, ON).next_to(axes.c2p(1.8, ids_ua(1.2, 1.8)), m.RIGHT, buff=0.12)
        self.play(m.FadeIn(tag12), run_time=0.4)
        self.wait(1.6)

        # ── the square law, and the chapter's example ────────────────────────
        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.7)
        formula = m.MathTex(r"I_D = \frac{k'}{2}\,\frac{W}{L}\,(V_{GS} - V_T)^2", color=INK, font_size=56).move_to([0, 1.2, 0])
        w, l, vov = FACTS["w"], FACTS["l"], FACTS["vdd"] - VT
        example = label(f"{w:g} µm ÷ {l:g} µm = {w / l:g},   ({FACTS['vdd']:g} − {VT:g})² = {vov * vov:g} V²   →   about {FACTS['isat_ua'] / 1000:g} mA", 26, SOFT).next_to(formula, m.DOWN, buff=0.6)
        self.play(m.Write(formula), run_time=1.0)
        self.play(m.FadeIn(example, shift=0.2 * m.UP), run_time=0.6)
        self.wait(2.6)
        self.play(m.FadeOut(formula), m.FadeOut(example), run_time=0.6)
        end = label("A switch with a current limit: the MOSFET.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
