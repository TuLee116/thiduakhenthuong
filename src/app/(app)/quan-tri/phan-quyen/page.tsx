import { requireAdmin } from "@/lib/auth";
import { adminPage } from "@/lib/page";
import { listAdminGrants } from "@/server/services/admin-perms";
import { ADMIN_MODULES } from "@/config/admin-modules";
import GrantEditor from "./editor";

export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await adminPage(requireAdmin("owner"));
  if (!a) return null;
  const rows = await listAdminGrants(a);
  return (
    <>
      <div>
        <h1>Phân quyền quản trị</h1>
        <p className="muted">Chỉ <b>chủ hệ thống</b> mở được trang này. Chủ hệ thống luôn có toàn quyền. Người khác chỉ thấy và mở được đúng các mục được tick (cả trang lẫn thao tác). Thay đổi áp dụng ở lần đăng nhập sau của người đó; mọi thay đổi được ghi nhật ký.</p>
      </div>
      <GrantEditor rows={rows} modules={ADMIN_MODULES.map((m) => ({ key: m.key, label: m.label }))} />
    </>
  );
}
