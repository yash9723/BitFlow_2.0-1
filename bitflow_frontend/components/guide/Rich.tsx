/** components/guide/Rich.tsx — guide text: **bold** and `code`. */
export default function Rich({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) => (p.startsWith("**") ? <strong key={i} className="font-semibold text-bright">{p.slice(2, -2)}</strong> : p.startsWith("`") ? <code key={i} className="rounded bg-shaft px-1.5 py-0.5 font-mono text-[0.88em] text-bright">{p.slice(1, -1)}</code> : p))}</>;
}
