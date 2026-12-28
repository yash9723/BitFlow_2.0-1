/**
 * e2e/lab-bench.spec.ts — the Bench (/lab/bench): it runs a ready-made bench, says what's wrong with a wire, takes a new part
 * by drag and drop, records with the logic analyser, opens its chip, and a saved bench opens live for whoever gets its link.
 * CI draws 3D without a graphics card, so nothing here depends on what the canvas shows.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const quiet = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("bitflow_analytics_consent", "denied"); } catch { /* none */ } });
const run = async (page: Page) => { await page.getByRole("button", { name: "Run the bench" }).click(); await expect(page.getByRole("button", { name: "Pause" })).toBeVisible({ timeout: 120_000 }); };
const setCode = async (page: Page, text: string) => {
  await page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 0);
  await page.evaluate((t) => { const ed = (window as any).monaco.editor.getEditors()[0]; ed.executeEdits("e2e", [{ range: ed.getModel().getFullModelRange(), text: t }]); }, text);
};

test("a bench runs, explains bad wires, takes new parts and records signals", async ({ page }) => {
  test.slow();   // the first run downloads Yosys (~6 MB)
  await quiet(page);
  await page.goto("/lab/bench");
  await run(page);
  await expect(page.getByText(/\d+ gates · \d+ flip-flops/)).toBeVisible();
  await expect(page.getByText("Every wire makes sense.")).toBeVisible();
  // Nothing sticks out below: this page scrolls inside <body>, and a taller <html> can be jumped to but not left.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);

  // The analyser: probes come with this bench; capture and read the waveform.
  await page.getByRole("button", { name: "Get it out" }).click();
  await page.waitForTimeout(1_000);
  await page.getByRole("button", { name: "Capture the latest" }).click();
  await expect(page.getByText(/2 signals/)).toBeVisible({ timeout: 30_000 });

  // A part dragged onto the table, wired by hand, wrongly and then right.
  // (Step by step: dragTo scrolls to its target after pressing, which ends the drag before it starts.)
  const buzzer = page.getByRole("button", { name: "+ Buzzer" });
  await buzzer.evaluate((el) => el.scrollIntoView({ block: "end" }));   // so the bench is in view above it
  const b = (await buzzer.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 30, b.y - 20, { steps: 4 });
  await page.mouse.move(b.x + 80, b.y - 180, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText(/Buzzer: buzz isn't wired/)).toBeVisible();
  await page.locator("#pin-buzzer-buzz").selectOption("vga_vs");
  await expect(page.getByText("Every wire makes sense.")).toBeVisible();
  await page.locator("#pin-buzzer-buzz").selectOption("vga_rgb");
  await expect(page.getByText(/buzz has 1 bit and vga_rgb has 6/)).toBeVisible();
  await page.getByRole("button", { name: "Remove buzzer" }).click();
  await expect(page.locator("#pin-buzzer-buzz")).toHaveCount(0);

  // The ports follow the code as it's typed.
  await setCode(page, "module lab (input clk, input [7:0] knob, input vga_hs, output [5:0] led);\n  assign led = knob[7:2];\nendmodule\n");
  await expect(page.getByText(/hs listens, and so does vga_hs/)).toBeVisible();
  await expect(page.getByText(/your design has no port called vga_rgb/)).toBeVisible();
  await expect(page.getByText("Changed since it was loaded")).toBeVisible();
});

test("the chip opens on the design inside it, still running, and closes again", async ({ page }) => {
  test.setTimeout(300_000);   // Yosys and nextpnr, downloaded and run
  await quiet(page);
  await page.goto("/lab/bench");
  await run(page);
  await page.getByRole("button", { name: "Open the chip" }).click();
  const chip = page.getByTestId("chip-view");
  await expect(chip).toBeVisible({ timeout: 180_000 });
  await expect(chip.getByText(/\d+ logic cells of 1,280, \d+ flip-flops: your design, where it was really placed on an iCE40 HX1K/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  // A signal: what it is now, what its cell works out, and its line in the editor.
  await chip.getByLabel("Find a signal").selectOption({ label: "t[3]" });
  await expect(chip.getByText(/^Now: (0|1|switching)/)).toBeVisible();
  await expect(chip.getByText(/A flip-flop\. At each clock edge it takes/)).toBeVisible();
  await chip.getByRole("button", { name: /Go to line \d+/ }).click();
  await chip.getByRole("button", { name: "Slowest path" }).click();
  await expect(chip.getByText(/The longest way from one flip-flop to the next/)).toBeVisible();

  await chip.getByRole("button", { name: "Close the chip" }).click();
  await expect(chip).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open the chip" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("a saved bench is shared, runs for a guest, and can be kept", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await quiet(page);
  await page.goto("/login?next=/profile", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Register", exact: true }).click();
  await page.getByPlaceholder("e.g. system_operator").fill(`bench_${stamp}`);
  await page.getByLabel("Email", { exact: true }).fill(`e2e_${stamp}@example.com`);
  await page.getByPlaceholder("••••••••").first().fill("bench-test-pass-1");
  await page.getByLabel("Birth month").selectOption("1");
  await page.getByLabel("Birth year").selectOption("2000");
  await page.getByLabel(/I have read the privacy notice/).check();
  await page.waitForTimeout(6_000);   // the sign-up form's minimum time (lib/bot-check.ts)
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname.startsWith("/profile") || url.pathname.startsWith("/dashboard"), { timeout: 90_000 });

  await page.goto("/lab/bench");
  await page.getByLabel("Start from").selectOption("matrix");
  await page.getByLabel("Name of this bench").fill("Winking face");
  await page.getByRole("button", { name: "Save or share" }).click();
  await page.getByRole("button", { name: "Save as new" }).click();
  await expect(page.getByText("Saved as Winking face.")).toBeVisible();
  await page.getByRole("button", { name: "Share link" }).click();
  const link = await page.getByLabel("Share link", { exact: true }).last().inputValue();
  expect(link).toContain("/s/");

  // The server refuses a bench that isn't one.
  const refused = await page.evaluate(async () => (await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "bench", designCode: "{\"code\":1}", testbenchCode: "" }) })).status);
  expect(refused).toBe(400);

  const guest = await (await browser.newContext()).newPage();
  await quiet(guest);
  await guest.goto(new URL(link).pathname);
  await expect(guest.getByRole("heading", { name: "Winking face" })).toBeVisible();
  await expect(guest.getByText(/Shared bench/)).toBeVisible();
  await run(guest);
  await guest.getByRole("button", { name: "Keep a copy on my bench" }).click();
  await guest.waitForURL("**/lab/bench");
  await expect(guest.getByLabel("Name of this bench")).toHaveValue("Winking face");
  await expect(guest.locator("#pin-matrix-row")).toHaveValue("mat_row");
});

test("a visitor picks a board from the lab's front page, and another from the strip", async ({ page }) => {
  await quiet(page);
  await page.goto("/lab");
  const boards = page.getByRole("region", { name: /boards to run it on/ });
  await expect(boards.getByRole("listitem")).toHaveCount(23);
  await boards.getByRole("link", { name: /DE10-Lite/ }).click();
  await expect(page).toHaveURL(/board=de10-lite/);
  const strip = page.getByRole("radiogroup", { name: "Board to show" });
  await expect(strip.getByRole("radio", { name: "DE10-Lite" })).toBeChecked();
  await expect(page.getByRole("img", { name: /^DE10-Lite in 3D/ })).toBeVisible();
  await strip.getByRole("radio", { name: "iCEstick" }).click();
  await expect(page.getByRole("img", { name: /^iCEstick in 3D/ })).toBeVisible();
  // The board on screen is also the one it builds for.
  await expect(page.getByRole("combobox", { name: "Board" })).toHaveValue("icestick");
  await strip.getByRole("radio", { name: "Icepi Zero" }).click();
  await expect(page.getByRole("combobox", { name: "Board" })).toHaveValue("icepi-zero");
  // One that BitFlow doesn't build for says so, and leaves the choice alone.
  await strip.getByRole("radio", { name: "Tiny Tapeout" }).click();
  await expect(page.getByText(/^No FPGA here/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Board" })).toHaveValue("icepi-zero");
});
