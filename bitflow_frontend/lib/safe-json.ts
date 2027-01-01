/** lib/safe-json.ts — reading the JSON kept in text columns: a bad or empty value gives the fallback, never an error. */
export function safeParseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}
/** Question.tags: a list of words. */
export const tagsOf = (json: string): string[] => { const t = safeParseJson<unknown>(json, []); return Array.isArray(t) ? t.map(String) : []; };
