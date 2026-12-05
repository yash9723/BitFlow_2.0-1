"""manim/timing.py — the Academy's setup and hold video (ManimGX), rendered to public/academy/video/timing.mp4:

    manimgx render manim/timing.py Timing -r 1280x720 --fps 30 --crf 26 -o public/academy/video/timing.mp4

Three captures on one clock edge, with the window the timing chapter's SetupHold animation and Fig 17.1 use
(setup 1.5 ns, hold 1 ns, clock-to-Q 0.8 ns): D changing well before the window (Q takes the new value), inside it
(metastable), and after it (Q keeps the old value). Then the chapter's worked example of the setup budget, and why hold
can't be fixed by slowing the clock. FACTS restates those numbers; scripts/academy-video.check.ts checks them against
captureResult, timingBudget and the chapter's example, and the scene asserts its own verdicts. Slight colour as in the
figure: clock green, D blue, the window red.
"""
import manimgx as m
import numpy as np

FACTS = {"setup": 1.5, "hold": 1, "clk_q": 0.8, "early": -3, "inside": -0.5, "late": 2,
         "ex_clkq": 2, "ex_logic": 5, "ex_setup": 1, "ex_fmax": 125}

BG, INK, DIM, SOFT, ON, INFO, WARN, BAD = "#07080a", "#c8cad6", "#4a4d60", "#8a8da0", "#00e87a", "#4db8ff", "#ffb547", "#ff6b6b"
m.config.background_color = BG

SETUP, HOLD, CLK_Q = FACTS["setup"], FACTS["hold"], FACTS["clk_q"]


def capture(edge: float) -> str:
    """captureResult (lib/academy/anim.ts): D's change at `edge` ns relative to the clock edge."""
    return "new" if edge <= -SETUP else "old" if edge >= HOLD else "metastable"


assert [capture(FACTS[k]) for k in ("early", "inside", "late")] == ["new", "metastable", "old"]
NEED = FACTS["ex_clkq"] + FACTS["ex_logic"] + FACTS["ex_setup"]
assert round(1000 / NEED) == FACTS["ex_fmax"], "f_max = 1 / (t_clk-q + t_logic + t_setup)"

# ── layout: three waveform rows on a shared time axis, zero at the clock edge ──
T0, T1, XS, XC = -5.5, 6.0, 0.88, 0.6
ROW = {"clk": 1.75, "D": 0.35, "Q": -1.05}
AMP, NOTE_Y = 0.42, -2.75


def X(ns: float) -> float:
    return XC + ns * XS


def wave(row: str, steps: list, color: str, width: float = 3.5) -> m.VMobject:
    """A digital waveform: steps is [(t, level)] with levels 0..1, drawn as corners from T0 to T1."""
    y0 = ROW[row] - AMP / 2
    pts, level = [], steps[0][1]
    pts.append([X(T0), y0 + AMP * level, 0])
    for t, lv in steps[1:]:
        pts.append([X(t), y0 + AMP * level, 0])
        pts.append([X(t), y0 + AMP * lv, 0])
        level = lv
    pts.append([X(T1), y0 + AMP * level, 0])
    return m.VMobject(stroke_color=color, stroke_width=width).set_points_as_corners(pts)


def label(text: str, size: int = 24, color: str = INK, font: str = "sans") -> m.Text:
    return m.Text(text, font_size=size, color=color, font=font)


def q_wave(edge: float) -> m.VMobject:
    r = capture(edge)
    if r == "new":
        return wave("Q", [(T0, 0), (CLK_Q, 1)], ON)
    if r == "old":
        return wave("Q", [(T0, 0)], ON)
    # metastable: rises halfway at clock-to-Q, trembles, then falls one way (here, to 1)
    y0, pts = ROW["Q"] - AMP / 2, []
    pts += [[X(T0), y0, 0], [X(CLK_Q), y0, 0], [X(CLK_Q), y0 + AMP / 2, 0]]
    for i in range(1, 25):
        t = CLK_Q + i * 0.1
        pts.append([X(t), y0 + AMP / 2 + 0.07 * np.sin(i * 2.3), 0])
    pts += [[X(3.3), y0 + AMP, 0], [X(T1), y0 + AMP, 0]]
    return m.VMobject(stroke_color=BAD, stroke_width=3.5).set_points_as_corners(pts)


CASES = [
    ("early", "3 ns before the edge: D is stable through the window, so Q takes the new 1, 0.8 ns after the edge"),
    ("inside", "0.5 ns before the edge, inside the window: Q can hang halfway (metastable), then fall either way"),
    ("late", "2 ns after the edge, past hold: the edge already took the old 0. The 1 waits for the next edge"),
]


class Timing(m.Scene):
    def construct(self) -> None:
        title = label("Setup and hold", 44).to_edge(m.UP, buff=0.45)
        sub = label("When D may change, around the clock edge that captures it", 26, DIM).next_to(title, m.DOWN, buff=0.2)
        self.play(m.Write(title), m.FadeIn(sub, shift=0.2 * m.UP))
        self.wait(1.4)
        self.play(m.FadeOut(sub), m.FadeOut(title))

        # ── the clock edge and the window around it ──────────────────────────────
        names = m.VGroup(*[label(n, 24, c, "mono").move_to([X(T0) - 0.55, ROW[n], 0]) for n, c in (("clk", ON), ("D", INFO), ("Q", INK))])
        clk = wave("clk", [(T0, 0), (0, 1)], ON)
        edge = m.DashedLine([X(0), ROW["clk"] + 0.55, 0], [X(0), ROW["Q"] - 0.45, 0], color=SOFT, dash_length=0.08)
        note = label("The clock rises at the dashed line. That edge is when the flip-flop decides", 21).move_to([0, NOTE_Y, 0])
        self.play(m.FadeIn(names), m.Create(clk), m.FadeIn(note), run_time=1.2)
        self.play(m.Create(edge), run_time=0.5)
        self.wait(1.6)

        top, bottom = ROW["clk"] + 0.5, ROW["Q"] - 0.4
        window = m.Rectangle(width=(SETUP + HOLD) * XS, height=top - bottom, stroke_width=0, fill_color=BAD, fill_opacity=0.13)
        window.move_to([X((HOLD - SETUP) / 2), (top + bottom) / 2, 0])
        su = label(f"setup {SETUP:g} ns", 18, BAD, "mono").next_to([X(-SETUP / 2), top, 0], m.UP, buff=0.1)
        ho = label(f"hold {HOLD:g} ns", 18, BAD, "mono").next_to([X(HOLD / 2), top, 0], m.UP, buff=0.1)
        ho.shift(0.35 * m.RIGHT)
        su.shift(0.35 * m.LEFT)
        ticks = m.VGroup(*[m.Line([X(t), ROW["Q"] - 0.62, 0], [X(t), ROW["Q"] - 0.5, 0], color=DIM, stroke_width=2) for t in range(-5, 7)])
        tnum = m.VGroup(*[label(f"{t:+d}" if t else "0", 17, DIM, "mono").next_to([X(t), ROW["Q"] - 0.62, 0], m.DOWN, buff=0.06) for t in range(-4, 6, 2)])
        self.play(m.FadeIn(window), m.FadeIn(su), m.FadeIn(ho), m.FadeIn(ticks), m.FadeIn(tnum),
                  m.Transform(note, label("D must hold still from setup before the edge until hold after it: the red window", 21).move_to(note)), run_time=0.9)
        self.wait(2.4)

        # ── three captures ───────────────────────────────────────────────────────
        d_wave, q_now, tag = None, None, None
        for key, text in CASES:
            at = FACTS[key]
            d_new, q_new = wave("D", [(T0, 0), (at, 1)], INFO), q_wave(at)
            r = capture(at)
            tag_new = label({"new": "Q = 1, the new value", "old": "Q = 0, the old value", "metastable": "metastable"}[r], 20,
                            BAD if r == "metastable" else ON, "mono").move_to([X(T1) - 1.25, ROW["Q"] + 0.55, 0])
            if d_wave is None:
                self.play(m.Create(d_new), m.Transform(note, label(text, 21).move_to(note)), run_time=1.0)
                d_wave = d_new
            else:
                self.play(m.Transform(d_wave, d_new), m.FadeOut(q_now), m.FadeOut(tag), m.Transform(note, label(text, 21).move_to(note)), run_time=0.9)
            mark = m.Dot([X(at), ROW["D"], 0], radius=0.07, color=INFO)
            self.play(m.Flash(mark, color=INFO, line_length=0.15, flash_radius=0.25), run_time=0.5)
            self.play(m.Create(q_new), m.FadeIn(tag_new), run_time=1.4 if r == "metastable" else 0.9)
            q_now, tag = q_new, tag_new
            self.wait(3.0)

        # ── the setup budget: the chapter's worked example ───────────────────────
        self.play(*[m.FadeOut(o) for o in [names, clk, edge, window, su, ho, ticks, tnum, d_wave, q_now, tag]], run_time=0.6)
        cq, lg, st = FACTS["ex_clkq"], FACTS["ex_logic"], FACTS["ex_setup"]
        BW = 1.15
        parts = [(cq, "clk-to-Q", ON), (lg, "logic", INFO), (st, "setup", BAD)]
        x, bars = -NEED * BW / 2, m.VGroup()
        for ns, name, color in parts:
            r = m.Rectangle(width=ns * BW, height=0.7, stroke_color=color, stroke_width=2.5, fill_color=color, fill_opacity=0.14)
            r.move_to([x + ns * BW / 2, 0.9, 0])
            t = label(f"{name} {ns} ns", 20, color, "mono").move_to(r)
            if t.width > r.width - 0.12:
                t.next_to(r, m.UP, buff=0.12)
            bars.add(m.VGroup(r, t))
            x += ns * BW
        ffa = label("flip-flop", 18, SOFT, "mono").next_to(bars, m.LEFT, buff=0.25)
        ffb = label("flip-flop", 18, SOFT, "mono").next_to(bars, m.RIGHT, buff=0.25)
        self.play(m.FadeIn(ffa), m.FadeIn(ffb), m.LaggedStart(*[m.FadeIn(b, shift=0.2 * m.RIGHT) for b in bars], lag_ratio=0.4),
                  m.Transform(note, label("One path, flip-flop to flip-flop: the clock period has to cover all of it", 21).move_to(note)), run_time=1.6)
        self.wait(1.8)
        eq = label(f"T_clk ≥ {cq} + {lg} + {st} = {NEED} ns", 30, INK, "mono").move_to([0, -0.4, 0])
        fm = label(f"f_max = 1 / {NEED} ns = {FACTS['ex_fmax']} MHz", 30, ON, "mono").next_to(eq, m.DOWN, buff=0.3)
        self.play(m.Write(eq), m.Transform(note, label("The setup check uses the slowest path, and sets the fastest clock", 21).move_to(note)), run_time=1.0)
        self.play(m.FadeIn(fm, shift=0.2 * m.UP), run_time=0.6)
        self.wait(2.6)
        self.play(m.Transform(note, label("Hold uses the fastest path and no clock period: slowing the clock can't fix a hold violation", 21).move_to(note)), run_time=0.6)
        self.wait(3.0)

        self.play(*[m.FadeOut(o) for o in [bars, ffa, ffb, eq, fm, note]], run_time=0.6)
        end = label("Stable through the window, and the edge captures what you meant.", 30)
        self.play(m.FadeIn(end))
        self.wait(1.8)
