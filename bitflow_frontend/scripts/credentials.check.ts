/**
 * scripts/credentials.check.ts — self-check for lib/credentials.ts (npx tsx scripts/credentials.check.ts).
 * Keys are made here; no deployment key is needed or read.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { credentialClaims, jwks, linkedInUrl, loadKey, newCredentialId, signCredential, verifyCredential } from "../lib/credentials";

const pem = (curve: string) => crypto.generateKeyPairSync("ec", { namedCurve: curve }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const key = loadKey(pem("prime256v1"))!;
assert.ok(key);
assert.equal(key.jwk.alg, "ES256");
assert.equal(key.jwk.kid, key.kid);
assert.equal(key.jwk.d, undefined, "the JWK must not carry the private part");
// The same key in env form (newlines as a literal \n) loads to the same kid.
assert.equal(loadKey(key.privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n"))!.kid, key.kid);
// No key, junk, or the wrong curve: nothing to sign with.
assert.equal(loadKey(undefined), null);
assert.equal(loadKey("  "), null);
assert.equal(loadKey("-----BEGIN PRIVATE KEY-----\nnope\n-----END PRIVATE KEY-----"), null);
assert.equal(loadKey(pem("secp384r1")), null);
assert.deepEqual(jwks(null), { keys: [] });
assert.deepEqual(jwks(key).keys, [key.jwk]);

const site = "https://example.test";
const id = newCredentialId();
assert.match(id, /^[A-Za-z0-9_-]{12}$/);
const issuedAt = new Date("2026-11-01T10:00:00.000Z");
const claims = credentialClaims(site, id, "skill", { name: "State machines: Practitioner", description: "d", criteria: "c" },
  [{ label: "seq-detect-1011-moore", detail: "Medium, no hints", date: "2026-11-30" }], issuedAt);
assert.equal(claims.sub, `${site}/verify/${id}`);
assert.equal(claims.vc.credentialSubject.id, claims.sub);
assert.equal(claims.iat, Math.floor(issuedAt.getTime() / 1000));
assert.ok(!JSON.stringify(claims).includes("username"), "no holder name in signed claims");

const token = signCredential(claims, key);
const back = verifyCredential(token, key)!;
assert.deepEqual(back, claims);
assert.equal(JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()).kid, key.kid);

// Tampering: a changed claim, a swapped signature, another key, garbage.
const [h, p, s] = token.split(".");
const forged = JSON.parse(Buffer.from(p, "base64url").toString());
forged.vc.credentialSubject.achievement.name = "State machines: Advanced";
assert.equal(verifyCredential(`${h}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${s}`, key), null);
const other = loadKey(pem("prime256v1"))!;
assert.equal(verifyCredential(token, other), null);
assert.equal(verifyCredential(signCredential(claims, other), key), null);
assert.equal(verifyCredential("not.a.jwt", key), null);
assert.equal(verifyCredential("", key), null);

// Anyone can check it with only the published JWK (what a verifier outside BitFlow does).
const outside = crypto.createPublicKey({ key: jwks(key).keys[0] as crypto.JsonWebKey, format: "jwk" });
const [eh, ep, es] = token.split(".");
assert.ok(crypto.verify("sha256", Buffer.from(`${eh}.${ep}`), { key: outside, dsaEncoding: "ieee-p1363" }, Buffer.from(es, "base64url")));

const li = new URL(linkedInUrl(site, id, "State machines: Practitioner", issuedAt));
assert.equal(li.origin + li.pathname, "https://www.linkedin.com/profile/add");
assert.equal(li.searchParams.get("startTask"), "CERTIFICATION_NAME");
assert.equal(li.searchParams.get("issueMonth"), "11");
assert.equal(li.searchParams.get("certUrl"), claims.sub);

console.log("credentials: all checks passed");
