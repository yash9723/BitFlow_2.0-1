/** app/settings/[section]/page.tsx — one settings section (components/settings/sections.tsx); unknown names 404. */
import { notFound } from "next/navigation";
import SettingsSectionView from "@/components/settings/sections";
import { SETTINGS_SECTIONS, isSettingsSection } from "@/lib/settings-index";

export function generateStaticParams() {
  return SETTINGS_SECTIONS.map((s) => ({ section: s.id }));
}

export default function SettingsSectionPage({ params }: { params: { section: string } }) {
  if (!isSettingsSection(params.section)) notFound();
  return <SettingsSectionView section={params.section} />;
}
