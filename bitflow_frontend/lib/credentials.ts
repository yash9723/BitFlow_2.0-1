/**
 * lib/credentials.ts — signed credentials: a track certificate, a skill level or a passed assessment, as a JWT
 * signed ES256 that anyone can check against BitFlow's public key (GET /api/credentials/jwks, also served at
 * /.well-known/jwks.json) without asking BitFlow or trusting the holder.
 *
 * The signed claims hold no name or username: a JWT can't be taken back, and a learner under 18 appears to others
 * only as "Student xxxx" (lib/privacy.ts). The holder's name is looked up when /verify/<id> is opened, so a
 * deleted account's credential stops resolving, and revocation (Credential.revokedAt) is checked there too.
 *
 * The key (CREDENTIAL_PRIVATE_KEY, an EC P-256 PEM; literal \n allowed) is separate from JWT_PRIVATE_KEY, which
 * signs short-lived simulator tokens and has been rotated before: rotating that must not void every credential.
 * Without it nothing is issued (credentialKey() is null), and the routes say so instead of failing.
 * Self-check: scripts/credentials.check.ts.
 */
import crypto from "crypto";
import jwt from "jsonwebtoken";

export type CredentialKind = "track" | "skill" | "assessment";
export interface Achievement { name: string; description: string; criteria: string }
/** One piece of evidence, as signed: a graded problem, an assessment's result, a track's size. */
export interface Evidence { label: string; detail?: string; date?: string; href?: string }

export interface CredentialClaims {
  iss: string; jti: string; sub: string; iat: number; nbf: number;
  vc: {
    "@context": string[]; type: string[];
    issuer: { id: string; name: string };
    validFrom: string;
    credentialSubject: { id: string; kind: CredentialKind; achievement: Achievement; evidence: Evidence[] };
  };
}

export const verifyUrl = (site: string, id: string) => `${site}/verify/${id}`;

export function credentialClaims(site: string, id: string, kind: CredentialKind, achievement: Achievement,
                                 evidence: Evidence[], issuedAt: Date): CredentialClaims {
  const at = Math.floor(issuedAt.getTime() / 1000);
  const url = verifyUrl(site, id);
  return {
    iss: site, jti: id, sub: url, iat: at, nbf: at,
    vc: {
      "@context": ["https://www.w3.org/ns/credentials/v2"],
      type: ["VerifiableCredential", "BitFlowCredential"],
      issuer: { id: site, name: "BitFlow" },
      validFrom: issuedAt.toISOString(),
      credentialSubject: { id: url, kind, achievement, evidence },
    },
  };
}

export interface SigningKey { privateKey: crypto.KeyObject; publicKey: crypto.KeyObject; kid: string; jwk: Record<string, string> }

/** The key from a PEM, or null if there's none or it isn't an EC P-256 private key. */
export function loadKey(pem: string | undefined): SigningKey | null {
  if (!pem?.trim()) return null;
  try {
    const privateKey = crypto.createPrivateKey(pem.replace(/\\n/g, "\n"));
    if (privateKey.asymmetricKeyType !== "ec" || privateKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") return null;
    const publicKey = crypto.createPublicKey(privateKey);
    const { crv, kty, x, y } = publicKey.export({ format: "jwk" }) as Record<string, string>;
    // RFC 7638 thumbprint: SHA-256 of the required members in lexicographic order.
    const kid = crypto.createHash("sha256").update(JSON.stringify({ crv, kty, x, y })).digest("base64url");
    return { privateKey, publicKey, kid, jwk: { kty, crv, x, y, kid, alg: "ES256", use: "sig" } };
  } catch {
    return null;
  }
}

let cached: SigningKey | null | undefined;
/** The deployment's signing key, or null when CREDENTIAL_PRIVATE_KEY isn't set (local, CI, previews). */
export function credentialKey(): SigningKey | null {
  if (cached === undefined) cached = loadKey(process.env.CREDENTIAL_PRIVATE_KEY);
  return cached;
}

export const signCredential = (claims: CredentialClaims, key: SigningKey): string =>
  jwt.sign(claims, key.privateKey, { algorithm: "ES256", keyid: key.kid });   // keeps the claims' own iat

/** The claims if the signature is this key's and the token is well formed; null otherwise. */
export function verifyCredential(token: string, key: SigningKey): CredentialClaims | null {
  try {
    const decoded = jwt.decode(token, { complete: true });
    if (!decoded || decoded.header.kid !== key.kid) return null;
    // A little slack on nbf: the instance that issued it may run a few seconds ahead of this one.
    const claims = jwt.verify(token, key.publicKey, { algorithms: ["ES256"], clockTolerance: 300 }) as CredentialClaims;
    return claims?.vc?.credentialSubject ? claims : null;
  } catch {
    return null;
  }
}

export const jwks = (key: SigningKey | null) => ({ keys: key ? [key.jwk] : [] });

/** The achievement name in a token we issued, for listing the holder's own credentials (not a verification). */
export function credentialName(token: string): string {
  const claims = jwt.decode(token) as CredentialClaims | null;
  return claims?.vc?.credentialSubject?.achievement?.name ?? "Credential";
}

export const newCredentialId = () => crypto.randomBytes(9).toString("base64url");   // 12 characters

/** LinkedIn's "Add to profile" link for a certification (its documented startTask=CERTIFICATION_NAME form). */
export function linkedInUrl(site: string, id: string, name: string, issuedAt: Date): string {
  const q = new URLSearchParams({
    startTask: "CERTIFICATION_NAME", name, organizationName: "BitFlow",
    issueYear: String(issuedAt.getUTCFullYear()), issueMonth: String(issuedAt.getUTCMonth() + 1),
    certUrl: verifyUrl(site, id), certId: id,
  });
  return `https://www.linkedin.com/profile/add?${q}`;
}

/** "31 December 2026", as certificates and their checks print it. */
export const longDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
