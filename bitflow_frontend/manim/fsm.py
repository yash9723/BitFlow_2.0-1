"""manim/fsm.py — the Academy's state machine video (ManimGX), rendered to public/academy/video/fsm.mp4:

    manimgx render manim/fsm.py Fsm -r 1280x720 --fps 30 --crf 26 -o public/academy/video/fsm.mp4

The chapter's Moore 101 detector: four states, one per amount of 101 seen so far, with the output written in the
circle. An input stream with overlapping matches walks through it one clock at a time. FACTS restates the model:
MOORE_101 (lib/academy/anim.ts) run over the stream, as binary numbers, the state a 0 leads to after a match, and the
chapter's practice question on how many states a 4-bit pattern needs; scripts/academy-video.check.ts checks them, and
the scene asserts its own walk against them.
"""
import manimgx as m
import numpy as np

FACTS = {"states": 4, "stream_len": 12, "stream": 3429, "outputs": 321, "overlap_next": 2,
         "practice_bits": 4, "practice_states": 5}  # stream 110101100101, outputs 000101000001, as binary numbers

BG, INK, DIM, SOFT, ON, INFO, WARN = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547"
m.config.background_color = BG

# MOORE_101: name, next state on input 0 and on 1, output
STATES = [("S0", (0, 1), 0), ("S1", (2, 1), 0), ("S10", (0, 3), 0), ("S101", (2, 1), 1)]
N = FACTS["stream_len"]
STREAM = [(FACTS["stream"] >> (N - 1 - i)) & 1 for i in range(N)]


def walk(bits: list) -> tuple:
    s, path, outs = 0, [0], []
    for x in bits:
        s = STATES[s][1][x]
        path.append(s)
        outs.append(STATES[s][2])
    return path, outs


PATH, OUTS = walk(STREAM)
assert len(STATES) == FACTS["states"] and int("".join(map(str, OUTS)), 2) == FACTS["outputs"], "the walk is the model's"
assert STATES[3][1][0] == FACTS["overlap_next"], "after a match, a 0 is already 10 of the next"
assert FACTS["practice_states"] == FACTS["practice_bits"] + 1, "a Moore detector for n bits needs n + 1 states"


def label(text: str, size: int = 26, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


# ── layout: a kite, so no arrow crosses another ──────────────────────────────
R = 0.58
POS = [np.array(p, dtype=float) for p in ([-3.6, 0.25, 0], [0, 1.8, 0], [0, -1.2, 0], [3.6, 0.25, 0])]
TAPE_X, TAPE_DX, X_ROW, Y_ROW = -3.3, 0.6, -2.95, -3.5
NOTE_Y = -2.28


def rim(i: int, toward) -> np.ndarray:
    d = toward - POS[i]
    return POS[i] + R * d / np.linalg.norm(d)


def edge(a: int, b: int, bend: float = 0.0) -> m.VMobject:
    p, q = rim(a, POS[b]), rim(b, POS[a])
    if bend:
        return m.CurvedArrow(p, q, angle=bend, color=SOFT, stroke_width=3, tip_length=0.18)
    return m.Arrow(p, q, buff=0, color=SOFT, stroke_width=3, tip_length=0.18)


def loop(i: int, deg: float) -> m.VMobject:
    a, s = np.radians(deg), 0.45
    p = POS[i] + R * np.array([np.cos(a - s), np.sin(a - s), 0])
    q = POS[i] + R * np.array([np.cos(a + s), np.sin(a + s), 0])
    return m.CurvedArrow(p, q, angle=4.4, color=SOFT, stroke_width=3, tip_length=0.18)


# What the note says after the clocks that don't complete a match
AFTER = {
    4: "From S101 a 0 goes to S10, not S0: that 1 and this 0 are already 10",
    6: "From S101 a 1 goes to S1: in 1011, only the last 1 can start a new 101",
    8: "100 holds nothing of 101, so it goes all the way back to S0",
}


class Fsm(m.Scene):
    def construct(self) -> None:
        title = label("A 101 detector", 44).to_edge(m.UP, buff=0.45)
        sub = label("A Moore machine: its output depends on the state alone", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.2)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── states: how much of 101 it has seen, output in the circle ────────────
        circles = m.VGroup(*[m.Circle(radius=R, stroke_color=ON if o else INK, stroke_width=3).move_to(POS[i]) for i, (_, _, o) in enumerate(STATES)])
        names = m.VGroup(*[m.VGroup(label(n, 22, INK, "mono"), label(f"y={o}", 16, ON if o else SOFT, "mono")).arrange(m.DOWN, buff=0.06).move_to(POS[i])
                           for i, (n, _, o) in enumerate(STATES)])
        seen = ["nothing yet", "seen 1", "seen 10", "seen 101"]
        tags = m.VGroup(*[label(t, 17, DIM).next_to(circles[i], d, buff=0.24) for i, (t, d) in enumerate(zip(seen, [m.DOWN, m.RIGHT, m.RIGHT, m.DOWN]))])
        note = label("Four states, one for each amount of 101 it has seen. The output is written in the circle", 21).move_to([0, NOTE_Y, 0])
        self.play(m.LaggedStart(*[m.Create(c) for c in circles], lag_ratio=0.15), m.FadeIn(names), run_time=1.2)
        self.play(m.FadeIn(tags), m.FadeIn(note), run_time=0.6)
        self.wait(2.0)

        # ── arrows: where each input leads ───────────────────────────────────────
        arrows = {
            (0, 0): loop(0, 180), (0, 1): edge(0, 1), (1, 1): loop(1, 90), (1, 0): edge(1, 2),
            (2, 1): edge(2, 3, 0.5), (2, 0): edge(2, 0), (3, 0): edge(3, 2, 0.5), (3, 1): edge(3, 1),
        }
        bits = m.VGroup()
        for (s, x), arr in arrows.items():
            mid = arr.point_from_proportion(0.5)
            if (s, x) in [(0, 0), (1, 1)]:
                off = mid - POS[s]
            elif (s, x) in [(2, 1), (3, 0)]:             # the curved pair: beside its own bulge
                off = mid - (POS[2] + POS[3]) / 2
            else:
                off = np.cross(arr.get_end() - arr.get_start(), [0, 0, 1])
            off = off / (np.linalg.norm(off) or 1)
            bits.add(label(str(x), 20, INFO, "mono").move_to(mid + 0.24 * off))
        self.play(m.Transform(note, label("Each arrow is an input: 1 moves it further into 101, a wrong bit sends it back", 21).move_to(note)),
                  m.LaggedStart(*[m.Create(a) for a in arrows.values()], lag_ratio=0.1), m.FadeIn(bits), run_time=2.2)
        self.wait(2.4)

        # ── the stream, one clock at a time ──────────────────────────────────────
        rows = m.VGroup(label("x", 22, INFO, "mono").move_to([TAPE_X - 0.75, X_ROW, 0]), label("y", 22, ON, "mono").move_to([TAPE_X - 0.75, Y_ROW, 0]))
        tape = m.VGroup(*[label(str(b), 24, SOFT, "mono").move_to([TAPE_X + i * TAPE_DX, X_ROW, 0]) for i, b in enumerate(STREAM)])
        ring = m.Circle(radius=R + 0.1, stroke_color=ON, stroke_width=5).move_to(POS[0])
        cursor = m.SurroundingRectangle(tape[0], color=INFO, buff=0.08, stroke_width=2.5)
        self.play(m.FadeIn(rows), m.FadeIn(tape), m.Create(ring),
                  m.Transform(note, label("An input stream, read one bit per clock edge", 21).move_to(note)), run_time=0.9)
        self.play(m.Create(cursor), run_time=0.3)
        outs = m.VGroup()
        for i, x in enumerate(STREAM):
            a, b = PATH[i], PATH[i + 1]
            slow = i < 4
            if i:
                self.play(cursor.animate.move_to(tape[i]), run_time=0.25)
            flash = arrows[(a, x)].copy().set_color(INFO).set_stroke(width=6)
            self.play(m.FadeIn(flash), tape[i].animate.set_color(INFO), run_time=0.3 if slow else 0.18)
            y = OUTS[i]
            out = label(str(y), 24, ON if y else DIM, "mono").move_to([TAPE_X + i * TAPE_DX, Y_ROW, 0])
            outs.add(out)
            self.play(ring.animate.move_to(POS[b]), m.FadeOut(flash), m.FadeIn(out), run_time=0.55 if slow else 0.4)
            if y:
                box = m.SurroundingRectangle(m.VGroup(*tape[i - 2:i + 1]), color=ON, buff=0.1, stroke_width=2.5)
                text = ("Three clocks after the first 1: 101, and y goes high while it sits in S101" if i == 3 else
                        "Overlap: the last 1 of the first 101 is the first 1 of this one" if i == 5 else
                        "And again. y is high for exactly the clocks it spends in S101")
                self.play(m.Create(box), m.Transform(note, label(text, 21).move_to(note)), run_time=0.5)
                self.wait(2.0 if i < 11 else 1.6)
                self.play(m.FadeOut(box), run_time=0.3)
            elif i in AFTER:
                self.play(m.Transform(note, label(AFTER[i], 21).move_to(note)), run_time=0.5)
                self.wait(2.2 if i == 4 else 1.6)
            elif slow:
                self.wait(0.35)
        self.wait(1.4)

        # ── how many states a detector needs ─────────────────────────────────────
        self.play(*[m.FadeOut(o) for o in [circles, names, tags, *arrows.values(), bits, rows, tape, outs, ring, cursor, note]], run_time=0.6)
        nb, ns = FACTS["practice_bits"], FACTS["practice_states"]
        rule = m.VGroup(label("A detector for an n-bit pattern needs", 30),
                        label("Moore:  n + 1 states", 32, ON, "mono"), label("Mealy:  n states", 32, INFO, "mono")).arrange(m.DOWN, buff=0.35).move_to([0, 0.9, 0])
        why = label(f"One per bit matched so far, 0 to n. So a {nb}-bit pattern like 1011 needs {ns} Moore states", 24, SOFT).next_to(rule, m.DOWN, buff=0.6)
        self.play(m.FadeIn(rule[0]), run_time=0.5)
        self.play(m.LaggedStart(m.FadeIn(rule[1], shift=0.2 * m.UP), m.FadeIn(rule[2], shift=0.2 * m.UP), lag_ratio=0.4), run_time=0.9)
        self.play(m.FadeIn(why), run_time=0.6)
        self.wait(2.8)

        self.play(m.FadeOut(rule), m.FadeOut(why), run_time=0.6)
        end = label("States remember, arrows decide: a finite state machine.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.6)
