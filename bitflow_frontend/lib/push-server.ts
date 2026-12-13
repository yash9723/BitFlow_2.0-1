/**
 * lib/push-server.ts — Web Push without a library. We send pushes with no payload (so nothing to encrypt); the service
 * worker (public/sw.js) then asks GET /api/push/pending what to show. Each push carries a VAPID JWT (RFC 8292) signed
 * ES256 with node crypto. Keys come from Vercel env: VAPID_PUBLIC_KEY (base64url, 65-byte uncompressed P-256 point),
 * VAPID_PRIVATE_KEY (base64url, 32 bytes), VAPID_SUBJECT (mailto: or https:). Without them pushTo does nothing.
 * Under-18s get no pushes until a parent has consented, checked again here at send time. Self-check: scripts/push.check.ts.
 */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { guardianPending, PRIVACY_SELECT } from "@/lib/privacy";

export interface VapidKeys { publicKey: string; privateKey: string; subject: string }

export function vapidKeys(): VapidKeys | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim(), privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT?.trim() || "https://bitflowvlsi.com" };
}

const b64u = (b: Buffer) => b.toString("base64url");

/** The VAPID JWT for one push service origin (aud), valid 12 hours. Signature is raw r||s, as JWS needs. */
export function vapidJwt(audience: string, keys: VapidKeys, now = Date.now()): string {
  const pub = Buffer.from(keys.publicKey, "base64url");
  const key = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: keys.privateKey },
    format: "jwk",
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject })));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64u(sig)}`;
}

/** Wake every device these learners switched notifications on for. Gone subscriptions (404/410) are deleted. */
export async function pushTo(userIds: string[]): Promise<{ sent: number; removed: number; off?: true }> {
  const keys = vapidKeys();
  if (!keys) return { sent: 0, removed: 0, off: true };
  if (!userIds.length) return { sent: 0, removed: 0 };
  const subs = (await prisma.pushSubscription.findMany({
    where: { userId: { in: userIds }, user: { bannedAt: null } },
    select: { id: true, endpoint: true, user: { select: PRIVACY_SELECT } },
  })).filter((s) => !guardianPending(s.user));
  let sent = 0, removed = 0;
  const jwts = new Map<string, string>();
  // ponytail: 10 at a time is plenty for today's numbers; a queue would take over at thousands of devices.
  for (let i = 0; i < subs.length; i += 10) {
    await Promise.all(subs.slice(i, i + 10).map(async (s) => {
      try {
        const origin = new URL(s.endpoint).origin;
        if (!jwts.has(origin)) jwts.set(origin, vapidJwt(origin, keys));
        const res = await fetch(s.endpoint, {
          method: "POST",
          headers: { TTL: "86400", Urgency: "normal", "Content-Length": "0", Authorization: `vapid t=${jwts.get(origin)}, k=${keys.publicKey}` },
          signal: AbortSignal.timeout(10_000),
        });
        if (res.status === 404 || res.status === 410) { await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {}); removed++; }
        else if (res.ok) sent++;
        else console.error(`[push] ${origin} answered ${res.status}`);
      } catch (err) {
        console.error("[push] send failed:", err);
      }
    }));
  }
  return { sent, removed };
}
