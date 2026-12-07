"use client";

import { useEffect, useRef, useState } from "react";
import { unseenBadges } from "@/lib/pixel/rewards";
import { useCelebrate } from "@/components/pixel/CelebrationProvider";
import Link from "next/link";
import AuthGate from "@/components/AuthGate";
import { useAuth } from "../../hooks/useAuth";
import { ACADEMY_TOPIC_META } from "@/lib/academy-meta";
import { loadAcademyProgress } from "@/lib/academy-progress-storage";
import { DESIGN_STORAGE_KEY } from "@/hooks/useSimulation";
import type { ProfileData } from "@/lib/profile";
import { GuardianPanel } from "@/components/ConsentGate";
import SiteHeader from "@/components/SiteHeader";
import AnnouncementStrip from "@/components/AnnouncementStrip";
import { LESSONS_SYNCED } from "@/lib/lesson-sync";
import Today from "@/components/dashboard/Today";
import AsciiChips from "@/components/AsciiChips";
import { AsciiActivity, FirstSteps, SolveLog, StatusReadout, StudioMenu } from "@/components/dashboard/Ascii";
import { firstSteps, showFirstSteps } from "@/lib/dashboard";
import { usePrefs } from "@/hooks/usePrefs";
import { dashLayout, dashString } from "@/lib/prefs";
import LayoutEditor from "@/components/dashboard/LayoutEditor";

/** Before the layout pref, "Hide" on first steps was remembered here (this browser only); still honoured. */
const STEPS_KEY = "bitflow_first_steps_hidden";
import Workspaces from "@/components/dashboard/WorkspaceCard";
import FollowingFeed from "@/components/dashboard/FollowingFeed";
import InviteCard from "@/components/dashboard/InviteCard";
import type { DailyInfo } from "@/lib/dashboard";


/* ── Bitzy — the BitFlow chip mascot, reused from the login page.
   Same idle wiggle / cursor tracking / petting-glow / blink / click-jump
   behavior. The password-only states (shy, wrong-password shake) don't
   apply here and are intentionally left out. ── */
const BITZY_THOUGHTS = [
  "Let's rock today 🚀",
  "Why wait? Let's bang — start now.",
  "One problem at a time.",
  "Ready when you are.",
  "Let's build something today.",
];

function BitzyMascot({ username }: { username: string }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const mascotRef = useRef<SVGGElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const [jumping, setJumping] = useState(false);
  const [petted, setPetted] = useState(false);
  const pettedRef = useRef(false);
  const [blinking, setBlinking] = useState(false);
  const [thoughtIdx, setThoughtIdx] = useState(0);
  const [thoughtVisible, setThoughtVisible] = useState(true);

  useEffect(() => {
    const id = setInterval(() => {
      setThoughtVisible(false);
      setTimeout(() => {
        setThoughtIdx((i) => (i + 1) % BITZY_THOUGHTS.length);
        setThoughtVisible(true);
      }, 400);
    }, 4800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setBlinking(true);
      setTimeout(() => setBlinking(false), 160);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const panel = panelRef.current;
      const mascot = mascotRef.current;
      const eyes = eyesRef.current;
      const glow = glowRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();

      if (glow) {
        const px = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const py = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
        const pctX = (px / rect.width) * 100;
        const pctY = (py / rect.height) * 100;
        glow.style.background = `radial-gradient(circle 220px at ${pctX.toFixed(1)}% ${pctY.toFixed(1)}%, rgb(var(--bf-phosphor) / .16), transparent 70%)`;
      }

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;

      const isPetted = dist < 95;
      if (isPetted !== pettedRef.current) {
        pettedRef.current = isPetted;
        setPetted(isPetted);
      }

      const clamped = Math.min(dist, 260);
      const ratio = clamped / 260;

      if (mascot) {
        const bx = (dx / dist) * ratio * 13;
        const by = (dy / dist) * ratio * 11;
        const rot = (dx / dist) * ratio * 6;
        mascot.setAttribute("transform", `translate(${bx.toFixed(1)},${by.toFixed(1)}) rotate(${rot.toFixed(1)} 100 100)`);
      }
      if (eyes) {
        const nx = (dx / dist) * ratio * 11;
        const ny = (dy / dist) * ratio * 9;
        eyes.setAttribute("transform", `translate(${nx.toFixed(1)},${ny.toFixed(1)})`);
      }
    }
    document.addEventListener("mousemove", onMove);
    return () => document.removeEventListener("mousemove", onMove);
  }, []);

  const triggerJump = () => {
    setJumping(true);
    setTimeout(() => setJumping(false), 550);
  };

  const eyesClosed = petted || blinking;

  return (
    <div
      ref={panelRef}
      onClick={triggerJump}
      onContextMenu={(e) => {
        e.preventDefault();
        triggerJump();
      }}
      className="relative flex flex-col items-center justify-center cursor-pointer select-none pt-16 pb-4"
    >
      <style>{`
        @keyframes bf_jump   { 0% { transform: translateY(0); } 35% { transform: translateY(-30px); } 55% { transform: translateY(-30px); } 100% { transform: translateY(0); } }
        @keyframes bf_wiggle { 0%,100% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } }
        @keyframes bf_wag    { 0%,100% { transform: rotate(-26deg); } 50% { transform: rotate(26deg); } }
      `}</style>

      <div
        ref={glowRef}
        className="absolute inset-0 pointer-events-none [mask-image:radial-gradient(closest-side,black_55%,transparent)]"
        style={{ background: "radial-gradient(circle 200px at 50% 42%, rgb(var(--bf-phosphor) / .14), transparent 70%)" }}
      />
      {/* pedestal glow — a grounded halo the mascot appears to stand on */}
      <div
        className="absolute left-1/2 top-[62%] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{
          width: "220px",
          height: "90px",
          background: "radial-gradient(ellipse 50% 50% at 50% 50%, rgb(var(--bf-phosphor) / .35), rgb(var(--bf-phosphor) / .08) 60%, transparent 80%)",
          filter: "blur(6px)",
        }}
      />

      <div className="relative">{/* no idle float: the ASCII chips are the page's one moving thing at rest */}
        {/* thought bubble — subtle, cycling; centred above the head so it fits any column */}
        <div
          className="absolute -top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none transition-opacity duration-400"
          style={{ opacity: thoughtVisible ? 1 : 0 }}
        >
          <div className="relative bg-pit/70 backdrop-blur-sm border border-phosphor/20 rounded-xl px-3 py-2 whitespace-nowrap">
            <span className="text-[11px] text-pale">{BITZY_THOUGHTS[thoughtIdx]}</span>
          </div>
          <span className="absolute -bottom-2 left-[calc(50%-2px)] w-2.5 h-2.5 rounded-full bg-pit/70 border border-phosphor/20" />
          <span className="absolute -bottom-4 left-[calc(50%+6px)] w-1.5 h-1.5 rounded-full bg-pit/60 border border-phosphor/15" />
        </div>

        <svg
          data-theme="dark"   /* Bitzy is a dark chip in either site theme, outlined in the accent */
          viewBox="0 0 200 200"
          style={{ animation: jumping ? "bf_jump 0.5s cubic-bezier(0.34,1.56,0.64,1)" : "none" }}
          className={`relative w-[140px] h-[140px] transition-[filter] duration-300 ${
            petted ? "drop-shadow-[0_0_36px_rgb(var(--bf-phosphor-glow)/0.9)] scale-105" : "drop-shadow-[0_0_10px_rgb(var(--bf-phosphor)/0.25)]"
          }`}
        >
          <g ref={mascotRef} style={{ transition: "transform .15s ease-out" }}>
            <g
              style={{
                transformOrigin: "130px 66px",
                transformBox: "view-box",
                animation: jumping ? "bf_wag 0.14s ease-in-out infinite" : "none",   // no idle wiggle: the ASCII chips are the page's one moving thing
              }}
            >
              <path d="M128,66 L124,50 L131,40" fill="none" className="stroke-phosphor" strokeWidth={4} strokeLinecap="round" />
              <circle cx={131} cy={38} r={5} className="fill-phosphor" />
            </g>

            <rect x={34} y={80} width={14} height={8} rx={1} className="fill-phosphor" opacity={0.55} />
            <rect x={34} y={112} width={14} height={8} rx={1} className="fill-phosphor" opacity={0.55} />
            <rect x={152} y={80} width={14} height={8} rx={1} className="fill-phosphor" opacity={0.55} />
            <rect x={152} y={112} width={14} height={8} rx={1} className="fill-phosphor" opacity={0.55} />

            <path d="M78,64 H122 L152,80 V132 L122,148 H78 L48,132 V80 Z" fill="#0d0e11" className="stroke-phosphor" strokeWidth={3} />
            <path d="M92,90 H108 L120,98 V114 L108,122 H92 L80,114 V98 Z" style={{ fill: "rgb(var(--bf-phosphor) / .06)", stroke: "rgb(var(--bf-phosphor) / .35)" }} strokeWidth={1.5} />

            <g ref={eyesRef}>
              <g style={{ opacity: eyesClosed ? 0 : 1, transition: "opacity .25s" }}>
                <line x1={82} y1={96} x2={98} y2={112} className="stroke-phosphor" strokeWidth={5} strokeLinecap="round" />
                <line x1={82} y1={112} x2={98} y2={96} className="stroke-phosphor" strokeWidth={5} strokeLinecap="round" />
                <rect x={107} y={93} width={15} height={22} rx={3} className="fill-phosphor" />
              </g>
              <g style={{ opacity: eyesClosed ? 1 : 0, transition: "opacity .25s" }}>
                <line x1={80} y1={104} x2={100} y2={104} className="stroke-phosphor" strokeWidth={7} strokeLinecap="round" />
                <line x1={106} y1={104} x2={124} y2={104} className="stroke-phosphor" strokeWidth={7} strokeLinecap="round" />
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div className="w-[130px] h-[20px] rounded-full bg-phosphor/35 blur-[16px] -mt-1 pointer-events-none" />

      <div className="relative mt-2 text-center">
        <div className="text-[13px] text-bright font-semibold">Hey {username}!! 👋</div>
        <div className="text-xs text-phosphor tracking-wide mt-0.5">Greetings from Bitzy</div>
      </div>
    </div>
  );
}

/* ── Activity heatmap: the last `weeks` weeks, one column per week ──── */
function buildCompactWeeks(activity: Record<string, number>, span = 39) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (span * 7 - 1));
  const startDow = start.getDay();
  start.setDate(start.getDate() - startDow);

  const weeks: { key: string; count: number }[][] = [];
  let cursor = new Date(start);
  let week: { key: string; count: number }[] = [];
  while (cursor <= today) {
    const key = cursor.toISOString().slice(0, 10);
    week.push({ key, count: activity[key] || 0 });
    if (cursor.getDay() === 6) {
      weeks.push(week);
      week = [];
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (week.length) weeks.push(week);
  return weeks;
}


/* ── Footer ────────────────────────────────────────────────────────── */
function DashboardFooter() {
  return (
    <footer className="relative z-10 border-t border-rim/50 mt-auto">
      <div className="max-w-[1400px] mx-auto px-6 py-10 flex flex-col items-center gap-5 text-center">
        <div className="flex items-center gap-3">
          <span className="text-[11px] tracking-[0.14em] text-bright uppercase">Follow us</span>
          <a
            href="https://chat.whatsapp.com/EDj3tTHgefx1BXI95E0bPF"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="WhatsApp"
            className="w-8 h-8 rounded-full bg-white text-[#07080a] flex items-center justify-center hover:-translate-y-0.5 transition-transform"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.48 1.32 5L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.02c-.24.68-1.4 1.3-1.93 1.36-.5.06-1.05.09-3.14-.65-2.64-1.02-4.34-3.7-4.47-3.87-.13-.17-1.07-1.42-1.07-2.71s.68-1.93.92-2.19c.24-.26.53-.32.7-.32.18 0 .35 0 .5.01.16.01.38-.06.6.46.24.56.8 1.95.87 2.09.07.14.11.31.02.5-.09.19-.13.31-.27.47-.13.16-.28.36-.4.48-.13.13-.27.28-.12.55.16.27.7 1.16 1.51 1.88 1.04.93 1.92 1.22 2.19 1.36.27.13.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.22.6-.13.24.09 1.53.72 1.79.85.27.13.44.2.51.31.06.12.06.65-.18 1.33z" />
            </svg>
          </a>
          <a
            href="https://www.instagram.com/bitflow__official?igsh=MWxtZDA0aHpiZnByMw=="
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="w-8 h-8 rounded-full bg-white text-[#07080a] flex items-center justify-center hover:-translate-y-0.5 transition-transform"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </a>
          <a
            href="https://www.linkedin.com/company/bitflow-vlsi-community/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn"
            className="w-8 h-8 rounded-full bg-white text-[#07080a] flex items-center justify-center hover:-translate-y-0.5 transition-transform"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.03-1.85-3.03-1.85 0-2.14 1.45-2.14 2.94v5.66H9.36V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.59 0 4.25 2.37 4.25 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
            </svg>
          </a>
        </div>

        <nav className="flex gap-6 text-[11px] tracking-[0.14em] text-bright uppercase" aria-label="Site">
          <Link href="/about" className="hover:text-phosphor transition-colors">About</Link>
          <Link href="/privacy" className="hover:text-phosphor transition-colors">Privacy</Link>
          <Link href="/terms" className="hover:text-phosphor transition-colors">Terms</Link>
        </nav>

        <div className="text-[11px] text-bright">© 2026 BitFlow. All rights reserved.</div>

        <div className="text-[11px] tracking-[0.14em] text-bright uppercase">
          Designed by <b className="text-phosphor">Naviel Advanced Engineering &amp; Technology</b>
        </div>
      </div>
    </footer>
  );
}

/* ── Types for fetched data ──────────────────────────────────────── */
type ProfileStats = Pick<ProfileData, "totalXp" | "activity" | "totalActiveDays" | "maxStreak" | "totalSolved" | "totalProblems" | "recentAC" | "tracks" | "badges" | "skills" | "credentials">;
type Daily = DailyInfo;

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h2 className="font-term text-[14px] lowercase text-bright"><span className="text-phosphor" aria-hidden>&gt; </span>{children}</h2>
      {action}
    </div>
  );
}




function DashboardContent() {
  const { user, logout } = useAuth();
  const celebrate = useCelebrate();
  // undefined = loading, null = unavailable
  const [stats, setStats] = useState<ProfileStats | null | undefined>(undefined);
  const [daily, setDaily] = useState<Daily | null | undefined>(undefined);
  const [needsRecoveryCode, setNeedsRecoveryCode] = useState(false);
  const [sandboxModule, setSandboxModule] = useState<string | null>(null);
  const [academy, setAcademy] = useState<{ done: number; total: number; lastTitle: string | null; lastSlug: string | null }>({
    done: 0,
    total: ACADEMY_TOPIC_META.length,
    lastTitle: null,
    lastSlug: null,
  });

  useEffect(() => {
    const load = () => {
      fetch("/api/profile")
        .then((r) => r.json())
        .then((json) => {
          setStats(json?.user ? json : null);
          // Badges earned since this browser last showed them get their moment now.
          if (json?.user?.id && Array.isArray(json.badges)) {
            try { celebrate(...unseenBadges(json.user.id, json.badges, window.localStorage)); } catch { /* storage blocked */ }
          }
        })
        .catch(() => setStats(null));

      const p = loadAcademyProgress();
      const lastTopic = p.lastVisited ? ACADEMY_TOPIC_META.find((t) => t.slug === p.lastVisited) : undefined;
      setAcademy({
        done: p.completedTopics.length,
        total: ACADEMY_TOPIC_META.length,
        lastTitle: lastTopic?.title ?? null,
        lastSlug: lastTopic?.slug ?? null,
      });
    };
    load();
    window.addEventListener(LESSONS_SYNCED, load);   // the account's progress arrives a moment later
    try {
      const draft = JSON.parse(localStorage.getItem(DESIGN_STORAGE_KEY) ?? "null");
      setSandboxModule(typeof draft === "string" ? /\bmodule\s+(\w+)/.exec(draft)?.[1] ?? null : null);
    } catch { /* no draft or storage blocked */ }

    fetch("/api/auth/recovery-code")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setNeedsRecoveryCode(d?.hasCode === false))
      .catch(() => {});
    fetch("/api/daily")
      .then((r) => r.json())
      .then((json) => {
        const p = json?.problem;
        setDaily(p ? {
          title:        p.title,
          href:         p.href,
          level:        p.learningLevel,
          bonusXp:      json.bonusXp,
          claimedToday: json.claimedToday,
          streak:       json.streak ?? 0,
          freezes:      json.freezes ?? 0,
        } : null);
      })
      .catch(() => setDaily(null));
    return () => window.removeEventListener(LESSONS_SYNCED, load);
  }, []);

  const name = user?.username || "there";
  const weeks = buildCompactWeeks(stats?.activity ?? {});
  const dash = stats === undefined ? "…" : "–";
  const lab = stats?.tracks.find((t) => t.id === "board-lab");
  // The reader's section order and hidden sections (lib/prefs.ts dash, components/dashboard/LayoutEditor.tsx).
  const [prefs, setPrefs] = usePrefs();
  const layout = dashLayout(prefs.dash);
  const [editing, setEditing] = useState(false);
  // A new account's first steps replace the readout until they're done or hidden.
  const steps = firstSteps({ daily, sandboxModule, academyDone: academy.done, solved: stats?.totalSolved ?? 0 });
  const [legacyHidden, setLegacyHidden] = useState(false);
  useEffect(() => { try { setLegacyHidden(localStorage.getItem(STEPS_KEY) === "1"); } catch { /* storage blocked */ } }, []);
  const stepsHidden = legacyHidden || layout.find((s) => s.id === "steps")!.hidden;
  const setLayout = (dash: string) => {
    if (!dashLayout(dash).find((s) => s.id === "steps")!.hidden && legacyHidden) {   // shown again: forget the old flag too
      setLegacyHidden(false);
      try { localStorage.removeItem(STEPS_KEY); } catch { /* storage blocked */ }
    }
    setPrefs({ dash });
  };
  const hideSteps = () => setLayout(dashString(layout.map((s) => (s.id === "steps" ? { ...s, hidden: true } : s))));
  const firstRun = !!stats && !stepsHidden && showFirstSteps(steps, stats.totalSolved);

  const sections: Record<string, React.ReactNode> = {
    today: (
      <section key="today">
        <SectionTitle>Today</SectionTitle>
        <Today daily={daily} resume={{ academy, lab: lab ? { solved: lab.solved, total: lab.total } : null, sandboxModule }} tracks={stats?.tracks}
               onXp={(xp) => setStats((s) => (s ? { ...s, totalXp: s.totalXp + xp } : s))} />
      </section>
    ),
    workspaces: (
      <section key="workspaces">
        <SectionTitle>Workspaces</SectionTitle>
        <Workspaces data={{
          academy: { done: academy.done, total: academy.total },
          lab: lab ? { solved: lab.solved, total: lab.total } : null,
          sandboxModule,
          solved: stats ? { done: stats.totalSolved, total: stats.totalProblems } : null,
          skills: stats ? { levelled: stats.skills.filter((k) => k.level || k.assessed).length, credentials: stats.credentials.length } : null,
        }} />
      </section>
    ),
    studio: (
      <section key="studio">
        <SectionTitle>Design Studio</SectionTitle>
        <StudioMenu />
      </section>
    ),
    activity: (
      <section key="activity" className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <AsciiActivity weeks={weeks} activeDays={stats ? stats.totalActiveDays : null} maxStreak={stats ? stats.maxStreak : null} loading={stats === undefined} />
        <SolveLog recent={stats ? stats.recentAC : null} loading={stats === undefined} />
      </section>
    ),
    following: (
      <section key="following">
        <SectionTitle>Following</SectionTitle>
        <FollowingFeed />
      </section>
    ),
    // Adults only: the card renders nothing otherwise.
    invite: <InviteCard key="invite" title={<SectionTitle>Invite</SectionTitle>} streak={daily?.streak ?? 0} />,
  };

  return (
    <div className="relative min-h-screen bg-void text-bright overflow-hidden flex flex-col">
      {/* The sign-in page's drifting ASCII chips, behind the greeting, fading out before the dense sections */}
      <AsciiChips className="absolute inset-x-0 top-0 h-[115vh] opacity-50 [mask-image:linear-gradient(to_bottom,black_35%,transparent)]" direction={35} density={0.7} detail={2} size={1.3} />

      {/* Nav */}
      <SiteHeader />

      <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
        <GuardianPanel />
        <AnnouncementStrip />
        {needsRecoveryCode && user?.hasPassword !== false && (   /* Google/GitHub-only accounts have no password to recover */
          <Link href="/settings/account#recovery" className="block rounded-xl border border-warn/40 bg-warn/5 px-4 py-3 text-[12px] text-warn hover:bg-warn/10 transition-colors">
            Save a recovery code so you can reset your password if you forget it. Settings → Account and security →
          </Link>
        )}

        {/* ── Greeting, headline numbers and Bitzy ─────────────────── */}
        <section className="grid gap-6 lg:grid-cols-[1fr_300px] items-center">
          <div>
            <h1 className="font-pixel text-4xl md:text-5xl leading-[1.05] text-bright">Hello, {name}.</h1>
            <p className="mt-2 mb-5 font-term text-[14px] text-ghost">What will you go for today?</p>
            {firstRun ? <FirstSteps steps={steps} onHide={hideSteps} />
              : <StatusReadout stats={stats} streak={daily ? daily.streak : null} freezes={daily?.freezes ?? 0} />}
          </div>
          <BitzyMascot username={name} />
        </section>

        {/* ── The reader's sections, in their order: Today, Workspaces, Design Studio, Activity, Following, Invite ── */}
        {editing
          ? <LayoutEditor dash={prefs.dash} onChange={setLayout} onClose={() => setEditing(false)} />
          : <div className="flex justify-end -my-4"><button type="button" onClick={() => setEditing(true)} className="font-term text-[11px] text-dim hover:text-bright">Edit layout</button></div>}
        {layout.filter((s) => !s.hidden && s.id in sections).map((s) => sections[s.id])}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGate>
      <DashboardContent />
    </AuthGate>
  );
}
