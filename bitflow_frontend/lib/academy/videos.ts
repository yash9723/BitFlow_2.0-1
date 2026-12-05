/**
 * lib/academy/videos.ts — the Academy's short explainer videos (ManimGX scenes in manim/, rendered to
 * public/academy/video/). Each has a poster and caption cues; the cues make the subtitle track and the transcript, so
 * the two never disagree. scripts/academy-video.check.ts checks the files exist and the scenes' numbers are the model's.
 */
export interface Cue { from: number; to: number; text: string }
export interface AcademyVideo { id: string; title: string; seconds: number; cues: Cue[] }

export const VIDEOS: AcademyVideo[] = [
  {
    id: "cmos-inverter", title: "A CMOS inverter, switch by switch", seconds: 34.4,
    cues: [
      { from: 0, to: 2.6, text: "A CMOS inverter: two transistors that never agree." },
      { from: 2.6, to: 6.2, text: "A PMOS above, joined to the supply. An NMOS below, joined to ground. One input drives both gates." },
      { from: 6.2, to: 10.6, text: "Input low: the PMOS is on, so the output joins the supply and reads 1." },
      { from: 10.6, to: 14.2, text: "Input high: the NMOS is on, so the output joins ground and reads 0." },
      { from: 15.2, to: 23.4, text: "Sweep the input from 0 to 1.8 V and trace the output: flat, a sharp fall, flat again." },
      { from: 23.4, to: 25.8, text: "It switches at 0.90 V, half the supply, because the PMOS is 2.5 times wider than the NMOS." },
      { from: 25.8, to: 31, text: "Current from the supply only flows while both transistors are partly on: 62 µA at the switching point." },
      { from: 31.8, to: 34.4, text: "Input up, output down. Current only while it switches." },
    ],
  },
  {
    id: "cmos-nand", title: "A CMOS NAND, path by path", seconds: 38.2,
    cues: [
      { from: 0, to: 2.8, text: "A CMOS NAND: its output is low only when both inputs are high." },
      { from: 2.8, to: 7.8, text: "Two PMOS in parallel from the supply, two NMOS in series to ground. Each input drives one of each." },
      { from: 7.8, to: 11.1, text: "A = 0, B = 0: both PMOS are on, so the output joins the supply. Y = 1." },
      { from: 11.1, to: 14.4, text: "A = 0, B = 1: B's NMOS is on, but A's blocks the way down. Still 1." },
      { from: 14.4, to: 17.7, text: "A = 1, B = 0: A's NMOS is on, but B's blocks it. Still 1." },
      { from: 17.7, to: 21, text: "A = 1, B = 1: both NMOS on, both PMOS off. The output drains to ground: Y = 0." },
      { from: 22.8, to: 30, text: "Now hold A high, raise B, and trace the voltages." },
      { from: 30, to: 34.8, text: "Node x, between the two NMOS, empties first. The output follows, half way down 36 ps after B rises." },
      { from: 35.6, to: 38.2, text: "Parallel up, series down: low only when both are high." },
    ],
  },
  {
    id: "dram-cell", title: "A DRAM cell, and why it forgets", seconds: 43,
    cues: [
      { from: 0, to: 2.8, text: "A DRAM cell: one transistor, one capacitor, and a leak." },
      { from: 2.8, to: 7.4, text: "The word line opens the transistor and joins the cell's 25 fF capacitor to the bit line, ten times bigger at 250 fF." },
      { from: 7.4, to: 13, text: "The cell's charge leaks away, 4% every 4 ms. Below half it reads as 0, so a 1 lasts 68 ms." },
      { from: 13, to: 17, text: "So every row is refreshed every 64 ms, just before its 1s fade past half." },
      { from: 17.7, to: 21, text: "To read, open the transistor. The cell shares its charge with the bit line, which is held at half." },
      { from: 21, to: 25.2, text: "A full 1 moves the bit line just 54.5 mV. The sense amplifier drives it to a full 1, and that refills the cell." },
      { from: 25.2, to: 32.2, text: "After 64 ms, a refresh on time: the swing is only 2.2 mV, but it's above half, so the 1 is written back at full charge." },
      { from: 32.2, to: 39.6, text: "After 72 ms it's too late: the bit line moves 2.2 mV the wrong way, and the sense amplifier writes back a 0." },
      { from: 40.4, to: 43, text: "Every read writes back; every row is refreshed before it falls past half." },
    ],
  },
  {
    id: "shift-register", title: "A shift register, one clock at a time", seconds: 33.2,
    cues: [
      { from: 0, to: 2.8, text: "A shift register: four flip-flops sharing one clock." },
      { from: 2.8, to: 8.6, text: "Each flip-flop's output Q feeds the next one's input D, and the same clock reaches all four." },
      { from: 8.6, to: 15.4, text: "At each rising edge, every flip-flop takes its neighbour's bit at once. The word 1011 goes in one bit per clock." },
      { from: 15.4, to: 20.1, text: "After four clocks all four bits sit side by side: serial in, parallel out. The first bit in went farthest, so Q3 to Q0 reads 1011." },
      { from: 20.1, to: 26.5, text: "Now feed in zeros. Each clock pushes one bit out of the far end." },
      { from: 26.5, to: 30.6, text: "Serial out: the same 1011, in the order it went in, four clocks late." },
      { from: 30.6, to: 33.2, text: "A shift register turns a stream into a word and back, one bit per clock." },
    ],
  },
  {
    id: "master-slave", title: "A master-slave flip-flop, latch by latch", seconds: 39.9,
    cues: [
      { from: 0, to: 3, text: "A master-slave flip-flop: two latches on one clock, never open together." },
      { from: 3, to: 7.5, text: "D goes into the master latch, the master's output into the slave, and the slave's output is Q. One clock enables both." },
      { from: 7.5, to: 12.3, text: "A bubble inverts the master's enable, so the master is open while the clock is low, and the slave while it's high." },
      { from: 12.3, to: 15.8, text: "In the first cycle D changes while the clock is high. The master is shut, so it holds." },
      { from: 15.8, to: 19.5, text: "The clock falls: the master opens and follows D, while the slave holds." },
      { from: 19.5, to: 24, text: "The clock rises: the master shuts, and the slave copies it. Q changes only at this edge." },
      { from: 24, to: 29.4, text: "Cycle after cycle, Q takes the value D had just before each rising edge." },
      { from: 29.4, to: 33.6, text: "A glitch on D while the clock is high never gets through, because the master is shut." },
      { from: 33.6, to: 37.3, text: "Q is D one rising edge late, and nothing in between ever reaches it." },
      { from: 37.3, to: 39.9, text: "Two latches, opposite phases: an edge-triggered flip-flop." },
    ],
  },
  {
    id: "ripple-counter", title: "A ripple counter, one delay at a time", seconds: 41.2,
    cues: [
      { from: 0, to: 3, text: "A ripple counter: each flip-flop is clocked by the one before it." },
      { from: 3, to: 5.6, text: "Four toggle flip-flops in a row. Each one's output clocks the next." },
      { from: 5.6, to: 8.8, text: "Only the first sees the clock. Each of the others toggles when the one before it falls from 1 to 0." },
      { from: 8.8, to: 17, text: "From 7, one clock edge. The change walks along the chain, one flip-flop delay at a time." },
      { from: 17, to: 21, text: "On the way it read 6, 4 and 0: wrong values that anything decoding the count could act on." },
      { from: 21, to: 29.2, text: "From 15, all four have to toggle." },
      { from: 29.2, to: 33.2, text: "14, 12, 8, then 0: the longest ripple, one delay for every bit." },
      { from: 33.2, to: 38.6, text: "The chain must settle before it's read. 5 bits of 10 ns take 50 ns, so the clock can be at most 20 MHz." },
      { from: 38.6, to: 41.2, text: "Cheap to build, slow to settle: a ripple counter." },
    ],
  },
  {
    id: "mosfet", title: "Inside a transistor: channel and pinch-off", seconds: 41.4,
    cues: [
      { from: 0, to: 4, text: "Inside a transistor: how the channel forms, and why the current stops growing." },
      { from: 4, to: 8.6, text: "An NMOS: two n-type islands in p-type silicon, the source and the drain, and a gate above the gap between them." },
      { from: 8.6, to: 13.4, text: "Raise the gate past the threshold, 0.45 V, and electrons gather under it: a channel joins source and drain." },
      { from: 13.4, to: 17.9, text: "Raise the drain: current flows, and the channel thins toward the drain end." },
      { from: 17.9, to: 20.8, text: "At V_DS = V_GS − V_T, 0.75 V here, the channel just reaches zero at the drain: pinch-off." },
      { from: 20.8, to: 27.5, text: "Beyond it, more drain voltage barely adds current: the transistor is saturated." },
      { from: 27.5, to: 33.3, text: "Each gate voltage sets its own ceiling, growing as the square of the overdrive." },
      { from: 33.3, to: 38.8, text: "The square law: 0.42 µm by 0.15 µm gives W/L = 2.8, and 1.35 V of overdrive squared is 1.8225 V², so about 0.51 mA." },
      { from: 38.8, to: 41.4, text: "A switch with a current limit: the MOSFET." },
    ],
  },
  {
    id: "fsm", title: "A state machine that spots 101", seconds: 49.6,
    cues: [
      { from: 0, to: 3.2, text: "A 101 detector. A Moore machine: its output depends on the state alone." },
      { from: 3.2, to: 7, text: "Four states, one for each amount of 101 it has seen. The output is written in the circle." },
      { from: 7, to: 11.6, text: "Each arrow is an input: 1 moves it further into 101, a wrong bit sends it back." },
      { from: 11.6, to: 18, text: "An input stream, read one bit per clock edge." },
      { from: 18, to: 21.6, text: "Three clocks after the first 1: 101, and y goes high while it sits in S101." },
      { from: 21.6, to: 25.2, text: "From S101 a 0 goes to S10, not S0: that 1 and this 0 are already 10." },
      { from: 25.2, to: 28.8, text: "Overlap: the last 1 of the first 101 is the first 1 of this one." },
      { from: 28.8, to: 32.6, text: "From S101 a 1 goes to S1: in 1011, only the last 1 can start a new 101." },
      { from: 32.6, to: 37.2, text: "100 holds nothing of 101, so it goes all the way back to S0." },
      { from: 37.2, to: 41.5, text: "And again. y is high for exactly the clocks it spends in S101." },
      { from: 41.5, to: 46.9, text: "A detector for an n-bit pattern needs n + 1 states as a Moore machine, n as a Mealy. So 1011 needs 5 Moore states." },
      { from: 46.9, to: 49.6, text: "States remember, arrows decide: a finite state machine." },
    ],
  },
  {
    id: "rtl-to-gds", title: "From RTL to GDS, stage by stage", seconds: 46.6,
    cues: [
      { from: 0, to: 3.4, text: "From RTL to GDS: the back half of the flow, from a netlist of cells to the shapes a fab prints." },
      { from: 3.4, to: 8.6, text: "Synthesis gave a netlist: a 2-bit counter in five sky130 standard cells, joined by six nets." },
      { from: 8.6, to: 13.4, text: "Floorplan: three standard-cell rows of 28 sites each, with VDD and VSS rails between them." },
      { from: 13.4, to: 17.8, text: "Placement: every cell snaps into a row slot, no overlaps, connected cells kept close." },
      { from: 17.8, to: 19.3, text: "Clock tree: a clock buffer goes in, and the clock is routed from the input pin to both flip-flops." },
      { from: 19.3, to: 22.1, text: "All five placed: 51 of 84 sites, 61% utilization. The rest is room for the router." },
      { from: 22.1, to: 26.3, text: "The clock net: from the clk pin to the buffer, and from the buffer to both flip-flops." },
      { from: 26.3, to: 35.6, text: "Routing: metal 1 (blue) runs along the rows, metal 2 (amber) across them, with a via at every bend. 34 µm of wire, 49 with the clock." },
      { from: 35.6, to: 39.7, text: "Signoff: the design rule check finds no spacing errors, and the layout matches the netlist (LVS)." },
      { from: 39.7, to: 43.8, text: "Stream out GDSII: these shapes, layer by layer, are what the fab prints." },
      { from: 43.8, to: 46.6, text: "Floorplan, place, clock, route, sign off: RTL becomes GDS." },
    ],
  },
  {
    id: "timing", title: "Setup and hold, around one clock edge", seconds: 41.7,
    cues: [
      { from: 0, to: 6.7, text: "Setup and hold: when D may change, around the clock edge that captures it." },
      { from: 6.7, to: 10.0, text: "D must hold still from setup before the edge until hold after it: the red window. Here 1.5 ns and 1 ns." },
      { from: 10.0, to: 15.4, text: "3 ns before the edge: D is stable through the window, so Q takes the new 1, 0.8 ns after the edge." },
      { from: 15.4, to: 21.2, text: "0.5 ns before the edge, inside the window: Q can hang halfway (metastable), then fall either way." },
      { from: 21.2, to: 27.1, text: "2 ns after the edge, past hold: the edge already took the old 0. The 1 waits for the next edge." },
      { from: 27.1, to: 30.5, text: "One path, flip-flop to flip-flop: the clock period has to cover all of it." },
      { from: 30.5, to: 34.7, text: "The setup check uses the slowest path: T_clk is at least 2 + 5 + 1 = 8 ns, so f_max = 125 MHz." },
      { from: 34.7, to: 38.9, text: "Hold uses the fastest path and no clock period: slowing the clock can't fix a hold violation." },
      { from: 38.9, to: 41.7, text: "Stable through the window, and the edge captures what you meant." },
    ],
  },
];

export const videoById = (id: string) => VIDEOS.find((v) => v.id === id);
export const videoSrc = (id: string) => `/academy/video/${id}.mp4`;
export const posterSrc = (id: string) => `/academy/video/${id}.jpg`;

/** The cues as a WebVTT file. */
export function vttOf(v: AcademyVideo): string {
  const t = (s: number) => {
    const ms = Math.round(s * 1000), h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), sec = Math.floor((ms % 6e4) / 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
  };
  return "WEBVTT\n\n" + v.cues.map((c, i) => `${i + 1}\n${t(c.from)} --> ${t(c.to)}\n${c.text}\n`).join("\n");
}
