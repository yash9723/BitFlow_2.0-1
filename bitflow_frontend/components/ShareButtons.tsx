"use client";
/**
 * components/ShareButtons.tsx — share a page: the device's share sheet where there is one (navigator.share), plus
 * plain links to X, LinkedIn and WhatsApp and a copy button. No third-party scripts: just links that open in a new tab.
 */
import { useEffect, useState } from "react";

export default function ShareButtons({ path, text, className = "" }: { path: string; text: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [native, setNative] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setUrl(new URL(path, location.origin).toString());
    setNative(typeof navigator.share === "function");
  }, [path]);
  if (!url) return null;
  const u = encodeURIComponent(url), t = encodeURIComponent(text);
  const btn = "px-2.5 py-1 rounded-md border border-rim text-[12px] text-dim hover:text-bright hover:border-phosphor/50 transition-colors";
  const links: [string, string][] = [
    ["X", `https://x.com/intent/post?text=${t}&url=${u}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
    ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`],
  ];
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`} aria-label="Share">
      {native && <button className={btn} onClick={() => navigator.share({ title: text, url }).catch(() => {})}>Share…</button>}
      {links.map(([name, href]) => (
        <a key={name} className={btn} href={href} target="_blank" rel="noopener noreferrer">{name}</a>
      ))}
      <button className={btn} onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
