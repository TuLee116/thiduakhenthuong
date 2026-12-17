/**
 * Chọn cụm công trình được CHẤM KPI TẬP THỂ (Giải Tập thể Công trình). Cụm bỏ chọn chỉ đánh giá cá nhân
 * (KPI cá nhân theo chức danh giữ nguyên). Đợt đang chạy: cụm mới chọn có đại diện → tạo phiếu KPI cụm ngay;
 * cụm bỏ chọn: phiếu (nếu có) được ẩn khỏi danh sách / tổng hợp, chọn lại thì hiện lại đủ số liệu.
 */
import { randomUUID } from "crypto";
import { PeriodStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canAdmin, type Actor } from "@/lib/auth";
import { forbidden } from "@/lib/errors";
import { BY_ROLE } from "@/lib/levels";
import { siteKpiConfigSchema } from "@/server/kpi/site-kpi";
import { canEditKpi } from "./kpi-access";

export const canPickClusterSites = (a: Actor) => canEditKpi(a) || canAdmin(a, "to-chuc");
export const clusterSitesSchema = z.object({ ids: z.array(z.string()).max(2000) });

export async function clusterSiteOptions() {
  const sites = await prisma.site.findMany({ where: { active: true, isDemo: false }, orderBy: { code: "asc" }, include: { location: { select: { name: true } } } });
  const reps = new Set((await prisma.unitRep.findMany({ where: { unit: "SITE", unitId: { in: sites.map((s) => s.id) } }, select: { unitId: true } })).map((r) => r.unitId));
  return sites.map((s) => ({ id: s.id, code: s.code, name: s.name, location: s.location.name, on: s.clusterKpi, rep: reps.has(s.id) }));
}

export async function setClusterKpiSites(a: Actor, input: { ids: string[] }) {
  if (!canPickClusterSites(a)) throw forbidden("Chỉ Ban Kiểm soát / quản trị chọn cụm chấm KPI tập thể");
  const on = new Set(clusterSitesSchema.parse(input).ids);
  const sites = await prisma.site.findMany({ where: { active: true, isDemo: false }, include: { location: { select: { name: true } } } });
  const turnOn = sites.filter((s) => on.has(s.id) && !s.clusterKpi);
  const turnOff = sites.filter((s) => !on.has(s.id) && s.clusterKpi);
  let created = 0;
  const noRep: string[] = [];
  await prisma.$transaction(async (tx) => {
    if (turnOn.length) await tx.site.updateMany({ where: { id: { in: turnOn.map((s) => s.id) } }, data: { clusterKpi: true } });
    if (turnOff.length) await tx.site.updateMany({ where: { id: { in: turnOff.map((s) => s.id) } }, data: { clusterKpi: false } });
    // Đợt đang chạy có KPI cụm: tạo phiếu cho cụm mới chọn (chưa có phiếu, có đại diện)
    const periods = await tx.period.findMany({ where: { isDemo: false, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, siteKpiTemplateId: { not: null } } });
    const reps = await tx.unitRep.findMany({ where: { unit: "SITE", unitId: { in: turnOn.map((s) => s.id) } }, orderBy: { id: "asc" } });
    for (const p of periods) {
      const tpl = await tx.siteKpiTemplate.findUniqueOrThrow({ where: { id: p.siteKpiTemplateId! } });
      const config = siteKpiConfigSchema.parse(tpl.config);
      const have = new Set((await tx.siteKpiSheet.findMany({ where: { periodId: p.id, siteId: { in: turnOn.map((s) => s.id) } }, select: { siteId: true } })).map((x) => x.siteId));
      for (const s of turnOn) {
        if (have.has(s.id)) continue;
        const r = reps.find((x) => x.unitId === s.id);
        if (!r) { if (!noRep.includes(`${s.code} – ${s.name}`)) noRep.push(`${s.code} – ${s.name}`); continue; }
        await tx.siteKpiAssignment.deleteMany({ where: { periodId: p.id, siteId: s.id } });
        await tx.siteKpiAssignment.create({ data: { periodId: p.id, siteId: s.id, preparerId: r.userId, checkerId: BY_ROLE, finalizerId: BY_ROLE } });
        await tx.siteKpiSheet.create({ data: {
          id: randomUUID(), periodId: p.id, siteId: s.id, config, preparerId: r.userId, checkerId: BY_ROLE, finalizerId: BY_ROLE,
          snapshot: { code: s.code, name: s.name, location: s.location.name, template: { code: tpl.code, name: tpl.name } },
        } });
        created++;
      }
    }
    await audit({ actorId: a.id, action: "site.cluster_kpi_set", entityType: "Site", entityId: null, after: { on: turnOn.map((s) => s.code), off: turnOff.map((s) => s.code), created, noRep } }, tx);
  }, { timeout: 120_000 });
  return { on: turnOn.length, off: turnOff.length, created, noRep };
}
