/**
 * /unsubscribe?u=&k=&s= — where an email's footer link lands. It asks first (link scanners open every link in a
 * message, so a visit alone mustn't unsubscribe), then posts to /api/email/unsubscribe. ?done=<kind> after.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { unsubscribeOk } from "@/lib/email";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

const WHAT: Record<string, string> = {
  digest: "the weekly digest", notify: "the daily summary of notifications", streak: "streak reminders", all: "all BitFlow email",
};

export default function UnsubscribePage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const { u = "", k = "", s = "", done } = searchParams;
  const box = "max-w-md mx-auto mt-16 p-6 rounded-xl border border-rim bg-pit text-dim space-y-4";
  if (done) return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">Unsubscribed</h1>
      <p>You won&apos;t get {WHAT[done] ?? "that email"} any more. You can turn it back on in your <Link className="text-phosphor underline" href="/settings/notifications">settings</Link>.</p>
    </main>
  );
  if (!unsubscribeOk(u, k, s)) return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">This link isn&apos;t valid</h1>
      <p>You can change what you get by email in your <Link className="text-phosphor underline" href="/settings/notifications">settings</Link>.</p>
    </main>
  );
  const q = new URLSearchParams({ u, k, s }).toString();
  return (
    <main className={box}>
      <h1 className="text-bright text-lg font-semibold">Unsubscribe from {WHAT[k]}?</h1>
      <form method="post" action={`/api/email/unsubscribe?${q}`} className="flex gap-3">
        <input type="hidden" name="from" value="page" />
        <button className="px-4 py-2 rounded-md border border-phosphor/50 text-phosphor hover:bg-phosphor/10">Unsubscribe</button>
      </form>
    </main>
  );
}
