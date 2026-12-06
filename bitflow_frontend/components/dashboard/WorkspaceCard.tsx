"use client";
/**
 * components/dashboard/WorkspaceCard.tsx — the dashboard's Workspaces section: three intent groups (Learn, Build,
 * Prove, lib/dashboard.ts WORKSPACES), each one row of four columns, and the one card template every workspace uses:
 * a pixel-art vignette of what it does (components/dashboard/vignettes.tsx), its name, a status line that shows where
 * you are in it when there's data, an optional progress meter, and Open. The card is "live" (vignette running) while
 * a mouse or pen hovers it or it has keyboard focus; styles and motion are the .ws-* rules in app/globals.css.
 */
import { useState } from "react";
import Link from "next/link";
import PixelBar from "@/components/pixel/PixelBar";
import { Vignette } from "@/components/dashboard/vignettes";
import { WORKSPACES, WORKSPACE_GROUPS, workspaceProgress, workspaceStatus, type Workspace, type WorkspaceData, type WorkspaceGroup } from "@/lib/dashboard";

/** Each group's accent: text colour class, the raw colour for the card's CSS, and the PixelBar tone. */
const ACCENT: Record<WorkspaceGroup, { text: string; color: string; tone: "phosphor" | "info" | "violet" }> = {
  learn: { text: "text-purple-300 [[data-theme=light]_&]:text-purple-700", color: "#c084fc", tone: "violet" },
  build: { text: "text-phosphor", color: "rgb(var(--bf-phosphor))", tone: "phosphor" },   // the site accent
  prove: { text: "text-info", color: "#4db8ff", tone: "info" },   // amber means XP and streak only
};

function Arrow() {
  return (
    <svg className="w-3 h-3 ws-arrow" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
      <path d="M2 6h8M7 3l3 3-3 3" strokeLinecap="square" />
    </svg>
  );
}

function WorkspaceCard({ w, data }: { w: Workspace; data: WorkspaceData }) {
  const [live, setLive] = useState(false);
  const a = ACCENT[w.group];
  const status = workspaceStatus(w, data);
  const progress = workspaceProgress(w, data);
  const pointer = (on: boolean) => (e: React.PointerEvent) => { if (e.pointerType !== "touch") setLive(on); };
  return (
    <Link
      href={w.href}
      data-live={live ? "" : undefined}
      onPointerEnter={pointer(true)} onPointerLeave={pointer(false)}
      onFocus={(e) => setLive(e.currentTarget.matches(":focus-visible"))} onBlur={() => setLive(false)}
      style={{ "--ws": a.color } as React.CSSProperties}
      className={`ws-card group relative flex flex-col rounded-xl border border-rim bg-pit/80 overflow-hidden outline-none
                  ${w.featured ? "md:col-span-2" : ""}`}
    >
      {/* Title bar, as on every dashboard window (components/dashboard/Ascii.tsx Term) */}
      <div className="flex items-center gap-2 border-b border-rim/70 bg-void/60 px-3 py-1.5 font-term text-[11px] text-dim">
        <span className="flex gap-1" aria-hidden><i className="h-2 w-2 rounded-full bg-rim" /><i className="h-2 w-2 rounded-full bg-rim" /><i className="h-2 w-2 rounded-full" style={{ background: "color-mix(in srgb, var(--ws) 60%, transparent)" }} /></span>
        <span className="truncate" aria-hidden>~{w.href}</span>
      </div>
      <div className={`flex flex-1 flex-col ${w.featured ? "lg:flex-row" : ""}`}>
      {/* The vignette is a small dark screen in either site theme: its pixel art is drawn for one. */}
      <div data-theme="dark" className={`ws-screen ${a.text.split(" ")[0]} bg-void/70 border-rim/70 ${w.featured ? "h-24 lg:h-auto lg:w-[46%] border-b lg:border-b-0 lg:border-r" : "h-[84px] border-b"} px-3 py-2.5`}>
        <Vignette id={w.id} progress={progress} />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h4 className="font-serif text-[17px] leading-tight text-bright">{w.name}</h4>
        <p className={`font-term text-[12px] leading-snug ${status.live ? "text-pale" : "text-dim"}`}>{status.text}</p>
        {progress !== null && progress > 0 && (
          <PixelBar value={Math.round(progress * 100)} max={100} tone={a.tone} height={4} segments={16} className="mt-1.5" label={`${w.name}: ${status.text}`} />
        )}
        <span className={`mt-auto pt-3 inline-flex items-center gap-1.5 font-term text-[11px] font-semibold uppercase tracking-[0.12em] ${a.text}`}>
          Open <Arrow />
        </span>
      </div>
      </div>
    </Link>
  );
}

/** The Workspaces section body: a labelled row per group. */
export default function Workspaces({ data }: { data: WorkspaceData }) {
  return (
    <div className="space-y-6">
      {WORKSPACE_GROUPS.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`ws-${g.id}`}>
          <h3 id={`ws-${g.id}`} className="mb-2.5 flex items-baseline gap-2">
            <span className={`font-term text-[13px] font-bold uppercase tracking-[0.14em] ${ACCENT[g.id].text}`}>{g.name}</span>
            <span className="font-term text-[12px] text-dim">{g.line}</span>
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WORKSPACES.filter((w) => w.group === g.id).map((w) => <WorkspaceCard key={w.id} w={w} data={data} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
