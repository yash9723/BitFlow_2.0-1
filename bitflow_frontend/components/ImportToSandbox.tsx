"use client";
/**
 * components/ImportToSandbox.tsx — /import: a file sent by the browser extension's "Open in BitFlow" button
 * (extensions/browser) opens in the Sandbox. The file rides in the URL fragment (#bitflow-import=<base64url JSON
 * { name, code, from }>), which never reaches the server. A famous bug (/famous-bugs) comes the same way, with its testbench. Nothing is written until the learner says yes, so a link
 * can't replace their Sandbox code by itself. Writes the editors the way ForkButton does.
 * ?from=live brings the code from the live chip (/live), which waits in this browser's own storage, with a testbench made for it. If the
 * Sandbox still has only its first example in it, there's nothing to ask about.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CODE_KEY } from "@/lib/live/code";
import { generateTestbench, parseModule } from "@/lib/studio/tbgen";
import { DEFAULT_DESIGN, DESIGN_LANGUAGE_KEY, DESIGN_STORAGE_KEY, EXTRA_FILES_KEY, TESTBENCH_LANGUAGE_KEY, TESTBENCH_STORAGE_KEY } from "@/hooks/useSimulation";
import { CURRENT_KEY } from "@/components/ProjectsMenu";

const MAX = 200_000;
const TESTBENCH = /(^tb[_.]|_tb\.|^test_?bench)/i;
interface Incoming { name: string; code: string; from: string; /** A test for it, from the live chip or a famous bug. */ testbench?: string }

/** The live chip's code, or why there's none. */
function fromLive(): Incoming | string {
  let code: string | null = null; try { code = localStorage.getItem(CODE_KEY); } catch { /* storage off */ }
  if (!code?.trim()) return "There's no code from the live chip in this browser. Open the live chip and write some first.";
  const m = parseModule(code);
  return { name: "live.v", code, from: "", ...(typeof m === "string" ? {} : { testbench: generateTestbench(m) }) };
}
/** The Sandbox has nothing of the learner's in it yet. */
const untouched = () => { try { const d = localStorage.getItem(DESIGN_STORAGE_KEY); return !localStorage.getItem(CURRENT_KEY) && !localStorage.getItem(EXTRA_FILES_KEY)?.includes("{") && (d === null || JSON.parse(d) === DEFAULT_DESIGN); } catch { return false; } };

/** The file in the fragment, or why it can't be opened. */
export function readImport(hash: string): Incoming | string {
  const m = /^#bitflow-import=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return "There's no file in this link. Use the Open in BitFlow button on a Verilog or VHDL file.";
  try {
    const b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    const v = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof v?.name !== "string" || typeof v?.code !== "string") throw new Error("shape");
    const name = v.name.split("/").pop()!.slice(0, 120);
    if (!/\.(s?v|vhdl?)$/i.test(name)) return "Only Verilog, SystemVerilog and VHDL files open in the Sandbox.";
    if (v.code.length > MAX) return "That file is too big for the Sandbox (200 KB at most).";
    let from = "";
    try { from = typeof v.from === "string" ? new URL(v.from).host : ""; } catch { /* no source shown */ }
    return { name, code: v.code, from, ...(typeof v.testbench === "string" && v.testbench.length <= MAX ? { testbench: v.testbench } : {}) };
  } catch {
    return "This link is damaged, so the file can't be read.";
  }
}

export default function ImportToSandbox() {
  const router = useRouter();
  const [file, setFile] = useState<Incoming | string | null>(null), began = useRef(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("from") === "live") { if (began.current) return; began.current = true; const f = fromLive(); if (typeof f !== "string" && untouched()) open(f); else setFile(f); return; }
    const hash = window.location.hash;
    if (hash) history.replaceState(null, "", "/import");   // the file (maybe from a private repo) doesn't stay in history
    setFile((read) => read ?? readImport(hash));   // a second run (StrictMode) finds the hash gone: keep the first read
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function open(f: Incoming) {
    const vhdl = /\.vhdl?$/i.test(f.name);
    const testbench = !vhdl && TESTBENCH.test(f.name);
    try {
      if (vhdl) {
        localStorage.setItem("bitflow_design_vhdl", JSON.stringify(f.code));
        localStorage.setItem(DESIGN_LANGUAGE_KEY, JSON.stringify("vhdl"));
      } else {
        localStorage.setItem(testbench ? TESTBENCH_STORAGE_KEY : DESIGN_STORAGE_KEY, JSON.stringify(f.code));
        localStorage.setItem(DESIGN_LANGUAGE_KEY, JSON.stringify("verilog"));
        localStorage.setItem(TESTBENCH_LANGUAGE_KEY, JSON.stringify("verilog"));
        if (!testbench) localStorage.setItem(EXTRA_FILES_KEY, JSON.stringify([]));
        if (f.testbench) localStorage.setItem(TESTBENCH_STORAGE_KEY, JSON.stringify(f.testbench));
      }
      localStorage.removeItem(CURRENT_KEY);   // no open project, so autosave can't write this over one
    } catch {
      window.alert("Your browser blocked saving to local storage, so the file can't be opened in the Sandbox.");
      return;
    }
    router.push("/sandbox");
  }

  if (file === null) return null;
  if (typeof file === "string") return <p role="alert" className="text-[14px] text-warn">{file}</p>;
  const lines = file.code.split("\n");
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-pale">
        Open <span className="font-term text-bright">{file.name}</span>{file.from && <> from <span className="font-term">{file.from}</span></>} in
        the Sandbox? It replaces what&apos;s in the Sandbox&apos;s {file.testbench ? "design and testbench editors" : TESTBENCH.test(file.name) ? "testbench editor" : "design editor"}; your saved projects aren&apos;t touched.
      </p>
      <pre aria-label="The file" className="max-h-[360px] overflow-auto rounded-xl border border-rim bg-black/30 p-4 font-term text-[12px] leading-relaxed text-pale">
        <code>{lines.slice(0, 40).join("\n")}{lines.length > 40 ? `\n… ${lines.length - 40} more lines` : ""}</code>
      </pre>
      <div className="flex gap-3">
        <button onClick={() => open(file)} className="px-4 py-2 rounded-lg border border-phosphor/60 text-phosphor text-[13px] hover:bg-phosphor/10">Open in the Sandbox</button>
        <button onClick={() => router.push("/")} className="px-4 py-2 rounded-lg border border-rim text-ghost text-[13px] hover:text-bright">Cancel</button>
      </div>
    </div>
  );
}
