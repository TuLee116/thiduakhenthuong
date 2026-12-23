import { requireAdmin } from "@/lib/auth";
import { adminPage } from "@/lib/page";
import { listAdminGrants } from "@/server/services/admin-perms";
import { ADMIN_MODULES } from "@/config/admin-modules";
import GrantEditor from "./editor";
import { PageIntro } from "@/components/page-intro";

export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await adminPage(requireAdmin("owner"));
  if (!a) return null;
  const rows = await listAdminGrants(a);
  return (
    <>
      <div>
        <PageIntro title="Phân quyền quản trị" lead="Tick mục quản trị cho từng người — họ chỉ thấy và thao tác đúng các mục được tick."
          help={[<>Chỉ chủ hệ thống mở được trang này và luôn có toàn quyền.</>, <>Thay đổi áp dụng ở lần đăng nhập sau của người đó; mọi thay đổi được ghi nhật ký.</>]} />
      </div>
      <GrantEditor rows={rows} modules={ADMIN_MODULES.map((m) => ({ key: m.key, label: m.label }))} />
    </>
  );
}
