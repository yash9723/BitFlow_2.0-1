"use client";
/** components/Readme.tsx — a repo's README.md, through the Arena's markdown renderer (React output, no raw HTML; only https links); a top-level "# " heading shows as "## ". */
import { renderMarkdown } from "@/components/ArenaProblemStatement";

export default function Readme({ md }: { md: string }) {
  // Outside ``` fences only: a "# comment" in a Tcl or Python block stays as it is.
  let fenced = false;
  const text = md.split("\n").map((l) => {
    if (l.startsWith("```")) fenced = !fenced;
    return !fenced && l.startsWith("# ") ? `#${l}` : l;
  }).join("\n");
  return <div className="text-[13px] leading-relaxed text-pale">{renderMarkdown(text)}</div>;
}
