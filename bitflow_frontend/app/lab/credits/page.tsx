/**
 * app/lab/credits/page.tsx — who made the Board Lab's 3D models and under what licence
 * (public/models/CREDITS.json, written by scripts/board-models.mjs).
 */
import Link from "next/link";
import type { Metadata } from "next";
import credits from "@/public/models/CREDITS.json";
import { VIEWS } from "@/lib/lab/boards3d";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta("/lab/credits", "Board Lab credits", "The 3D models in the BitFlow Board Lab, who made them and their licences.");

/** Boards exported from their makers' files: the licence text is next to the model. */
const FROM_FILES = VIEWS.flatMap((v) => v.model ?? []), DRAWN = VIEWS.filter((v) => !v.model && v.id !== "lab").map((v) => v.name);
const MAKERS: [string, string][] = [["Sipeed", "https://wiki.sipeed.com/hardware/en/tang/index.html"], ["Digilent", "https://digilent.com/reference/programmable-logic/start"], ["Terasic", "https://www.terasic.com.tw/cgi-bin/page/archive.pl?Language=English&No=1021"], ["Lattice", "https://www.latticesemi.com/icestick"], ["1BitSquared", "https://1bitsquared.com/products/icebreaker"]];

export default function LabCredits() {
  return (
    <div className="max-w-3xl space-y-5">
      <nav className="font-mono text-[11px] text-dim"><Link href="/lab" className="hover:text-bright">Board Lab</Link> <span aria-hidden>/</span> Credits</nav>
      <h1 className="font-serif text-[26px] text-bright">3D model credits</h1>
      <p className="text-[13px] text-ghost leading-relaxed">
        {FROM_FILES.length} of the boards in the Board Lab are their makers&apos; own open-hardware KiCad designs, exported to 3D. BitFlow gave them their real colours, wrote the
        names on their chips, and drew what the files have no 3D shape for: some sockets, buttons and screens, and the small board that holds the chip on the Tiny Tapeout one. Where Glasgow&apos;s file
        leaves its manufacturer open, it now says who made that version. The microcontrollers are from Sketchfab, used under their Creative Commons Attribution licences.
      </p>
      <p className="text-[13px] text-ghost leading-relaxed">
        BitFlow drew the lab board, and also the {DRAWN.slice(0, -1).join(", ")} and {DRAWN.at(-1)}, in code after the pictures and manuals of{" "}
        {MAKERS.map(([name, url], i) => <span key={name}>{i ? (i === MAKERS.length - 1 ? " and " : ", ") : ""}<a href={url} className="text-info hover:underline">{name}</a></span>)}.
        They show where things are, not every last part. Board and company names belong to their owners, who have no part in BitFlow.
      </p>
      <ul className="space-y-3">
        {credits.map((c) => (
          <li key={c.id} className="rounded-lg border border-rim bg-pit/40 p-3 text-[13px] text-pale leading-relaxed">
            {c.credit}
            {FROM_FILES.includes(c.id) && <> <a href={`/models/${c.id}.LICENSE.txt`} className="text-info hover:underline">Licence text</a></>}
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-dim">
        Most of the parts on these boards come from the KiCad 3D model library (gitlab.com/kicad/libraries/kicad-packages3D, CC-BY-SA 4.0 with the KiCad libraries exception).
        A few connectors and buttons come with the boards&apos; own design files.
      </p>
    </div>
  );
}
