/**
 * scripts/sumo-bouts.ts — 1,002 bouts between robots that do anything at all, boiled down to one fingerprint. scripts/sumo.check.ts
 * works it out in Node, where the server runs, and e2e/sumo.spec.ts in a real browser: both must get BOUTS. No imports, so that
 * the browser test can send it over as it is.
 */
type Ring = typeof import("../lib/sumo/ring");
type Pilot = import("../lib/sumo/ring").Pilot;
export const BOUTS = "e3ba7a5d776f1671";

/** A pilot from a random table, with a little memory. */
export function wild(ring: Ring, id: number): () => Pilot {
  let seed = id * 7919 + 1; const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const t = Array.from({ length: 256 }, () => ring.pack(rnd(15) - 7, rnd(15) - 7)), next = Array.from({ length: 256 }, () => rnd(4));
  return () => { let m = 0; return (s) => { const k = (m << 6) | ((s.rim & 12 ? 1 : 0) << 5) | ((s.rim & 3 ? 1 : 0) << 4) | ((s.ahead ? 1 : 0) << 3) | ((s.left ? 1 : 0) << 2) | ((s.right ? 1 : 0) << 1) | (s.ahead === 7 ? 1 : 0); m = next[k]; return t[k]; }; };
}
export async function fingerprint(ring: Ring): Promise<string> {
  const all: number[] = [];
  for (let i = 0; i < 334; i++) for (let s = 0; s < 3; s++) {
    const r = ring.bout(s, wild(ring, i)(), wild(ring, i + 1000)());
    for (const c of `${r.ending}${r.ticks}`) all.push(c.charCodeAt(0));
    for (const t of r.tapes) t.forEach((m) => all.push(m));
  }
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(all)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
