"""manim/dram_cell.py — the Academy's DRAM cell video (ManimGX), rendered to public/academy/video/dram-cell.mp4:

    manimgx render manim/dram_cell.py DramCell -r 1280x720 --fps 30 --crf 26 -o public/academy/video/dram-cell.mp4

Every number it shows comes from FACTS, which restates lib/figures/dram.ts (and through it the chapter's 2D refresh
animation: 4% leak every 4 ms, refresh every 64 ms, decide at half); scripts/academy-video.check.ts checks they agree.
"""
import math

import manimgx as m

FACTS = {"vdd": 1.2, "cs_ff": 25, "cbl_ff": 250, "leak": 0.04, "leak_ms": 4, "refresh_ms": 64}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG


def leak(q: float, ms: float) -> float:
    return q * (1 - FACTS["leak"]) ** (ms / FACTS["leak_ms"])


def shared(cell: float, line: float) -> float:
    cs, cb = FACTS["cs_ff"], FACTS["cbl_ff"]
    return (cs * cell + cb * line) / (cs + cb)


def swing_mv(q: float) -> float:
    return (shared(q, 0.5) - 0.5) * FACTS["vdd"] * 1000


HOLD = FACTS["leak_ms"] * math.log(0.5) / math.log(1 - FACTS["leak"])
LATE = 72


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def ticks(axes: m.Axes, xs: list, ys: list, size: int = 22) -> m.VGroup:
    g = m.VGroup(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(v, 0), m.DOWN, buff=0.15) for v in xs])
    return g.add(*[label(f"{v:g}", size, SOFT).next_to(axes.c2p(0, v), m.LEFT, buff=0.15) for v in ys])


def capacitor(x: float, y: float, w: float = 0.5) -> m.VGroup:
    return m.VGroup(m.Line([x - w / 2, y + 0.08, 0], [x + w / 2, y + 0.08, 0], stroke_width=5, color=INK),
                    m.Line([x - w / 2, y - 0.08, 0], [x + w / 2, y - 0.08, 0], stroke_width=5, color=INK))


def ground(x: float, y: float) -> m.VGroup:
    return m.VGroup(*[m.Line([x - w, y - i * 0.1, 0], [x + w, y - i * 0.1, 0], stroke_width=3, color=INK) for i, w in enumerate([0.22, 0.14, 0.06])])


class Tank(m.VGroup):
    """An open tank on the shared volts scale: its width is its capacitance, its level its charge."""

    def __init__(self, x: float, width: float, base: float, height: float, level: m.ValueTracker):
        super().__init__()
        self.x, self.width, self.base, self.height, self.level = x, width, base, height, level
        wall = m.VMobject(stroke_color=INK, stroke_width=3).set_points_as_corners(
            [[x - width / 2, base + height, 0], [x - width / 2, base, 0], [x + width / 2, base, 0], [x + width / 2, base + height, 0]])
        self.add(wall, m.always_redraw(self.water))

    def water(self) -> m.Rectangle:
        h = max(0.001, self.height * self.level.get_value())
        return m.Rectangle(width=self.width - 0.08, height=h, stroke_width=0, fill_color=ON, fill_opacity=0.55).move_to(
            [self.x, self.base + h / 2 + 0.02, 0])


class DramCell(m.Scene):
    def construct(self) -> None:
        title = label("A DRAM cell", 44).to_edge(m.UP, buff=0.45)
        sub = label("One transistor, one capacitor, and a leak", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(0.8)
        self.play(m.FadeOut(sub))

        # ── the cell: an access transistor from the bit line to a capacitor ──────
        bx, wy, tx, cy = -2.2, 1.6, -3.8, -0.9
        word = m.Line([-6.4, wy, 0], [bx + 0.6, wy, 0], stroke_width=4, color=INFO)
        bit = m.Line([bx, 2.4, 0], [bx, -2.6, 0], stroke_width=4, color=INK)
        chan = m.Line([tx - 0.45, 0.6, 0], [tx + 0.45, 0.6, 0], stroke_width=7, color=DIM)
        gate = m.VGroup(m.Line([tx - 0.32, 0.82, 0], [tx + 0.32, 0.82, 0], stroke_width=4, color=INK), m.Line([tx, 0.82, 0], [tx, wy, 0], color=INFO, stroke_width=3))
        wires = m.VGroup(m.Line([tx + 0.45, 0.6, 0], [bx, 0.6, 0], color=INK), m.Line([tx - 0.45, 0.6, 0], [tx - 1.0, 0.6, 0], color=INK),
                         m.Line([tx - 1.0, 0.6, 0], [tx - 1.0, cy + 0.08, 0], color=INK), m.Line([tx - 1.0, cy - 0.08, 0], [tx - 1.0, cy - 0.6, 0], color=INK))
        cs = capacitor(tx - 1.0, cy)
        g1 = ground(tx - 1.0, cy - 0.6)
        cbl = capacitor(bx, -1.9, 0.9)
        g2 = ground(bx, -2.6)
        bit_lo = m.Line([bx, -1.82, 0], [bx, -1.98, 0], stroke_width=8, color=BG)
        names = m.VGroup(
            label("word line", 22, INFO).next_to(word, m.UP, buff=0.12).align_to(word, m.LEFT),
            label("bit line", 22).next_to([bx, 2.4, 0], m.UP, buff=0.1),
            label(f"cell {FACTS['cs_ff']} fF", 22, ON).next_to(cs, m.LEFT, buff=0.2),
            label(f"bit line {FACTS['cbl_ff']} fF", 22, SOFT).next_to(cbl, m.RIGHT, buff=0.2),
        )
        self.play(m.Create(word), m.Create(bit), run_time=0.8)
        self.play(m.LaggedStart(m.FadeIn(chan), m.FadeIn(gate), m.Create(wires), m.FadeIn(cs), m.FadeIn(g1), m.FadeIn(bit_lo), m.FadeIn(cbl), m.FadeIn(g2), lag_ratio=0.12), run_time=1.6)
        self.play(m.LaggedStart(*[m.FadeIn(n) for n in names], lag_ratio=0.15), run_time=1.2)
        self.wait(1.0)

        # ── it leaks: the model's curve, with and without refresh ──────────────
        axes = m.Axes(x_range=[0, 96, 16], y_range=[0, 1, 0.5], x_length=5.6, y_length=3.0, axis_config={"color": DIM}, tips=False).move_to([3.6, 0.1, 0])
        nums = ticks(axes, [16, 32, 48, 64, 80, 96], [0.5, 1])
        xl = label("time since written (ms)", 22, SOFT).next_to(axes, m.DOWN, buff=0.55)
        head = label("Cell charge", 24).next_to(axes, m.UP, buff=0.3).align_to(axes, m.LEFT)
        half = m.DashedLine(axes.c2p(0, 0.5), axes.c2p(96, 0.5), color=WARN, stroke_width=2)
        half_tag = label("below half it reads as 0", 20, WARN).next_to(axes.c2p(0, 0.5), m.DOWN, buff=0.12).align_to(axes.c2p(0, 0.5), m.LEFT).shift(0.12 * m.RIGHT)
        self.play(m.Create(axes), m.FadeIn(nums), m.FadeIn(xl), m.FadeIn(head), run_time=1.0)
        self.play(m.Create(half), m.FadeIn(half_tag), run_time=0.6)
        plain = axes.plot(lambda t: leak(1, t), x_range=[0, 96], color=SOFT, stroke_width=3)
        self.play(m.Create(plain), run_time=2.4, rate_func=m.linear)
        cross = m.Dot(axes.c2p(HOLD, 0.5), color=WARN, radius=0.07)
        hold_tag = m.VGroup(m.DashedLine(axes.c2p(HOLD, 0.47), axes.c2p(HOLD, 0.3), color=WARN, stroke_width=2),
                            label(f"a 1 lasts {HOLD:.0f} ms", 22, WARN).move_to(axes.c2p(HOLD, 0.22)))
        self.play(m.FadeIn(cross, scale=1.5), m.FadeIn(hold_tag), run_time=0.6)
        self.wait(1.0)
        r = FACTS["refresh_ms"]
        saw = m.VGroup(axes.plot(lambda t: leak(1, t), x_range=[0, r], color=ON, stroke_width=4),
                       m.Line(axes.c2p(r, leak(1, r)), axes.c2p(r, 1), color=ON, stroke_width=4),
                       axes.plot(lambda t: leak(1, t - r), x_range=[r, 96], color=ON, stroke_width=4))
        ref_tag = label(f"refreshed every {r} ms", 22, ON).next_to(axes, m.UP, buff=0.3).align_to(axes, m.RIGHT)
        self.play(m.Create(saw), m.FadeIn(ref_tag), run_time=2.0)
        self.wait(2.0)

        # ── a read: the cell shares its charge with a bit line ten times its size ─
        self.play(*[m.FadeOut(o) for o in [axes, nums, xl, head, half, half_tag, plain, cross, hold_tag, saw, ref_tag]], run_time=0.7)
        q, bl = m.ValueTracker(1.0), m.ValueTracker(0.5)
        base, height = -1.75, 3.1
        cell_t = Tank(1.15, 0.42, base, height, q)
        line_t = Tank(3.85, 4.2, base, height, bl)
        mid = m.DashedLine([0.7, base + height / 2, 0], [6.1, base + height / 2, 0], color=DIM, stroke_width=2)
        valve = m.Line([1.4, base + 0.25, 0], [1.71, base + 0.25, 0], stroke_width=6, color=DIM)
        tank_names = m.VGroup(label("cell", 22, ON).next_to(cell_t, m.DOWN, buff=0.15), label("bit line, held at half", 22, SOFT).next_to(line_t, m.DOWN, buff=0.15))
        head2 = label("Reading a 1: the transistor opens", 24).move_to([3.4, 2.4, 0])
        self.play(m.FadeIn(cell_t), m.FadeIn(line_t), m.Create(mid), m.FadeIn(valve), m.FadeIn(tank_names), m.FadeIn(head2), run_time=1.0)
        chan.set_color(DIM)

        def share(start: float, note: str, settle: float, wait: float = 1.4) -> m.Text:
            q.set_value(start)
            bl.set_value(0.5)
            self.play(valve.animate.set_color(ON), chan.animate.set_color(ON), run_time=0.4)
            v = shared(start, 0.5)
            self.play(q.animate.set_value(v), bl.animate.set_value(v), run_time=1.4)
            mv = swing_mv(start)
            tag = label(f"{mv:+.1f} mV", 26, ON if mv > 0 else WARN, "mono").next_to([3.85, base + height / 2, 0], m.UP, buff=0.25)
            self.play(m.FadeIn(tag, scale=1.2), run_time=0.5)
            n = label(note, 21, SOFT).move_to([3.4, -3.05, 0]).align_to([0.75, 0, 0], m.LEFT)
            self.play(m.FadeIn(n), run_time=0.4)
            self.wait(wait)
            self.play(q.animate.set_value(settle), bl.animate.set_value(settle), run_time=1.0)
            self.play(valve.animate.set_color(DIM), chan.animate.set_color(DIM), run_time=0.4)
            self.wait(0.6)
            self.play(m.FadeOut(tag), m.FadeOut(n), run_time=0.4)
            return n

        share(1.0, "The sense amplifier drives it to a full 1,\nwhich flows back and refills the cell", 1.0)
        self.play(m.Transform(head2, label(f"After {FACTS['refresh_ms']} ms, a refresh on time", 24).move_to(head2)), run_time=0.5)
        share(leak(1, FACTS["refresh_ms"]), "Only just above half, but still a 1:\nwritten back at full charge", 1.0)
        self.play(m.Transform(head2, label(f"After {LATE} ms, too late", 24, WARN).move_to(head2)), run_time=0.5)
        share(leak(1, LATE), "Below half: the sense amplifier drives it to 0,\nand the 1 is gone", 0.0, 1.8)

        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.8)
        end = label("Every read writes back; every row is refreshed before it falls past half.", 28)
        self.play(m.FadeIn(end))
        self.wait(1.6)
