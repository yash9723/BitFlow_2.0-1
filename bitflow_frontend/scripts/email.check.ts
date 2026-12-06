/**
 * scripts/email.check.ts — self-check for lib/email.ts (no network: Brevo is a stubbed fetch).
 */
import assert from "node:assert/strict";

import * as E from "../lib/email";

process.env.CRON_SECRET = "x".repeat(32);   // the signing key is read when used, not at import
delete process.env.EMAIL_SECRET;

(async () => {

// ── Addresses ──
assert.equal(E.normalizeEmail("  Arjun@Example.COM "), "arjun@example.com");
for (const bad of ["", "no-at", "a@b", "a b@c.de", "a@b@c.de", "<a@b.de>", 42, null, "x".repeat(250) + "@a.de"]) assert.equal(E.normalizeEmail(bad), null, String(bad));
assert.equal(E.emailHash("a@b.de"), E.emailHash("a@b.de"));
assert.notEqual(E.emailHash("a@b.de"), E.emailHash("c@b.de"));
assert.equal(E.maskEmail("arjun@example.com"), "a***@example.com");

// ── Tokens: random, stored only as a hash ──
const t1 = E.newToken(), t2 = E.newToken();
assert.notEqual(t1.token, t2.token);
assert.equal(t1.hash, E.tokenHash(t1.token));
assert.ok(/^[A-Za-z0-9_-]{32}$/.test(t1.token), "base64url, fits the verify route's pattern");

// ── Prefs: digest on by default, the rest opt-in; junk is ignored ──
assert.deepEqual(E.parseEmailPrefs(null), E.DEFAULT_EMAIL_PREFS);
assert.deepEqual(E.parseEmailPrefs("nope"), E.DEFAULT_EMAIL_PREFS);
const p = E.parseEmailPrefs(JSON.stringify({ digest: false, streak: true, notify: "yes", sent: { digest: "2026-12-06", notify: "bad", x: "2026-01-01" } }));
assert.deepEqual(p, { digest: false, notify: false, streak: true, sent: { digest: "2026-12-06" } });

// ── Digest days spread over the week ──
const days = new Set(Array.from({ length: 200 }, (_, i) => E.digestDay(`user-${i}`)));
assert.equal(days.size, 7);
assert.equal(E.digestDay("abc"), E.digestDay("abc"));

// ── Unsubscribe links: bound to the user and the kind, need a real secret ──
const sig = E.unsubscribeSig("u1", "digest");
assert.ok(E.unsubscribeOk("u1", "digest", sig));
assert.ok(!E.unsubscribeOk("u2", "digest", sig), "another user");
assert.ok(!E.unsubscribeOk("u1", "notify", sig), "another kind");
assert.ok(!E.unsubscribeOk("u1", "digest", sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A")), "tampered");
assert.ok(!E.unsubscribeOk("u1", "evil", E.unsubscribeSig("u1", "all")), "unknown kind");
assert.ok(!E.unsubscribeOk("u1", "digest", E.unsubscribeSig("u1", "digest", "short"), "short"), "a short key is refused");
assert.ok(E.unsubscribeUrl("u1", "all").includes(`s=${E.unsubscribeSig("u1", "all")}`));
assert.ok(E.oneClickUrl("u1", "streak").includes("/api/email/unsubscribe?u=u1&k=streak&s="));

// ── Rendering escapes everything a user wrote ──
const { html, text } = E.render("Hi <b>", ["<script>x</script>", { text: "a&b", href: "https://x/?a=1&b=\"2\"" }], { why: "why", unsubscribe: "https://u/?s=1" });
assert.ok(!html.includes("<script>") && html.includes("&lt;script&gt;"));
assert.ok(html.includes("Hi &lt;b&gt;") && html.includes("a&amp;b") && html.includes("&quot;2&quot;"));
assert.ok(text.includes("a&b: https://x/?a=1&b=\"2\"") && text.includes("Unsubscribe: https://u/?s=1"));
assert.ok(!E.render("h", [], { why: "w", unsubscribe: null }).html.includes("Unsubscribe"));

{
  const r = E.render("h", [{ section: "<s> Two words", count: 2 }, { button: "<b>", href: "https://x/?a=\"1\"" }, { note: "<n>" },
    { stat: 3, label: "<l>", cells: ["on", "off", "due"] }], { why: "w", unsubscribe: null },
    { tag: "<t>", preheader: "<p>", hero: { src: "https://x/a?k=1&d=\"", alt: "<alt> \"q\"" } });
  assert.ok(["<s>", "<b>", "<n>", "<l>", "<t>", "<p>", "<alt>"].every((x) => !r.html.includes(x)));
  assert.ok(r.html.includes("&lt;n&gt;") && r.html.includes("&quot;1&quot;") && r.html.includes("s_two_words") && r.html.includes("&lt;alt&gt; &quot;q&quot;"));
  assert.ok((r.html.match(/<img /g) ?? []).length === (r.html.match(/<img [^>]*alt="/g) ?? []).length, "every image has alt text");
  assert.ok(r.text.includes("## <S> TWO WORDS") && r.text.includes('<b>: https://x/?a="1"') && r.text.includes("3 <l>") && r.text.includes('[<alt> "q"]'));
}

// ── From header ──
assert.deepEqual(E.parseFrom("BitFlow <noreply@bitflowvlsi.com>"), { name: "BitFlow", email: "noreply@bitflowvlsi.com" });
assert.deepEqual(E.parseFrom("noreply@bitflowvlsi.com"), { name: "BitFlow", email: "noreply@bitflowvlsi.com" });
assert.equal(E.parseFrom("nonsense"), null);

// ── Sending: off without a key; the Brevo request carries the one-click headers; failures don't throw ──
delete process.env.BREVO_API_KEY; process.env.EMAIL_FROM = "BitFlow <noreply@bitflowvlsi.com>";
assert.equal(E.emailEnabled(), false);
let calls = 0;
const never = (async () => { calls++; throw new Error("no"); }) as unknown as typeof fetch;
assert.deepEqual(await E.sendEmail({ to: "a@b.de", subject: "s", html: "h", text: "t" }, never), { sent: false, reason: "off" });
assert.equal(calls, 0, "no request without a key");

process.env.BREVO_API_KEY = "test-key";
assert.equal(E.emailEnabled(), true);
let seen: { url: string; init: RequestInit } | null = null;
const ok = (async (url: string, init: RequestInit) => { seen = { url, init }; return new Response("{}", { status: 201 }); }) as unknown as typeof fetch;
assert.deepEqual(await E.sendEmail({ to: "a@b.de", subject: "s", html: "h", text: "t", oneClick: "https://x/unsub" }, ok), { sent: true });
assert.equal(seen!.url, E.BREVO_URL);
assert.equal((seen!.init.headers as Record<string, string>)["api-key"], "test-key");
const body = JSON.parse(String(seen!.init.body));
assert.deepEqual(body.sender, { name: "BitFlow", email: "noreply@bitflowvlsi.com" });
assert.deepEqual(body.to, [{ email: "a@b.de" }]);
assert.deepEqual(body.headers, { "List-Unsubscribe": "<https://x/unsub>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
await E.sendEmail({ to: "a@b.de", subject: "s", html: "h", text: "t" }, ok);
assert.equal(JSON.parse(String(seen!.init.body)).headers, undefined, "verification mail has no unsubscribe headers");
const refused = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
assert.deepEqual(await E.sendEmail({ to: "a@b.de", subject: "s", html: "h", text: "t" }, refused), { sent: false, reason: "brevo 401" });
assert.deepEqual(await E.sendEmail({ to: "a@b.de", subject: "s", html: "h", text: "t" }, never), { sent: false, reason: "network" });

console.log("email.check: ok");
})().catch((err) => { console.error(err); process.exit(1); });
