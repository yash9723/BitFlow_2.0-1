/**
 * GET /api/credentials/jwks (also /.well-known/jwks.json, next.config.js) — the public key that signs BitFlow
 * credentials (lib/credentials.ts), as a JSON Web Key Set, so anyone can verify one without asking BitFlow.
 * An empty set where no signing key is configured. Readable from any origin.
 */
import { NextResponse } from "next/server";
import { credentialKey, jwks } from "@/lib/credentials";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(jwks(credentialKey()), {
    headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" },
  });
}
