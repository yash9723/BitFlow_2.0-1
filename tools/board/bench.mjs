// node tools/board/bench.mjs <port> : takes the Bench's picture for the Board Lab's front page (bitflow_frontend/public/lab/bench.webp) from the site itself, running on that port. Needs a graphics card.
import { statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const SITE = new URL("../../bitflow_frontend/", import.meta.url), { chromium } = createRequire(new URL("e2e/package.json", SITE))("@playwright/test"), OUT = new URL("public/lab/bench.webp", SITE);
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1700, height: 1000 } }), blank = await b.newPage();
await p.addInitScript(() => localStorage.setItem("bitflow_analytics_consent", "denied")); await p.goto(`http://localhost:${process.argv[2]}/lab/bench`);
await p.getByRole("button", { name: "+ Speaker" }).click(); await p.getByRole("button", { name: "Run the bench" }).click(); await p.getByRole("button", { name: "Pause" }).waitFor({ timeout: 90000 }); await p.bringToFront();
await p.locator("div[role=img][aria-label*='in 3D']").first().evaluate((e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { x.style.transform = "none"; x.style.contain = "none"; } });
await p.addStyleTag({ content: "div[role=img][aria-label*='in 3D']{position:fixed!important;left:0;top:0;width:1600px!important;height:700px!important;z-index:99999}" }); await p.waitForTimeout(3500);
await p.mouse.move(800, 350); for (let i = 0; i < 7; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(150); } await p.mouse.down(); await p.mouse.move(752, 262, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(4000);
await p.getByRole("button", { name: "Pause" }).evaluate((e) => e.click()); await p.waitForTimeout(3000);
const png = (await p.screenshot({ clip: { x: 0, y: 0, width: 1600, height: 700 } })).toString("base64");
const webp = await blank.evaluate(async (src) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: 1600, height: 700 }); c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/webp", 0.82).split(",")[1]; }, png);
writeFileSync(OUT, Buffer.from(webp, "base64")); console.log(`${(statSync(OUT).size / 1024).toFixed(0)} kB`); await b.close();
