"""manim/shift_register.py — the Academy's shift register video (ManimGX), rendered to public/academy/video/shift-register.mp4:

    manimgx render manim/shift_register.py ShiftRegister -r 1280x720 --fps 30 --crf 26 -o public/academy/video/shift-register.mp4

Four D flip-flops share one clock; each takes its neighbour's bit at the rising edge. The word 1011 goes in one bit per
clock (serial in, parallel out), then four zeros push it out of the far end (serial out). FACTS restates the figure's
model (lib/figures/shift-rig.ts N and shiftStep in lib/academy/anim.ts); scripts/academy-video.check.ts checks they agree,
and the scene asserts its own table below.
"""
import manimgx as m

FACTS = {"width": 4, "word": 11}

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG

W = FACTS["width"]
WORD = [int(c) for c in format(FACTS["word"], f"0{W}b")]       # 1, 0, 1, 1: the order the bits go in
STREAM = WORD + [0] * W                                          # then zeros flush it out


def shift(bits: list, x: int) -> tuple:
    """shiftStep(bits, x, "right"): every bit moves one place right, x enters Q0, Q(W-1) leaves."""
    return [x] + bits[:-1], bits[-1]


STATES, OUTS = [[0] * W], []
for x in STREAM:
    b, o = shift(STATES[-1], x)
    STATES.append(b)
    OUTS.append(o)
assert STATES[W][::-1] == WORD, "after W clocks, Q(W-1)..Q0 reads the word"
assert OUTS[W:] == WORD, "the flush brings the word out in the order it went in"


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def digit(v: int, at) -> m.Text:
    return label(str(v), 40, ON if v else DIM, "mono").move_to(at)


# ── layout ─────────────────────────────────────────────────────────────────────
BX, BY, BW, BH = [-3.6, -1.2, 1.2, 3.6], 1.45, 1.3, 1.1
IN_AT, OUT_X = [-5.25, BY, 0], [5.05 + 0.42 * i for i in range(W)]
CLK_Y = BY - BH / 2 - 0.45
X0, P = -5.5, 1.3
ROWS = ["CLK", "IN"] + [f"Q{i}" for i in range(W)]
ROW_Y = [-0.3 - 0.55 * i for i in range(len(ROWS))]
HI = 0.3


def edge(k: int) -> float:
    return X0 + k * P


def clk(x: float) -> int:
    return int(x >= edge(1) and ((x - X0) / P) % 1 < 0.5)


def edges_before(x: float) -> int:
    return max(0, min(len(STREAM), int((x - X0) // P)))


def inp(x: float) -> int:
    k = int((x - X0 + P / 2) // P)                               # the edge this input is set up for
    return STREAM[k - 1] if 1 <= k <= len(STREAM) else 0


def q(i: int):
    return lambda x: STATES[edges_before(x)][i]


def trace(fn, a: float, b: float, y: float, color: str) -> m.VMobject:
    """The waveform of fn over [a, b]: flat runs, square steps where it changes."""
    level = lambda v: y + HI * v
    v = fn(a - 1e-6) if a > X0 else fn(a + 1e-6)
    pts = [[a, level(v), 0]]
    t = a
    while t < b - 1e-9:
        nv = fn(t + 1e-6)
        if nv != v:
            pts += [[t, level(v), 0], [t, level(nv), 0]]
            v = nv
        t = round(t + P / 2, 6)
    pts.append([b, level(v), 0])
    clean = [p for i, p in enumerate(pts) if i == 0 or p != pts[i - 1]]
    return m.VMobject(stroke_color=color, stroke_width=3).set_points_as_corners(clean)


SIGNALS = [(clk, INFO), (inp, INK)] + [(q(i), ON) for i in range(W)]


def chunk(k: int) -> m.VGroup:
    """Everything the diagram gains around clock edge k (k = 0 is the lead-in)."""
    a, b = (X0, edge(1) - P / 2) if k == 0 else (edge(k) - P / 2, edge(k) + P / 2)
    g = m.VGroup(*[trace(fn, a, b, y, c) for (fn, c), y in zip(SIGNALS, ROW_Y)])
    if k:
        g.add(m.DashedLine([edge(k), ROW_Y[0] + HI + 0.12, 0], [edge(k), ROW_Y[-1] - 0.08, 0], color=DIM, stroke_width=1.5))
    return g


class ShiftRegister(m.Scene):
    def construct(self) -> None:
        title = label("A shift register", 44).to_edge(m.UP, buff=0.45)
        sub = label("Four flip-flops, one clock", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(0.8)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── four D flip-flops in a row, each Q wired to the next D ────────────────
        boxes = m.VGroup()
        for x in BX:
            box = m.Rectangle(width=BW, height=BH, stroke_color=INK, stroke_width=3)
            box.move_to([x, BY, 0])
            tri = m.Polygon([x - BW / 2, BY - BH / 2 + 0.06, 0], [x - BW / 2 + 0.2, BY - BH / 2 + 0.2, 0], [x - BW / 2, BY - BH / 2 + 0.34, 0],
                            stroke_color=INFO, stroke_width=2)
            pins = m.VGroup(label("D", 18, SOFT).move_to([x - BW / 2 + 0.17, BY + 0.28, 0]), label("Q", 18, SOFT).move_to([x + BW / 2 - 0.17, BY + 0.28, 0]))
            boxes.add(m.VGroup(box, tri, pins))
        wires = m.VGroup(m.Line([IN_AT[0] + 0.35, BY, 0], [BX[0] - BW / 2, BY, 0], color=INK, stroke_width=3))
        for i in range(W - 1):
            wires.add(m.Line([BX[i] + BW / 2, BY, 0], [BX[i + 1] - BW / 2, BY, 0], color=INK, stroke_width=3))
        wires.add(m.Line([BX[-1] + BW / 2, BY, 0], [OUT_X[0] - 0.3, BY, 0], color=INK, stroke_width=3))
        clock = m.VGroup(m.Line([IN_AT[0] - 0.3, CLK_Y, 0], [BX[-1] - BW / 2, CLK_Y, 0], color=INFO, stroke_width=3))
        for x in BX:
            clock.add(m.Line([x - BW / 2, CLK_Y, 0], [x - BW / 2, BY - BH / 2 + 0.2, 0], color=INFO, stroke_width=3))
        names = m.VGroup(*[label(f"Q{i}", 22, ON).next_to(boxes[i], m.UP, buff=0.12) for i in range(W)],
                         label("serial in", 20, SOFT).next_to(IN_AT, m.UP, buff=0.45),
                         label("serial out", 20, SOFT).move_to([(OUT_X[0] + OUT_X[-1]) / 2, BY + 0.85, 0]),
                         label("clock", 20, INFO).next_to([IN_AT[0] - 0.3, CLK_Y, 0], m.DOWN, buff=0.12).align_to([IN_AT[0] - 0.3, 0, 0], m.LEFT))
        digs = [digit(0, [x, BY - 0.1, 0]) for x in BX]
        in_d = digit(0, IN_AT)
        self.play(m.LaggedStart(*[m.Create(b) for b in boxes], lag_ratio=0.15), run_time=1.4)
        self.play(m.Create(wires), m.Create(clock), run_time=1.0)
        self.play(m.LaggedStart(*[m.FadeIn(n) for n in names], lag_ratio=0.1), *[m.FadeIn(d) for d in digs], m.FadeIn(in_d), run_time=1.2)

        # ── the timing diagram underneath ──────────────────────────────────────────
        row_names = m.VGroup(*[label(n, 20, c).move_to([X0 - 0.55, y + HI / 2, 0]) for n, y, (_, c) in zip(ROWS, ROW_Y, SIGNALS)])
        head = label("At each rising edge, every flip-flop takes its neighbour's bit at once", 24).move_to([0, 3.35, 0])
        self.play(m.FadeIn(row_names), m.Create(chunk(0)), m.FadeIn(head), run_time=1.0)
        self.wait(1.2)

        outs = []

        def tick(k: int, wait: float) -> None:
            nonlocal in_d, digs
            v = STREAM[k - 1]
            nxt = digit(v, IN_AT)
            self.play(m.Transform(in_d, nxt) if in_d else m.FadeIn(nxt, shift=0.3 * m.RIGHT), run_time=0.3)
            if in_d is None:
                in_d = nxt
            moves = [in_d.animate.move_to([BX[0], BY - 0.1, 0])]       # the input bit itself goes in
            moves += [d.animate.move_to([BX[i + 1], BY - 0.1, 0]) for i, d in enumerate(digs[:-1])]
            last = digs[-1]
            if k > W:
                moves.append(last.animate.move_to([OUT_X[k - W - 1], BY, 0]))
                outs.append(last)
            else:
                moves.append(m.FadeOut(last, shift=0.6 * m.RIGHT))
            self.play(*moves, m.Create(chunk(k)), run_time=0.9, rate_func=m.smooth)
            digs = [in_d] + digs[:-1]
            in_d = None
            self.wait(wait)

        for k in range(1, W + 1):
            tick(k, 0.5)

        # ── serial in, parallel out ──────────────────────────────────────────────
        word = "".join(map(str, WORD))
        frame = m.SurroundingRectangle(m.VGroup(boxes, *names[:W]), color=ON, buff=0.12, stroke_width=2)
        note = label(f"Four clocks in, all four bits sit side by side. The first one in went farthest: Q3 to Q0 reads {word}", 20, SOFT).move_to([0, -3.65, 0])
        self.play(m.Create(frame), m.FadeIn(note), run_time=0.8)
        self.wait(3.2)
        self.play(m.FadeOut(frame), m.FadeOut(note), m.Transform(head, label("Feed in zeros: the word leaves the far end, in the order it went in", 24).move_to(head)), run_time=0.7)

        for k in range(W + 1, len(STREAM) + 1):
            tick(k, 0.4)

        note = label(f"Serial out: the same {word}, four clocks late", 20, SOFT).move_to([0, -3.65, 0])
        self.play(m.Create(m.SurroundingRectangle(m.VGroup(*outs), color=ON, buff=0.12, stroke_width=2)), m.FadeIn(note), run_time=0.9)
        self.wait(2.4)

        self.play(m.FadeOut(m.Group(*self.mobjects)), run_time=0.8)
        end = label("A shift register turns a stream into a word and back, one bit per clock.", 28)
        self.play(m.FadeIn(end))
        self.wait(1.6)
