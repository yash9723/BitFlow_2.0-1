/** scripts/push.check.ts — the VAPID JWT is a valid ES256 JWS for a freshly made P-256 key, with the right claims. */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { vapidJwt } from "../lib/push-server";

const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pubJwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
const privJwk = privateKey.export({ format: "jwk" }) as { d: string };
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, "base64url"), Buffer.from(pubJwk.y, "base64url")]);
const keys = { publicKey: raw.toString("base64url"), privateKey: privJwk.d, subject: "https://bitflowvlsi.com" };

const now = Date.UTC(2026, 11, 13, 12);
const jwt = vapidJwt("https://fcm.googleapis.com", keys, now);
const [h, b, s] = jwt.split(".");
assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { typ: "JWT", alg: "ES256" });
const claims = JSON.parse(Buffer.from(b, "base64url").toString());
assert.equal(claims.aud, "https://fcm.googleapis.com");
assert.equal(claims.sub, "https://bitflowvlsi.com");
assert.equal(claims.exp, now / 1000 + 12 * 3600, "12 hours (the spec allows at most 24)");
const sig = Buffer.from(s, "base64url");
assert.equal(sig.length, 64, "raw r||s, not DER");
assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, sig), "signature verifies");

console.log("push ok");
