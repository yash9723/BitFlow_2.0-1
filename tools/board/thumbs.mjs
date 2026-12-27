// node tools/board/thumbs.mjs <port> [id,id] : takes the Board Lab's small pictures (bitflow_frontend/public/lab/boards/<id>.webp) from the site itself, running on that port. Needs a graphics card.
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const SITE = new URL("../../bitflow_frontend/", import.meta.url), OUT = new URL("public/lab/boards/", SITE), { chromium } = createRequire(new URL("e2e/package.json", SITE))("@playwright/test"), [, , port, only] = process.argv;
const LIT = "module top(output [5:0] led, output [2:0] rgb, output [3:0] hex0, output [3:0] hex1, output [3:0] hex2, output [3:0] hex3);\n  assign led = 6'b110101; assign rgb = 3'b101;\n  assign hex3 = 4'hF; assign hex2 = 4'h9; assign hex1 = 4'hA; assign hex0 = 4'h2;\nendmodule\n";
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1440, height: 1000 } }), blank = await b.newPage();
await p.addInitScript((code) => { localStorage.setItem("bitflow_analytics_consent", "denied"); localStorage.setItem("bitflow_lab_code:blink", code); }, LIT);
await p.goto(`http://localhost:${port}/lab/blink`); const boards = p.getByRole("radiogroup", { name: "Board to show" }).getByRole("radio"); await boards.first().waitFor(); await p.waitForTimeout(1200);
await p.getByRole("button", { name: "Run on the board" }).click(); await p.getByRole("button", { name: "Pause" }).waitFor({ timeout: 90000 }); await p.bringToFront();
const stage = p.locator("div[role=img][aria-label*='in 3D']").first(); await stage.evaluate((e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { x.style.transform = "none"; x.style.contain = "none"; } });
await p.addStyleTag({ content: "div[role=img][aria-label*='in 3D']{position:fixed!important;left:0;top:0;width:960px!important;height:600px!important;z-index:99999}" });
for (const id of await boards.evaluateAll((x) => x.map((e) => e.dataset.board))) {
  if (only && !only.split(",").includes(id)) continue;
  await p.locator(`[data-board="${id}"]`).evaluate((e) => e.click()); await p.waitForTimeout(3600);
  const png = (await p.screenshot({ clip: { x: 0, y: 0, width: 960, height: 600 } })).toString("base64");
  const webp = await blank.evaluate(async (src) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: 360, height: 225 }), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, 360, 225); return c.toDataURL("image/webp", 0.84).split(",")[1]; }, png);
  const file = new URL(`${id}.webp`, OUT); writeFileSync(file, Buffer.from(webp, "base64")); console.log(id, `${(statSync(file).size / 1024).toFixed(1)} kB`);
}
await b.close();
