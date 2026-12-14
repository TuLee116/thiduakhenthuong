import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { KpiTemplateEditor, type TplRow } from "./editor";

export const dynamic = "force-dynamic";

/** Quản trị tự sửa mẫu KPI cụm công trình / KPI Khối văn phòng bằng Excel (tạo phiên bản mới, không sửa đè) */
export default async function Page() {
  await requireAdmin("tieu-chi");
  const [site, block] = await Promise.all([
    prisma.siteKpiTemplate.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, active: true, createdAt: true, _count: { select: { periods: true } } } }),
    prisma.blockKpiTemplate.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, active: true, createdAt: true, _count: { select: { periods: true } } } }),
  ]);
  const rows = (k: "site" | "block", xs: typeof site): TplRow[] => xs.map((t) => ({ kind: k, id: t.id, code: t.code, name: t.name, active: t.active, periods: t._count.periods, created: t.createdAt.toISOString() }));
  return (
    <div className="space-y-4">
      <div className="text-sm"><Link href="/quan-tri/tieu-chi" className="no-underline">← Hệ quy chiếu</Link></div>
      <h1 className="!mb-0">Mẫu KPI cụm công trình & KPI Khối văn phòng</h1>
      <div className="card text-sm space-y-1">
        <p><b>Cách sửa theo yêu cầu Lãnh đạo / Hội đồng:</b></p>
        <ol className="ml-5 list-decimal space-y-0.5">
          <li>Bấm <b>Tải Excel</b> ở mẫu đang dùng.</li>
          <li>Sửa trên file: hạn mức / mục tiêu, điểm chuẩn, trọng số, câu chữ, hướng dẫn; thêm dòng = thêm tiêu chí, xóa dòng = bỏ tiêu chí (xem sheet “Hướng dẫn”).</li>
          <li>Bấm <b>Tải lên bản sửa</b> → hệ thống kiểm tra (tổng điểm, mã trùng, cách tính) và liệt kê <b>từng thay đổi</b> để rà soát.</li>
          <li>Đặt tên phiên bản (vd “V10 – điều chỉnh theo Hội đồng 12/2026”) → <b>Ghi phiên bản mới</b>.</li>
        </ol>
        <p className="text-slate-600">Không sửa đè: đợt đã mở / phiếu đã lập giữ nguyên bản cũ, điểm đã chấm không đổi. Đợt đang soạn thảo chọn mẫu ở <Link href="/quan-tri/dot-xet">Quản trị → Đợt xét</Link> (chọn “Thay bản gốc” thì đợt soạn thảo tự chuyển sang bản mới). Muốn thêm <b>cách tính mới</b> (công thức chưa có) cần bổ sung phần mềm.</p>
      </div>
      <KpiTemplateEditor title="KPI tập thể Cụm công trình" rows={rows("site", site)} />
      <KpiTemplateEditor title="KPI tập thể Khối / Phòng / Ban văn phòng" rows={rows("block", block)} />
    </div>
  );
}
