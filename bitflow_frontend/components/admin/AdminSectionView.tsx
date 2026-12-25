"use client";
/**
 * components/admin/AdminSectionView.tsx — one console section: its title and the panel(s) that make it up, loaded
 * only when opened. Which sections a role sees is lib/admin-sections.ts; each page checks it on the server too.
 */
import dynamic from "next/dynamic";
import { SectionHead } from "./AdminShell";
import { Card, Loading, Panel, btnQuiet } from "./ui";
import { ADMIN_SECTIONS, type AdminSectionId } from "@/lib/admin-sections";
import { can } from "@/lib/admin-rules";

const loading = () => <Loading what="section" />;
const AdminOverview = dynamic(() => import("./AdminOverview"), { loading });
const ActivityFeed  = dynamic(() => import("./ActivityFeed"), { loading });
const AdminUsers    = dynamic(() => import("./AdminUsers"), { loading });
const ReportsAdmin  = dynamic(() => import("./ReportsAdmin"), { loading });
const RepoCommentsAdmin = dynamic(() => import("./ReportsAdmin").then((m) => m.RepoCommentsAdmin), { loading });
const ProblemComments   = dynamic(() => import("./ModerationAdmin").then((m) => m.ProblemComments), { loading });
const ContentAdmin  = dynamic(() => import("./ContentAdmin"), { loading });
const AdminProblems = dynamic(() => import("./AdminProblems"), { loading });
const ContestsAdmin = dynamic(() => import("@/components/ContestsAdmin"), { loading });
const AdminAnnouncements = dynamic(() => import("./AdminAnnouncements"), { loading });
const MessagesAdmin = dynamic(() => import("./MessagesAdmin"), { loading });
const FeedbackAdmin = dynamic(() => import("./FeedbackAdmin"), { loading });
const AnalyticsAdmin = dynamic(() => import("@/components/AnalyticsAdmin"), { loading });
const Newcomers = dynamic(() => import("./Newcomers"), { loading });
const AuditAdmin    = dynamic(() => import("./AuditAdmin"), { loading });
const AdminSystem   = dynamic(() => import("./AdminSystem"), { loading });

const EXPORTS = [
  { label: "Submissions (JSONL)", href: "/api/admin/export?dataset=submissions&format=jsonl" },
  { label: "Submissions (JSON)", href: "/api/admin/export?dataset=submissions&format=json" },
  { label: "Everything (JSON)", href: "/api/admin/export?dataset=all&format=json" },
  { label: "JSONL with waveforms", href: "/api/admin/export?dataset=submissions&format=jsonl&includeWaveforms=true" },
];

function body(section: AdminSectionId, role: string) {
  switch (section) {
    case "overview": return <AdminOverview />;
    case "activity": return <ActivityFeed />;
    case "users": return <AdminUsers />;
    case "reports": return (
      <div className="space-y-6">
        <Panel><ReportsAdmin /></Panel>
        <div className="grid xl:grid-cols-2 gap-6">
          <Card title="Problem discussions" subtitle="Comments on problems: reported, hidden or recent"><ProblemComments /></Card>
          <Panel><RepoCommentsAdmin /></Panel>
        </div>
      </div>
    );
    case "content": return <ContentAdmin canCerts={can(role, "certificates")} />;
    case "problems": return <AdminProblems />;
    case "contests": return <Panel><ContestsAdmin /></Panel>;
    case "announcements": return <AdminAnnouncements />;
    case "messages": return <MessagesAdmin />;
    case "feedback": return <FeedbackAdmin />;
    case "analytics": return (
      <div className="space-y-6">
        <Newcomers />
        <Panel><AnalyticsAdmin /></Panel>
        <Card title="Data exports" subtitle="For analysis or model training. Passwords are never exported, and each download is in the audit trail.">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {EXPORTS.map((e) => <a key={e.href} href={e.href} download className={btnQuiet}>{e.label}</a>)}
          </div>
        </Card>
      </div>
    );
    case "audit": return <AuditAdmin />;
    case "system": return <AdminSystem />;
  }
}

export default function AdminSectionView({ section, role }: { section: AdminSectionId; role: string }) {
  const s = ADMIN_SECTIONS.find((x) => x.id === section)!;
  return (
    <>
      <SectionHead title={s.label} intro={s.hint} />
      {body(section, role)}
    </>
  );
}
