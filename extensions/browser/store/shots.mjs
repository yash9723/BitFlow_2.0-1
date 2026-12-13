// store/shots.mjs — Chrome Web Store / Edge / Firefox screenshots (1280x800) of the built extension against the live
// site: a real GitHub Verilog file with the "Open in BitFlow" button, the /import confirmation, and the popup.
// Needs Playwright's Chromium (bitflow_frontend/e2e: npm ci && npx playwright install chromium).
//   node store/shots.mjs [--out store]
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(here, "..", "..", "..", "bitflow_frontend", "e2e", "package.json"))("@playwright/test");
const out = resolve(process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : here);
const FILE = "https://github.com/yash9723/BitFlow_2.0-1/blob/main/ip/pulse-sync/rtl/pulse_sync.v";

// Chromium names an unpacked extension after its path (see e2e/extensions.spec.ts).
const idOf = (dir) => createHash("sha256")
  .update(process.platform === "win32" ? Buffer.from(dir.replace(/^[a-z]:/, (d) => d.toUpperCase()), "utf16le") : dir)
  .digest("hex").slice(0, 32).replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));

const ext = realpathSync(mkdtempSync(join(tmpdir(), "bitflow-shots-")));
const built = spawnSync(process.execPath, [join(here, "..", "build.mjs"), "--out", ext], { encoding: "utf8" });
if (built.status !== 0) throw new Error(built.stderr);

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "bitflow-profile-")), {
  channel: "chromium", viewport: { width: 1280, height: 800 }, colorScheme: "dark",
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
// The site asks about analytics cookies on a first visit: decline, as a visitor would.
await context.addInitScript(() => { if (location.hostname === "bitflowvlsi.com") localStorage.setItem("bitflow_analytics_consent", "denied"); });
const page = context.pages()[0] ?? await context.newPage();
await page.goto(FILE, { waitUntil: "networkidle" });
const button = page.getByRole("button", { name: "Open in BitFlow" });
await button.waitFor();
await page.screenshot({ path: join(out, "1-github.png") });

const [tab] = await Promise.all([context.waitForEvent("page"), button.click()]);
await tab.setViewportSize({ width: 1280, height: 800 });
await tab.waitForURL(/\/import$/, { timeout: 30_000 });
await tab.getByRole("button", { name: "Open in the Sandbox" }).waitFor();
await tab.waitForTimeout(800);
await tab.screenshot({ path: join(out, "2-import.png") });

const popup = await context.newPage();
await popup.setViewportSize({ width: 360, height: 270 });
await popup.goto(`chrome-extension://${idOf(ext)}/popup.html`);
await popup.waitForTimeout(500);
const raw = join(out, "popup-raw.png");
await popup.screenshot({ path: raw });
// The popup is 360 wide: frame it on a 1280x800 card with one line of what it is.
const card = await context.newPage();
await card.setViewportSize({ width: 1280, height: 800 });
await card.setContent(`<body style="margin:0;height:800px;display:flex;align-items:center;justify-content:center;gap:72px;background:#07090a;font-family:ui-monospace,Consolas,monospace;color:#e8f2ee">
  <div style="max-width:420px"><p style="margin:0;font-size:13px;letter-spacing:.2em;color:#5ee8b0">BITFLOW IN YOUR TOOLBAR</p>
  <h1 style="margin:16px 0 0;font:600 40px/1.15 system-ui,sans-serif">Sign in once. Then your streak, today's challenge and flashcards due are one click away.</h1></div>
  <img src="data:image/png;base64,${readFileSync(raw).toString("base64")}" style="width:360px;border:1px solid #1f3a2f;border-radius:12px;box-shadow:0 20px 60px #000">
</body>`);
await card.screenshot({ path: join(out, "3-popup.png") });
rmSync(raw);
await context.close();
console.log(`screenshots in ${out}`);
