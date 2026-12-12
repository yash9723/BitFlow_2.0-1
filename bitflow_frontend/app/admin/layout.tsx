// The staff console is checked here, on the server, before any of it renders: signed-out visitors go to
// sign-in, everyone who isn't staff (lib/admin-rules.ts) to their dashboard. Each section page checks its own
// permission, and every /api/admin route checks again.
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-utils";
import { isStaff } from "@/lib/admin-rules";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (!isStaff(user.role)) redirect("/dashboard");
  return <AdminShell role={user.role} username={user.username}>{children}</AdminShell>;
}
