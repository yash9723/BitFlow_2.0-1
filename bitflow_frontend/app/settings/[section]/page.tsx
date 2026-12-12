/** app/settings/[section]/page.tsx — one settings section (components/settings/sections.tsx); unknown names 404. */
import { notFound } from "next/navigation";
import SettingsSectionView from "@/components/settings/sections";
import { SETTINGS_SECTIONS, isSettingsSection } from "@/lib/settings-index";

/** Only the known sections exist: anything else is a real 404 (status included), not a page that fails after it starts. */
export const dynamicParams = false;

export function generateStaticParams() {
  return SETTINGS_SECTIONS.map((s) => ({ section: s.id }));
}

export default function SettingsSectionPage({ params }: { params: { section: string } }) {
  if (!isSettingsSection(params.section)) notFound();
  return <SettingsSectionView section={params.section} />;
}
