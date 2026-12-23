"use client";
/**
 * components/lab/ChipStage.tsx — the board, or the inside of its chip with the board small in the corner. Shared by the lessons
 * and the Bench; hooks/useChip.ts does the opening and closing.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, type MutableRefObject, type ReactNode } from "react";
import { PixelSpinner } from "@/components/pixel/PixelLoader";
import type { ChipState } from "@/hooks/useChip";
import { REVEAL_LINE } from "@/lib/trace";
import type { ChipHandle } from "./ChipView";

const ChipView = dynamic(() => import("./ChipView"), { ssr: false });

export default function ChipStage({ state, handle, clockHz, other, onClose, children }: {
  state: ChipState; handle: MutableRefObject<ChipHandle | null>; clockHz: number; onClose: () => void;
  /** The board on show, when its real chip isn't the one the design is placed on. */
  other?: string;
  /** The 3D board. */
  children: ReactNode;
}) {
  const inside = state.kind === "open";
  return (<>
    {inside && <ChipView handle={handle} design={state.design} clockHz={clockHz} other={other} onClose={onClose} inset onLine={(line) => window.dispatchEvent(new CustomEvent(REVEAL_LINE, { detail: line }))} />}
    <div className={inside ? "absolute left-2 bottom-2 z-10 w-32 h-24 sm:w-48 sm:h-36 rounded-lg overflow-hidden border border-rim shadow-2xl bg-void" : "absolute inset-0"}>{children}</div>
    {state.kind === "placing" && <p role="status" className="absolute bottom-7 left-3 right-3 flex items-center gap-1.5 font-mono text-[10px] text-info pointer-events-none"><PixelSpinner size={12} />{state.step}…</p>}
    {state.kind === "error" && <p role="alert" className="absolute bottom-2 left-3 right-3 max-h-24 overflow-auto rounded border border-danger/40 bg-void/90 p-2 font-mono text-[10px] text-danger whitespace-pre-wrap">The chip couldn&apos;t be opened. {state.text}</p>}
  </>);
}

/** The button that opens it. */
export function OpenChip({ state, ready, onOpen, className }: { state: ChipState; ready: boolean; onOpen: () => void; className: string }) {
  const button = useRef<HTMLButtonElement>(null), was = useRef(state.kind);
  // Closing the chip takes away the button that had the keyboard's focus: hand it to this one.
  useEffect(() => { if (was.current === "open" && document.activeElement === document.body) button.current?.focus({ preventScroll: true }); was.current = state.kind; }, [state.kind]);
  if (!ready || state.kind === "open") return null;
  return <button ref={button} className={`${className} border-info/50 text-info hover:bg-info/10`} onClick={onOpen} disabled={state.kind === "placing" || state.kind === "opening"} title="See your own design inside the chip, running">{state.kind === "placing" || state.kind === "opening" ? "Opening…" : "Open the chip"}</button>;
}
