import Link from "next/link";
import { prisma } from "@/lib/db";
import { canAdmin, requireActor } from "@/lib/auth";
import { assertKpiEditor } from "@/server/services/kpi-access";
import { KpiTemplateEditor, type TplRow } from "./editor";

export const dynamic = "force-dynamic";

/** Quản trị tự sửa mẫu KPI cụm công trình / KPI Khối văn phòng bằng Excel (tạo phiên bản mới, không sửa đè) */
export default async function Page() {
  const actor = await requireActor();
  assertKpiEditor(actor);
  const sel = { id: true, code: true, name: true, active: true, isDefault: true, createdAt: true, _count: { select: { periods: true } } } as const;
  const [site, bch, block] = await Promise.all([
    prisma.siteKpiTemplate.findMany({ orderBy: { createdAt: "asc" }, select: sel }),
    prisma.bchKpiTemplate.findMany({ orderBy: { createdAt: "asc" }, select: sel }),
    prisma.blockKpiTemplate.findMany({ orderBy: { createdAt: "asc" }, select: sel }),
  ]);
  const rows = (k: TplRow["kind"], xs: typeof site): TplRow[] => xs.map((t) => ({ kind: k, id: t.id, code: t.code, name: t.name, active: t.active, isDefault: t.isDefault, periods: t._count.periods, created: t.createdAt.toISOString() }));
  return (
    <div className="space-y-4">
      {canAdmin(actor, "tieu-chi") && <div className="text-sm"><Link href="/quan-tri/tieu-chi" className="no-underline">← Hệ quy chiếu</Link></div>}
      <h1 className="!mb-0">Mẫu KPI — Cụm công trình · Cá nhân theo chức danh · Khối văn phòng</h1>
      <div className="card text-sm space-y-1">
        <p><b>★ Mặc định</b>: đợt mới tạo tự chọn mẫu này (đổi được ở bước cấu hình đợt). Ban Kiểm soát (Cấp 2) và quản trị Hệ quy chiếu sửa được mẫu.</p>
        <p>Bấm <b>✎ Sửa</b> → sửa thẳng trên bảng (nội dung, hạn mức, điểm chuẩn, trọng số; thêm / bỏ tiêu chí) → <b>Lưu</b>. Hệ thống tự kiểm tra tổng điểm, mã trùng trước khi cho lưu.</p>
        <p className="text-slate-600">Mỗi lần lưu tạo phiên bản mới: phiếu đã lập giữ nguyên bản cũ, điểm đã chấm không đổi; đợt đang soạn thảo tự dùng bản mới. Vẫn có thể sửa bằng file (nút <b>Excel ▾</b>). Muốn thêm <b>cách tính mới</b> (công thức chưa có) cần bổ sung phần mềm.</p>
      </div>
      <KpiTemplateEditor title="KPI tập thể Cụm công trình" rows={rows("site", site)} />
      <KpiTemplateEditor title="KPI cá nhân theo chức danh (Ban chỉ huy công trường)" rows={rows("bch", bch)} />
      <KpiTemplateEditor title="KPI tập thể Khối / Phòng / Ban văn phòng" rows={rows("block", block)} />
    </div>
  );
}
