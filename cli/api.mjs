/**
 * cli/api.mjs — BitFlow's API for editors and terminals, shared by the CLI (bitflow.mjs), the VS Code extension
 * (extensions/vscode, bundled by esbuild) and, through the CLI, the Neovim plugin. No dependencies; any runtime with
 * fetch. Every call sends a personal access token (https://bitflowvlsi.com/tokens) with the scope it needs:
 * learn (problems, daily, due cards, league), simulate, submit, formal. Grading material never leaves the server.
 *
 *   const bf = client({ origin, token });
 *   await bf.problems()                      [{ slug, title, difficulty, category, problemType }]
 *   await bf.problem(slug)                   { slug, title, statement, starterCode, publicTestbench, problemType, … }
 *   await bf.simulate(design, testbench)     { success, status, stdout, stderr, vcd: string | null }
 *   await bf.submit(slug, design, tb?)       { accepted, testcaseResults, simStdout, xpEarned, … }
 *   await bf.formal(design, harness, mode, depth)   { status: passed|failed|unproven|error, … }
 *   await bf.today()                         { daily, dueCards, league }
 */

export const DEFAULT_ORIGIN = "https://bitflowvlsi.com";

export class BitflowError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** Base64 to text without Buffer, so the same code runs in Node and in a browser. */
const fromBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

export function client({ origin = DEFAULT_ORIGIN, token, fetch: f = globalThis.fetch, userAgent = "bitflow-cli" } = {}) {
  const base = origin.replace(/\/+$/, "");
  async function call(method, path, body) {
    const res = await f(`${base}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
        "User-Agent": userAgent,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const why = data.error ?? data.detail ?? `HTTP ${res.status}`;
      throw new BitflowError(res.status === 401 ? `${why} Check your token and that it has the scope this needs.` : why, res.status);
    }
    return data;
  }

  return {
    async problems() {
      const { problems } = await call("GET", "/api/problems");
      return problems.map(({ slug, title, difficulty, category, problemType }) => ({ slug, title, difficulty, category, problemType }));
    },
    problem: async (slug) => (await call("GET", `/api/problems/${encodeURIComponent(slug)}`)).problem,
    async simulate(design, testbench, opts = {}) {
      const r = await call("POST", "/api/simulate", { design_v: design, testbench_v: testbench, ...opts });
      return { ...r, vcd: r.waveform?.vcd_base64 ? fromBase64(r.waveform.vcd_base64) : null };
    },
    async submit(slug, design, testbench) {
      const { submission, counterexample } = await call("POST", `/api/problems/${encodeURIComponent(slug)}/submit`,
        { designCode: design, ...(testbench ? { testbenchCode: testbench } : {}) });
      return { ...submission, counterexample: counterexample ?? null };
    },
    formal: (design, harness = null, mode = "bmc", depth = 20) =>
      call("POST", "/api/formal", { designCode: design, harnessCode: harness, mode, depth }),
    async today() {
      const [daily, review, league] = await Promise.all([
        call("GET", "/api/daily"),
        call("GET", "/api/review?count=1").catch(() => null),
        call("GET", "/api/leagues").catch(() => null),
      ]);
      return { daily, dueCards: review?.dueCount ?? null, league };
    },
  };
}
