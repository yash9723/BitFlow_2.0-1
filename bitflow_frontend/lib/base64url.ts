/** lib/base64url.ts — the bytes in a link: base64 with "-" and "_" for the two characters an address can't hold. */
export const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
