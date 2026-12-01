import SiteHeader from "@/components/SiteHeader";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/ask", "Ask BitStorm: answers about Verilog and chip design",
  "Ask about Verilog, digital logic, timing or chip design and get a short answer that cites BitFlow's articles, Academy chapters and your own BitStorm measurements.");

export default function AskLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">{children}</main>
    </div>
  );
}
