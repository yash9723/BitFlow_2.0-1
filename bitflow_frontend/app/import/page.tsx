/** app/import/page.tsx — a file from the browser extension's "Open in BitFlow" button, or the code from the live chip, opened in the Sandbox after a yes. */
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ImportToSandbox from "@/components/ImportToSandbox";
import { pageMeta } from "@/lib/site";

export const metadata = { ...pageMeta("/import", "Open in the Sandbox",
  "Open a Verilog or VHDL file from GitHub or GitLab in BitFlow's Sandbox."), robots: { index: false } };

export default function ImportPage({ searchParams }: { searchParams: { from?: string } }) {
  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-2xl mx-auto px-6 pt-14 pb-20">
        <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">{searchParams.from === "live" ? "Live chip" : searchParams.from === "bug" ? "Famous bugs" : "Browser extension"}</p>
        <h1 className="mt-2 mb-6 font-serif text-[36px] leading-tight text-bright">Open in the Sandbox</h1>
        <ImportToSandbox />
      </div>
      <SiteFooter />
    </main>
  );
}
