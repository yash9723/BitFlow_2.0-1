/**
 * lib/fab/recipe.ts — how a chip like ours is made, step by step, for lib/fab/grow.ts. The order is that of the masks in SkyWater's own list
 * (skywater-pdk.readthedocs.io, "Masks"), and the heights are those of its layer drawing. A real factory takes several hundred steps for this:
 * here cleaning, measuring, baking and the masks our cells don't use are left out, and printing a pattern is one step.
 */
import { SURFACE, Wafer, sized, type Masks } from "./grow";

export type Part = "transistors" | "contacts" | "wiring" | "finish";
export interface Step { id: string; part: Part; title: string; /** What happens and why, for someone who has never seen it. */ say: string; /** SkyWater's name of the mask, where one is used. */ mask?: string; /** The GDS layer the mask is drawn on. */ layer?: string; run(w: Wafer): void }
const SPACER = 0.03, not = (l: boolean[]) => l.map((v) => !v), step = (part: Part, id: string, title: string, say: string, run: Step["run"], mask?: string, layer?: string): Step => ({ id, part, title, say, run, mask, layer });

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
  step("transistors", "pad", "Grow a thin oxide and cover it with nitride", "A clean wafer gets a film of oxide, and a harder one of nitride on top. The nitride has a job later: it tells the polisher where to stop.", (w) => { w.cover("pad", 0.01); w.cover("stop", 0.1); }),
  step("transistors", "active", "Print where the transistors go", "Resist goes on, light shines through a mask, and a developer washes some of it away. Here it stays where transistors will be. Every pattern on the chip is printed like this.", (w) => w.print(w.under("65/20", "65/44")), "FOM", "65/20"),
  step("transistors", "trench", "Etch trenches between them", "Where there's no resist, an etch eats through both films and a third of a micrometre into the silicon.", (w) => { w.etch(["stop"]); w.etch(["pad"]); w.etch(["si"], SURFACE); w.strip(); }),
  step("transistors", "fill", "Fill the trenches with oxide", "Oxide fills the trenches. It lands on everything else as well.", (w) => w.cover("field", 0.7)),
  step("transistors", "flat", "Polish down to the nitride, then take it off", "The polisher grinds the wafer down until it meets the nitride. What stays in the trenches keeps neighbouring transistors apart.", (w) => { w.polish("stop"); w.etch(["field"], 0.11); w.etch(["stop"]); w.etch(["pad"]); }),
  step("transistors", "nwell", "Print and implant the n-wells", "Atoms that make silicon n-type are shot in, with enough energy to go under the trenches. PMOS transistors will sit here.", (w) => { w.print(not(w.under("64/20"))); w.implant("nwell", WELL, { through: true }); w.strip(); }, "NWM", "64/20"),
  step("transistors", "pwell", "Implant the p-wells everywhere else", "The other places get atoms of the opposite kind. NMOS transistors will sit there.", (w) => { w.print(w.under("64/20")); w.implant("pwell", 0.9, { through: true }); w.strip(); }),
  step("transistors", "gateox", "Grow the gate oxide, 4 nanometres thick", "Heat and oxygen turn the top of the bare silicon into glass. It's the thinnest layer of the whole chip, and every transistor depends on it.", (w) => w.oxidise("gate", 0.004)),
  step("transistors", "polyfilm", "Cover everything with polysilicon", "The gates will be made of this. It covers the oxide straight away, before anything can touch it.", (w) => w.cover("poly", POLY)),
  step("transistors", "polyprint", "Print the gates", "The finest pattern on the chip. A gate is 0.15 µm long, and its length decides how fast the transistor is.", (w) => w.print(w.under("66/20")), "P1M", "66/20"),
  step("transistors", "polyetch", "Etch the gates", "The etch takes the polysilicon away everywhere else. What's left are the gates, and some short wires between them.", (w) => { w.etch(["poly"]); w.etch(["gate"]); w.strip(); }),
  step("transistors", "tips", "Implant the shallow tips beside each gate", "A light dose right beside the gates. It softens the edge of the source and the drain, which would otherwise wear the transistor out. Really two masks, one for each kind of transistor.", (w) => { const n = w.under("93/44"), p = w.under("94/20"); w.implant("ntip", 0.06, { only: n }); w.implant("ptip", 0.06, { only: p }); }, "NTM"),
  step("transistors", "spacer", "Leave a spacer on both sides of each gate", "A film covers everything and is etched straight down until the flat parts are clear. It only survives against the walls of the gates.", (w) => w.flank("spacer", "poly", SPACER)),
  step("transistors", "pplus", "Print and implant the p+ regions", "A strong dose makes the sources and drains of the PMOS transistors. The gate and its spacers shield what's under them, so everything lines up by itself.", (w) => { w.print(not(w.under("94/20"))); w.implant("p+", JUNCTION); w.strip(); }, "PSDM", "94/20"),
  step("transistors", "nplus", "Print and implant the n+ regions, then heat it all", "The same for the NMOS transistors. Then the wafer is heated for a moment, so that the new atoms settle into the crystal. The transistors are finished.", (w) => { w.print(not(w.under("93/44"))); w.implant("n+", JUNCTION); w.strip(); }, "NSDM", "93/44"),

  step("contacts", "glass", "Cover the transistors with glass and polish it flat", "From here on, nothing is added to the silicon. Glass goes over the transistors and is polished flat, so that the next pattern can be printed sharply.", (w) => { w.cover("glass", 0.9); w.polish(LI.z); }),
  step("contacts", "liconprint", "Print the contacts", "A hole for each source, drain and gate that has to be reached. Now the resist stays everywhere except at the holes.", (w) => w.print(not(w.under(LI.via))), "LICM1", LI.via),
  step("contacts", "liconetch", "Etch holes down to silicon and gates", "The etch goes through the glass and stops at whatever is under it: silicon or a gate.", (w) => { w.etch(["glass"]); w.strip(); }),
  step("contacts", "liconfill", "Fill the holes with metal and polish", "Tungsten fills the holes and covers the wafer. Polishing leaves it only in the holes.", (w) => { w.cover("tungsten", 0.8); w.polish(LI.z); }),
  step("contacts", "lifilm", "Cover with titanium nitride, the first wiring layer", "A thin film that conducts, though not very well. It's only used inside cells and for very short wires.", (w) => w.cover("tin", LI.t)),
  step("contacts", "liprint", "Print the first wires", "These wires join the transistors of one logic cell to each other.", (w) => w.print(w.under(LI.layer)), "LI1M", LI.layer),
  step("contacts", "lietch", "Etch the first wires", "What the etch leaves are the first wires. From now on it's the same few steps, again and again.", (w) => { w.etch(["tin"]); w.strip(); }),

  ...METALS.flatMap((m): Step[] => [
    step("wiring", `ild${m.n}`, `Cover with glass and polish it flat, for metal ${m.n}`, "Glass again, polished flat again. Without the polishing, each layer would be bumpier than the one before.", (w) => { w.cover("glass", 1.6); w.polish(m.z); }),
    step("wiring", `viaprint${m.n}`, `Print the contacts to metal ${m.n}`, `Holes for the contacts between metal ${m.n} and the wires under it.`, (w) => w.print(not(w.under(m.via))), m.viaMask, m.via),
    step("wiring", `viaetch${m.n}`, "Etch the holes", "Through the glass, down to the wire below, and no further.", (w) => { w.etch(["glass"]); w.strip(); }),
    step("wiring", `viafill${m.n}`, "Fill them with tungsten and polish", "Tungsten in the holes. The polisher takes the rest off.", (w) => { w.cover("tungsten", 0.8); w.polish(m.z); }),
    step("wiring", `film${m.n}`, `Cover with aluminium, for metal ${m.n}`, m.n > 2 ? "The upper metals are thicker. They carry more current and run further." : "A film of aluminium over the whole wafer.", (w) => w.cover("metal", m.t)),
    step("wiring", `print${m.n}`, `Print metal ${m.n}`, m.n === 5 ? "The widest and thickest wires. On this chip they bring in the power." : `Metal ${m.n} runs mostly ${m.n % 2 ? "one way" : "the other way"}, so wires cross without touching.`, (w) => w.print(w.under(m.layer)), m.mask, m.layer),
    step("wiring", `etch${m.n}`, `Etch metal ${m.n}`, "The etch removes the metal between the wires. A speck of dust in the way here leaves metal where it shouldn't be.", (w) => { w.etch(["metal"]); w.strip(); }),
  ]),

  step("finish", "seal", "Seal the chip", "A hard film keeps water and dirt out. After this come openings for the pads, the test, the saw and the package.", (w) => { w.cover("seal", 0.63); }),
];

/** Makes a slice of a chip from its masks. `each` sees the wafer after every step. */
export function make(masks: Masks, from: number, to: number, recipe = RECIPE, each?: (s: Step, w: Wafer) => void): Wafer {
  const w = new Wafer(from, to, masks, sized(masks["66/20"] ?? [], SPACER));
  for (const s of recipe) { s.run(w); each?.(s, w); }
  return w;
}
