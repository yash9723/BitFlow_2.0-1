import { GATED } from "@/lib/site";
import SiteHeader from "@/components/SiteHeader";
import AuthGate from "@/components/AuthGate";

export const metadata = {
  ...GATED,
  title: "Tokens and the CLI",
  description: "Personal access tokens for the bitflow CLI and CI: run lint, testbenches, CDC, synthesis and timing on BitFlow from any repo.",
};

export default function TokensLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <div className="min-h-screen bg-void text-bright">
        <SiteHeader />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">{children}</main>
      </div>
    </AuthGate>
  );
}
