/** What lib/analog/spice.mjs gives (made by tools/spice/build.sh). */
export interface SpiceModule { ccall(name: string, returns: "number", types: ("number" | "string")[], values: (number | string)[]): number; ccall(name: string, returns: "string", types: [], values: []): string; ccall(name: string, returns: null, types: [], values: []): void; HEAPF64: Float64Array }
export default function start(options: { wasmBinary: ArrayBuffer | Uint8Array; print?: (s: string) => void; printErr?: (s: string) => void }): Promise<SpiceModule>;
