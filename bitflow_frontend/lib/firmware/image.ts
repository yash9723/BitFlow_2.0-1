/** lib/firmware/image.ts — a compiled program as it travels (api/routes/firmware.py), and which line of main.c an address belongs to. */
import type { Image } from "./board";

export interface Built { code: string; rom: string; /** Bytes of program, constants and variables. */ size: [number, number, number]; lines: [address: number, line: number][] }
export interface Message { line: number; col: number; severity: "error" | "warning"; message: string }
export type BuildAnswer = ({ ok: true; messages: Message[] } & Built) | { ok: false; error: string; messages?: Message[] };

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export const imageOf = (b: Pick<Built, "code" | "rom">): Image => ({ code: bytes(b.code), rom: bytes(b.rom) });
/** The line an address is on, or 0 outside main.c: `lines` covers its functions, and where one ends the next entry is someone else's. */
export function lineMap(b: Built): (pc: number) => number {
  const at = new Int32Array(b.size[0] / 4 + 1), marks = [...b.lines].sort((x, y) => x[0] - y[0]); for (let i = 0; i < marks.length; i++) { const [from, line] = marks[i], to = marks[i + 1]?.[0] ?? from + 4; for (let a = from; a < to && a / 4 < at.length; a += 4) at[a >> 2] = line; } return (pc) => at[pc >>> 2] ?? 0;
}
/** Whether a program sets the stack pointer from another register, as one with several stacks does (the last tasks). Then a stack among the variables is no accident. */
export const movesStack = (code: Uint8Array) => { const w = new DataView(code.buffer, code.byteOffset, code.byteLength); for (let i = 0; i + 4 <= code.length; i += 4) { const x = w.getUint32(i, true); if ((x & 0xfff) === 0x113 && ((x >>> 15) & 31) !== 2 && ((x >>> 15) & 31) !== 0) return true; } return false; };
