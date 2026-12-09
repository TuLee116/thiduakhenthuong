import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { buildTemplate } from "@/server/services/importExcel";

/** ?ds=1 → danh sách CBNV đang hoạt động (để sửa rồi nhập lại, cập nhật theo email); mặc định → file mẫu trống */
export const GET = route(async (req) => {
  const a = await requireAdmin();
  const withUsers = new URL(req.url).searchParams.get("ds") === "1";
  const buf = await buildTemplate(withUsers);
  if (withUsers) await audit({ actorId: a.id, action: "import.export_users", entityType: "User", entityId: null });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${withUsers ? "danh-sach-cbnv" : "mau-nhap-cbnv"}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
});
