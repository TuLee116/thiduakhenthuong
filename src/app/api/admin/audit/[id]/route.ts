import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { prisma } from "@/lib/db";

/** Tải nguyên bản ghi nhật ký (JSON) — dùng cho bản ghi lớn không hiển thị hết trên trang (vd bản sao dữ liệu luồng cũ) */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  await requireAdmin("nhat-ky");
  const r = await prisma.auditLog.findUnique({ where: { id } });
  if (!r) throw notFound();
  return new Response(JSON.stringify(r, null, 1), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="nhat-ky-${r.action}-${r.id}.json"`, "Cache-Control": "no-store" },
  });
});
