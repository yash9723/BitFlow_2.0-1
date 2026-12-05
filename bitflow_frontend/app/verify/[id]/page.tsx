/**
 * app/verify/[id]/page.tsx — a signed credential (lib/credentials.ts), checked live: the signature against this
 * server's key, whether the holder withdrew it, and whether their account still exists (a deleted account takes
 * its credentials with it, so the page 404s). Public by design; not indexed. The holder's name is looked up here,
 * not signed, so a learner under 18 shows as "Student xxxx" (lib/privacy.ts).
 */
import type { Metadata } from "next";
import Link from "next/link";
import ShareButtons from "@/components/ShareButtons";
import { notFound } from "next/navigation";
import { cache } from "react";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { credentialKey, linkedInUrl, verifyCredential, type CredentialClaims } from "@/lib/credentials";

export const dynamic = "force-dynamic";

type Props = { params: { id: string } };

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const load = cache(async (id: string) => {
  const c = await prisma.credential.findUnique({
    where: { id },
    select: { id: true, kind: true, ref: true, jwt: true, issuedAt: true, revokedAt: true,
              user: { select: { id: true, username: true, publicProfile: true, ...PRIVACY_SELECT } } },
  });
  if (!c) return null;
  const key = credentialKey();
  const verified = key ? verifyCredential(c.jwt, key) : null;
  // Shown either way (a reviewer may want to see what a bad token claimed), but only "verified" claims are trusted.
  const claims = verified ?? (jwt.decode(c.jwt) as CredentialClaims | null);
  const status: "valid" | "revoked" | "invalid" | "unchecked" =
    c.revokedAt ? "revoked" : !key ? "unchecked" : verified && verified.jti === c.id ? "valid" : "invalid";
  return { c, claims, status, kid: key?.kid ?? null };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await load(params.id);
  const name = v?.claims?.vc.credentialSubject.achievement.name;
  return { title: name ? `${name}: verify credential` : "Credential not found", robots: { index: false } };
}

const STATUS = {
  valid:     { label: "Valid", note: `Signed by ${SITE_NAME}, and the signature checks out.`, cls: "border-phosphor/50 text-phosphor" },
  revoked:   { label: "Withdrawn", note: "The holder withdrew this credential.", cls: "border-danger/50 text-danger" },
  invalid:   { label: "Signature doesn't match", note: `This token wasn't signed by ${SITE_NAME}'s current key. Don't rely on it.`, cls: "border-danger/50 text-danger" },
  unchecked: { label: "Can't check here", note: "This server has no signing key configured, so it can't check the signature.", cls: "border-rim text-ghost" },
} as const;

export default async function VerifyPage({ params }: Props) {
  const v = await load(params.id);
  if (!v?.claims) notFound();
  const { c, claims, status, kid } = v;
  const subject = claims.vc.credentialSubject;
  const holder = publicName(c.user);
  const viewer = await getSessionUser();
  const own = viewer?.id === c.user.id;
  // Others see the replay only while the credential is valid and the holder shares it (app/replay/[id] checks again).
  const replay = c.kind === "assessment" && (own || (status === "valid"
    && !!(await prisma.mockInterview.findFirst({ where: { id: c.ref, replayShared: true }, select: { id: true } }))));
  const s = STATUS[status];

  return (
    <main className="min-h-screen bg-void text-bright px-4 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link href="/" className="flex items-center gap-2 text-[12px] text-ghost hover:text-pale">
          <img src="/bitflow_logo_64.png" alt="" width={20} height={20} className="w-5 h-5" />{SITE_NAME}
        </Link>

        <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border font-mono text-[12px] ${s.cls}`} role="status">{s.label}</div>
        <p className="text-[12px] text-ghost -mt-3">{s.note}{status === "revoked" && c.revokedAt ? ` (${fmt(c.revokedAt)})` : ""}</p>

        <div>
          <div className="text-[11px] uppercase tracking-wider text-ghost">{subject.kind === "assessment" ? "Assessed skill" : subject.kind === "skill" ? "Skill" : "Track"}</div>
          <h1 className="font-serif text-3xl mt-1">{subject.achievement.name}</h1>
          <p className="text-[13px] text-pale mt-2">
            Held by{" "}
            {c.user.publicProfile && holder === c.user.username
              ? <Link href={`/u/${encodeURIComponent(holder)}`} className="text-info hover:underline">{holder}</Link>
              : <span className="text-bright">{holder}</span>}
            , issued {fmt(new Date(claims.vc.validFrom))}.
          </p>
          <p className="text-[13px] text-ghost mt-2">{subject.achievement.description}</p>
        </div>

        <section className="border border-rim rounded-xl bg-pit p-4 space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">What it took</h2>
          <p className="text-[13px] text-pale">{subject.achievement.criteria}</p>
        </section>

        {subject.evidence.length > 0 && (
          <section className="border border-rim rounded-xl bg-pit p-4">
            <h2 className="text-[11px] uppercase tracking-wider text-ghost mb-2">Evidence</h2>
            <ul className="space-y-1.5 text-[12px]">
              {subject.evidence.map((e, i) => (
                <li key={i} className="flex flex-wrap gap-x-3">
                  {e.href ? <a href={e.href} className="text-info hover:underline">{e.label}</a> : <span className="text-pale">{e.label}</span>}
                  {e.detail && <span className="text-ghost">{e.detail}</span>}
                  {e.date && <span className="text-dim font-mono">{e.date}</span>}
                </li>
              ))}
            </ul>
            {replay && <Link href={`/replay/${c.ref}`} className="inline-block mt-3 text-[12px] text-info hover:underline">Replay how the solutions were written →</Link>}
          </section>
        )}

        {own && status === "valid" && (
          <a href={linkedInUrl(SITE_URL, c.id, subject.achievement.name, c.issuedAt)} target="_blank" rel="noopener noreferrer"
             className="inline-block px-3 py-1.5 rounded-lg border border-info/50 text-info text-[12px] hover:bg-info/10">Add to LinkedIn</a>
        )}

        <details className="text-[12px] text-ghost">
          <summary className="cursor-pointer hover:text-pale">Check it yourself</summary>
          <div className="mt-2 space-y-2">
            <p>
              The credential is a JWT signed with ES256. Fetch {SITE_NAME}&apos;s public key from{" "}
              <a href="/.well-known/jwks.json" className="text-info hover:underline font-mono">{SITE_URL.replace(/^https?:\/\//, "")}/.well-known/jwks.json</a>
              {kid && <> (key id <span className="font-mono text-pale">{kid}</span>)</>}, check the signature, and check that its
              <span className="font-mono"> sub</span> is this page. Withdrawal is shown here, not in the token.
            </p>
            <textarea readOnly value={c.jwt} rows={5} aria-label="The signed credential token"
                      className="w-full font-mono text-[10px] bg-void border border-rim rounded p-2 text-pale break-all" />
          </div>
        </details>
        {status === "valid" && <ShareButtons className="mt-6" path={`/verify/${c.id}`} text={`Verified on ${SITE_NAME}: ${subject.achievement.name}`} />}
      </div>
    </main>
  );
}
