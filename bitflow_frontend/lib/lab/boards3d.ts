/**
 * lib/lab/boards3d.ts — the boards the Board Lab can show (components/lab/Board3D.tsx):
 * the all-parts lab board, boards drawn in code after their makers' pictures
 * (components/lab/scene/real.ts), and real boards exported from their own KiCad files (scripts/board-models.mjs →
 * public/models/<id>.glb + .json).
 */
import type { Look } from "../3d/boardlook";
import type { BoardId } from "../synth/boards";

export type ViewId = "lab" | "tangnano9k" | "tangnano20k" | "basys3" | "ulx3s" | "orangecrab" | "icezum" | "tinyfpga-bx" | "fomu" | "icestick" | "icebreaker" | "de10-lite" | "nexys-a7" | "arty-a7";

export interface BoardModelView {
  id: ViewId;
  name: string;
  /** What's on it, in a few words. */
  about: string;
  /** The board this view stands for under "Put it on a real board" (null: none that builds in the browser). */
  flash: BoardId | null;
  /** public/models/<model>.glb and .json, for boards exported from KiCad. */
  model?: string;
  /** The colours its maker gave it. */
  look?: Look;
  /** Parts its design file names but has no 3D shape for: what, where (mm, as in the file), and how it's turned (quarter turns to the left). */
  adds?: [kind: "usbC" | "microUsb" | "hdmi" | "jst" | "audio" | "card" | "button" | "crystal" | "oscillator" | "sdram" | "dip" | "chip", x: number, y: number, turn?: number, w?: number, d?: number, label?: string][];
  /** Its parts are on the side its file calls the back. */
  flip?: boolean;
  /** Who made it and under what licence (shown under the board). */
  credit?: string;
  /** LED channels shown as one RGB LED (led[0..2] are its red, green, blue). */
  ledsAsRgb?: boolean;
  /** Colour of each LED, LED 0 first; default green. */
  ledColors?: string[];
  /** Parts this view has beyond what lib/lab/run.ts missingParts() knows of the board (e.g. its display). */
  has?: string[];
  /** Shown as a board to look at; its build board, if any, has none of the lab's parts. */
  showcase?: string;
}

export const VIEWS: BoardModelView[] = [
  { id: "lab", name: "Lab board", about: "Six LEDs, a display, switches, buttons and an RGB light: every part the lessons use.", flash: null },
  { id: "tangnano9k", name: "Tang Nano 9K", about: "Gowin GW1NR-9 · 6 LEDs, 2 buttons, HDMI", flash: "tangnano9k" },
  { id: "tangnano20k", name: "Tang Nano 20K", about: "Gowin GW2AR-18 · 6 LEDs, 2 buttons, HDMI", flash: "tangnano20k" },
  { id: "icezum", name: "Icezum Alhambra", about: "Lattice iCE40HX1K · 8 LEDs, 2 buttons, Arduino headers", flash: "icezum", model: "icezum", look: { mask: "#06204a", tinned: true }, adds: [["microUsb", 98.49, 113.32]],
    credit: "Icezum Alhambra by FPGAwars, from its KiCad design (GPL-3.0)" },
  { id: "ulx3s", name: "ULX3S", about: "Lattice ECP5 · 8 LEDs, 6 buttons, 4 switches, HDMI", flash: "ulx3s-85f", model: "ulx3s", look: { mask: "#05402a" },
    adds: [["hdmi", 145.296, 66.6, -1], ["audio", 124.468, 69.6, -1], ["oscillator", 105.672, 72.36], ["sdram", 165.093, 87.8], ["card", 115.132, 103.5, 1], ["dip", 160.14, 74.12]],
    ledColors: ["#ff3030", "#ff9a1f", "#2bff6a", "#3d7bff", "#ff3030", "#ff9a1f", "#2bff6a", "#3d7bff"],
    credit: "ULX3S by EMARD and Radiona, from its KiCad design (MIT-style licence)" },
  { id: "orangecrab", name: "OrangeCrab", about: "Lattice ECP5 · RGB light, a button, battery plug", flash: "orangecrab-25f", model: "orangecrab", ledsAsRgb: true, look: { mask: "#8a3f04", print: "#fff6e6", clear: 0.72 },
    adds: [["usbC", 136.61, 102.95], ["jst", 145.21, 98.88, -1], ["button", 181.9, 106.45, 1], ["crystal", 168.18, 102.78]],
    credit: "OrangeCrab r0.2.1 by Greg Davill, from its KiCad design (CERN OHL v1.2)" },
  { id: "tinyfpga-bx", name: "TinyFPGA BX", about: "Lattice iCE40LP8K · one LED, fits a breadboard", flash: "tinyfpga-bx", model: "tinyfpga-bx", look: { mask: "#0b4a12" }, adds: [["button", 151.136, 129.723], ["crystal", 148.04, 109.365]],
    credit: "TinyFPGA BX by Luke Valenty, from its KiCad design (CERN OHL v1.2)" },
  { id: "icebreaker", name: "iCEBreaker", about: "Lattice iCE40UP5K · 5 LEDs and 3 buttons on a snap-off board", flash: "icebreaker" },
  { id: "icestick", name: "iCEstick", about: "Lattice iCE40HX1K · 5 LEDs, plugs into USB", flash: "icestick" },
  { id: "basys3", name: "Basys 3", about: "AMD Artix-7 · 16 LEDs, 16 switches, display, VGA", flash: null, has: ["switches", "a 7-segment display", "enough buttons"],
    showcase: "The Basys 3 (Xilinx Artix-7) builds with Vivado: export a project from the Sandbox's Bitstream tab." },
  { id: "nexys-a7", name: "Nexys A7", about: "AMD Artix-7 · 16 LEDs, 16 switches, 8 digits, Ethernet", flash: null, has: ["switches", "a 7-segment display", "enough buttons"],
    showcase: "The Nexys A7 (Xilinx Artix-7) builds with Vivado: export a project from the Sandbox's Bitstream tab." },
  { id: "arty-a7", name: "Arty A7", about: "AMD Artix-7 · 4 LEDs, 4 RGB lights, 4 switches, Ethernet", flash: null, has: ["switches", "an RGB LED", "enough buttons"],
    showcase: "The Arty A7 (Xilinx Artix-7) builds with Vivado: export a project from the Sandbox's Bitstream tab." },
  { id: "de10-lite", name: "DE10-Lite", about: "Altera MAX 10 · 10 LEDs, 10 switches, 6 digits, VGA", flash: null, has: ["switches", "a 7-segment display", "enough buttons"],
    showcase: "The DE10-Lite (Intel MAX 10) builds with Quartus: export a project from the Sandbox's Bitstream tab." },
  { id: "fomu", name: "Fomu", about: "Lattice iCE40UP5K · one RGB light, fits inside a USB port", flash: null, model: "fomu", ledsAsRgb: true, flip: true, look: { mask: "#02508a", clear: 0.8 },
    adds: [["chip", 24.4, 21.9, 0, 2.6, 2.2, "iCE40UP5K"], ["chip", 22.925, 24.925, 0, 3, 2, "FLASH"], ["crystal", 22.05, 18.865, 0, 2.5, 2], ["chip", 19, 18.2, 0, 1, 1], ["chip", 19, 19.7, 0, 1, 1], ["chip", 18.9, 23.7, 0, 1, 1]],
    showcase: "Fomu fits inside a USB port: an iCE40UP5K with one RGB LED (led[0..2]) and touch pads, programmed with dfu-util.",
    credit: "Fomu by the Tomu project, from its KiCad design (CC BY-SA 4.0)" },
];

/** The view that shows a build board, if one does (all ULX3S sizes look alike). */
export const viewFor = (board: BoardId): ViewId | null =>
  board.startsWith("ulx3s") ? "ulx3s" : board === "orangecrab-25f" ? "orangecrab"
    : (VIEWS.find((v) => v.flash === board)?.id ?? null);

/** Part positions written by scripts/board-models.mjs: metres in the model's frame, [x, z]. */
export interface ModelParts { leds: [number, number][]; rgb: [number, number] | null; buttons: [number, number][]; switches: [number, number][] }
