import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { assertKpiEditor } from "@/server/services/kpi-access";
import { getTemplateConfig, BLOCK_METHOD_TEXT, BLOCK_PARAMS, PCT_PARAMS } from "@/server/services/kpi-template-excel";
import { SITE_KPI_METHODS } from "@/server/kpi/site-kpi";
import { BLOCK_GROUPS } from "@/server/kpi/block-kpi";
import { DirectEditor } from "./direct-editor";

export const dynamic = "force-dynamic";

/** Sửa mẫu KPI cụm / Khối trực tiếp trên web (lưu thành phiên bản mới) */
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; id?: string }> }) {
  const a = await requireActor();
  assertKpiEditor(a);
  const sp = await searchParams;
  const kind = sp.kind === "block" ? "block" : "site";
  const t = await getTemplateConfig(a, kind, sp.id ?? "");
  return (
    <div className="space-y-3">
      <div className="text-sm"><Link href="/quan-tri/tieu-chi/mau-kpi" className="no-underline">← Mẫu KPI cụm / Khối</Link></div>
      <h1 className="!mb-0">Sửa mẫu: {t.name} <span className="font-mono text-sm text-slate-500">({t.code})</span></h1>
      <DirectEditor kind={kind} baseId={t.id} baseName={t.name} initial={t.config}
        siteMethods={SITE_KPI_METHODS} blockMethods={BLOCK_METHOD_TEXT} blockGroups={BLOCK_GROUPS}
        blockParams={BLOCK_PARAMS} pctParams={[...PCT_PARAMS]} />
    </div>
  );
}
