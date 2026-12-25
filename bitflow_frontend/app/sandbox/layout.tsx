/**
 * app/sandbox/layout.tsx — metadata and access for the Sandbox. Using it needs an account: the page is a client component behind
 * AuthGate. A visitor gets a page about it instead (components/sandbox/SandboxWindow.tsx), server-rendered so it can be found.
 */
import SandboxWindow, { SANDBOX_ABOUT } from "@/components/sandbox/SandboxWindow";
import { getSessionUser } from "@/lib/auth-utils";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/sandbox", "Sandbox: an online Verilog simulator that goes to a chip", SANDBOX_ABOUT);

export default async function Layout({ children }: { children: React.ReactNode }) {
  return (await getSessionUser()) ? children : <SandboxWindow />;
}
