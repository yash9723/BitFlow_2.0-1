/**
 * lib/email.ts — opt-in email through Brevo's transactional API (a plain fetch, no SDK). Adults only, sent only to a
 * verified address (app/api/email). Every message carries a one-click unsubscribe (List-Unsubscribe and
 * List-Unsubscribe-Post, which Gmail and Yahoo require). Without BREVO_API_KEY, EMAIL_FROM and a signing secret
 * nothing is sent and callers are told so; sending never throws. No database here: self-check scripts/email.check.ts.
 *
 * Env: BREVO_API_KEY, EMAIL_FROM ("BitFlow <noreply@bitflowvlsi.com>" or a bare address), EMAIL_SECRET (or
 * CRON_SECRET) to sign unsubscribe links — rotating it breaks the links in mail already sent.
 */
import crypto from "crypto";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const TOKEN_TTL_MS = 24 * 3600_000;
export const DAILY_CAP = 290;            // Brevo's free plan: 300 a day, shared by every kind of message
export const BULK_CAP = 240;             // digests, summaries and reminders stop here; the rest is kept for verification
export const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export type EmailKind = "digest" | "notify" | "streak";
export const EMAIL_KINDS: EmailKind[] = ["digest", "notify", "streak"];
export const isEmailKind = (k: unknown): k is EmailKind => typeof k === "string" && (EMAIL_KINDS as string[]).includes(k);

/** The switches (weekly digest on by default, the rest opt-in) and the UTC day each kind was last sent. */
export interface EmailPrefs { digest: boolean; notify: boolean; streak: boolean; sent: Partial<Record<EmailKind, string>> }
export const DEFAULT_EMAIL_PREFS: EmailPrefs = { digest: true, notify: false, streak: false, sent: {} };

export function parseEmailPrefs(json: string | null | undefined): EmailPrefs {
  let v: Record<string, unknown> = {};
  try { const p = JSON.parse(json ?? "{}"); if (p && typeof p === "object") v = p; } catch { /* defaults */ }
  const sent: Partial<Record<EmailKind, string>> = {};
  const s = (v.sent && typeof v.sent === "object" ? v.sent : {}) as Record<string, unknown>;
  for (const k of EMAIL_KINDS) if (typeof s[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s[k] as string)) sent[k] = s[k] as string;
  const flag = (k: EmailKind) => (typeof v[k] === "boolean" ? (v[k] as boolean) : DEFAULT_EMAIL_PREFS[k]);
  return { digest: flag("digest"), notify: flag("notify"), streak: flag("streak"), sent };
}

/** Trimmed, lower-cased, plausibly an address (one @, a dot in the domain, no spaces), at most 254 characters. */
export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const e = input.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e) ? e : null;
}

export const emailHash = (normalized: string) => crypto.createHash("sha256").update(normalized).digest("hex");
export const tokenHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** A verification link's token (24 random bytes) and the hash that's stored. */
export function newToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(24).toString("base64url");
  return { token, hash: tokenHash(token) };
}

/** "j***@example.com": enough to recognise your own address on screen. */
export const maskEmail = (e: string) => e.replace(/^(.)[^@]*/, (_, c) => `${c}***`);

/** Which weekday (0-6, UTC) a user's weekly digest goes out: spread so a week's digests share the daily cap. */
export const digestDay = (userId: string) => parseInt(crypto.createHash("sha256").update(userId).digest("hex").slice(0, 8), 16) % 7;

const secret = () => process.env.EMAIL_SECRET || process.env.CRON_SECRET || "";

/** Signature on an unsubscribe link: the link works without signing in, and only for that user and kind. */
export function unsubscribeSig(userId: string, kind: EmailKind | "all", key = secret()): string {
  return crypto.createHmac("sha256", key).update(`unsubscribe:${userId}:${kind}`).digest("base64url").slice(0, 32);
}
export function unsubscribeOk(userId: string, kind: string, sig: string, key = secret()): boolean {
  if (key.length < 16 || !(kind === "all" || isEmailKind(kind))) return false;
  const want = Buffer.from(unsubscribeSig(userId, kind, key)), got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
const unsubQuery = (userId: string, kind: EmailKind | "all") =>
  `u=${encodeURIComponent(userId)}&k=${kind}&s=${unsubscribeSig(userId, kind)}`;
/** The page a person opens from the footer link: it asks before unsubscribing. */
export const unsubscribeUrl = (userId: string, kind: EmailKind | "all") => `${SITE_URL}/unsubscribe?${unsubQuery(userId, kind)}`;
/** The one-click target (POST, no page): mail clients call it from the List-Unsubscribe-Post header. */
export const oneClickUrl = (userId: string, kind: EmailKind | "all") => `${SITE_URL}/api/email/unsubscribe?${unsubQuery(userId, kind)}`;

export function parseFrom(from: string | undefined): { name: string; email: string } | null {
  if (!from) return null;
  const m = from.match(/^\s*(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/);
  const email = (m ? m[2] : from.trim()).toLowerCase();
  return normalizeEmail(email) ? { name: (m?.[1] || SITE_NAME).replace(/"/g, ""), email } : null;
}

export const emailEnabled = () => !!(process.env.BREVO_API_KEY && parseFrom(process.env.EMAIL_FROM) && secret().length >= 16);

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** One line of a message: text, or a link. Text is escaped here, so callers pass user content as is. */
export type Line = string | { text: string; href: string };

/** A plain message in the site's style: heading, lines, a footer saying why you got it, and the unsubscribe link. */
export function render(heading: string, lines: Line[], footer: { why: string; unsubscribe: string | null }) {
  const html = `<!doctype html><html><body style="margin:0;background:#0b0f0c;color:#d7e3d9;font:15px/1.6 -apple-system,Segoe UI,sans-serif">`
    + `<div style="max-width:560px;margin:0 auto;padding:28px 22px">`
    + `<div style="font:600 13px monospace;color:#3cff8f;letter-spacing:.08em">${escapeHtml(SITE_NAME.toUpperCase())}</div>`
    + `<h1 style="font-size:20px;color:#fff;margin:14px 0 16px">${escapeHtml(heading)}</h1>`
    + lines.map((l) => typeof l === "string"
      ? `<p style="margin:0 0 10px">${escapeHtml(l)}</p>`
      : `<p style="margin:0 0 10px"><a href="${escapeHtml(l.href)}" style="color:#3cff8f">${escapeHtml(l.text)}</a></p>`).join("")
    + `<hr style="border:0;border-top:1px solid #1f2a22;margin:24px 0 12px">`
    + `<p style="font-size:12px;color:#7d8c80;margin:0">${escapeHtml(footer.why)}`
    + (footer.unsubscribe ? ` <a href="${escapeHtml(footer.unsubscribe)}" style="color:#7d8c80">Unsubscribe</a>` : "")
    + `</p></div></body></html>`;
  const text = [heading, "", ...lines.map((l) => (typeof l === "string" ? l : `${l.text}: ${l.href}`)), "", "--",
    footer.why, ...(footer.unsubscribe ? [`Unsubscribe: ${footer.unsubscribe}`] : [])].join("\n");
  return { html, text };
}

export interface Outgoing {
  to: string; subject: string; html: string; text: string;
  oneClick?: string;   // List-Unsubscribe target; left out only on the verification email (nothing to unsubscribe from)
}

/** Send one message. Never throws: { sent: false, reason } when email is off or Brevo refuses. */
export async function sendEmail(m: Outgoing, doFetch: typeof fetch = fetch): Promise<{ sent: boolean; reason?: string }> {
  const from = parseFrom(process.env.EMAIL_FROM), key = process.env.BREVO_API_KEY;
  if (!from || !key) return { sent: false, reason: "off" };
  try {
    const res = await doFetch(BREVO_URL, {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: from, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text,
        ...(m.oneClick ? { headers: { "List-Unsubscribe": `<${m.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { sent: true };
    // Brevo's reason (e.g. an unauthorised IP, a bad key) goes to the runtime log; the address never does.
    console.warn("email: brevo refused", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return { sent: false, reason: `brevo ${res.status}` };
  } catch (e) {
    console.warn("email: brevo unreachable", e instanceof Error ? e.message : e);
    return { sent: false, reason: "network" };
  }
}
