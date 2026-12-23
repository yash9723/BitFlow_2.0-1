"use client";
/**
 * components/lab/Board3D.tsx — the Board Lab's bench in 3D: a board (lib/lab/boards3d.ts), parts beside it, wires and probes.
 * The scene itself is components/lab/scene; this keeps it in step with React. What the engine reports goes in through
 * handle.current.update(), by part (a prop, not a ref: next/dynamic doesn't forward refs), so nothing re-renders while a
 * design runs. Without WebGL it draws every part flat (FlatBench).
 */
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { webglOk } from "@/lib/3d/stage";
import { VIEWS, type ViewId } from "@/lib/lab/boards3d";
import type { ChipDesign } from "@/lib/lab/chip";
import FlatBench from "./FlatBench";
import { chipBox, fitCamera, paintChip } from "./chip-paint";
import { GREEN } from "./scene/kit";
import type { Placed } from "@/lib/lab/layout";
import { makeWorld, type Probe, type Wire, type World, type WorldEvents } from "./scene/world";

export type { Probe, Wire };
export interface BoardHandle {
  /** What each part shows, by part (lib/lab/worker.ts's `views`); `buttons` and `switches` as numbers. */
  update(views: Record<string, unknown>): void;
  focus(id: string | null): void;
  /** Take the lid off the chip, with this design on the die; resolves when it's off (at once without WebGL, or on a board whose chip stays shut). */
  openChip(design: ChipDesign): Promise<void>;
  closeChip(): void;
  at(clientX: number, clientY: number): { x: number; z: number } | null;
}
interface Props extends WorldEvents {
  handle: MutableRefObject<BoardHandle | null>;
  view?: ViewId;
  /** Colour of each LED on the lab board (CSS colour); default green. */
  ledColors?: string[];
  parts?: Placed[];
  wires?: Wire[];
  /** The design's ports, for the labels on the header. */
  ports?: string[];
  probes?: Probe[];
  selected?: string | null;
}
const NONE: never[] = [];

export default function Board3D({ handle, view = "lab", ledColors, parts = NONE, wires = NONE, ports = NONE, probes = NONE, selected = null, ...events }: Props) {
  const host = useRef<HTMLDivElement>(null), world = useRef<World | null>(null), views = useRef<Record<string, unknown>>({});
  const on = useRef<WorldEvents>(events); on.current = events;
  const [flat, setFlat] = useState<Record<string, unknown> | null>(null);   // set when WebGL is missing
  const colours = (ledColors ?? []).concat(Array(6).fill(GREEN)).slice(0, 6).join(",");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let w: World | null = null;
    if (webglOk()) { w = makeWorld(el, view, colours, () => on.current); w.update(views.current); } else setFlat({ ...views.current });
    world.current = w;
    let drawn = 0;
    handle.current = {
      update(v) {
        views.current = { ...views.current, ...v };
        if (w) w.update(v); else if (performance.now() - drawn > 60) { drawn = performance.now(); setFlat({ ...views.current }); }
      },
      focus: (id) => w?.focus(id),
      async openChip(design) {
        if (!w) return;
        const die = document.createElement("canvas"), { width, height } = design.chip; die.height = 1024; die.width = Math.round((1024 * width) / height);
        const g = die.getContext("2d"), n = design.nets.length;
        if (g) paintChip(g, die.width, die.height, design, fitCamera(chipBox(design), die.width, die.height), { level: new Float32Array(n).map((_, i) => (i * 7919) % 3 ? 0.25 : 0.9), heat: new Float32Array(n), only: null, wires: true, path: null, hover: -1 });
        await Promise.race([w.openChip(die), new Promise((r) => setTimeout(r, 6_000))]);   // the lid is only for show: a computer that can't draw it still gets in
        w.leaveChip();
      },
      closeChip: () => w?.closeChip(), at: (x, y) => w?.at(x, y) ?? null,
    };
    return () => { handle.current = null; world.current = null; w?.destroy(); };
  }, [handle, view, colours]);
  // After the scene above: a new scene gets all of these again.
  useEffect(() => { world.current?.setParts(parts); }, [parts, view, colours]);
  useEffect(() => { world.current?.setWires(wires, ports); }, [wires, ports, parts, view, colours]);
  useEffect(() => { world.current?.setProbes(probes); }, [probes, view, colours]);
  useEffect(() => { world.current?.select(selected); }, [selected, view, colours]);

  return (
    <div ref={host} className="relative w-full h-full" role="img"
         aria-label={`${VIEWS.find((d) => d.id === view)?.name ?? "Lab board"} in 3D, with its lights, buttons and the parts beside it`}>
      {flat && <FlatBench views={flat} parts={parts} colours={colours.split(",")} />}
    </div>
  );
}
