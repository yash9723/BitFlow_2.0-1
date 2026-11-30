import { GATED } from "@/lib/site";
import SiteHeader from "@/components/SiteHeader";
import AuthGate from "@/components/AuthGate";

export const metadata = {
  ...GATED,
  title: "Verified skills",
  description: "Skill levels from graded problems, timed assessments, and signed credentials anyone can verify.",
};

export default function SkillsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <div className="min-h-screen bg-void text-bright">
        <SiteHeader />
        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">{children}</main>
      </div>
    </AuthGate>
  );
}
