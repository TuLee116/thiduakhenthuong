/**
 * ĐỀ XUẤT & ĐÁNH GIÁ (quy trình đại diện đơn vị):
 *  - Đại diện Cụm công trình chọn người đề xuất trong cụm → tạo phiếu KPI cá nhân theo chức danh, đại diện là Cấp 1;
 *    Cấp 2 = Ban Kiểm soát, Cấp 3 = Ban Lãnh đạo (theo vai trò).
 *  - KIÊM NHIỆM nhiều cụm: mỗi cụm 1 phần phiếu do đại diện cụm đó chấm, trọng số theo thời gian làm việc (lib/work-parts).
 *  - Đại diện Khối/Ban (văn phòng): phiếu tự luận tập thể + cá nhân (essay.ts).
 */
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { isSimPeriod, periodScope } from "@/lib/demo";
import { createBchSheets, parseBchConfig, syncBchWeights } from "./bch-kpi";
import { workParts } from "@/lib/work-parts";

/** Đơn vị mà người dùng là đại diện */
export async function myRepUnits(actor: Actor) {
  const reps = await prisma.unitRep.findMany({ where: { userId: actor.id } });
  const [sites, blocks] = await Promise.all([
    prisma.site.findMany({ where: { id: { in: reps.filter((r) => r.unit === "SITE").map((r) => r.unitId) } }, include: { location: true }, orderBy: { code: "asc" } }),
    prisma.block.findMany({ where: { id: { in: reps.filter((r) => r.unit === "BLOCK").map((r) => r.unitId) } }, orderBy: { code: "asc" } }),
  ]);
  return { sites, blocks };
}

/** Đợt đang chạy dùng KPI cá nhân theo chức danh (mới nhất trước) */
async function activePeriods(actor: Actor) {
  return prisma.period.findMany({
    where: { status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, OR: [{ bchKpiTemplateId: { not: null } }, { essayIndividualTemplateId: { not: null } }, { essayUnitTemplateId: { not: null } }, { siteKpiTemplateId: { not: null } }], ...periodScope(actor) },
    orderBy: { startDate: "desc" },
  });
}

export async function proposalBoard(actor: Actor) {
  const units = await myRepUnits(actor);
  const periods = await activePeriods(actor);
  const out = [];
  for (const p of periods) {
    const tpl = p.bchKpiTemplateId ? await prisma.bchKpiTemplate.findUnique({ where: { id: p.bchKpiTemplateId } }) : null;
    const cfg = tpl ? parseBchConfig(tpl.config) : null;
    const titleName = (no: number | null) => (no ? cfg?.titles.find((t) => t.no === no)?.name ?? null : null);
    const siteRows = [];
    for (const s of p.bchKpiTemplateId || p.siteKpiTemplateId ? units.sites : []) {
      // Người làm ở cụm: cụm chính, hoặc kiêm nhiệm 1 công trình thuộc cụm
      const members = await prisma.user.findMany({
        where: { OR: [{ siteId: s.id }, { projects: { some: { siteId: s.id } } }], active: true, deletedAt: null, isDemo: isSimPeriod(p), id: { not: actor.id } },
        select: { id: true, fullName: true, code: true, email: true, titleText: true, siteId: true, projectWeights: true, position: { select: { name: true, bchTitleNo: true } }, projects: { select: { id: true, code: true, name: true, siteId: true, site: { select: { code: true } } }, orderBy: { order: "asc" } } },
        orderBy: [{ position: { bchTitleNo: "asc" } }, { fullName: "asc" }],
      });
      const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId: p.id, userId: { in: members.map((m) => m.id) } }, select: { id: true, userId: true, siteId: true, status: true, assessorId: true, entries: { select: { stage: true } } } });
      const siteSheet = await prisma.siteKpiSheet.findFirst({ where: { periodId: p.id, siteId: s.id }, select: { id: true, status: true } });
      siteRows.push({
        site: { id: s.id, code: s.code, name: s.name, location: s.location.name }, siteSheet,
        members: members.map((m) => {
          const all = sheets.filter((x) => x.userId === m.id);
          const sh = all.find((x) => x.siteId === s.id) ?? (all.length === 1 && !all[0].siteId ? all[0] : undefined);
          const parts = workParts(m);
          const code = (siteId: string) => m.projects.find((x) => x.siteId === siteId)?.site.code ?? "";
          return {
            id: m.id, name: m.fullName, position: m.titleText || m.position.name, projects: m.projects.filter((x) => x.siteId === s.id).map((x) => x.code),
            titleNo: m.position.bchTitleNo, title: titleName(m.position.bchTitleNo),
            // Kiêm nhiệm nhiều cụm: phần của cụm này + các phần khác (trọng số theo thời gian làm việc)
            weight: parts.length > 1 ? parts.find((x) => x.siteId === s.id)?.weight ?? null : null,
            others: parts.length > 1 ? parts.filter((x) => x.siteId !== s.id).map((x) => ({ site: code(x.siteId), weight: x.weight, status: all.find((y) => y.siteId === x.siteId)?.status ?? null })) : [],
            sheet: sh ? { id: sh.id, status: sh.status, mine: sh.assessorId === actor.id, canWithdraw: sh.assessorId === actor.id && all.every((x) => x.status === EvalStatus.DRAFT && !x.entries.length) } : null,
          };
        }),
      });
    }
    // Văn phòng: Khối/Ban — phiếu tập thể + phiếu tự luận cá nhân
    const blockRows = [];
    for (const b of units.blocks) {
      const members = (p.essayIndividualTemplateId ? await prisma.user.findMany({
        where: { department: { blockId: b.id }, active: true, deletedAt: null, isDemo: isSimPeriod(p), id: { not: actor.id } },
        select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true, isDirect: true } } },
        orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }],
      }) : []);
      const sheets = await prisma.essaySheet.findMany({ where: { periodId: p.id, blockId: b.id }, select: { id: true, subjectType: true, subjectId: true, status: true, assessorId: true, entries: { select: { stage: true } } } });
      const sh = (type: string, id: string) => { const x = sheets.find((y) => y.subjectType === type && y.subjectId === id); return x ? { id: x.id, status: x.status, mine: x.assessorId === actor.id, canWithdraw: x.assessorId === actor.id && x.status === EvalStatus.DRAFT && !x.entries.length } : null; };
      blockRows.push({
        block: { id: b.id, code: b.code, name: b.name }, unitSheet: p.essayUnitTemplateId ? { enabled: true, sheet: sh("BLOCK", b.id) } : { enabled: false, sheet: null },
        individual: !!p.essayIndividualTemplateId,
        members: members.map((m) => ({ id: m.id, name: m.fullName, position: m.titleText || m.position.name, department: m.department.isDirect ? "Trực thuộc" : m.department.name, sheet: sh("USER", m.id) })),
      });
    }
    out.push({ period: { id: p.id, code: p.code, name: p.name, status: p.status, paused: p.paused, ready: true, bch: !!p.bchKpiTemplateId }, sites: siteRows, blocks: blockRows });
  }
  return { units: { sites: units.sites.map((s) => ({ id: s.id, code: s.code, name: s.name })), blocks: units.blocks.map((b) => ({ id: b.id, code: b.code, name: b.name })) }, periods: out };
}

/**
 * Đề xuất 1 người: tạo phiếu KPI chức danh. Kiêm nhiệm nhiều cụm → tạo đủ các phần còn thiếu, mỗi phần giao đại diện cụm đó
 * (người đề xuất nhận phần của cụm mình). Trọng số theo thời gian làm việc; chưa có thì chia đều, cập nhật sau được.
 */
export async function proposeBch(actor: Actor, periodId: string, userId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  if (!p.bchKpiTemplateId) throw invalid("Đợt chưa cấu hình KPI cá nhân theo chức danh — liên hệ quản trị");
  if (userId === actor.id) throw invalid("Không tự đề xuất & chấm chính mình");
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { position: true, projects: { select: { id: true, code: true, name: true, siteId: true }, orderBy: { order: "asc" } } } });
  if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
  const parts = workParts(u);
  if (!parts.length) throw invalid("Người này chưa có cụm / công trình làm việc");
  const reps = await prisma.unitRep.findMany({ where: { unit: "SITE", unitId: { in: parts.map((x) => x.siteId) } }, orderBy: { id: "asc" } });
  if (!reps.some((r) => r.userId === actor.id)) throw forbidden("Bạn không phải đại diện cụm của người này");
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const no = u.position.bchTitleNo;
  if (!no || !parseBchConfig(tpl.config).titles.some((t) => t.no === no)) throw invalid(`Chức vụ “${u.position.name}” chưa gắn chức danh KPI — quản trị gắn ở Hệ quy chiếu → KPI cá nhân theo chức danh`);
  const ids = await prisma.$transaction(async (tx) => {
    const have = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, siteId: true, titleNo: true, assessorId: true } });
    const todo = parts.filter((x) => !have.some((h) => h.siteId === x.siteId));
    if (!todo.length) throw conflict("Người này đã có phiếu trong đợt");
    const sites = await tx.site.findMany({ where: { id: { in: todo.map((x) => x.siteId) } }, select: { id: true, code: true, name: true } });
    const created = await createBchSheets(tx, p, userId, have[0]?.titleNo ?? no, todo.map((x) => {
      const rep = reps.find((r) => r.unitId === x.siteId && r.userId === actor.id) ?? reps.find((r) => r.unitId === x.siteId);
      if (!rep) { const st = sites.find((y) => y.id === x.siteId); throw invalid(`Cụm ${st?.code ?? ""} – ${st?.name ?? ""} chưa có đại diện — quản trị chọn đại diện trước khi đề xuất người kiêm nhiệm`); }
      return { siteId: x.siteId, weight: parts.length > 1 ? x.weight : null, assessorId: rep.userId };
    }));
    if (have.length) await syncBchWeights(tx, [userId]); // trước đây 1 phần (100%) → nay chia theo trọng số
    const all = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, assessorId: true, siteId: true, weight: true } });
    await audit({ actorId: actor.id, action: "proposal.bch_created", entityType: "BchKpiSheet", entityId: created[0], after: { userId, titleNo: no, parts: all.map((x) => ({ siteId: x.siteId, weight: x.weight === null ? null : Number(x.weight) })) } }, tx);
    return all;
  });
  return { id: (ids.find((x) => x.assessorId === actor.id) ?? ids[0]).id, parts: ids.length };
}

/** Bỏ đề xuất: người đề xuất bỏ cả các phần kiêm nhiệm — chỉ khi mọi phần còn nháp, chưa nhập gì */
export async function withdrawBch(actor: Actor, sheetId: string) {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id: sheetId } });
  if (!s) throw notFound();
  if (s.assessorId !== actor.id) throw forbidden();
  const all = await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, include: { entries: { select: { id: true } } } });
  if (all.some((x) => x.status !== EvalStatus.DRAFT || x.entries.length)) throw invalid("Phiếu (hoặc phần kiêm nhiệm ở cụm khác) đã nhập số liệu hoặc đã gửi — không bỏ đề xuất được");
  await prisma.bchKpiSheet.deleteMany({ where: { id: { in: all.map((x) => x.id) } } });
  await audit({ actorId: actor.id, action: "proposal.bch_withdrawn", entityType: "BchKpiSheet", entityId: sheetId, before: { userId: s.userId, parts: all.length } });
}

export async function isRepresentative(actor: Actor) {
  return (await prisma.unitRep.count({ where: { userId: actor.id } })) > 0;
}
