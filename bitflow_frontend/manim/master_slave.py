"""manim/master_slave.py — the Academy's master-slave flip-flop video (ManimGX), rendered to public/academy/video/master-slave.mp4:

    manimgx render manim/master_slave.py MasterSlave -r 1280x720 --fps 30 --crf 26 -o public/academy/video/master-slave.mp4

Two latches on one clock: the master is transparent while the clock is low, the slave while it is high. D is the
chapter's own timing diagram (content/sequential/chapter.ts, "D flip-flop"), one value a cycle, changing a quarter of
the way in, while the clock is high. FACTS restates it as bits (d and q read left to right as binary numbers);
scripts/academy-video.check.ts checks them against the chapter, and the scene asserts that Q is D one edge late.
"""
import math

import manimgx as m

FACTS = {"cycles": 8, "d": 154, "q": 77}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG

N = FACTS["cycles"]
D_BITS = [int(c) for c in format(FACTS["d"], f"0{N}b")]
Q_BITS = [int(c) for c in format(FACTS["q"], f"0{N}b")]
GLITCH = (6.3, 6.42)                                             # a blip on D while the clock is high, in cycle 6


# ── the signals, in cycles u: the clock rises at each whole u and falls half way ─────────
def clk(u: float) -> int:
    return int(u >= 0 and (u % 1) < 0.5)


def d(u: float) -> int:
    i = math.floor(u - 0.25)                                     # D takes cycle i's value a quarter into it
    v = D_BITS[i] if 0 <= i < N else (0 if i < 0 else D_BITS[-1])
    return v ^ 1 if GLITCH[0] <= u < GLITCH[1] else v


def master(u: float) -> int:
    return d(u) if not clk(u) else d(math.floor(u) - 1e-9)      # follows D while low; holds what D was at the rise


def q(u: float) -> int:
    return d(math.floor(u) - 1e-9) if u >= 0 else 0              # the slave copies the master while high, holds while low


assert [q(i + 0.75) for i in range(N)] == Q_BITS, "Q in each cycle is D just before that cycle's rising edge"
assert all(q(u / 20) == q(math.floor(u / 20)) for u in range(0, 20 * N)), "Q changes only at a rising edge"


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def digit(v: int, at) -> m.Text:
    return label(str(v), 40, ON if v else DIM, "mono").move_to(at)


# ── layout ─────────────────────────────────────────────────────────────────────
MX, SX, BY, BW, BH = -1.9, 1.9, 1.55, 1.9, 1.25
CLK_Y = BY - BH / 2 - 0.55
X0, T = -5.2, 1.38
ROWS = [("CLK", clk, INFO), ("D", d, INK), ("master", master, WARN), ("Q", q, ON)]
ROW_Y = [-0.45 - 0.62 * i for i in range(len(ROWS))]
HI = 0.34
BREAKS = sorted({i * 0.5 for i in range(2 * N + 1)} | {i + 0.25 for i in range(N)} | set(GLITCH))


def x_of(u: float) -> float:
    return X0 + u * T


def trace(fn, a: float, b: float, y: float, color: str) -> m.VMobject:
    """fn's waveform over cycles [a, b]: flat runs and square steps."""
    level = lambda v: y + HI * v
    v = fn(a - 1e-6) if a > 0 else fn(a + 1e-6)
    pts = [[x_of(a), level(v), 0]]
    for t in [t for t in BREAKS if a - 1e-9 <= t < b - 1e-9]:
        nv = fn(t + 1e-6)
        if nv != v:
            pts += [[x_of(t), level(v), 0], [x_of(t), level(nv), 0]]
            v = nv
    pts.append([x_of(b), level(v), 0])
    clean = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
    return m.VMobject(stroke_color=color, stroke_width=3).set_points_as_corners(clean)


def piece(a: float, b: float) -> m.VGroup:
    g = m.VGroup(*[trace(fn, a, b, y, c) for (_, fn, c), y in zip(ROWS, ROW_Y)])
    for e in [i for i in range(N + 1) if a - 1e-9 <= i < b - 1e-9 and i > 0]:
        g.add(m.DashedLine([x_of(e), ROW_Y[0] + HI + 0.12, 0], [x_of(e), ROW_Y[-1] - 0.08, 0], color=DIM, stroke_width=1.5))
    return g


class MasterSlave(m.Scene):
    def construct(self) -> None:
        title = label("A master-slave flip-flop", 44).to_edge(m.UP, buff=0.45)
        sub = label("Two latches, one clock, never open together", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.0)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── two latches back to back; the master's enable goes through an inverter ──
        def latch(x: float) -> m.VGroup:
            box = m.Rectangle(width=BW, height=BH, stroke_color=INK, stroke_width=3).move_to([x, BY, 0])
            pins = m.VGroup(label("D", 18, SOFT).move_to([x - BW / 2 + 0.2, BY + 0.3, 0]), label("Q", 18, SOFT).move_to([x + BW / 2 - 0.2, BY + 0.3, 0]),
                            label("EN", 16, INFO).move_to([x - BW / 2 + 0.28, BY - BH / 2 + 0.2, 0]))
            return m.VGroup(box, pins)

        ml, sl = latch(MX), latch(SX)
        bubble = m.Circle(radius=0.09, stroke_color=INFO, stroke_width=3).move_to([MX - BW / 2 - 0.09, BY - BH / 2 + 0.2, 0])
        wires = m.VGroup(
            m.Line([-5.3, BY, 0], [MX - BW / 2, BY, 0], color=INK, stroke_width=3),
            m.Line([MX + BW / 2, BY, 0], [SX - BW / 2, BY, 0], color=INK, stroke_width=3),
            m.Line([SX + BW / 2, BY, 0], [4.9, BY, 0], color=INK, stroke_width=3),
        )
        clock = m.VGroup(
            m.Line([-5.3, CLK_Y, 0], [SX - BW / 2 - 0.25, CLK_Y, 0], color=INFO, stroke_width=3),
            m.Line([MX - BW / 2 - 0.45, CLK_Y, 0], [MX - BW / 2 - 0.45, BY - BH / 2 + 0.2, 0], color=INFO, stroke_width=3),
            m.Line([MX - BW / 2 - 0.45, BY - BH / 2 + 0.2, 0], [MX - BW / 2 - 0.18, BY - BH / 2 + 0.2, 0], color=INFO, stroke_width=3),
            m.Line([SX - BW / 2 - 0.25, CLK_Y, 0], [SX - BW / 2 - 0.25, BY - BH / 2 + 0.2, 0], color=INFO, stroke_width=3),
            m.Line([SX - BW / 2 - 0.25, BY - BH / 2 + 0.2, 0], [SX - BW / 2, BY - BH / 2 + 0.2, 0], color=INFO, stroke_width=3),
        )
        names = m.VGroup(label("master", 24, WARN).next_to(ml, m.UP, buff=0.15), label("slave", 24, ON).next_to(sl, m.UP, buff=0.15),
                         label("D", 24).next_to([-5.3, BY, 0], m.UP, buff=0.12), label("Q", 24, ON).next_to([4.9, BY, 0], m.UP, buff=0.12),
                         label("clock", 20, INFO).next_to([-5.3, CLK_Y, 0], m.DOWN, buff=0.12).align_to([-5.3, 0, 0], m.LEFT))
        self.play(m.Create(ml), m.Create(sl), run_time=1.0)
        self.play(m.Create(wires), m.Create(clock), m.Create(bubble), m.LaggedStart(*[m.FadeIn(n) for n in names], lag_ratio=0.1), run_time=1.4)
        md, sd = digit(0, [MX, BY - 0.12, 0]), digit(0, [SX, BY - 0.12, 0])
        ms, ss = label("follows D", 18, WARN).next_to(ml, m.DOWN, buff=0.12), label("holds", 18, SOFT).next_to(sl, m.DOWN, buff=0.12)
        self.play(m.FadeIn(md), m.FadeIn(sd), run_time=0.5)
        note = label("The bubble inverts the clock: the master is open while it's low, the slave while it's high", 22).move_to([0, 3.4, 0])
        self.play(m.FadeIn(note), run_time=0.6)
        self.wait(2.6)

        # ── the timing diagram, revealed half a cycle at a time ─────────────────
        row_names = m.VGroup(*[label(n, 20, c).move_to([X0 - 0.62, y + HI / 2, 0]) for (n, _, c), y in zip(ROWS, ROW_Y)])
        self.play(m.FadeIn(row_names), run_time=0.5)
        state = {"m": 0, "s": 0, "clk": None}

        def show(u: float) -> list:
            """Animations that bring the latch boxes to their state at cycle time u."""
            out = []
            c = clk(u)
            if c != state["clk"]:
                state["clk"] = c
                out += [ml[0].animate.set_stroke(WARN if not c else INK), sl[0].animate.set_stroke(ON if c else INK),
                        m.Transform(ms, label("holds" if c else "follows D", 18, SOFT if c else WARN).next_to(ml, m.DOWN, buff=0.12)),
                        m.Transform(ss, label("copies the master" if c else "holds", 18, ON if c else SOFT).next_to(sl, m.DOWN, buff=0.12))]
            if master(u) != state["m"]:
                state["m"] = master(u)
                out.append(m.Transform(md, digit(state["m"], md.get_center())))
            if q(u) != state["s"]:
                state["s"] = q(u)
                out.append(m.Transform(sd, digit(state["s"], sd.get_center())))
            return out

        def half(k: int, run: float, after: float = 0.0, say: str = "") -> None:
            a, b = k / 2, (k + 1) / 2
            anims = [m.Create(piece(a, b), rate_func=m.linear)] + show(a + 0.02)
            self.play(*anims, run_time=run)
            follow = show(b - 0.02)
            if follow:
                self.play(*follow, run_time=0.35)
            if say:
                self.play(m.Transform(note, label(say, 22).move_to(note)), run_time=0.5)
            if after:
                self.wait(after)

        self.play(m.FadeIn(ms), m.FadeIn(ss), run_time=0.3)
        # cycle 0, slowly: D changes while the clock is high, the master waits, then follows when it falls
        half(0, 1.4, 1.6, "D changes while the clock is high: the master is shut, so it holds")
        half(1, 1.4, 1.8, "The clock falls: the master opens and follows D; the slave holds")
        half(2, 1.4, 2.2, "The clock rises: the master shuts, the slave copies it. Q changes only here")
        for k in range(3, 12):
            half(k, 0.7)
        half(12, 0.9, 1.6, "A glitch on D while the clock is high: the master is shut, so it never gets through")
        for k in range(13, 2 * N):
            half(k, 0.7)
        self.play(m.Transform(note, label("Q is D one rising edge late, and nothing in between ever reaches it", 22).move_to(note)), run_time=0.5)
        self.wait(2.4)

        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.8)
        end = label("Two latches, opposite phases: an edge-triggered flip-flop.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
