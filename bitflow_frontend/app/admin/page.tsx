/** app/admin/page.tsx — the console's first page: Overview (components/admin/AdminSectionView.tsx). */
import AdminSectionView from "@/components/admin/AdminSectionView";
import { requireSection } from "@/lib/admin-page";

export default async function AdminHome() {
  const user = await requireSection("overview");
  return <AdminSectionView section="overview" role={user.role} />;
}
