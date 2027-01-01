/** lib/local-store.ts — localStorage that never throws: with storage switched off the page still works, it just forgets. */
export const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage is off */ } },
};
