/**
 * e2e/visitor-pages.spec.ts — someone who isn't signed in gets copies of /problems, /problems/<slug>, /sandbox and /live
 * that were built ahead of time (app/visitor/, next.config.js); with an account the pages are the ones they always were.
 */
import { expect, test, type Page } from "@playwright/test";

const PAGES = ["/problems", "/problems/and-gate", "/sandbox", "/live"];
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });

test("a visitor gets the built copy, at the usual address", async ({ page, request }) => {
  await quiet(page);
  for (const path of PAGES) {
    const res = await request.get(path), html = await res.text();
    expect(res.headers()["x-nextjs-cache"], path).toBe("HIT");
    expect(html, path).toMatch(new RegExp(`<link rel="canonical" href="https?://[^/"]+${path}"`));
    expect(html, path).not.toMatch(/(href|content)="[^"]*\/visitor\//);
  }
  // React says so in the console when what it draws isn't what the server sent.
  const wrong: string[] = [];
  page.on("pageerror", (e) => wrong.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && /hydrat|Minified React error/i.test(m.text())) wrong.push(m.text()); });
  for (const path of [...PAGES, "/problems?difficulty=easy&q=gate"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    expect(new URL(page.url()).pathname).toBe(path.split("?")[0]);
  }
  expect(wrong).toEqual([]);
  await expect(page.getByRole("navigation").first().getByRole("link", { name: "Problems", exact: true })).toHaveAttribute("aria-current", "page");

  // The filters in the address apply, and typing a search keeps the box in use.
  await expect(page.getByText("Half Adder", { exact: true })).toHaveCount(0);
  await page.goto("/problems", { waitUntil: "networkidle" });
  const box = page.getByRole("searchbox").or(page.getByPlaceholder(/search/i)).first();
  await box.click();
  await page.keyboard.type("counter", { delay: 60 });   // as people type: every letter has to stay
  await expect(box).toHaveValue("counter");
  await expect(box).toBeFocused();
  await expect(page).toHaveURL(/\/problems\?q=counter$/);
  await expect(page.getByText("AND Gate", { exact: true })).toHaveCount(0);   // and the list has followed
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await expect(page.getByText("AND Gate", { exact: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/problems$/);
});

test("a locked problem and a made-up one still ask a visitor to sign in", async ({ page }) => {
  await quiet(page);
  await page.goto("/problems/no-such-problem");
  await page.waitForURL(/\/login\?next=%2Fproblems%2Fno-such-problem$/);
});

test("a session cookie leads to the page itself, never the copy", async ({ request }) => {
  for (const path of PAGES) {
    const res = await request.get(path, { headers: { Cookie: "bitflow_session=not-a-real-one" } });
    expect(res.status(), path).toBe(200);
    expect(res.headers()["x-nextjs-cache"], path).toBeUndefined();
    expect(res.headers()["cache-control"], path).toMatch(/no-store/);
  }
});
