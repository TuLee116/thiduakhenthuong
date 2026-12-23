import Link from "next/link";
import { prisma } from "@/lib/db";
import { canAdmin, requireActor } from "@/lib/auth";
import { assertKpiEditor } from "@/server/services/kpi-access";
import { KpiTemplateEditor, type TplRow } from "./editor";
import { PageIntro } from "@/components/page-intro";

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
      <PageIntro title="Mẫu KPI" lead="Cụm công trình · Cá nhân theo chức danh · Khối văn phòng. Bấm ✎ Sửa để sửa thẳng trên bảng rồi Lưu."
        help={[
          <><b>★ Mặc định:</b> đợt mới tự chọn mẫu này (đổi được ở bước cấu hình đợt). Ban Kiểm soát và quản trị Hệ quy chiếu sửa được.</>,
          <>Sửa được nội dung, hạn mức, điểm chuẩn, trọng số, thêm / bỏ tiêu chí. Hệ thống tự kiểm tra tổng điểm, mã trùng trước khi lưu.</>,
          <>Mỗi lần lưu tạo phiên bản mới: phiếu đã lập giữ bản cũ; đợt đang soạn thảo tự dùng bản mới. Sửa bằng file: nút <b>Excel ▾</b>.</>,
          <>Cách tính mới (công thức chưa có) cần bổ sung phần mềm.</>,
        ]} />
      <KpiTemplateEditor title="KPI tập thể Cụm công trình" rows={rows("site", site)} />
      <KpiTemplateEditor title="KPI cá nhân theo chức danh (Ban chỉ huy công trường)" rows={rows("bch", bch)} />
      <KpiTemplateEditor title="KPI tập thể Khối / Phòng / Ban văn phòng" rows={rows("block", block)} />
    </div>
  );
}
