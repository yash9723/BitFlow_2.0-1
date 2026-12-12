/** app/admin/[section]/page.tsx — one console section (lib/admin-sections.ts); unknown names 404. */
import AdminSectionView from "@/components/admin/AdminSectionView";
import { requireSection } from "@/lib/admin-page";
import { ADMIN_SECTIONS, isAdminSection } from "@/lib/admin-sections";
import { notFound } from "next/navigation";

export const dynamicParams = false;

export function generateStaticParams() {
  return ADMIN_SECTIONS.filter((s) => s.id !== "overview" && s.id !== "users").map((s) => ({ section: s.id }));
}

export default async function AdminSectionPage({ params }: { params: { section: string } }) {
  if (!isAdminSection(params.section)) notFound();
  const user = await requireSection(params.section);
  return <AdminSectionView section={params.section} role={user.role} />;
}
