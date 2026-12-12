/** app/admin/users/page.tsx — the Users section (its own folder because /admin/users/[id] lives beside it). */
import AdminSectionView from "@/components/admin/AdminSectionView";
import { requireSection } from "@/lib/admin-page";

export default async function AdminUsersPage() {
  const user = await requireSection("users");
  return <AdminSectionView section="users" role={user.role} />;
}
