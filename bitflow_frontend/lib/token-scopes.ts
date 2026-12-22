/**
 * lib/token-scopes.ts — what a personal access token may do (lib/api-tokens.ts checks them). No server imports, so the
 * token form (app/tokens) can list them too.
 */
export type Scope = "checks" | "ip" | "learn" | "simulate" | "submit" | "formal" | "bench";
export const SCOPES: Scope[] = ["checks", "ip", "learn", "simulate", "submit", "formal", "bench"];
/** What each scope lets a token do, for the token form (app/tokens) and the editor extensions. */
export const SCOPE_LABEL: Record<Scope, string> = {
  checks:   "Run check runs (CI, the GitHub Action)",
  ip:       "Publish IP packages",
  learn:    "Read your problems, daily challenge, due flashcards and league",
  simulate: "Run simulations",
  submit:   "Submit answers for grading (counts like the website)",
  formal:   "Run formal checks",
  bench:    "Send a model's answers to BitFlow Bench",
};
/** Tokens made before scopes could be chosen, and the default when none are picked. */
export const DEFAULT_SCOPES = "checks ip";
/** Space-separated, known, deduplicated scopes from a request; the default when none are valid. */
export function parseScopes(v: unknown): string {
  const picked = Array.isArray(v) ? SCOPES.filter((s) => v.includes(s)) : [];
  return picked.length ? picked.join(" ") : DEFAULT_SCOPES;
}
