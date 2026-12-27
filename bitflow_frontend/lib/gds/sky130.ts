/**
 * lib/gds/sky130.ts — the sky130 layers the GDS viewer knows: GDS layer/datatype → name, group, colour, and where it sits
 * in the process stack (z and thickness in µm, from the SkyWater PDK's own layer drawing, metal_stack.svg; z = 0 is the bottom
 * of the trenches between transistors, and the silicon's surface is at 0.3262). Used by components/layout/GdsViewer.tsx (drawing order, toggles) and lib/gds/cut.ts (the side view).
 * Pairs not listed (pins, labels, fill, markers) are shown under "other", off until switched on.
 */

export type LayerGroup = "well" | "device" | "local" | "metal" | "via" | "outline" | "other";

export interface LayerInfo {
  key: string; name: string; group: LayerGroup; colour: string;
  /** bottom and thickness in the stack, µm; null for layers with no height (implants, outlines) */
  z: number | null; t: number;
  on: boolean; about: string;
}

const L = (key: string, name: string, group: LayerGroup, colour: string, z: number | null, t: number, about: string, on = true): LayerInfo =>
  ({ key, name, group, colour, z, t, on, about });

/** Bottom to top: the order the viewer draws in. */
export const SKY130_LAYERS: LayerInfo[] = [
  L("64/18", "dnwell", "well", "#3d3550", -1.7938, 1.0, "Deep n-well", false),
  L("64/20", "nwell", "well", "#3b4a2c", -0.7938, 1.0, "N-well: where the PMOS transistors sit"),
  L("93/44", "nsdm", "well", "#2c3d4a", null, 0, "N+ implant", false),
  L("94/20", "psdm", "well", "#4a2c3d", null, 0, "P+ implant", false),
  L("65/20", "diff", "device", "#2bd47e", 0.2062, 0.12, "Diffusion: transistor source and drain"),
  L("65/44", "tap", "device", "#1f8f58", 0.2062, 0.12, "Well and substrate taps"),
  L("66/20", "poly", "device", "#e5484d", 0.3262, 0.18, "Polysilicon: transistor gates"),
  L("95/20", "npc", "device", "#5a3030", null, 0, "Nitride poly cut", false),
  L("66/44", "licon", "via", "#f4a3a5", 0.3262, 0.6099, "Contacts from diffusion and poly up to li1"),
  L("67/20", "li1", "local", "#a78bfa", 0.9361, 0.1, "Local interconnect: wiring inside the cells"),
  L("67/44", "mcon", "via", "#d4c8fd", 1.0361, 0.34, "li1 to metal 1"),
  L("68/20", "met1", "metal", "#4db8ff", 1.3761, 0.36, "Metal 1: power rails and short routes"),
  L("68/44", "via", "via", "#a9dcff", 1.7361, 0.27, "Metal 1 to metal 2"),
  L("69/20", "met2", "metal", "#e879f9", 2.0061, 0.36, "Metal 2"),
  L("69/44", "via2", "via", "#f5c2fb", 2.3661, 0.42, "Metal 2 to metal 3"),
  L("70/20", "met3", "metal", "#f5a524", 2.7861, 0.845, "Metal 3"),
  L("70/44", "via3", "via", "#fbd38d", 3.6311, 0.39, "Metal 3 to metal 4"),
  L("71/20", "met4", "metal", "#34d399", 4.0211, 0.845, "Metal 4"),
  L("71/44", "via4", "via", "#a7f3d0", 4.8661, 0.505, "Metal 4 to metal 5"),
  L("72/20", "met5", "metal", "#cbd5e1", 5.3711, 1.26, "Metal 5: top metal, usually the power grid"),
  L("81/4", "stdcell", "outline", "#5b6470", null, 0, "Standard cell area", false),
  L("235/4", "boundary", "outline", "#8a94a0", null, 0, "Place-and-route boundary"),
];

const BY_KEY = new Map(SKY130_LAYERS.map((l, i) => [l.key, { ...l, order: i }]));
const PURPOSE: Record<string, string> = { "16": "pin", "5": "label", "28": "fill", "23": "net" };
// a base layer number names its drawing layer (68 → met1, not via at 68/44)
const BASE = new Map<string, LayerInfo>();
for (const l of SKY130_LAYERS) { const [n, dt] = l.key.split("/"); if (!BASE.has(n) || dt === "20") BASE.set(n, l); }

/** What the viewer knows about a layer/datatype pair; unknown pairs get a grey "other" entry named after their base layer. */
export function layerInfo(key: string): LayerInfo & { order: number } {
  const known = BY_KEY.get(key);
  if (known) return known;
  const [layer, dt] = key.split("/");
  const base = BASE.get(layer);
  const purpose = PURPOSE[dt] ?? `datatype ${dt}`;
  return {
    key, name: base ? `${base.name}.${PURPOSE[dt] ?? dt}` : key, group: "other", colour: base?.colour ?? "#6b7280",
    z: null, t: 0, on: false, about: base ? `${base.about} (${purpose})` : `GDS layer ${key}`, order: 1000 + Number(layer),
  };
}

export const GROUP_NAMES: Record<LayerGroup, string> = {
  well: "Wells and implants", device: "Devices", local: "Local interconnect", metal: "Metals", via: "Contacts and vias", outline: "Outlines", other: "Other",
};
