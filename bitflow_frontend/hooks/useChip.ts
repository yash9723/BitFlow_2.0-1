"use client";
/** hooks/useChip.ts — opening the chip on a Board Lab board: place the design (nextpnr, in this browser), lift the lid, go in, and run what was placed. */
import { useCallback, useRef, useState, type RefObject } from "react";
import type { BoardHandle } from "@/components/lab/Board3D";
import type { ChipDesign } from "@/lib/lab/chip";
import { bitstreamToolsLoaded, placeOnChip } from "@/lib/synth/client";

export type ChipState = { kind: "closed" } | { kind: "placing"; step: string } | { kind: "opening" } | { kind: "open"; design: ChipDesign } | { kind: "error"; text: string };

export function useChip({ source, run, board }: {
  /** The Verilog as it's simulated: clock parameters set. */
  source: () => string;
  /** Put this on the board and run it: a placed design, or null for the design as it was before. */
  run: (design: ChipDesign | null) => void;
  board: RefObject<BoardHandle | null>;
}) {
  const [state, setState] = useState<ChipState>({ kind: "closed" });
  const kind = useRef(state.kind); kind.current = state.kind;
  const asked = useRef(0), io = useRef({ source, run }); io.current = { source, run };

  const open = useCallback(async () => {
    const id = ++asked.current;
    setState({ kind: "placing", step: bitstreamToolsLoaded("icestick") ? "Starting" : "Getting the chip tools (about 10 MB, the first time only)" });
    const r = await placeOnChip(io.current.source(), (step) => { if (id === asked.current) setState({ kind: "placing", step }); });
    if (id !== asked.current) return;                      // closed, or the design changed, while it was being placed
    if (!r.ok) { setState({ kind: "error", text: r.error }); return; }
    setState({ kind: "opening" });
    await board.current?.openChip(r.design);
    if (id !== asked.current) return;
    io.current.run(r.design);
    setState({ kind: "open", design: r.design });
  }, [board]);
  /** `rerun`: go back to the design as it was; leave it out when something else is about to be loaded. */
  const close = useCallback((rerun: boolean) => {
    asked.current++;
    if (kind.current === "closed") return;
    if (kind.current === "open" && rerun) io.current.run(null);
    setState({ kind: "closed" });
    board.current?.closeChip();
  }, [board]);
  return { state, open, close };
}
