/**
 * Mẫu KPI mặc định (đợt mới tạo trên giao diện tự chọn) + sửa trực tiếp mẫu KPI cá nhân theo chức danh (B5…).
 * Sửa mẫu = tạo phiên bản mới (mã gốc-Rn): phiếu đã lập giữ bản cũ; "thay bản gốc" → ẩn bản gốc, đợt đang soạn thảo dùng bản mới.
 */
import { PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { bchConfigSchema, type BchConfig } from "@/server/kpi/bch-kpi";
import { assertKpiEditor } from "./kpi-access";

export type TplKind = "site" | "bch" | "block";

/** Mẫu mặc định đang hoạt động của 3 loại KPI */
export async function defaultTemplateIds() {
  const [site, bch, block] = await Promise.all([
    prisma.siteKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { id: true } }),
    prisma.bchKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { id: true } }),
    prisma.blockKpiTemplate.findFirst({ where: { isDefault: true, active: true }, select: { id: true } }),
  ]);
  return { siteKpiTemplateId: site?.id ?? null, bchKpiTemplateId: bch?.id ?? null, blockKpiTemplateId: block?.id ?? null };
}

/** Đặt 1 mẫu làm mặc định (bỏ mặc định các mẫu khác cùng loại) */
export async function setTemplateDefault(actor: Actor, kind: TplKind, id: string) {
  assertKpiEditor(actor);
  await prisma.$transaction(async (tx) => {
    const t = kind === "site" ? await tx.siteKpiTemplate.findUnique({ where: { id } }) : kind === "bch" ? await tx.bchKpiTemplate.findUnique({ where: { id } }) : await tx.blockKpiTemplate.findUnique({ where: { id } });
    if (!t) throw notFound("Không tìm thấy mẫu KPI");
    if (!t.active) throw invalid("Mẫu đang ẩn — hiện mẫu trước khi đặt mặc định");
    if (kind === "site") { await tx.siteKpiTemplate.updateMany({ data: { isDefault: false } }); await tx.siteKpiTemplate.update({ where: { id }, data: { isDefault: true } }); }
    else if (kind === "bch") { await tx.bchKpiTemplate.updateMany({ data: { isDefault: false } }); await tx.bchKpiTemplate.update({ where: { id }, data: { isDefault: true } }); }
    else { await tx.blockKpiTemplate.updateMany({ data: { isDefault: false } }); await tx.blockKpiTemplate.update({ where: { id }, data: { isDefault: true } }); }
  });
  await audit({ actorId: actor.id, action: "kpi_template.default", entityType: kind === "site" ? "SiteKpiTemplate" : kind === "bch" ? "BchKpiTemplate" : "BlockKpiTemplate", entityId: id });
  return { ok: true };
}

/** Kiểm tra cấu hình KPI cá nhân: hợp lệ, mỗi chức danh tổng trọng số = 100, số thứ tự tiêu chí không trùng */
export function checkBchConfig(raw: unknown) {
  const r = bchConfigSchema.safeParse(raw);
  if (!r.success) return { ok: false, issues: r.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`), config: null };
  const issues: string[] = [];
  for (const t of r.data.titles) {
    const w = Math.round(t.criteria.reduce((a, c) => a + c.weight, 0) * 1e6) / 1e6;
    if (w !== 100) issues.push(`Chức danh ${t.no}. ${t.name}: tổng trọng số ${w} (phải bằng 100)`);
    const nos = t.criteria.map((c) => c.no);
    if (new Set(nos).size !== nos.length) issues.push(`Chức danh ${t.no}: trùng số thứ tự tiêu chí`);
    for (const c of t.criteria) {
      if (!c.name.trim()) issues.push(`Chức danh ${t.no}, tiêu chí ${c.no}: thiếu nội dung`);
      if (c.weight <= 0) issues.push(`Chức danh ${t.no}, tiêu chí ${c.no}: trọng số phải > 0`);
    }
  }
  return { ok: issues.length === 0, issues, config: issues.length ? null : r.data };
}

/** Danh sách thay đổi so với bản gốc (tên, ĐVT, định mức, trọng số, cách tính, N/A, hướng dẫn) */
function bchChanges(a: BchConfig, b: BchConfig) {
  const out: string[] = [];
  for (const t of b.titles) {
    const o = a.titles.find((x) => x.no === t.no);
    if (!o) { out.push(`Thêm chức danh ${t.no}`); continue; }
    for (const c of t.criteria) {
      const oc = o.criteria.find((x) => x.no === c.no);
      if (!oc) { out.push(`${t.no}.${c.no}: thêm tiêu chí`); continue; }
      for (const k of ["name", "unit", "norm", "normPerProject", "weight", "method", "allowNa", "maxValue", "zeroAt", "hint", "group"] as const)
        if (JSON.stringify(oc[k] ?? null) !== JSON.stringify(c[k] ?? null)) out.push(`${t.no}.${c.no} ${k}: ${JSON.stringify(oc[k] ?? null)} → ${JSON.stringify(c[k] ?? null)}`);
    }
    for (const oc of o.criteria) if (!t.criteria.some((x) => x.no === oc.no)) out.push(`${t.no}.${oc.no}: bỏ tiêu chí`);
  }
  return out;
}

/** Sửa trực tiếp mẫu KPI cá nhân: dryRun = chỉ kiểm tra; không thì ghi phiên bản mới */
export async function saveBchTemplateDirect(actor: Actor, baseId: string, raw: unknown, opts: { name: string; replace: boolean; dryRun: boolean }) {
  assertKpiEditor(actor);
  const base = await prisma.bchKpiTemplate.findUnique({ where: { id: baseId } });
  if (!base) throw notFound("Không tìm thấy mẫu KPI cá nhân");
  const chk = checkBchConfig(raw);
  const changes = chk.config ? bchChanges(bchConfigSchema.parse(base.config), chk.config) : [];
  if (opts.dryRun) return { ok: chk.ok, issues: chk.issues, changes };
  if (!chk.config) throw invalid(`Còn lỗi: ${chk.issues.slice(0, 3).join("; ")}`);
  if (!changes.length) throw invalid("Không có thay đổi nào so với mẫu gốc");
  const name = opts.name.trim();
  if (!name || name.length > 120) throw invalid("Tên phiên bản mới: 1–120 ký tự");
  const root = base.code.replace(/-R\d+$/, "");
  const existing = await prisma.bchKpiTemplate.findMany({ where: { code: { startsWith: root } }, select: { code: true } });
  const code = `${root}-R${Math.max(1, ...existing.map((e) => Number(/-R(\d+)$/.exec(e.code)?.[1] ?? 1))) + 1}`;
  const created = await prisma.$transaction(async (tx) => {
    const t = await tx.bchKpiTemplate.create({ data: { code, name, config: { ...chk.config!, code, name } as object } });
    let moved = 0;
    if (opts.replace) {
      await tx.bchKpiTemplate.update({ where: { id: baseId }, data: { active: false, isDefault: false } });
      if (base.isDefault) await tx.bchKpiTemplate.update({ where: { id: t.id }, data: { isDefault: true } });
      moved = (await tx.period.updateMany({ where: { bchKpiTemplateId: baseId, status: PeriodStatus.DRAFT }, data: { bchKpiTemplateId: t.id, version: { increment: 1 } } })).count;
    }
    return { id: t.id, code, moved };
  });
  await audit({ actorId: actor.id, action: "kpi_template.edited", entityType: "BchKpiTemplate", entityId: created.id, after: { from: base.code, code, name, replace: opts.replace, changes: changes.slice(0, 200) } });
  return { ...created, changes: changes.length };
}
