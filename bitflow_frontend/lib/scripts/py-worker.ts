/**
 * lib/scripts/py-worker.ts — Python in the learner's browser, for /scripts. One interpreter is kept; each run gets a folder with only its own files, and names of its own. The page stops a
 * script that goes on for ever by ending this worker. The same Pyodide as the place-and-route tools use (lib/synth/fpga-worker.ts), so a browser that has one has the other.
 */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
export type Files = Record<string, string>;
export type ToPython = { t: "ready" } | { t: "run"; id: number; source: string; /** Files, or a gzipped JSON of them in base64. */ files: Files | string };
export type Ran = { out: string; /** What Python says went wrong, and the line of the script. */ error: string | null; line: number; ms: number };
export type FromPython = { t: "ready"; version: string } | { t: "failed"; why: string } | ({ t: "ran"; id: number } & Ran);

const SETUP = `
import contextlib, io, os, shutil, sys, time, traceback
MOST = 200_000
class _Out(io.StringIO):
    def write(self, s):
        if self.tell() > MOST: raise RuntimeError("That's more than 200,000 characters of output.")
        return super().write(s)
def _run(source, files):
    os.chdir("/"); shutil.rmtree("/work", ignore_errors=True); os.makedirs("/work"); os.chdir("/work")
    for name, text in files.items():
        if os.path.dirname(name): os.makedirs(os.path.dirname(name), exist_ok=True)
        with open(name, "w", encoding="utf-8", newline="") as f: f.write(text)
    out, error, line, start = _Out(), None, 0, time.perf_counter()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try: exec(compile(source, "script.py", "exec"), {"__name__": "__main__"})
        except SystemExit: pass
        except SyntaxError as e:
            error, line = f"{type(e).__name__}: {e.msg}", (e.lineno or 0) if e.filename == "script.py" else 0
        except BaseException as e:
            error = "".join(traceback.format_exception_only(type(e), e)).strip()
            line = next((f.lineno for f in reversed(traceback.extract_tb(e.__traceback__)) if f.filename == "script.py"), 0)
    return out.getvalue(), error, line, (time.perf_counter() - start) * 1000
`;
interface Py { runPython(s: string): unknown; toPy(x: unknown): { destroy(): void }; globals: { get(n: string): ((s: string, f: unknown) => { toJs(): [string, string | undefined, number, number]; destroy(): void }) & { destroy(): void } } }
let py: Promise<Py> | null = null;
const start = () => (py ??= (async () => { const { loadPyodide } = await import(/* webpackIgnore: true */ `${PYODIDE}pyodide.mjs`) as { loadPyodide(o: object): Promise<Py> }; const p = await loadPyodide({ indexURL: PYODIDE }); p.runPython(SETUP); return p; })());
const unzip = async (z: string): Promise<Files> => JSON.parse(await new Response(new Blob([Uint8Array.from(atob(z), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
const post = (m: FromPython) => self.postMessage(m);

self.onmessage = async ({ data: m }: MessageEvent<ToPython>) => {
  let p: Py; try { p = await start(); } catch (e) { py = null; post({ t: "failed", why: e instanceof Error ? e.message : String(e) }); return; }
  if (m.t === "ready") { post({ t: "ready", version: String(p.runPython("import sys; sys.version.split()[0]")) }); return; }
  const files = p.toPy(typeof m.files === "string" ? await unzip(m.files) : m.files), run = p.globals.get("_run"), r = run(m.source, files), [out, error, line, ms] = r.toJs(); for (const x of [r, files, run]) x.destroy();
  post({ t: "ran", id: m.id, out, error: error ?? null, line, ms });
};
