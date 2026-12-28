/**
 * lib/lab/boards3d.ts — the boards the Board Lab can show (components/lab/Board3D.tsx):
 * the all-parts lab board, boards drawn in code after their makers' pictures
 * (components/lab/scene/real.ts), and real boards exported from their own KiCad files (scripts/board-models.mjs →
 * public/models/<id>.glb + .json).
 */
import type { Look } from "../3d/boardlook";
import type { BoardId } from "../synth/boards";

export type ViewId = "lab" | "tangnano9k" | "tangnano20k" | "basys3" | "ulx3s" | "orangecrab" | "icezum" | "tinyfpga-bx" | "fomu" | "icestick" | "icebreaker" | "de10-lite" | "nexys-a7" | "arty-a7"
  | "upduino" | "pico-ice" | "ice40hx8k-evb" | "icepi-zero" | "cynthion" | "glasgow" | "butterstick" | "supercon-badge" | "tinytapeout";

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
  /**
   * Parts its design file names but has no 3D shape for: what, where (mm, as in the file), and how it's turned (quarter turns to the left).
   * "mark" is the name on a chip that is there: how wide, how high above the board, and its lines, split by |. A "tact" has its cap's colour and height, a "mezz" its height and contacts in a row, and a "usbA" how long it is against the usual one.
   */
  adds?: [kind: "usbC" | "microUsb" | "hdmi" | "jst" | "audio" | "card" | "button" | "crystal" | "oscillator" | "sdram" | "dip" | "chip" | "mark" | "tact" | "lcd" | "carrier" | "piano" | "digit" | "rj45" | "jack" | "side" | "mezz" | "usbA",
          x: number, y: number, turn?: number, w?: number, d?: number, label?: string][];
  /** How it lies, in quarter turns to the left; unless given, a board that is longer front to back is laid across. */
  turn?: 0 | 1 | -1;
  /** Its parts are on the side its file calls the back. */
  flip?: boolean;
  /** Who made it and under what licence (shown under the board). */
  credit?: string;
  /** LED channels shown as one RGB LED (led[0..2] are its red, green, blue). */
  ledsAsRgb?: boolean;
  /** Colour of each LED, LED 0 first; default green. */
  ledColors?: string[];
  /** Width and depth of its LEDs in mm, when they aren't the usual 2 × 1.25. */
  ledSize?: [number, number];
  /** Parts this view has beyond what lib/lab/run.ts missingParts() knows of the board (e.g. its display). */
  has?: string[];
  /** Shown as a board to look at; its build board, if any, has none of the lab's parts. */
  showcase?: string;
}

const RAINBOW = ["#ff3030", "#ff8a1f", "#ffe34a", "#2bff6a", "#25e0ff", "#3d7bff", "#c25bff", "#ff4fa8", "#ff3030", "#ff8a1f", "#ffe34a"], INK = "#0a0b0e";

export const VIEWS: BoardModelView[] = [
  { id: "lab", name: "Lab board", about: "Six LEDs, a display, switches, buttons and an RGB light: every part the lessons use.", flash: null },
  { id: "tangnano9k", name: "Tang Nano 9K", about: "Gowin GW1NR-9 · 6 LEDs, 2 buttons, HDMI", flash: "tangnano9k" },
  { id: "tangnano20k", name: "Tang Nano 20K", about: "Gowin GW2AR-18 · 6 LEDs, 2 buttons, HDMI", flash: "tangnano20k" },
  { id: "icezum", name: "Icezum Alhambra", about: "Lattice iCE40HX1K · 8 LEDs, 2 buttons, Arduino headers", flash: "icezum", model: "icezum", look: { mask: "#06204a", tinned: true }, adds: [["microUsb", 98.49, 113.32], ["mark", 135.954, 115.57, 0, 15, 1.09, "LATTICE|iCE40HX1K|TQ144"], ["mark", 113.07, 114.1, 0, 7, 0.84, "FTDI|FT2232HQ"]],
    credit: "Icezum Alhambra by FPGAwars, from its KiCad design (GPL-3.0)" },
  { id: "ulx3s", name: "ULX3S", about: "Lattice ECP5 · 8 LEDs, 6 buttons, 4 switches, HDMI", flash: "ulx3s-85f", model: "ulx3s", look: { mask: "#05402a" },
    adds: [["hdmi", 145.296, 66.6, -1], ["audio", 124.468, 69.6, -1], ["oscillator", 105.672, 72.36], ["sdram", 165.093, 87.8], ["card", 115.132, 103.5, 1], ["dip", 160.14, 74.12], ["mark", 138.48, 87.8, 0, 13, 1.49, "LATTICE|LFE5U-85F|6BG381C"], ["mark", 177.29, 100.16, 0, 4.2, 0.92, "MAXIM|MAX11125"]],
    ledColors: ["#ff3030", "#ff9a1f", "#2bff6a", "#3d7bff", "#ff3030", "#ff9a1f", "#2bff6a", "#3d7bff"],
    credit: "ULX3S by EMARD and Radiona, from its KiCad design (MIT-style licence)" },
  { id: "orangecrab", name: "OrangeCrab", about: "Lattice ECP5 · RGB light, a button, battery plug", flash: "orangecrab-25f", model: "orangecrab", ledsAsRgb: true, look: { mask: "#8a3f04", print: "#fff6e6", clear: 0.72 },
    adds: [["usbC", 136.61, 102.95], ["jst", 145.21, 98.88, -1], ["button", 181.9, 106.45, 1], ["crystal", 168.18, 102.78], ["mark", 161.2, 100.9, 0, 7.6, 1.01, "LATTICE|LFE5U-25F|8MG285C"], ["mark", 174.85, 102.4, 0, 7.4, 1.19, "MICRON|MT41K64M16"], ["mark", 163.885, 108.65, 0, 4.6, 0.87, "WINBOND|25Q128"]],
    credit: "OrangeCrab r0.2.1 by Greg Davill, from its KiCad design (CERN OHL v1.2)" },
  { id: "tinyfpga-bx", name: "TinyFPGA BX", about: "Lattice iCE40LP8K · one LED, fits a breadboard", flash: "tinyfpga-bx", model: "tinyfpga-bx", look: { mask: "#0b4a12" }, adds: [["button", 151.136, 129.723], ["crystal", 148.04, 109.365], ["mark", 151.13, 114.114, -1, 3.5, 0.45, "iCE40|LP8K"], ["mark", 151.136, 124.26, -1, 3.6, 1.74, "ADESTO|25SF081"]],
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
  { id: "upduino", name: "UPduino", about: "Lattice iCE40UP5K · RGB light, fits a breadboard", flash: "upduino", model: "upduino", ledsAsRgb: true, look: { mask: INK, clear: 0.95 },
    adds: [["mark", 117.78, 88.5, 0, 5.8, 0.77, "LATTICE|iCE40UP5K|SG48I"], ["mark", 143.3, 87.6, 0, 6, 0.77, "FTDI|FT232HQ"], ["mark", 125.2, 89.3, 1, 4.6, 2.15, "WINBOND|25Q32"]],
    credit: "UPduino v3.01 by tinyVision.ai, from its KiCad design (MIT)" },
  { id: "pico-ice", name: "pico-ice", about: "Lattice iCE40UP5K with an RP2040 · RGB light, a button", flash: "pico-ice", model: "pico-ice", ledsAsRgb: true, turn: -1, look: { mask: INK, clear: 0.95 },
    adds: [["mark", 71.32, 94.28, 1, 5.8, 0.75, "LATTICE|iCE40UP5K|SG48I"], ["mark", 72.36, 113.39, 1, 5.8, 0.9, "RP2040|B2"]],
    credit: "pico-ice Rev 3 by tinyVision.ai, from its KiCad design (MIT)" },
  { id: "icepi-zero", name: "Icepi Zero", about: "Lattice ECP5 · 5 LEDs, video out, three USB-C", flash: "icepi-zero", model: "icepi-zero", ledColors: Array(5).fill("#f4f6ff"), ledSize: [1.6, 0.9], look: { mask: "#07573a", paint: [[/^HDMI/, "#dba545", 1, 0.26]] },
    adds: [["mark", 150, 104.75, 0, 11.4, 1.44, "LATTICE|LFE5U-25F|6BG256C"], ["mark", 169.5, 104.75, 0, 12, 1.64, "WINBOND|W9825G6KH-6|SDRAM"], ["mark", 139.09, 104.6, 0, 4.6, 2.2, "WINBOND|25Q128"], ["mark", 136.68, 116.68, 0, 3.3, 0.81, "FTDI|FT231XQ"]],
    credit: "Icepi Zero v1.2 by Chengyin Yao, from its KiCad design (Solderpad 2.1)" },
  { id: "ice40hx8k-evb", name: "iCE40HX8K-EVB", about: "Lattice iCE40HX8K · 2 LEDs, 2 buttons, fast memory", flash: "ice40hx8k-evb", model: "ice40hx8k-evb", ledColors: ["#ff3030", "#ff3030"], look: { mask: "#a01218", tinned: true },
    adds: [["button", 136.525, 117.475], ["button", 148.717, 117.475], ["button", 127, 74.295], ["jack", 117.3, 108.6], ["mark", 142.5, 96, 0, 11, 1.3, "LATTICE|iCE40HX8K|CT256"], ["mark", 142.5, 77.5, 0, 9.4, 1.49, "SAMSUNG|K6R4016V1D|SRAM"], ["mark", 127.79, 93.83, 0, 4.6, 2.06, "EON|25Q16B"]],
    credit: "iCE40HX8K-EVB Rev B1 by Olimex, from its KiCad design (Apache-2.0)" },
  { id: "cynthion", name: "Cynthion", about: "Lattice ECP5 · 6 LEDs, a button, made for testing USB", flash: "cynthion", model: "cynthion", ledColors: ["#a855f7", "#3d7bff", "#2bff6a", "#ffe34a", "#ff9a1f", "#ff3030"], look: { mask: "#06563a" },
    adds: [["side", 106.05, 96.5], ["side", 106.05, 72], ["side", 157.95, 72, 2], ["usbA", 155, 84, 2, 0.8], ["mezz", 127.3, 105.7, 0, 10.5, 3.9, "3|15"], ["mark", 132, 92, 0, 11.4, 1.35, "LATTICE|LFE5U-12F|8BG256C"], ["mark", 146, 98.5, 0, 5.4, 0.96, "HyperRAM"], ["mark", 129, 76, 0, 3.4, 0.72, "ATSAM|D11"], ["mark", 140, 75.5, 0, 4.6, 2.11, "WINBOND|25Q32"], ["mark", 145.5, 83, 0, 3.4, 0.72, "USB|3343"], ["mark", 118, 88, 0, 3.4, 0.72, "USB|3343"], ["mark", 117, 99, 0, 3.4, 0.72, "USB|3343"]],
    credit: "Cynthion by Great Scott Gadgets, from its KiCad design (CERN-OHL-P-2.0)" },
  { id: "glasgow", name: "Glasgow", about: "Lattice iCE40HX8K · 5 LEDs, talks to other chips", flash: null, model: "glasgow", ledColors: ["#3d7bff", "#ff6fb5", "#f4f6ff", "#ff6fb5", "#3d7bff"], look: { mask: "#e9e9e6", print: "#15171a", paint: [[/^IDC-Header/, "#1d3f9c"], [/^tc-1109/, "#17181b"]] },
    adds: [["mark", 83.7, 95.5, 0, 7.4, 1.09, "LATTICE|iCE40HX8K|BG121"], ["mark", 69.85, 95.5, 0, 6.6, 1, "CYPRESS|CY7C68013A"], ["mark", 112.7, 92.2, 0, 3.8, 1.09, "PCA6408A"], ["mark", 112.7, 98.8, 0, 3.8, 1.09, "PCA6408A"]],
    showcase: "Glasgow talks to other chips for you: its own software loads the FPGA each time you run it, so BitFlow doesn't build files for it.",
    credit: "Glasgow Interface Explorer revC3 by the Glasgow contributors, from its KiCad design (0BSD)" },
  { id: "butterstick", name: "ButterStick", about: "Lattice ECP5 · 7 RGB lights, 2 buttons, fast Ethernet", flash: null, model: "butterstick", ledColors: RAINBOW, ledSize: [1, 1], look: { mask: "#0a2f63" },
    adds: [["mezz", 112.5, 105.7, 1, 21.4, 6.4, "5|20"], ["mezz", 143, 86.2, 0, 21.4, 6.4, "5|20"], ["mezz", 144.5, 125.2, 0, 21.4, 6.4, "5|20"], ["rj45", 178.3, 113, 2, 0, 0, "PulseJack"], ["mark", 135.1, 104.1, 0, 13.4, 1.32, "LATTICE|LFE5UM5G-85F|8BG381I"], ["mark", 151.8, 100.1, 0, 8, 1.19, "MICRON|MT41K64M16"], ["mark", 151.8, 111.5, 0, 8, 1.19, "MICRON|MT41K64M16"], ["mark", 166.3, 100.2, 0, 5.8, 0.77, "KSZ9031"], ["mark", 174, 91.5, 0, 3.4, 0.77, "USB|3343"], ["mark", 123.1, 110.9, 1, 4.6, 2.15, "WINBOND|25Q128"]],
    showcase: "ButterStick's seven RGB lights take turns on shared wires, so a design has to scan them. BitFlow shows the board but doesn't build files for it yet.",
    credit: "ButterStick r1.0 by Greg Davill, from its KiCad design (CERN OHL v1.2)" },
  { id: "supercon-badge", name: "Supercon badge", about: "Lattice ECP5 · 11 lights, 8 buttons, a screen", flash: null, model: "supercon-badge", turn: 0, ledColors: RAINBOW, ledSize: [1, 1], look: { mask: INK, clear: 0.95 }, has: ["enough buttons"],
    adds: [["lcd", 114.7, 61.3, 0, 79.7, 52.9], ["tact", 132, 119.5, -0.5, 6, 5, "#e2553d"], ["tact", 140, 111.5, -0.5, 6, 5, "#e2553d"], ["tact", 100, 103.5, -0.5, 6, 5, "#e2553d"], ["tact", 100, 119.5, -0.5, 6, 5, "#e2553d"], ["tact", 92, 111.5, -0.5, 6, 5, "#e2553d"], ["tact", 108, 111.5, -0.5, 6, 5, "#e2553d"],
           ["tact", 116, 119.5, -0.5, 6, 5, "#2f7fe0"], ["tact", 124, 111.5, -0.5, 6, 5, "#2f7fe0"], ["mark", 109, 135.5, 0.5, 13, 1.5, "LATTICE|LFE5U-45F|8BG381C"], ["mark", 124.1, 127.4, 0.5, 4.2, 1.75, "LY68|L6400"], ["mark", 131.9, 135.1, 0.5, 4.2, 1.75, "LY68|L6400"], ["mark", 92.4, 127.4, 0.5, 4.6, 2.15, "WINBOND|25Q128"], ["mark", 85, 135, 0.5, 4.2, 1.75, "NS8002"]],
    showcase: "Every visitor to the 2019 Hackaday Superconference wore one: a game console whose processor is a design in its FPGA. BitFlow doesn't build files for it.",
    credit: "2019 Hackaday Superconference badge by Jeroen Domburg, from its KiCad design (CC BY-SA 3.0, and so is this 3D model)" },
  { id: "tinytapeout", name: "Tiny Tapeout", about: "Carries a real chip made from people's Verilog · a digit, 8 switches", flash: null, model: "tinytapeout", look: { mask: "#3d1157" }, adds: [["piano", 78.5, 42.5], ["digit", 142.5, 74, 0, 8, 12.2], ["chip", 110.3, 63.5, 0, 10, 10, "RP2350B"], ["carrier", 112.225, 49.3, 0, 50, 5, "TINY|TAPEOUT|130 nm"]],
    has: ["switches"],
    showcase: "No FPGA here: Tiny Tapeout puts many people's designs on one real chip, and this board runs them.",
    credit: "Tiny Tapeout demo board v3.2 by Psychogenic Technologies and Tiny Tapeout, from its KiCad design (Apache-2.0)" },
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
