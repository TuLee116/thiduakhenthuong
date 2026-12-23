import { route } from "@/lib/http";
import { formFile } from "@/lib/body";
import { invalid } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth";
import { commitSiteImport, previewSiteImport } from "@/server/services/site-import";

/** Nhập Cụm công trình + Công trình từ file Excel: ?commit=1 để áp dụng, không có = xem trước · ?retire=1 ngừng dùng cụm không có trong file */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const file = await formFile(req, 5);
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw invalid("Chỉ nhận file .xlsx");
  const buf = Buffer.from(await file.arrayBuffer());
  const q = new URL(req.url).searchParams;
  // retire=1: ngừng dùng mọi cụm không có trong file · retire=MÃ1,MÃ2: chỉ các cụm đó · drop=1: xoá cả phiếu KPI cụm đã có số liệu
  const r = q.get("retire") ?? "";
  const opt = { codes: r === "1" ? ("all" as const) : r.split(",").map((x) => x.trim()).filter(Boolean), dropData: q.get("drop") === "1" };
  return q.get("commit") === "1" ? commitSiteImport(a, buf, file.name, opt) : previewSiteImport(a, buf, opt);
});
