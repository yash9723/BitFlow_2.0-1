/**
 * app/settings/layout.tsx — /settings: every account setting in numbered sections (lib/settings-index.ts), each at
 * its own URL. Signed-in only; the frame is components/settings/SettingsShell.tsx.
 */
import type { Metadata } from "next";
import AuthGate from "@/components/AuthGate";
import SettingsShell from "@/components/settings/SettingsShell";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate><SettingsShell>{children}</SettingsShell></AuthGate>;
}
