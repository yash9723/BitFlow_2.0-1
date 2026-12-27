/** components/analog/unit.ts — what a knob of /analog is measured in. On its own, so that the sliders don't have to wait for the 3D picture. */
import type { Knob } from "@/lib/analog/circuits";

export const unitOf = (k: Knob) => (k.what === "i" ? "µA" : k.what === "r" ? "kΩ" : "µm");
