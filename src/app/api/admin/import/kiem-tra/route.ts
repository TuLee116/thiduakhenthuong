import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { dataCheckExcel } from "@/server/services/data-check";

/** Excel rà soát dữ liệu: trang 1 đúng mẫu nhập CBNV (sửa rồi nhập lại ở bước 1), các trang sau là chi tiết */
export const GET = route(async () => {
  const a = await requireAdmin();
  const buf = await dataCheckExcel(a);
  await audit({ actorId: a.id, action: "import.export_users", entityType: "User", entityId: null });
  return new Response(new Uint8Array(buf), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="kiem-tra-du-lieu.xlsx"', "Cache-Control": "no-store",
  } });
});
