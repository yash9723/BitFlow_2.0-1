"use client";
/** components/Readme.tsx — a repo's README.md, through the Arena's markdown renderer (React output, no raw HTML, no links); a top-level "# " heading shows as "## ". */
import { renderMarkdown } from "@/components/ArenaProblemStatement";

export default function Readme({ md }: { md: string }) {
  return <div className="text-[13px] leading-relaxed text-pale">{renderMarkdown(md.replace(/^# /gm, "## "))}</div>;
}
