/** app/admin/users/[id]/page.tsx — one account for staff: who they are, what they did, and what staff can do. */
import UserDetail from "@/components/admin/UserDetail";
import { requireSection } from "@/lib/admin-page";

export default async function AdminUserPage({ params }: { params: { id: string } }) {
  const user = await requireSection("users");
  return <UserDetail id={params.id} role={user.role} meId={user.id} />;
}
