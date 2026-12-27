"use client";
/**
 * components/CodeBox.tsx — a plain box for code (/firmware, /scripts), with coloured words, line numbers, and marks on the lines that something complains about or that are being run. In C, Tab
 * moves on. Python needs its indents, so there Tab and Enter make them, and Esc before Tab moves on.
 */
import { useEffect, useMemo, useRef } from "react";

export interface Mark { line: number; severity: "error" | "warning" }

const C = /(\/\/.*|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|^(\s*#\s*\w+.*)|\b(int|unsigned|signed|char|short|long|float|double|void|bool|const|volatile|static|struct|union|enum|typedef|return|if|else|while|for|do|switch|case|default|break|continue|sizeof|true|false|u?int(?:8|16|32|64)_t|size_t)\b|\b([A-Z][A-Z0-9_]{2,})\b|(\b0[xb][0-9a-fA-F]+[uU]?|\b\d+(?:\.\d+)?[uUfL]*\b)/g;
const PYTHON = /(#.*)|([rfb]{0,2}(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'))|(^\s*@\w+)|\b(def|return|if|elif|else|for|while|in|not|and|or|is|import|from|as|with|try|except|finally|raise|class|lambda|pass|break|continue|global|yield|assert|del|None|True|False)\b|\b(print|open|len|sum|min|max|sorted|float|int|str|range|enumerate|zip|dict|list|set|round|abs|map|filter|any|all)(?=\()|(\b\d+(?:\.\d+)?(?:e[-+]?\d+)?\b)/g;
const LOOK = ["", "text-ghost", "text-warn", "text-info", "text-info", "text-phosphor", "text-warn"];
function colour(line: string, words: RegExp) { const out: React.ReactNode[] = []; let at = 0; for (const m of line.matchAll(words)) { if (m.index! > at) out.push(line.slice(at, m.index)); out.push(<span key={m.index} className={LOOK[m.slice(1).findIndex((x) => x !== undefined) + 1]}>{m[0]}</span>); at = m.index! + m[0].length; } out.push(line.slice(at)); return out; }

export default function CodeBox({ lang, label, code, onChange, readOnly, messages, line, onRun }: { lang: "c" | "python"; label: string; code: string; onChange: (code: string) => void; readOnly: boolean; messages: readonly Mark[]; /** Where the CPU is, from 1; 0 for nowhere. */ line: number; onRun: () => void }) {
  const back = useRef<HTMLPreElement>(null), box = useRef<HTMLTextAreaElement>(null), free = useRef(false), lines = useMemo(() => code.split("\n").map((l) => colour(l, lang === "c" ? C : PYTHON)), [code, lang]), marks = useMemo(() => new Map(messages.map((m) => [m.line, m.severity])), [messages]);
  const font = "no-ligatures whitespace-pre py-4 pl-14 pr-4 font-mono text-[14px] leading-[1.65] [tab-size:2]", follow = () => { if (back.current && box.current) { back.current.scrollTop = box.current.scrollTop; back.current.scrollLeft = box.current.scrollLeft; } };
  useEffect(() => { const b = box.current; if (!line || !b) return; const at = (line - 1) * 23.1 + 16; if (at < b.scrollTop + 30 || at > b.scrollTop + b.clientHeight - 60) { b.scrollTop = Math.max(0, at - b.clientHeight / 2); follow(); } }, [line]);
  return (
    <div className="relative h-full min-h-[320px] overflow-hidden rounded-xl border border-rim bg-shaft focus-within:border-phosphor">
      <pre ref={back} aria-hidden className={`pointer-events-none absolute inset-0 m-0 overflow-hidden text-bright ${font}`}>{lines.map((l, i) => { const m = marks.get(i + 1), here = line === i + 1; return <div key={i} className={`-ml-14 -mr-4 pl-14 pr-4 ${here ? "bg-phosphor/15" : m === "error" ? "bg-danger/20" : m ? "bg-warn/10" : ""}`}><span className={`-ml-14 mr-3 inline-block w-11 select-none text-right ${here ? "text-phosphor" : m === "error" ? "text-danger" : m ? "text-warn" : "text-dim"}`}>{here ? "▸" : ""}{i + 1}</span>{l}{String.fromCharCode(0x200b)}</div>; })}</pre>
      <textarea ref={box} aria-label={label} aria-describedby={lang === "python" && !readOnly ? "code-tab" : undefined} value={code} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off" maxLength={40_000} onChange={(e) => onChange(e.target.value)} onScroll={follow}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); return; } if (lang === "c" || readOnly || e.nativeEvent.isComposing) return; if (e.key === "Escape") { free.current = true; return; }
                  const b = e.currentTarget, type = (t: string) => { e.preventDefault(); document.execCommand("insertText", false, t); }, before = b.value.slice(b.value.lastIndexOf("\n", b.selectionStart - 1) + 1, b.selectionStart);      // execCommand, so that Ctrl+Z still works
                  if (e.key === "Tab" && !free.current && !e.shiftKey) type("    "); else if (e.key === "Enter") type(`\n${/^\s*/.exec(before)![0]}${/:\s*(#.*)?$/.test(before) ? "    " : ""}`); else if (e.key === "Backspace" && b.selectionStart === b.selectionEnd && before && /^( {4})+$/.test(before)) { b.setSelectionRange(b.selectionStart - 4, b.selectionEnd); }
                  if (e.key !== "Tab" && e.key !== "Shift") free.current = false;
                }} className={`absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent text-transparent caret-phosphor outline-none selection:bg-phosphor/30 ${font}`} />
      {lang === "python" && !readOnly && <p id="code-tab" className="sr-only">Tab indents. Press Escape and then Tab to move on.</p>}
    </div>
  );
}
