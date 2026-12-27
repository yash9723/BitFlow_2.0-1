/// <reference lib="webworker" />
/** lib/fab/solid.worker.ts — somebody's own piece as a solid (lib/fab/solid.ts), off the page's own thread: it takes a few seconds. */
import type { Piece } from "./piece";
import { solidOf } from "./solid";

self.onmessage = (e: MessageEvent<Piece>) => { const b = solidOf(e.data); self.postMessage(b, [b.buffer]); };
