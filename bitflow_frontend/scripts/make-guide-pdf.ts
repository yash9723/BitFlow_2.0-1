/**
 * scripts/make-guide-pdf.ts — prints the whole user guide (app/guide/print) as public/downloads/BitFlow-User-Guide.pdf, and notes what it was
 * made from in content/guide/pdf.json, which guide.check.ts compares. Usage, with a build of this very code running:
 *   npx tsx scripts/make-guide-pdf.ts http://localhost:3400
 * It prints twice: the first time to see which page every heading lands on, the second with those numbers in the contents. Needs
 * pdftotext (it comes with Git for Windows and with poppler) and the browser of the e2e tests.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guideHash } from "./guide-hash";

const root = join(__dirname, ".."), base = process.argv[2] ?? "http://localhost:3400", file = join(root, "public/downloads/BitFlow-User-Guide.pdf");
const { chromium } = createRequire(join(root, "e2e/package.json"))("@playwright/test");
const CSS = `:root { color-scheme: light !important } html, body, body :has(main) { display: block !important; position: static !important; height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; background: #fff !important }
  [class*="fixed"], [data-guide-help], main button { display: none !important } li, tr, p, dl > div, img { break-inside: avoid } h2, h3, h3 + p, h3 + p + p { break-after: avoid } dl > div, dl { orphans: 3; widows: 3 }
  main pre { white-space: pre-wrap !important; overflow-wrap: anywhere } main img { max-height: 520px !important; width: auto !important; max-width: min(100%, 580px) !important } .mark { position: absolute; font-size: 3px; color: #fff; white-space: nowrap }`;

(async () => {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 860, height: 1200 }, colorScheme: "light" });
  await context.addInitScript(() => { localStorage.setItem("bitflow_analytics_consent", "denied"); localStorage.setItem("bitflow_prefs", JSON.stringify({ siteTheme: "paper" })); });
  // A PDF keeps a JPEG as it is, and unpacks a WebP to ten times its size.
  const helper = await context.newPage();
  await context.route("**/guide/**/*.webp", async (route: any) => {
    const data = (await (await route.fetch()).body()).toString("base64");
    const jpeg: string = await helper.evaluate(async (data: string) => { const i = new Image(); i.src = `data:image/webp;base64,${data}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); return c.toDataURL("image/jpeg", 0.8).split(",")[1]; }, data);
    await route.fulfill({ contentType: "image/jpeg", body: Buffer.from(jpeg, "base64") });
  });
  const page = await context.newPage(); await page.goto(`${base}/guide/print`); await page.addStyleTag({ content: CSS });
  await page.evaluate(async () => { document.title = "BitFlow user guide"; document.documentElement.setAttribute("data-theme", "paper"); for (const i of Array.from(document.images)) i.loading = "eager"; await Promise.all(Array.from(document.images).map((i) => i.decode())); await document.fonts.ready; });
  const print = () => page.pdf({ format: "A4", scale: 0.8, printBackground: true, outline: true, tagged: true, displayHeaderFooter: true, headerTemplate: "<span></span>", margin: { top: "16mm", bottom: "18mm", left: "18mm", right: "18mm" },
    footerTemplate: '<div style="width:100%;text-align:center;font-size:10px;color:#555"><span class="pageNumber"></span></div>' });
  const text = (pdf: Buffer) => { const f = join(mkdtempSync(join(tmpdir(), "guide-pdf-")), "guide.pdf"); writeFileSync(f, pdf); return execFileSync("pdftotext", ["-enc", "UTF-8", f, "-"], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\f").slice(0, -1); };

  await page.evaluate(() => { for (const n of Array.from(document.querySelectorAll("[data-page-of]"))) { const id = n.getAttribute("data-page-of")!, m = document.createElement("span"); m.className = "mark"; m.textContent = `@@${id}@@`; document.getElementById(id)!.prepend(m); } });
  const first = text(await print()), at: Record<string, number> = {}; first.forEach((t, i) => { for (const [, id] of t.matchAll(/@@([\w.-]+)@@/g)) at[id] = i + 1; });
  const missing: string[] = await page.evaluate((at: Record<string, number>) => { document.querySelectorAll(".mark").forEach((m) => m.remove()); return Array.from(document.querySelectorAll("[data-page-of]")).flatMap((n) => { const id = n.getAttribute("data-page-of")!; n.textContent = String(at[id] ?? ""); return at[id] ? [] : [id]; }); }, at);
  assert.deepEqual(missing, [], "headings that aren't on any page");
  const pdf: Buffer = await print(), second = text(pdf); assert.equal(second.length, first.length, "the page numbers moved things to other pages");
  // The contents tell the truth: every title is on the page they give.
  const titles: [string, string][] = await page.evaluate(() => Array.from(document.querySelectorAll("[data-page-of]")).map((n) => { const id = n.getAttribute("data-page-of")!; return [id, document.getElementById(id)!.textContent!] as [string, string]; })); await browser.close();
  for (const [id, title] of titles) assert.ok(second[at[id] - 1].replace(/\s/g, "").includes(title.replace(/\s/g, "")), `"${title}" isn't on page ${at[id]}`);
  writeFileSync(file, pdf); writeFileSync(join(root, "content/guide/pdf.json"), JSON.stringify({ made: guideHash(), pages: second.length, megabytes: Math.round(pdf.length / 1e5) / 10 }, null, 1) + "\n");
  assert.ok(second.every((t) => t.trim().length > 20), `nothing on page ${second.findIndex((t) => t.trim().length <= 20) + 1}`); assert.ok(pdf.length > 3e6, "the pictures are missing");
  console.log(`${second.length} pages, ${(readFileSync(file).length / 1e6).toFixed(1)} MB, ${Object.keys(at).length} headings in the contents`);
})().catch((e) => { console.error(e); process.exit(1); });
