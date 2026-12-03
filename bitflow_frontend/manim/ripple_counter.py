"""manim/ripple_counter.py — the Academy's ripple counter video (ManimGX), rendered to public/academy/video/ripple-counter.mp4:

    manimgx render manim/ripple_counter.py RippleCounter -r 1280x720 --fps 30 --crf 26 -o public/academy/video/ripple-counter.mp4

Four toggle flip-flops, each clocked by the one before it falling. A clock edge reaches only the first; the change
walks along the chain one delay at a time, and the count reads wrong values on the way. FACTS restates the model:
the readings on the way from 7 and from 15 (rippleSteps in lib/academy/anim.ts, as hex digits) and the chapter's
practice question on the highest safe clock; scripts/academy-video.check.ts checks them, and the scene asserts its
own ripple against them.
"""
import manimgx as m

FACTS = {"bits": 4, "steps_from_7": 25608, "steps_from_15": 60544, "practice_bits": 5, "practice_tpd_ns": 10, "practice_mhz": 20}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG

W = FACTS["bits"]


def ripple(v: int) -> list:
    """The readings after a clock edge: each stage toggles, and only a fall carries on to the next."""
    out = []
    for b in range(W):
        was = (v >> b) & 1
        v ^= 1 << b
        out.append(v)
        if not was:
            break
    return out


def hexsteps(steps: list) -> int:
    return int("".join(f"{s:x}" for s in steps), 16)


assert hexsteps(ripple(7)) == FACTS["steps_from_7"] and hexsteps(ripple(15)) == FACTS["steps_from_15"], "the ripples are the model's"
assert ripple(7)[-1] == 8 and ripple(15)[-1] == 0, "each ripple ends on the next count"
assert round(1000 / (FACTS["practice_bits"] * FACTS["practice_tpd_ns"])) == FACTS["practice_mhz"], "f_max = 1 / (n × t_pd)"


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def digit(v: int, at) -> m.Text:
    return label(str(v), 36, ON if v else DIM, "mono").move_to(at)


# ── layout ─────────────────────────────────────────────────────────────────────
FX, FY, FW, FH = [-4.3, -1.85, 0.6, 3.05], 1.75, 1.3, 1.0
X0, U = -4.3, 1.45                                                 # the diagram's time axis, in flip-flop delays
ROW_NAMES = ["CLK", "Q0", "Q1", "Q2", "Q3", "count"]
ROW_Y = [-0.2 - 0.52 * i for i in range(len(ROW_NAMES))]
HI = 0.3


def x_of(u: float) -> float:
    return X0 + u * U


def signals(v: int):
    steps = ripple(v)

    def count(u: float) -> int:
        j = int(u - 2) if u >= 2 else -1
        return v if j < 0 else steps[min(j, len(steps) - 1)]

    clk = lambda u: int(1 <= u < 4.5)
    return [clk] + [(lambda b: (lambda u: (count(u) >> b) & 1))(b) for b in range(W)], steps


def trace(fn, a: float, b: float, y: float, color: str) -> m.VMobject:
    level = lambda v: y + HI * v
    v = fn(a - 1e-6) if a > 0 else fn(a + 1e-6)
    pts = [[x_of(a), level(v), 0]]
    for t in [t / 2 for t in range(0, 16) if a - 1e-9 <= t / 2 < b - 1e-9]:
        nv = fn(t + 1e-6)
        if nv != v:
            pts += [[x_of(t), level(v), 0], [x_of(t), level(nv), 0]]
            v = nv
    pts.append([x_of(b), level(v), 0])
    clean = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
    return m.VMobject(stroke_color=color, stroke_width=3).set_points_as_corners(clean)


def bus(a: float, b: float, value: int, color: str) -> m.VGroup:
    y, s = ROW_Y[-1], 0.09
    xa, xb = x_of(a) + (s if a > 0 else 0), x_of(b) - s
    shape = m.Polygon([xa - s, y + HI / 2, 0], [xa, y + HI, 0], [xb, y + HI, 0], [xb + s, y + HI / 2, 0], [xb, y, 0], [xa, y, 0], stroke_color=color, stroke_width=2.5)
    return m.VGroup(shape, label(str(value), 20, color, "mono").move_to([(xa + xb) / 2, y + HI / 2, 0]))


class RippleCounter(m.Scene):
    def construct(self) -> None:
        title = label("A ripple counter", 44).to_edge(m.UP, buff=0.45)
        sub = label("Each flip-flop is clocked by the one before it", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.0)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── four toggle flip-flops; each Q clocks the next on its fall ───────────
        boxes, pins = m.VGroup(), m.VGroup()
        for i, x in enumerate(FX):
            boxes.add(m.Rectangle(width=FW, height=FH, stroke_color=INK, stroke_width=3).move_to([x, FY, 0]))
            pins.add(label("T=1", 16, SOFT).move_to([x - FW / 2 + 0.3, FY + 0.28, 0]), label("Q", 18, SOFT).move_to([x + FW / 2 - 0.16, FY + 0.28, 0]),
                     m.Polygon([x - FW / 2, FY - FH / 2 + 0.06, 0], [x - FW / 2 + 0.18, FY - FH / 2 + 0.18, 0], [x - FW / 2, FY - FH / 2 + 0.3, 0], stroke_color=INFO, stroke_width=2))
            if i:
                pins.add(m.Circle(radius=0.07, stroke_color=INFO, stroke_width=2.5).move_to([x - FW / 2 - 0.07, FY - FH / 2 + 0.18, 0]))
        wires = m.VGroup(m.Line([-5.9, FY - FH / 2 + 0.18, 0], [FX[0] - FW / 2, FY - FH / 2 + 0.18, 0], color=INFO, stroke_width=3))
        for i in range(W - 1):
            xo, xn = FX[i] + FW / 2, FX[i + 1] - FW / 2 - 0.14
            mid = (xo + xn) / 2
            wires.add(m.VMobject(stroke_color=INK, stroke_width=3).set_points_as_corners(
                [[xo, FY, 0], [mid, FY, 0], [mid, FY - FH / 2 + 0.18, 0], [xn, FY - FH / 2 + 0.18, 0]]))
        names = m.VGroup(*[label(f"Q{i}", 22, ON).next_to(boxes[i], m.UP, buff=0.12) for i in range(W)],
                         label("clock", 20, INFO).next_to([-5.9, FY - FH / 2 + 0.18, 0], m.DOWN, buff=0.12).align_to([-5.9, 0, 0], m.LEFT))
        self.play(m.LaggedStart(*[m.Create(b) for b in boxes], lag_ratio=0.15), run_time=1.2)
        self.play(m.Create(wires), m.FadeIn(pins), m.LaggedStart(*[m.FadeIn(n) for n in names], lag_ratio=0.1), run_time=1.4)
        note = label("Only the first sees the clock. Each of the others toggles when the one before it falls from 1 to 0", 21).move_to([0, 3.35, 0])
        self.play(m.FadeIn(note), run_time=0.6)
        self.wait(2.6)

        row_names = m.VGroup(*[label(n, 20, INFO if i == 0 else (SOFT if n == "count" else ON)).move_to([X0 - 0.75, y + HI / 2, 0]) for i, (n, y) in enumerate(zip(ROW_NAMES, ROW_Y))])

        def readout(v: int, color: str) -> m.Text:
            return label(f"Q3..Q0 = {v:04b} = {v}", 24, color, "mono").move_to([3.6, 0.55, 0])

        digs: list = []
        reading = None

        def run_edge(v: int, intro: str, outro: str) -> None:
            nonlocal digs, reading
            fns, steps = signals(v)
            new = [digit((v >> i) & 1, [x, FY - 0.1, 0]) for i, x in enumerate(FX)]
            if not digs:
                digs, reading = new, readout(v, INK)
                self.play(*[m.FadeIn(d) for d in digs], m.FadeIn(row_names), m.FadeIn(reading), m.Transform(note, label(intro, 21).move_to(note)), run_time=0.8)
            else:
                self.play(*[m.Transform(o, n) for o, n in zip(digs, new)], m.Transform(reading, readout(v, INK)), m.Transform(note, label(intro, 21).move_to(note)), run_time=0.8)
            diagram = m.VGroup()

            def reveal(a: float, b: float) -> None:
                piece = m.VGroup(*[trace(fn, a, b, y, INFO if i == 0 else ON) for i, (fn, y) in enumerate(zip(fns, ROW_Y))])
                diagram.add(piece)
                self.play(m.Create(piece, rate_func=m.linear), run_time=0.9 * (b - a))

            reveal(0, 2)
            seg_start, seg_val = 0.0, v
            for j, s in enumerate(steps):                                # stage j toggles one delay after stage j - 1
                seg = bus(seg_start, 2 + j, seg_val, INK if seg_start == 0 else WARN)
                diagram.add(seg)
                self.play(m.FadeIn(seg), m.Transform(digs[j], digit((s >> j) & 1, digs[j].get_center())),
                          m.Transform(reading, readout(s, WARN if j < len(steps) - 1 else ON)), run_time=0.35)
                seg_start, seg_val = 2 + j, s
                reveal(2 + j, 3 + j)
            last = bus(seg_start, 7, seg_val, ON)
            tail = m.VGroup(*[trace(fn, 2 + len(steps), 7, y, INFO if i == 0 else ON) for i, (fn, y) in enumerate(zip(fns, ROW_Y))])
            diagram.add(last, tail)
            self.play(m.FadeIn(last), m.Create(tail), run_time=0.6)
            span = m.VGroup(m.DoubleArrow([x_of(1), ROW_Y[-1] - 0.3, 0], [x_of(1 + len(steps)), ROW_Y[-1] - 0.3, 0], buff=0, stroke_width=2, color=WARN),
                            label(f"{len(steps)} delays before it reads {steps[-1]}", 20, WARN).move_to([x_of(1 + len(steps) / 2), ROW_Y[-1] - 0.62, 0]))
            self.play(m.FadeIn(span), m.Transform(note, label(outro, 21).move_to(note)), run_time=0.7)
            self.wait(2.8)
            self.play(m.FadeOut(diagram), m.FadeOut(span), run_time=0.5)

        run_edge(7, "From 7, one clock edge. Watch the change walk along the chain, one flip-flop delay at a time",
                 "On the way it read 6, 4 and 0: wrong values that anything decoding the count could act on")
        run_edge(15, "From 15, all four have to toggle",
                 "14, 12, 8, then 0: the longest ripple, one delay for every bit")

        # ── the price: the chain must settle before it's read ────────────────────
        self.play(*[m.FadeOut(o) for o in [boxes, pins, wires, names, row_names, reading, *digs, note]], run_time=0.6)
        nb, tp, mhz = FACTS["practice_bits"], FACTS["practice_tpd_ns"], FACTS["practice_mhz"]
        formula = m.MathTex(r"f_{\max} = \frac{1}{n \times t_{pd}}", color=INK, font_size=60).move_to([0, 1.2, 0])
        example = label(f"{nb} bits × {tp} ns = {nb * tp} ns to settle, so at most {mhz} MHz", 28, SOFT).next_to(formula, m.DOWN, buff=0.6)
        self.play(m.Write(formula), run_time=1.0)
        self.play(m.FadeIn(example, shift=0.2 * m.UP), run_time=0.6)
        self.wait(2.6)

        self.play(m.FadeOut(formula), m.FadeOut(example), run_time=0.6)
        end = label("Cheap to build, slow to settle: a ripple counter.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
