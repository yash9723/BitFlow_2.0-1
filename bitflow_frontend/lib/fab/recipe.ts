/**
 * lib/fab/recipe.ts — how a chip like ours is made, step by step, for lib/fab/grow.ts. The order is that of the masks in SkyWater's own list
 * (skywater-pdk.readthedocs.io, "Masks"), and the heights are those of its layer drawing. A real factory takes several hundred steps for this:
 * here cleaning, measuring, baking and the masks our cells don't use are left out, and printing a pattern is one step.
 */
import { SURFACE, Wafer, sized, type Masks } from "./grow";

export type Part = "transistors" | "contacts" | "wiring" | "finish";
export interface Step { id: string; part: Part; title: string; /** SkyWater's name of the mask, where one is used. */ mask?: string; /** The GDS layer the mask is drawn on. */ layer?: string; run(w: Wafer): void }
const SPACER = 0.03, not = (l: boolean[]) => l.map((v) => !v), step = (part: Part, id: string, title: string, run: Step["run"], mask?: string, layer?: string): Step => ({ id, part, title, run, mask, layer });

/** The metals: height and thickness, the contact below each and its height, and the masks' names. */
export const METALS = [
  { n: 1, layer: "68/20", z: 1.3761, t: 0.36, via: "67/44", from: 1.0361, viaMask: "CTM1", mask: "MM1" },
  { n: 2, layer: "69/20", z: 2.0061, t: 0.36, via: "68/44", from: 1.7361, viaMask: "VIM", mask: "MM2" },
  { n: 3, layer: "70/20", z: 2.7861, t: 0.845, via: "69/44", from: 2.3661, viaMask: "VIM2", mask: "MM3" },
  { n: 4, layer: "71/20", z: 4.0211, t: 0.845, via: "70/44", from: 3.6311, viaMask: "VIM3", mask: "MM4" },
  { n: 5, layer: "72/20", z: 5.3711, t: 1.26, via: "71/44", from: 4.8661, viaMask: "VIM4", mask: "MM5" },
] as const;
export const LI = { layer: "67/20", z: 0.9361, t: 0.1, via: "66/44" } as const, POLY = 0.18, JUNCTION = 0.12, WELL = 1.0;

export const RECIPE: Step[] = [
  step("transistors", "pad", "Grow a thin oxide and cover it with nitride", (w) => { w.cover("pad", 0.01); w.cover("stop", 0.1); }),
  step("transistors", "active", "Print where the transistors go", (w) => w.print(w.under("65/20", "65/44")), "FOM", "65/20"),
  step("transistors", "trench", "Etch trenches between them", (w) => { w.etch(["stop"]); w.etch(["pad"]); w.etch(["si"], SURFACE); w.strip(); }),
  step("transistors", "fill", "Fill the trenches with oxide", (w) => w.cover("field", 0.7)),
  step("transistors", "flat", "Polish down to the nitride, then take it off", (w) => { w.polish("stop"); w.etch(["field"], 0.11); w.etch(["stop"]); w.etch(["pad"]); }),
  step("transistors", "nwell", "Print and implant the n-wells", (w) => { w.print(not(w.under("64/20"))); w.implant("nwell", WELL, { through: true }); w.strip(); }, "NWM", "64/20"),
  step("transistors", "pwell", "Implant the p-wells everywhere else", (w) => { w.print(w.under("64/20")); w.implant("pwell", 0.9, { through: true }); w.strip(); }),
  step("transistors", "gateox", "Grow the gate oxide, 4 nanometres thick", (w) => w.oxidise("gate", 0.004)),
  step("transistors", "polyfilm", "Cover everything with polysilicon", (w) => w.cover("poly", POLY)),
  step("transistors", "polyprint", "Print the gates", (w) => w.print(w.under("66/20")), "P1M", "66/20"),
  step("transistors", "polyetch", "Etch the gates", (w) => { w.etch(["poly"]); w.etch(["gate"]); w.strip(); }),
  step("transistors", "tips", "Implant the shallow tips beside each gate", (w) => { const n = w.under("93/44"), p = w.under("94/20"); w.implant("ntip", 0.06, { only: n }); w.implant("ptip", 0.06, { only: p }); }, "NTM"),
  step("transistors", "spacer", "Leave a spacer on both sides of each gate", (w) => w.flank("spacer", "poly", SPACER)),
  step("transistors", "pplus", "Print and implant the p+ regions", (w) => { w.print(not(w.under("94/20"))); w.implant("p+", JUNCTION); w.strip(); }, "PSDM", "94/20"),
  step("transistors", "nplus", "Print and implant the n+ regions, then heat it all", (w) => { w.print(not(w.under("93/44"))); w.implant("n+", JUNCTION); w.strip(); }, "NSDM", "93/44"),

  step("contacts", "glass", "Cover the transistors with glass and polish it flat", (w) => { w.cover("glass", 0.9); w.polish(LI.z); }),
  step("contacts", "liconprint", "Print the contacts", (w) => w.print(not(w.under(LI.via))), "LICM1", LI.via),
  step("contacts", "liconetch", "Etch holes down to silicon and gates", (w) => { w.etch(["glass"]); w.strip(); }),
  step("contacts", "liconfill", "Fill the holes with metal and polish", (w) => { w.cover("tungsten", 0.8); w.polish(LI.z); }),
  step("contacts", "lifilm", "Cover with titanium nitride, the first wiring layer", (w) => w.cover("tin", LI.t)),
  step("contacts", "liprint", "Print the first wires", (w) => w.print(w.under(LI.layer)), "LI1M", LI.layer),
  step("contacts", "lietch", "Etch the first wires", (w) => { w.etch(["tin"]); w.strip(); }),

  ...METALS.flatMap((m): Step[] => [
    step("wiring", `ild${m.n}`, `Cover with glass and polish it flat, for metal ${m.n}`, (w) => { w.cover("glass", 1.6); w.polish(m.z); }),
    step("wiring", `viaprint${m.n}`, `Print the contacts to metal ${m.n}`, (w) => w.print(not(w.under(m.via))), m.viaMask, m.via),
    step("wiring", `viaetch${m.n}`, "Etch the holes", (w) => { w.etch(["glass"]); w.strip(); }),
    step("wiring", `viafill${m.n}`, "Fill them with tungsten and polish", (w) => { w.cover("tungsten", 0.8); w.polish(m.z); }),
    step("wiring", `film${m.n}`, `Cover with aluminium, for metal ${m.n}`, (w) => w.cover("metal", m.t)),
    step("wiring", `print${m.n}`, `Print metal ${m.n}`, (w) => w.print(w.under(m.layer)), m.mask, m.layer),
    step("wiring", `etch${m.n}`, `Etch metal ${m.n}`, (w) => { w.etch(["metal"]); w.strip(); }),
  ]),

  step("finish", "seal", "Seal the chip", (w) => { w.cover("seal", 0.63); }),
];

/** Makes a slice of a chip from its masks. `each` sees the wafer after every step. */
export function make(masks: Masks, from: number, to: number, recipe = RECIPE, each?: (s: Step, w: Wafer) => void): Wafer {
  const w = new Wafer(from, to, masks, sized(masks["66/20"] ?? [], SPACER));
  for (const s of recipe) { s.run(w); each?.(s, w); }
  return w;
}
