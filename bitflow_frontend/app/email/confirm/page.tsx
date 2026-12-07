/**
 * /email/confirm?token= — where the confirmation email's link lands. It asks first: mail scanners open every link in a
 * message, so a visit alone mustn't confirm an address. The button posts to /api/email/verify, which comes back here
 * with ?status=verified|taken|expired. Works without signing in (the token is the proof).
 */
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

const STATUS: Record<string, [string, string]> = {
  verified: ["Address confirmed", "You'll get the emails you switched on. You can change them, or remove the address, in your settings."],
  taken: ["Already in use", "That address is already confirmed on another BitFlow account, so it wasn't added to this one."],
  expired: ["This link has expired", "Links work once, for 24 hours. Send a new one from your settings."],
};

export default function ConfirmEmailPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const box = "max-w-md mx-auto mt-16 p-6 rounded-xl border border-rim bg-pit text-dim space-y-4";
  const done = searchParams.status && STATUS[searchParams.status];
  if (done) return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">{done[0]}</h1>
      <p>{done[1]}</p>
      <Link className="text-phosphor underline" href="/settings/notifications">Email settings</Link>
    </main>
  );
  const token = searchParams.token ?? "";
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">{STATUS.expired[0]}</h1>
      <p>{STATUS.expired[1]}</p>
    </main>
  );
  return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">Confirm your email address</h1>
      <p>Confirm that you want BitFlow email at this address. If you didn&apos;t ask for it, close this page and nothing will be sent.</p>
      <form method="post" action="/api/email/verify">
        <input type="hidden" name="token" value={token} />
        <button className="px-4 py-2 rounded-md border border-phosphor/50 text-phosphor hover:bg-phosphor/10">Confirm my address</button>
      </form>
    </main>
  );
}
