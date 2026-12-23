import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { assertKpiEditor } from "@/server/services/kpi-access";
import { bchConfigSchema } from "@/server/kpi/bch-kpi";
import { BchEditor } from "./editor";
import { Help } from "@/components/page-intro";

export const dynamic = "force-dynamic";

/** Sửa mẫu KPI cá nhân theo chức danh trên web (lưu thành phiên bản mới) — BKS / quản trị Hệ quy chiếu */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  assertKpiEditor(await requireActor());
  const { id } = await params;
  const tpl = await prisma.bchKpiTemplate.findUnique({ where: { id } });
  if (!tpl) notFound();
  const cfg = bchConfigSchema.parse(tpl.config);
  return (
    <div className="space-y-3">
      <div className="text-sm"><Link href="/quan-tri/tieu-chi/mau-kpi" className="no-underline">← Mẫu KPI</Link></div>
      <h1 className="!mb-0">Sửa mẫu: {tpl.name} <span className="font-mono text-sm text-slate-500">({tpl.code})</span></h1>
      <p className="muted text-sm">Sửa tiêu chí từng chức danh — tổng trọng số mỗi chức danh = 100.</p>
      <Help items={[<>Sửa được nội dung, ĐVT, định mức / mục tiêu, trọng số, cách tính; thêm / bỏ tiêu chí.</>, <>Lưu tạo phiên bản mới — phiếu đã lập giữ bản cũ, điểm đã chấm không đổi.</>]} />
      <BchEditor baseId={tpl.id} baseName={tpl.name} initial={cfg} />
    </div>
  );
}
