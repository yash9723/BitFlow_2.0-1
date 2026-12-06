/**
 * e2e/community.spec.ts — profiles (lib/identity.ts, lib/avatar.ts): draw and save a pixel avatar, write a bio and
 * a link, and see them on the public page /u/<username> and in the header; bad links are refused. Repos
 * (lib/repo.ts): publish a shared design at /u/<username>/<name>, find it on Explore, report it, and keep it out
 * of search engines.
 * API calls go through the page's fetch (the session cookie is Secure on CI's http production build).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string, birthYear = "2000") {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/profile", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("community-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption(birthYear);
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });
}

async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(async ([m, u, b]) => {
    const r = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [method, url, body] as const);
}

test("a learner draws an avatar, writes a bio and a link, and the public profile shows them", async ({ page }) => {
  test.setTimeout(180_000);
  const name = `prof_${stamp}`;
  await register(page, name);

  await page.goto("/profile#settings");
  await page.getByRole("tab", { name: "settings" }).click();
  // Paint: clear, then three pixels with ink 1 (mirrored), and save.
  await page.getByRole("button", { name: "Clear" }).click();
  for (const p of ["Pixel 3,3", "Pixel 4,4", "Pixel 5,5"]) await page.getByRole("button", { name: p, exact: true }).click();
  await page.getByRole("button", { name: "Save avatar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  const me = (await api(page, "GET", "/api/auth/me")).body.user;
  expect(me.avatar).toMatch(/^a1\.[0-9a-f]{24}\.[A-Za-z0-9_-]{48}$/);

  await page.getByPlaceholder("RTL designer, learning timing closure.").fill("Pipelines and FIFOs.");
  await page.getByLabel("Link 1").fill("https://github.com/example-user");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/profile") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await saved).status()).toBe(200);

  // Refused: a non-https link, a script URL, pinning work that isn't yours.
  expect((await api(page, "PATCH", "/api/profile", { links: ["javascript:alert(1)"] })).status).toBe(400);
  expect((await api(page, "PATCH", "/api/profile", { links: ["http://example.com"] })).status).toBe(400);
  expect((await api(page, "PATCH", "/api/profile", { pinned: ["ip:not-mine-xyz"] })).status).toBe(400);

  // Private until switched on; then the page shows the bio, the link (nofollow) and the avatar.
  expect((await page.goto(`/u/${name}`))?.status()).toBe(200);
  await expect(page.getByText("Your profile is private")).toBeVisible();
  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  await page.goto(`/u/${name}`);
  await expect(page.getByText("Pipelines and FIFOs.")).toBeVisible();
  const link = page.getByRole("link", { name: "github.com/example-user" });
  await expect(link).toHaveAttribute("rel", /nofollow/);
  await expect(page.getByRole("img", { name: `${name}'s avatar` })).toBeVisible();

  // Back to the default drawing.
  expect((await api(page, "PATCH", "/api/profile", { avatar: null })).status).toBe(200);
  expect((await api(page, "GET", "/api/auth/me")).body.user.avatar).toBeNull();
});

test("a learner publishes a repo; it shows on its page and Explore, can be reported, and leaves search on request", async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(240_000);
  const name = `repo_${stamp}`;
  await register(page, name);

  // A repo needs a public profile.
  const shared = await api(page, "POST", "/api/share", {
    title: "Tiny ALU", designCode: "module alu(input a, b, output y);\n  assign y = a & b;\nendmodule\n", testbenchCode: "module tb; endmodule\n",
    files: [{ name: "README.md", content: "# Tiny ALU\n\nAn **AND** gate, for now." }],
  });
  expect(shared.status).toBe(201);
  const id = shared.body.id as string;
  expect((await api(page, "PATCH", `/api/share/${id}`, { slug: "tiny-alu" })).status).toBe(403);
  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  expect((await api(page, "PATCH", `/api/share/${id}`, { slug: "opengraph-image" })).status).toBe(400);
  const topic = `t${stamp}`.slice(0, 24);
  const pub = await api(page, "PATCH", `/api/share/${id}`, { slug: "tiny-alu", description: "A one-gate ALU", topics: `alu ${topic}` });
  expect(pub.status).toBe(200);
  expect(pub.body.public).toBe(true);

  // Its page: owner/name, description, topics, README; the share link redirects there.
  await page.goto(`/u/${name}/tiny-alu`);
  await expect(page.getByRole("heading", { level: 1, name: /tiny ALU/i })).toBeVisible();
  await expect(page.getByText("A one-gate ALU")).toBeVisible();
  await expect(page.getByText("An AND gate, for now.")).toBeVisible();
  await page.goto(`/s/${id}`);
  await expect(page).toHaveURL(new RegExp(`/u/${name}/tiny-alu$`));
  // On Explore under its topic, and by search; on the profile as a repo.
  await page.goto(`/explore?topic=${topic}`);
  await expect(page.getByRole("link", { name: `${name}/tiny-alu` })).toBeVisible();
  await page.goto(`/explore?q=one-gate`);
  await expect(page.getByRole("link", { name: `${name}/tiny-alu` })).toBeVisible();
  await page.goto(`/u/${name}`);
  await expect(page.getByRole("link", { name: "tiny-alu" })).toBeVisible();

  // Search engines: listed by default, noindex once switched off.
  expect(await page.locator('meta[name="robots"][content*="noindex"]').count()).toBe(0);
  expect((await api(page, "PATCH", "/api/profile", { indexable: false })).status).toBe(200);
  await page.goto(`/u/${name}/tiny-alu`);
  expect(await page.locator('meta[name="robots"][content*="noindex"]').count()).toBeGreaterThan(0);

  // You can't report your own; someone else can, once.
  expect((await api(page, "POST", "/api/report", { kind: "design", ref: id })).status).toBe(400);
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page2 = await other.newPage();
  await register(page2, `rep_${stamp}`);
  expect((await api(page2, "POST", "/api/report", { kind: "design", ref: id, reason: "test" })).status).toBe(200);
  expect((await api(page2, "POST", "/api/report", { kind: "design", ref: id, reason: "again" })).status).toBe(200);
  expect((await api(page2, "POST", "/api/report", { kind: "user", ref: name })).status).toBe(200);
  await other.close();

  // Unlisting unpublishes: the repo page is gone (a streamed not-found page may still answer 200), the share link works again.
  expect((await api(page, "PATCH", `/api/share/${id}`, { public: false })).status).toBe(200);
  await page.goto(`/u/${name}/tiny-alu`);
  await expect(page.getByText("A one-gate ALU")).toHaveCount(0);
  await page.goto(`/s/${id}`);
  await expect(page).toHaveURL(new RegExp(`/s/${id}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Tiny ALU" })).toBeVisible();
});

test("social: B stars, follows and comments on A's repo; A is notified, B's feed shows A, reported comments hide", async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(300_000);
  const a = `soca_${stamp}`, b = `socb_${stamp}`;
  await register(page, a);
  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  const shared = await api(page, "POST", "/api/share", { title: "Social ALU", designCode: "module s(input a, output y);\n  assign y = a;\nendmodule\n", testbenchCode: "module tb; endmodule\n" });
  const id = shared.body.id as string;
  expect((await api(page, "PATCH", `/api/share/${id}`, { slug: "social-alu" })).status).toBe(200);

  const ctx = (await browser.newContext({ baseURL: test.info().project.use.baseURL }));
  const pb = await ctx.newPage();
  await register(pb, b);
  expect((await api(pb, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);

  // Star from the repo page, then comment there.
  await pb.goto(`/u/${a}/social-alu`);
  await pb.getByRole("button", { name: /☆ Star · 0/ }).click();
  await expect(pb.getByRole("button", { name: /★ Starred · 1/ })).toBeVisible();
  await pb.getByLabel("Write a comment").fill("Nice buffer.");
  await pb.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(pb.getByText("Nice buffer.")).toBeVisible();
  // Follow from the profile.
  await pb.goto(`/u/${a}`);
  await pb.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(pb.getByRole("button", { name: "Following" })).toBeVisible();

  // A hears about all three, named.
  const n = await api(page, "GET", "/api/notifications");
  const texts = (n.body.items as { text: string }[]).map((i) => i.text);
  expect(texts).toEqual(expect.arrayContaining([`${b} followed you`, `${b} starred ${a}/social-alu`, `${b} commented on ${a}/social-alu`]));
  await page.goto("/notifications");
  await expect(page.getByText(`${b} followed you`)).toBeVisible();

  // B's feed shows A's publish; A's followers list names B.
  const feed = await api(pb, "GET", "/api/feed");
  expect((feed.body.items as { kind: string; actor: { username: string } }[]).some((i) => i.kind === "repo" && i.actor.username === a)).toBe(true);
  await pb.goto(`/u/${a}/followers`);
  await expect(pb.getByRole("main").getByRole("link", { name: b, exact: true })).toBeVisible();
  // B's data download has the new kinds of data.
  const exp = await api(pb, "GET", "/api/profile/export");
  expect(exp.body.stars).toHaveLength(1);
  expect(exp.body.following).toEqual([expect.objectContaining({ username: a })]);
  expect(exp.body.repoComments).toHaveLength(1);

  // Three reports hide B's comment (the author can't report it).
  const cid = (await api(pb, "GET", `/api/share/${id}/comments`)).body.comments[0].id as string;
  expect((await api(pb, "POST", `/api/share/${id}/comments/${cid}/report`)).status).toBe(400);
  expect((await api(page, "POST", `/api/share/${id}/comments/${cid}/report`)).status).toBe(200);
  for (const who of [`socc_${stamp}`, `socd_${stamp}`]) {
    const c = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const p = await c.newPage();
    await register(p, who);
    expect((await api(p, "POST", `/api/share/${id}/comments/${cid}/report`)).status).toBe(200);
    await c.close();
  }
  expect((await api(page, "GET", `/api/share/${id}/comments`)).body.comments).toHaveLength(0);

  // Unstarring puts the count back.
  expect((await api(pb, "POST", "/api/stars", { kind: "repo", ref: id, on: false })).body.stars).toBe(0);
  await ctx.close();
});

test("editor settings: a change in profile settings is saved to the account and themes the Sandbox editor", async ({ page }) => {
  test.setTimeout(180_000);
  await register(page, `pref_${stamp}`);
  expect((await api(page, "GET", "/api/prefs")).body).toBeNull();   // nothing stored until something changes
  await page.goto("/profile#settings");
  await page.getByRole("tab", { name: "settings" }).click();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/prefs") && r.request().method() === "PUT");
  await page.getByRole("combobox", { name: /^Theme/ }).selectOption("light");   // not the site-theme picker beside it
  expect((await saved).status()).toBe(200);
  const prefs = (await api(page, "GET", "/api/prefs")).body;
  expect(prefs.theme).toBe("light");
  expect(prefs.fontSize).toBe(13);
  // Junk is ignored, not stored.
  expect((await api(page, "PUT", "/api/prefs", { theme: "neon", fontSize: 99 })).body).toMatchObject({ theme: "phosphor-dark", fontSize: 20 });
  expect((await api(page, "PUT", "/api/prefs", { theme: "light", aiOpen: true })).status).toBe(200);
  await page.goto("/sandbox");
  await expect(page.locator(".monaco-editor.vs").first()).toBeVisible({ timeout: 60_000 });
  // The AI panel starts open, as chosen.
  await expect(page.getByRole("button", { name: "Close AI assistant" })).toBeVisible();
  // The gear opens the settings; a change applies to the open editor at once.
  await page.getByRole("button", { name: "Editor and Sandbox settings" }).click();
  const drawer = page.getByRole("dialog", { name: "Editor and Sandbox settings" });
  const put = page.waitForResponse((r) => r.url().endsWith("/api/prefs") && r.request().method() === "PUT");
  await drawer.getByLabel("Theme").selectOption("phosphor-amber");
  await expect(page.locator(".monaco-editor.vs-dark").first()).toBeVisible();
  await put;   // the drawer's save lands before the next one
  await drawer.getByLabel("Close settings").click();
  expect((await api(page, "PUT", "/api/prefs", { theme: "light" })).status).toBe(200);
  // The data download has them.
  expect((await api(page, "GET", "/api/profile/export")).body.account.prefs).toEqual({ theme: "light" });
});

test("invites: a sign-up through someone's link is counted for them, never named", async ({ browser }) => {
  test.setTimeout(240_000);
  const host = await browser.newPage(), guest = await browser.newPage();
  const a = `inva_${stamp}`, b = `invb_${stamp}`;
  await register(host, a);
  const mine = (await api(host, "GET", "/api/invites")).body;
  expect(mine).toMatchObject({ allowed: true, path: `/join?ref=${a}`, joined: 0, solved: 0 });

  // The link remembers the inviter and opens sign-up with a note; signing up records it.
  await guest.goto(mine.path);
  await expect(guest).toHaveURL(/\/login\?mode=register&invited=1/);
  await expect(guest.getByText("You were invited to BitFlow")).toBeVisible();
  await register(guest, b);
  expect((await api(guest, "GET", "/api/profile/export")).body.invites).toMatchObject({ invitedBySomeone: true, joinedWithYourLink: 0 });
  expect((await api(host, "GET", "/api/invites")).body).toMatchObject({ joined: 1, solved: 0 });
  // The inviter's own export counts the sign-up and names no one.
  const exp = (await api(host, "GET", "/api/profile/export")).body;
  expect(exp.invites).toEqual({ invitedBySomeone: false, joinedWithYourLink: 1, solvedAProblem: 0 });
  expect(JSON.stringify(exp)).not.toContain(b);
  // A made-up inviter leaves no note and no link.
  await guest.context().clearCookies();
  await guest.goto("/join?ref=nobody_like_this_" + stamp);
  await expect(guest).toHaveURL(/\/login\?mode=register$/);
});

test("email: sign-up saves the address unconfirmed, nothing sends until Brevo is set up, and unsubscribe links must be signed", async ({ page }) => {
  test.setTimeout(120_000);
  await register(page, `mail_${stamp}`);
  const st = (await api(page, "GET", "/api/email")).body;
  expect(st).toMatchObject({ allowed: true, verified: false, pending: true });
  expect(st.email).toMatch(/@example\.com$/);   // given at sign-up, shown masked
  if (!st.enabled) {
    // CI has no BREVO_API_KEY: nothing can be sent, and the settings card stays hidden.
    expect((await api(page, "PUT", "/api/email", { email: "someone@example.com" })).status).toBe(503);
    await page.goto("/profile#settings");
    await page.getByRole("tab", { name: "settings" }).click();
    await expect(page.getByRole("heading", { name: "Editor and Sandbox" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Email", exact: true })).toHaveCount(0);
  }
  // Switches save before the address is confirmed; the export has the address, unconfirmed.
  expect((await api(page, "PATCH", "/api/email", { streak: true, digest: false })).body.prefs).toEqual({ digest: false, notify: false, streak: true });
  expect((await api(page, "GET", "/api/profile/export")).body.email).toMatchObject({ address: expect.stringMatching(/^e2e_.*@example\.com$/), verifiedAt: null, settings: { digest: false, notify: false, streak: true, sent: {} } });
  // Unsubscribing needs the link's signature; a forged one changes nothing.
  const me = (await api(page, "GET", "/api/auth/me")).body.user;
  const forged = await page.evaluate(async (u) => (await fetch(`/api/email/unsubscribe?u=${u}&k=all&s=${"A".repeat(32)}`, { method: "POST" })).status, me.id);
  expect(forged).toBe(400);
  expect((await api(page, "GET", "/api/email")).body.prefs.streak).toBe(true);
  await page.goto(`/unsubscribe?u=${me.id}&k=all&s=${"A".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "This link isn't valid" })).toBeVisible();
  // The scheduled job needs the cron secret.
  expect([401, 503]).toContain((await api(page, "GET", "/api/cron/email?job=digest")).status);
});

test("share cards: an unsigned or unknown solve is not found, and link previews render", async ({ page }) => {
  await page.goto(`/u/nobody_${stamp}/solved/no-such-problem/0123456789abcdef0123`);
  await expect(page).toHaveTitle(/Not found/);
  // The previews render (plain cards when there's nothing to show): these never run on a Windows dev machine.
  const kinds = await page.evaluate(async (urls) => Promise.all(urls.map(async (u) => {
    const r = await fetch(u);
    return `${r.status} ${r.headers.get("content-type")}`;
  })), [`/u/nobody_${stamp}/solved/no-such-problem/0123456789abcdef0123/opengraph-image`, `/contests/no-such-contest/opengraph-image`, `/u/nobody_${stamp}/opengraph-image`]);
  expect(kinds).toEqual(Array(3).fill("200 image/png"));
});

/** POST raw image bytes to the photo upload, through the page's fetch (keeps the session cookie). */
async function uploadPhoto(page: Page, bytes: number[], type: string) {
  return page.evaluate(async ([b, t]) => {
    const r = await fetch("/api/profile/photo", { method: "POST", headers: { "Content-Type": t as string }, body: new Uint8Array(b as number[]) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }, [bytes, type] as const);
}
/** A minimal 256×256 JPEG header (SOI, APP0 or APP1 Exif, SOF0, SOS, EOI): enough for lib/photo.ts checkPhoto. */
const jpeg = (exif = false) => [
  0xff, 0xd8, ...(exif ? [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0] : [0xff, 0xe0, 0, 6, 0x4a, 0x46, 0x49, 0x46]),
  0xff, 0xc0, 0, 11, 8, 1, 0, 1, 0, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2, 0xff, 0xd9,
];

test("profile look and photo: an adult sets a banner, status, README and photo; the public page shows them; under-18s can't", async ({ page, browser }: { page: Page; browser: Browser }) => {
  test.setTimeout(240_000);
  const name = `look_${stamp}`;
  await register(page, name);
  await page.goto("/profile#settings");
  await page.getByRole("tab", { name: "settings" }).click();

  await page.getByLabel("Show a banner").check();
  await page.getByRole("button", { name: "Banner chips" }).click();
  await page.getByPlaceholder("🔧 building a RISC-V core").fill("tuning a FIFO");
  await page.getByPlaceholder(/## About me/).fill("## Hello\nSee [my site](https://example.com/me) and [bad](javascript:alert(1)).");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/profile") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save look" }).click();
  expect((await saved).status()).toBe(200);

  // Refused by the server whatever the page sends.
  expect((await api(page, "PATCH", "/api/profile", { look: { accent: "constructor" } })).status).toBe(400);
  expect((await api(page, "PATCH", "/api/profile", { look: { banner: "b1.zz" } })).status).toBe(400);

  // Photo: a clean small JPEG is taken; one carrying EXIF, or a PNG, is not.
  expect((await uploadPhoto(page, jpeg(true), "image/jpeg")).status).toBe(400);
  expect((await uploadPhoto(page, [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...Array(40).fill(0)], "image/webp")).status).toBe(400);
  const up = await uploadPhoto(page, jpeg(), "image/jpeg");
  expect(up.status).toBe(200);
  expect(up.body.photo).toMatch(new RegExp(`^/api/u/${name}/photo\?v=`));

  // Private profile: strangers get no photo; public: they do, and the page shows the look.
  const stranger = await browser.newPage();
  expect((await stranger.request.get(up.body.photo)).status()).toBe(404);
  expect((await api(page, "PATCH", "/api/profile", { publicProfile: true })).status).toBe(200);
  const photo = await stranger.request.get(up.body.photo);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/jpeg");
  await stranger.goto(`/u/${name}`);
  await expect(stranger.getByRole("img", { name: `${name}'s banner` })).toBeVisible();
  await expect(stranger.getByText("tuning a FIFO").first()).toBeVisible();
  await expect(stranger.getByRole("heading", { name: "Hello" })).toBeVisible();
  await expect(stranger.getByRole("link", { name: "my site" })).toHaveAttribute("rel", /nofollow/);
  await expect(stranger.getByRole("link", { name: "bad" })).toHaveCount(0);
  await expect(stranger.getByRole("img", { name: `${name}'s photo` })).toBeVisible();
  await stranger.close();

  // Removing it brings the pixel avatar back.
  expect((await api(page, "DELETE", "/api/profile/photo")).status).toBe(200);

  // Under 18: no photo, no look.
  const kid = await browser.newPage();
  await register(kid, `lookkid_${stamp}`, String(new Date().getFullYear() - 13));
  expect((await uploadPhoto(kid, jpeg(), "image/jpeg")).status).toBe(403);
  expect((await api(kid, "PATCH", "/api/profile", { look: { status: "hi" } })).status).toBe(400);
  await kid.close();
});
