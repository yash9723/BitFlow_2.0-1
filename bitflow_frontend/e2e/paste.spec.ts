/**
 * e2e/paste.spec.ts — the Problems and Arena editors refuse text pasted from outside (components/Editor.tsx blockPaste):
 * a paste of foreign text is cancelled before Monaco sees it and the editor says why, while text copied from the editor
 * itself still pastes, so students can move their own code around.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);

async function register(page: Page, username: string) {
  await page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
  await page.goto("/login?next=/problems/the-first-wire", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("paste-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(3_500);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/problems/the-first-wire"), { timeout: 90_000 });
}

/** Dispatch a paste of `text` into the first editor. (defaultPrevented says nothing: Monaco prevents it when it pastes too.) */
const paste = (page: Page, text: string) => page.evaluate((t) => {
  const dt = new DataTransfer();
  dt.setData("text/plain", t);
  const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
  document.querySelector(".monaco-editor textarea")!.dispatchEvent(ev);
}, text);

test("a problem's editor refuses outside pastes but accepts its own copied text", async ({ page }) => {
  test.setTimeout(180_000);
  await register(page, `paste_${stamp}`);
  const editor = page.locator(".monaco-editor").first();
  await editor.waitFor({ timeout: 90_000 });
  await editor.click();
  const lines = async () => ((await editor.locator(".view-lines").textContent()) ?? "").replace(/ /g, " ");
  const before = await lines();

  await paste(page, "module copied_answer(input a, output y); assign y = a; endmodule");
  await expect(page.getByRole("status").filter({ hasText: "Pasting from outside is turned off" })).toBeVisible();
  expect(await lines()).toBe(before);
  expect(before).not.toContain("copied_answer");

  // Type a line, select it, copy it inside the editor: that text pastes.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("// my own line");
  await page.keyboard.press("Shift+Home");
  await editor.evaluate((el) => el.dispatchEvent(new ClipboardEvent("copy", { bubbles: true })));
  await page.keyboard.press("End");
  await paste(page, "// my own line");
  await expect.poll(lines).toContain("// my own line// my own line");
});
