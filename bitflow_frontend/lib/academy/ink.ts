/**
 * lib/academy/ink.ts — the Academy's 3D drawings (Inkworks, public/ink): which mechanism each one
 * runs, and its phases in words. The words are shown before the drawing loads and when it can't run,
 * so a reader gets the same steps either way. scripts/inkworks.check.ts keeps them equal to the
 * mechanism files in public/ink/js/mechanisms.
 */

export const INK_IDS = ["ink-cmos-inverter", "ink-dram-cell", "ink-shift-register", "ink-master-slave", "ink-ripple-counter", "ink-cmos-nand"] as const;
export type InkId = (typeof INK_IDS)[number];

export interface InkPhase { name: string; text: string }
export interface InkFigureData {
  /** The file in public/ink/js/mechanisms (without .js). */
  mechanism: string;
  title: string;
  hint: string;
  /** What the iframe holds, for screen readers. */
  frameTitle: string;
  phases: InkPhase[];
}

export const INK_FIGURES: Record<InkId, InkFigureData> = {
  "ink-cmos-inverter": {
    mechanism: "cmos-inverter",
    title: "A CMOS inverter switching, step by step",
    hint: "Follow one input pulse through the two transistors. Change the load to see the output lag.",
    frameTitle: "3D drawing: a CMOS inverter switching",
    phases: [
      { name: "Output high", text: "The input is near 0 V, so the PMOS at the top conducts and the NMOS at the bottom is off. The output is joined to VDD and the load stays charged. No current flows, because the path to ground is open." },
      { name: "Switching down", text: "The input rises past the NMOS threshold. For a moment both transistors conduct and current runs straight from VDD to ground. As the input keeps climbing the NMOS wins and drains the load." },
      { name: "Output low", text: "The input is near VDD, so the NMOS conducts and the PMOS is off. The output sits at 0 V. Again no current flows, since one of the two switches is always open." },
      { name: "Switching up", text: "The input falls back past the PMOS threshold. Both conduct for a moment, then the PMOS takes over and charges the load from VDD. A bigger load takes longer to charge, so the output lags behind." },
    ],
  },
  "ink-dram-cell": {
    mechanism: "dram-cell",
    title: "Reading and refreshing a DRAM cell",
    hint: "Watch a stored 1 leak, get read and get written back. Wait too long between refreshes and it reads as 0.",
    frameTitle: "3D drawing: a DRAM cell being read and refreshed",
    phases: [
      { name: "Hold", text: "The word line is off, so the access transistor cuts the capacitor off from the bit line. The stored charge slowly leaks away. A real cell waits milliseconds here; the drawing squeezes that into part of one turn." },
      { name: "Share", text: "The word line turns the transistor on. The capacitor shares its charge with the bit line, which was waiting at half the supply. The bit line moves only a little, because it is about four times bigger than the cell." },
      { name: "Sense and restore", text: "The sense amplifier sees whether the bit line ended up above or below halfway and drives it all the way there. The word line is still on, so this refills the capacitor: reading a DRAM cell also rewrites it. If too much charge leaked, the 1 is read, and rewritten, as a 0." },
      { name: "Precharge", text: "The word line turns off and traps the restored charge. The bit line is pulled back to half the supply, ready for the next read. Each turn of the drawing starts from a freshly stored 1." },
    ],
  },
  "ink-shift-register": {
    mechanism: "shift-register",
    title: "A shift register, one clock at a time",
    hint: "Four D flip-flops on one clock. Step through an edge and watch every bit move one place.",
    frameTitle: "3D drawing: a 4-bit shift register on one clock",
    phases: [
      { name: "Setup", text: "The clock is low. Each flip-flop's D input already shows the bit to its left, and the next serial bit waits at the input. The D values must stay steady for a short setup time before the edge." },
      { name: "Rising edge", text: "The clock rises. At that instant all four flip-flops sample their D input together. Because they sample at the same moment, each one takes its neighbour's old value, not the new one." },
      { name: "Clock to Q", text: "A short delay after the edge, each Q output changes to the value it sampled. Every bit has moved one place to the right, and the bit at the far end has left the register." },
      { name: "Wait", text: "Nothing changes until the next rising edge, even when the clock falls. The new Q values settle on the next D inputs, ready for the next clock." },
    ],
  },
  "ink-master-slave": {
    mechanism: "master-slave",
    title: "A master-slave flip-flop catching one edge",
    hint: "Two latches on opposite halves of the clock. Watch D get in while the clock is low, and get shut out while it is high.",
    frameTitle: "3D drawing: a master-slave D flip-flop",
    phases: [
      { name: "Master follows", text: "The clock is low. The master's gate is open, so the master copies D and follows it when it changes. The slave's gate is shut, so Q keeps the value from the last edge." },
      { name: "Rising edge", text: "The clock rises. The master's gate shuts on whatever D was at that instant, and the slave's gate opens. The two gates are never open together, so D never has a straight path to Q." },
      { name: "Slave copies", text: "With its gate open, the slave copies the master. After a short clock-to-Q delay, Q shows the bit the edge caught." },
      { name: "Hold", text: "The clock stays high. D can change now, but the master's gate is shut, so the change gets nowhere and Q stays put. Only the next rising edge can change Q." },
    ],
  },
  "ink-ripple-counter": {
    mechanism: "ripple-counter",
    title: "A ripple counter, one flip-flop at a time",
    hint: "Only the first flip-flop hears the clock. Start at 0111 and step through an edge to watch the carry ripple.",
    frameTitle: "3D drawing: a 4-bit ripple counter",
    phases: [
      { name: "Clock edge", text: "The clock rises, but only the first flip-flop hears it. Its output can't change at once: there is a short clock-to-Q delay first. For now the count still shows the old value." },
      { name: "Bit 0 toggles", text: "Bit 0 flips, as it does on every clock. If it fell from 1 to 0, that fall is the clock for bit 1, which now starts its own delay." },
      { name: "Bit 1 toggles", text: "Bit 1 flips if bit 0 fell. Until it has, the count reads a value that is neither the old count nor the new one. A fall here clocks bit 2." },
      { name: "Bit 2 toggles", text: "Bit 2 flips if bit 1 fell. Going from 0111 to 1000, the count passes 0110, 0100 and 0000 on the way, one wrong value per delay." },
      { name: "Bit 3 toggles", text: "Bit 3 flips if bit 2 fell. The worst case waits four delays, one per flip-flop, which is why a long ripple counter can't run fast if you need to read it." },
      { name: "Settled", text: "Every flip-flop has had time to answer, so the count is right again. It stays put until the next rising edge." },
    ],
  },
  "ink-cmos-nand": {
    mechanism: "cmos-nand",
    title: "A CMOS NAND gate, and why its output falls slowly",
    hint: "Step the inputs through 00, 01, 11 and 10. Watch which transistors conduct, and how fast the load fills and drains. Then add load.",
    frameTitle: "3D drawing: a CMOS NAND gate driving a load",
    phases: [
      { name: "Both 0", text: "A and B are both 0, so both PMOS conduct and both NMOS are off. The output is pulled up to VDD through two transistors side by side, the easiest path there is. Once the load is charged, no current flows." },
      { name: "B is 1", text: "B rises to 1. Its NMOS turns on and its PMOS turns off, but the NMOS chain is still broken, because A's NMOS is off. PMOS A alone keeps the output at VDD: one 0 on any input is enough for a NAND to output 1." },
      { name: "Both 1", text: "Now both NMOS conduct and both PMOS are off, so the load drains to ground. The path runs through two transistors in series, twice the resistance of one, so the output falls about twice as slowly as an inverter's would. A heavier load makes it slower still." },
      { name: "A is 1", text: "B falls back to 0. Its NMOS breaks the chain and its PMOS charges the load back to VDD. Only one PMOS conducts, and PMOS carry current less well than NMOS, so this rise is not quick either. Designers widen the transistors to even this out." },
    ],
  },
};

/** The drawing's address. Paper is Inkworks' own look; blueprint matches BitFlow's dark pages. */
export const inkSrc = (fig: InkFigureData, theme: "paper" | "blueprint") => `/ink/index.html?m=${fig.mechanism}&theme=${theme}`;
