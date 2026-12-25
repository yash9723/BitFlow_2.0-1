"use client";
/** components/Readme.tsx — a repo's README.md, through the Arena's markdown renderer (React output, no raw HTML; only https links); a top-level "# " heading shows as "## ". */
import { renderMarkdown } from "@/components/ArenaProblemStatement";

/** Set for reading, not for a narrow panel: the page's own type at its usual size. */
const PROSE = "font-ui [&_p]:font-ui [&_p]:text-body [&_p]:text-pretty [&_p]:text-pale [&_li]:font-ui [&_li]:text-body [&_li]:text-pale [&_code]:text-[13px] [&_pre_code]:text-pale";

export default function Readme({ md, prose }: { md: string; prose?: boolean }) {
  // Outside ``` fences only: a "# comment" in a Tcl or Python block stays as it is.
  let fenced = false;
  const text = md.split("\n").map((l) => {
    if (l.startsWith("```")) fenced = !fenced;
    return !fenced && l.startsWith("# ") ? `#${l}` : l;
  }).join("\n");
  return <div className={prose ? PROSE : "text-[13px] leading-relaxed text-pale"}>{renderMarkdown(text)}</div>;
}
