/**
 * lib/api.ts — the browser's side of running and grading: typed calls to our own /api routes, which reach the simulator
 * on the server (lib/backend.ts). Whatever goes wrong comes back as an Error with a sentence a learner can use.
 */

import type { SimulateRequest, SimulateResponse } from "./types";
import { awakeRecently, shouldRetrySimulation, simulatorAwake, trackWake } from "./sim-status";

/** A request that didn't work out. No status: nothing answered (offline, the connection dropped, or it took too long). */
class Refused extends Error {
  constructor(readonly status?: number, readonly statusText = "", readonly body: unknown = null) { super("The request was refused."); }
}

/** GET, or POST when there is something to send. */
async function ask<T>(url: string, timeoutMs: number, send?: unknown): Promise<T> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), timeoutMs);
  let res: Response, text: string;
  try {
    res = await fetch(url, {
      method: send === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: send === undefined ? undefined : JSON.stringify(send), signal: stop.signal,
    });
    text = await res.text();
  } catch {
    throw new Refused();
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* not JSON, such as a proxy's own "Too Many Requests" page */ }
  if (!res.ok) throw new Refused(res.status, res.statusText, body);
  return body as T;
}

const SLOW_DOWN = "Rate limit reached. Please wait a few seconds before retrying.";
const tooMany = (v: unknown) => typeof v === "string" && v.includes("Too Many Requests");

/** The sentence to show. The routes answer { error } and the simulator { detail }. */
function normaliseError(err: unknown): Error {
  if (!(err instanceof Refused)) return err instanceof Error ? err : new Error(String(err));
  if (err.status === undefined) return new Error("Cannot reach the BitFlow server. Check your connection and try again.");
  const { detail, error } = (err.body && typeof err.body === "object" ? err.body : {}) as { detail?: string; error?: string };
  if (tooMany(err.body)) return new Error(SLOW_DOWN);
  if (detail) return new Error(detail);
  if (error) return new Error(tooMany(error) ? SLOW_DOWN : error);
  if ([429, 502, 503, 504].includes(err.status)) return new Error("Simulation server is busy or restarting. Please try again in a few seconds.");
  return new Error(`Server error ${err.status}: ${err.statusText || "Bad Gateway"}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// API functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /simulate
 *
 * Submit Verilog source strings and run the sandbox simulation.
 * Returns the full SimulateResponse on success.
 * Throws a normalised Error on network / infrastructure failure.
 *
 * Note: compile errors and runtime errors are NOT thrown — they come back
 * inside the response body with status !== "success". Only infrastructure
 * failures (backend down, image not found, timeout waiting for HTTP) throw.
 *
 * @param payload - design_v, testbench_v, optional timeout override
 */
export async function runSimulation(
  payload: SimulateRequest,
  retries = 6
): Promise<SimulateResponse> {
  const wasAwake = simulatorAwake();
  try {
    return await trackWake(ask<SimulateResponse>("/api/simulate", 90_000, payload));   // a run takes up to 30 s, and the simulator may have to start
  } catch (err) {
    // Retry only real outages and cold starts (lib/sim-status.ts shouldRetrySimulation):
    // never a 504 from an awake simulator (a long run would just run again), never a 429.
    const isRetryable =
      err instanceof Refused && shouldRetrySimulation(err.status, wasAwake);

    if (isRetryable && retries > 0) {
      const delayMs = Math.min((7 - retries) * 3000, 10000); // 3s, 6s, 9s, 10s, 10s, 10s backoff
      console.log(`[BitFlow] Simulation server unavailable. Auto-retrying in ${delayMs / 1000}s (${retries} attempts left)...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return runSimulation(payload, retries - 1);
    }
    throw normaliseError(err);
  }
}

/**
 * POST /api/problems/[slug]/submit
 *
 * Grade a solution on the server against the problem's hidden tests.
 * Returns the SubmissionResult; XP and progress are recorded server-side.
 */
export async function submitSolution<T>(
  slug: string,
  designCode: string,
  testbenchCode: string,
  languages: { language?: "verilog" | "vhdl"; testbenchLanguage?: "verilog" | "python" } = {},
): Promise<T> {
  try {
    // several hidden testcases, each up to 30 s
    return (await trackWake(ask<{ submission: T }>(`/api/problems/${encodeURIComponent(slug)}/submit`, 300_000, { designCode, testbenchCode, ...languages }))).submission;
  } catch (err) {
    throw normaliseError(err);
  }
}

/**
 * GET /health
 *
 * Called when an editor page opens: wakes the simulator if it is asleep, so
 * it is usually ready by the first Run (lib/sim-status.ts shows the wait).
 * Returns true if the backend responds, false otherwise (never throws).
 */
let healthCheck: Promise<boolean> | null = null;

export function checkHealth(): Promise<boolean> {
  if (awakeRecently()) return Promise.resolve(true);
  // Pages that open together (or a quick back-and-forth) share one request.
  healthCheck ??= trackWake(ask("/api/simulate/health", 120_000))
    .then(() => true, () => false)
    .finally(() => { healthCheck = null; });
  return healthCheck;
}

// ─────────────────────────────────────────────────────────────────────────────
// VCD download helper (runs entirely in the browser, no API call needed)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Decode a base64 VCD string and trigger a browser file download.
 *
 * The VCD content comes back from the API as a base64 string embedded in
 * the JSON response. This helper converts it to a Blob and creates a
 * temporary <a> element to trigger the browser's save dialog.
 *
 * @param vcdBase64 - The waveform.vcd_base64 field from SimulateResponse
 * @param filename  - Downloaded filename (default: wave.vcd)
 */
/** Save `data` as a file named `name` (the browser's download prompt). */
export function downloadBlob(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadVcd(
  vcdBase64: string,
  filename = "wave.vcd"
): void {
  // atob() decodes base64 → binary string; then convert to Uint8Array
  const binary = atob(vcdBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Create an object URL from a Blob and click an invisible <a> tag
  const blob = new Blob([bytes], { type: "text/plain" });
  const url  = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href     = url;
  link.download = filename;
  link.click();

  // Clean up the object URL — browsers garbage-collect after a short delay
  // but releasing explicitly is best practice
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}
