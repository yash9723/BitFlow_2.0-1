/** lib/secret-hash.ts — tokens are stored as their SHA-256 only, and compared without giving away how much matched. Server only. */
import crypto from "crypto";

export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
export const sameSecret = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
