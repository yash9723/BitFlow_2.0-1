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
import type { ArtData, SceneKind } from "@/lib/email-art/scenes";

export const TOKEN_TTL_MS = 24 * 3600_000;
export const DAILY_CAP = 290;            // Brevo's free plan: 300 a day, shared by every kind of message
export const BULK_CAP = 240;             // digests, summaries and reminders stop here; the rest is kept for verification
export const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export type EmailKind = "digest" | "notify" | "streak";
export const EMAIL_KINDS: EmailKind[] = ["digest", "notify", "streak"];
export const isEmailKind = (k: unknown): k is EmailKind => typeof k === "string" && (EMAIL_KINDS as string[]).includes(k);

/** The switches (weekly digest on by default, the rest opt-in) and the UTC day each kind was last sent. */
/** `sent` also records the one-time welcome message ("welcome"), so a later change of address doesn't repeat it. */
export type SentKind = EmailKind | "welcome";
export interface EmailPrefs { digest: boolean; notify: boolean; streak: boolean; sent: Partial<Record<SentKind, string>> }
export const DEFAULT_EMAIL_PREFS: EmailPrefs = { digest: true, notify: false, streak: false, sent: {} };

export function parseEmailPrefs(json: string | null | undefined): EmailPrefs {
  let v: Record<string, unknown> = {};
  try { const p = JSON.parse(json ?? "{}"); if (p && typeof p === "object") v = p; } catch { /* defaults */ }
  const sent: Partial<Record<SentKind, string>> = {};
  const s = (v.sent && typeof v.sent === "object" ? v.sent : {}) as Record<string, unknown>;
  for (const k of [...EMAIL_KINDS, "welcome" as const]) if (typeof s[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s[k] as string)) sent[k] = s[k] as string;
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

/**
 * Header art (app/api/email/art): the picture's data rides in the URL, signed, so the route draws it without
 * a database read and nobody else can use the route to draw pictures. No user id or name goes in: the mail
 * provider's image proxy sees the URL.
 */
export function artSig(kind: string, d: string, key = secret()): string {
  return crypto.createHmac("sha256", key).update(`art:${kind}:${d}`).digest("base64url").slice(0, 22);
}
export function artOk(kind: string, d: string, sig: string, key = secret()): boolean {
  if (key.length < 16) return false;
  const want = Buffer.from(artSig(kind, d, key)), got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
export function artUrl(kind: SceneKind, data: ArtData = {}): string {
  const d = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${SITE_URL}/api/email/art?k=${kind}&d=${d}&s=${artSig(kind, d)}`;
}

export function parseFrom(from: string | undefined): { name: string; email: string } | null {
  if (!from) return null;
  const m = from.match(/^\s*(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/);
  const email = (m ? m[2] : from.trim()).toLowerCase();
  return normalizeEmail(email) ? { name: (m?.[1] || SITE_NAME).replace(/"/g, ""), email } : null;
}

export const emailEnabled = () => !!(process.env.BREVO_API_KEY && parseFrom(process.env.EMAIL_FROM) && secret().length >= 16);

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * One block of a message. Text is escaped here, so callers pass user content as is.
 *   string            a paragraph
 *   {text, href}      a link row
 *   {section, count?} a small label over the rows that follow
 *   {button, href}    the main action
 *   {stat, label, cells?} a big number; cells draw a row of days ("on" | "off" | "due")
 *   {note}            small print (a paste-in link, a caveat)
 */
export type Line =
  | string
  | { text: string; href: string }
  | { section: string; count?: number }
  | { button: string; href: string }
  | { stat: number; label: string; cells?: ("on" | "off" | "due")[] }
  | { note: string };

/** What kind of message this is, the inbox preview line, and the animated header (artUrl) with its description. */
export interface Meta { tag?: string; preheader?: string; hero?: { src: string; alt: string } }

// Site tokens (app/globals.css), written out because mail clients don't read CSS variables.
const C = { void: "#07080a", pit: "#0d0e11", shaft: "#13141a", rim: "#22232d", muted: "#2e3040", dim: "#80839d",
  ghost: "#9598ac", pale: "#b0b3cc", bright: "#e8eaf6", phos: "#00e87a", phosDim: "#00b05c", warn: "#ffb84d" };
const MONO = "'Departure Mono','SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const e = escapeHtml;
/** "From people you follow" → "from_people_you_follow": section labels read as net names on the die. */
const netName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function block(l: Line): string {
  if (typeof l === "string") return `<p style="margin:0 0 16px;font:15px/1.65 ${SANS};color:${C.pale}">${e(l)}</p>`;
  if ("section" in l) {
    return `<p style="margin:28px 0 6px;font:13px/1.4 ${MONO};color:${C.phosDim}">${e(netName(l.section))}`
      + `${l.count ? `<span style="color:${C.dim}">[${l.count}]</span>` : ""}</p>`;
  }
  if ("button" in l) {
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 20px"><tr>`
      + `<td bgcolor="${C.phos}" style="background:${C.phos};border:2px solid ${C.phosDim};border-radius:3px">`
      + `<a href="${e(l.href)}" style="display:inline-block;padding:13px 24px;font:14px/1 ${MONO};letter-spacing:.02em;color:${C.void};text-decoration:none">${e(l.button)}</a>`
      + `</td></tr></table>`;
  }
  if ("stat" in l) {
    const cells = (l.cells ?? []).map((c) => `<td width="18" height="10" style="width:18px;height:10px;padding:0;`
      + (c === "on" ? `background:${C.phos}` : c === "due" ? `border:1px solid ${C.warn}` : `background:${C.muted}`)
      + `;font-size:0;line-height:0">&nbsp;</td><td width="4" style="width:4px;font-size:0">&nbsp;</td>`).join("");
    return `<p style="margin:0 0 16px;font:15px/1.65 ${SANS};color:${C.pale}"><span style="font-family:${MONO};color:${C.phos}">${l.stat}</span> ${e(l.label)}</p>`
      + (cells ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:-6px 0 18px"><tr>${cells}</tr></table>` : "");
  }
  if ("note" in l) return `<p style="margin:0 0 14px;font:12px/1.6 ${SANS};color:${C.dim};word-break:break-all">${e(l.note)}</p>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td width="14" style="width:14px;padding:13px 0;border-bottom:1px solid ${C.rim}"><div style="width:6px;height:6px;background:${C.phosDim};font-size:0;line-height:0">&nbsp;</div></td>`
    + `<td style="padding:11px 0;border-bottom:1px solid ${C.rim}">`
    + `<a href="${e(l.href)}" style="font:15px/1.5 ${SANS};color:${C.bright};text-decoration:none">${e(l.text)}</a></td>`
    + `<td align="right" style="padding:11px 0 11px 12px;border-bottom:1px solid ${C.rim};white-space:nowrap">`
    + `<a href="${e(l.href)}" style="font:12px/1.5 ${MONO};color:${C.phos};text-decoration:none">open</a></td></tr></table>`;
}

function textLine(l: Line): string {
  if (typeof l === "string") return l;
  if ("section" in l) return `\n## ${l.section.toUpperCase()}`;
  if ("button" in l) return `${l.button}: ${l.href}`;
  if ("stat" in l) return `${l.stat} ${l.label}`;
  if ("note" in l) return l.note;
  return `- ${l.text}: ${l.href}`;
}

/**
 * A message drawn as a die: the animated header is the top of the chip, the text sits in its core between the
 * pad columns, and the seal ring closes it at the bottom. Text is real HTML (readable with images off, by screen
 * readers, in translation); every picture has a description. On phones the pad columns drop away.
 */
export function render(heading: string, lines: Line[], footer: { why: string; unsubscribe: string | null }, meta: Meta = {}) {
  const host = SITE_URL.replace(/^https?:\/\//, "");
  const img = (src: string, w: number, h: number, alt: string) =>
    `<img src="${e(src)}" width="${w}" height="${h}" alt="${e(alt)}" style="display:block;width:100%;max-width:${w}px;height:auto;border:0;outline:none;color:${C.ghost};font:13px ${SANS}">`;
  const A = `${SITE_URL}/email`;
  const edge = (side: "l" | "r") => `<td class="edge" width="24" background="${A}/edge-${side}.gif" bgcolor="${C.void}" style="width:24px;background:${C.void} url(${A}/edge-${side}.gif) repeat-y;font-size:0;line-height:0">&nbsp;</td>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">`
    + `<title>${e(heading)}</title><style>`
    + `@font-face{font-family:'Departure Mono';src:url(${A}/DepartureMono-Regular.woff2) format('woff2')}`
    + `@media (max-width:620px){.edge{display:none!important}.core{padding:24px 20px 26px!important;border-left:1px solid ${C.rim}!important;border-right:1px solid ${C.rim}!important}.h1{font-size:24px!important}.px{padding-left:16px!important;padding-right:16px!important}}`
    + `</style></head>`
    + `<body style="margin:0;padding:0;background:${C.void}" bgcolor="${C.void}">`
    + (meta.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.void}">${e(meta.preheader)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>` : "")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.void}" style="background:${C.void}"><tr><td align="center" style="padding:28px 8px 40px">`
    + `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">`
    // label above the chip: logo, name, message kind
    + `<tr><td colspan="3" class="px" style="padding:0 4px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td><a href="${SITE_URL}" style="text-decoration:none"><img src="${SITE_URL}/bitflow_logo_64.png" width="20" height="20" alt="" style="vertical-align:middle;border:0">`
    + `<span style="vertical-align:middle;margin-left:9px;font:15px/1 ${MONO};color:${C.bright}">${e(SITE_NAME)}</span></a></td>`
    + `<td align="right" style="font:12px/1 ${MONO};letter-spacing:.1em;text-transform:uppercase;color:${C.dim}">${e(meta.tag ?? "message")}</td>`
    + `</tr></table></td></tr>`
    // the die: header art, core with pad columns, seal ring
    + `<tr><td colspan="3" bgcolor="${C.void}">${meta.hero ? img(meta.hero.src, 600, 240, meta.hero.alt) : img(`${A}/top.gif`, 600, 24, "")}</td></tr>`
    + `<tr>${edge("l")}`
    + `<td class="core" background="${A}/cells.gif" bgcolor="${C.pit}" style="background:${C.pit} url(${A}/cells.gif);padding:30px 30px 32px">`
    + `<h1 class="h1" style="margin:0 0 20px;font:28px/1.25 ${MONO};font-weight:400;color:${C.bright}">${e(heading)}`
    + `<span style="display:inline-block;width:12px;height:22px;margin-left:8px;vertical-align:-2px;background:${C.phos}">&nbsp;</span></h1>`
    + lines.map(block).join("")
    + `</td>${edge("r")}</tr>`
    + `<tr><td colspan="3" bgcolor="${C.void}">${img(`${A}/bottom.gif`, 600, 24, "")}</td></tr>`
    // footer, outside the chip
    + `<tr><td colspan="3" class="px" style="padding:22px 4px 0;font:12px/1.7 ${SANS};color:${C.dim}">`
    + `${e(footer.why)}<br>`
    + (footer.unsubscribe ? `<a href="${e(footer.unsubscribe)}" style="color:${C.ghost};text-decoration:underline">Unsubscribe</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;` : "")
    + `<a href="${SITE_URL}/settings/notifications" style="color:${C.ghost};text-decoration:underline">Email settings</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;`
    + `<a href="${SITE_URL}" style="color:${C.ghost};text-decoration:none;font-family:${MONO}">${e(host)}</a>`
    + `</td></tr></table></td></tr></table></body></html>`;
  const text = [heading, "", ...(meta.hero ? [`[${meta.hero.alt}]`, ""] : []), ...lines.map(textLine), "", "--", footer.why,
    ...(footer.unsubscribe ? [`Unsubscribe: ${footer.unsubscribe}`] : []), SITE_URL].join("\n");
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
