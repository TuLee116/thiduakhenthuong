import { requireAdmin } from "@/lib/auth";
import { guard } from "@/lib/page";

/** Điều hướng các mục Quản trị nằm trong menu dọc (src/config/nav.ts) */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await guard(requireAdmin());
  return <div className="space-y-4">{children}</div>;
}
