/**
 * lib/rank/materials.ts — what each league tier (lib/leagues.ts TIERS) is made of: the element's symbol and number, and
 * how a polished wafer of it looks. Drawn flat by components/rank/CrestStill.tsx and in 3D by lib/3d/crest.ts.
 * Colours follow the real materials: copper's red, silicon's blue-grey mirror, hafnium's and tantalum's coloured oxide
 * films, tungsten's dull steel, platinum's white, graphene's black lattice.
 */
export interface Material {
  symbol: string;
  number: number;
  /** Polished face: shadow, body and highlight. */
  lo: string; mid: string; hi: string;
  /** The engraved symbol and die lines. */
  ink: string;
  roughness: number;
  /** Strength of the thin-film colours on the face, 0 to 1, and the film's thickness range in nm. */
  film: number; nm: [number, number];
  /** "hex" draws graphene's lattice instead of dies. */
  grid: "die" | "hex";
}

export const MATERIALS: readonly Material[] = [
  { symbol: "Cu", number: 29, lo: "#7a3516", mid: "#c8703a", hi: "#ffc79a", ink: "#3d1605", roughness: 0.24, film: 0,    nm: [100, 200], grid: "die" },
  { symbol: "Si", number: 14, lo: "#27323f", mid: "#5d7184", hi: "#c6d8e8", ink: "#0f161e", roughness: 0.12, film: 0.75, nm: [180, 520], grid: "die" },
  { symbol: "Ge", number: 32, lo: "#4b4e50", mid: "#8f9596", hi: "#eef1ee", ink: "#1f2223", roughness: 0.2,  film: 0.25, nm: [150, 300], grid: "die" },
  { symbol: "Ga", number: 31, lo: "#59687a", mid: "#a9bccd", hi: "#f4fbff", ink: "#26323f", roughness: 0.07, film: 0.15, nm: [120, 260], grid: "die" },
  { symbol: "In", number: 49, lo: "#4c4a72", mid: "#a3a2c8", hi: "#f0efff", ink: "#24224a", roughness: 0.16, film: 0.3,  nm: [200, 360], grid: "die" },
  { symbol: "Hf", number: 72, lo: "#3b4a44", mid: "#7f9188", hi: "#e3f4ea", ink: "#16201b", roughness: 0.22, film: 0.7,  nm: [200, 430], grid: "die" },
  { symbol: "Ta", number: 73, lo: "#2a2f55", mid: "#5a66a6", hi: "#c4cdfb", ink: "#0e1129", roughness: 0.2,  film: 0.9,  nm: [300, 460], grid: "die" },
  { symbol: "W",  number: 74, lo: "#33363a", mid: "#73787e", hi: "#cfd4d9", ink: "#131518", roughness: 0.38, film: 0,    nm: [100, 200], grid: "die" },
  { symbol: "Pt", number: 78, lo: "#7f7d78", mid: "#d3d0c9", hi: "#ffffff", ink: "#3b3934", roughness: 0.08, film: 0,    nm: [100, 200], grid: "die" },
  { symbol: "C",  number: 6,  lo: "#07080a", mid: "#1c2026", hi: "#7d8896", ink: "#d8e2ee", roughness: 0.28, film: 0.5,  nm: [220, 420], grid: "hex" },
];

export const materialOf = (tier: number): Material => MATERIALS[Math.max(0, Math.min(MATERIALS.length - 1, tier))];
