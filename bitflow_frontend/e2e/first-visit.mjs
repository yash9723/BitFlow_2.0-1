/**
 * e2e/first-visit.mjs — how long a first visit takes on a slow phone (390 px, processor slowed 4x, 1.6 Mbps, 150 ms).
 *   node first-visit.mjs https://bitflowvlsi.com 5 /problems /sandbox     median of 5 visits, each with an empty cache
 * The headless browser's own name keeps these visits out of the visit counter (app/api/analytics/route.ts).
 */
import { chromium } from "@playwright/test";

const [base, times = "5", ...paths] = process.argv.slice(2);
const mid = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const browser = await chromium.launch();
for (const path of paths) {
  const runs = [];
  for (let i = 0; i < Number(times); i++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    const page = await context.newPage(), cdp = await context.newCDPSession(page);
    let bytes = 0;
    await cdp.send("Network.enable");
    cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); });
    await page.goto(base + path, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(1_500);
    runs.push({ ...await page.evaluate(() => ({
      first: performance.getEntriesByType("navigation")[0].responseStart, text: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0, main: window.__lcp ?? 0,
    })), kb: bytes / 1024 });
    await context.close();
  }
  const m = (k) => Math.round(mid(runs.map((r) => r[k])));
  console.log(`${path.padEnd(22)} first byte ${m("first")} ms, first text ${m("text")} ms, main content ${m("main")} ms, ${m("kb")} KB`);
}
await browser.close();
