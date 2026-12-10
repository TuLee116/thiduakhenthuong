/**
 * ĐỀ XUẤT & ĐÁNH GIÁ (quy trình đại diện đơn vị):
 *  - Đại diện Cụm công trình (BCH) chọn người đề xuất trong cụm → tạo phiếu KPI cá nhân theo chức danh,
 *    đại diện là Cấp 1; Cấp 2 = BKS mặc định của đợt; Cấp 3 = Lãnh đạo xác nhận (nếu đợt có).
 *  - Đại diện Khối/Ban (văn phòng): phiếu tập thể phòng ban; đánh giá cá nhân văn phòng (mẫu tự luận) — làm sau.
 */
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { isSimPeriod, periodScope } from "@/lib/demo";
import { createBchSheets, parseBchConfig } from "./bch-kpi";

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
      const members = await prisma.user.findMany({
        where: { siteId: s.id, active: true, deletedAt: null, isDemo: isSimPeriod(p), id: { not: actor.id } },
        select: { id: true, fullName: true, code: true, email: true, titleText: true, position: { select: { name: true, bchTitleNo: true } }, projects: { select: { code: true } } },
        orderBy: [{ position: { bchTitleNo: "asc" } }, { fullName: "asc" }],
      });
      const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId: p.id, userId: { in: members.map((m) => m.id) } }, select: { id: true, userId: true, status: true, assessorId: true, entries: { select: { stage: true } } } });
      const siteSheet = await prisma.siteKpiSheet.findFirst({ where: { periodId: p.id, siteId: s.id }, select: { id: true, status: true } });
      siteRows.push({
        site: { id: s.id, code: s.code, name: s.name, location: s.location.name }, siteSheet,
        members: members.map((m) => {
          const sh = sheets.find((x) => x.userId === m.id);
          return {
            id: m.id, name: m.fullName, position: m.titleText || m.position.name, projects: m.projects.map((x) => x.code),
            titleNo: m.position.bchTitleNo, title: titleName(m.position.bchTitleNo),
            sheet: sh ? { id: sh.id, status: sh.status, mine: sh.assessorId === actor.id, canWithdraw: sh.assessorId === actor.id && sh.status === EvalStatus.DRAFT && !sh.entries.length } : null,
          };
        }),
      });
    }
    // Văn phòng: Khối/Ban — phiếu tập thể + phiếu tự luận cá nhân
    const blockRows = [];
    for (const b of units.blocks) {
      const members = (p.essayIndividualTemplateId ? await prisma.user.findMany({
        where: { department: { blockId: b.id }, active: true, deletedAt: null, isDemo: isSimPeriod(p), id: { notIn: [actor.id, p.bchReviewerId ?? "", p.bchApproverId ?? ""] } },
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
    out.push({ period: { id: p.id, code: p.code, name: p.name, status: p.status, paused: p.paused, ready: !!p.bchReviewerId, bch: !!p.bchKpiTemplateId }, sites: siteRows, blocks: blockRows });
  }
  return { units: { sites: units.sites.map((s) => ({ id: s.id, code: s.code, name: s.name })), blocks: units.blocks.map((b) => ({ id: b.id, code: b.code, name: b.name })) }, periods: out };
}

async function assertRepOf(actor: Actor, siteId: string | null) {
  if (!siteId || !(await prisma.unitRep.findFirst({ where: { unit: "SITE", unitId: siteId, userId: actor.id } }))) throw forbidden("Bạn không phải đại diện cụm của người này");
}

/** Đề xuất 1 người: tạo phiếu KPI chức danh (đại diện = cấp 1) */
export async function proposeBch(actor: Actor, periodId: string, userId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  if (!p.bchKpiTemplateId || !p.bchReviewerId) throw invalid("Đợt chưa cấu hình KPI cá nhân theo chức danh / BKS cấp 2 — liên hệ quản trị");
  if (userId === actor.id) throw invalid("Không tự đề xuất & chấm chính mình");
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { position: true } });
  if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
  await assertRepOf(actor, u.siteId);
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const no = u.position.bchTitleNo;
  if (!no || !parseBchConfig(tpl.config).titles.some((t) => t.no === no)) throw invalid(`Chức vụ “${u.position.name}” chưa gắn chức danh KPI — quản trị gắn ở Hệ quy chiếu → KPI cá nhân theo chức danh`);
  if (userId === p.bchReviewerId || userId === p.bchApproverId) throw invalid("Người này là BKS / Lãnh đạo duyệt của đợt — không đề xuất được");
  const sheetId = await prisma.$transaction(async (tx) => {
    if (await tx.bchKpiSheet.findFirst({ where: { periodId, userId } })) throw conflict("Người này đã có phiếu trong đợt");
    await tx.bchKpiAssignment.upsert({
      where: { periodId_userId: { periodId, userId } },
      create: { periodId, userId, titleNo: no, siteId: u.siteId, assessorId: actor.id, reviewerId: p.bchReviewerId!, approverId: p.bchApproverId },
      update: { titleNo: no, siteId: u.siteId, assessorId: actor.id, reviewerId: p.bchReviewerId!, approverId: p.bchApproverId },
    });
    await createBchSheets(tx, p, [userId]);
    const s = await tx.bchKpiSheet.findFirstOrThrow({ where: { periodId, userId }, select: { id: true } });
    await audit({ actorId: actor.id, action: "proposal.bch_created", entityType: "BchKpiSheet", entityId: s.id, after: { userId, titleNo: no } }, tx);
    return s.id;
  });
  return { id: sheetId };
}

/** Bỏ đề xuất: chỉ phiếu của mình, còn nháp, chưa nhập gì */
export async function withdrawBch(actor: Actor, sheetId: string) {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id: sheetId }, include: { entries: true } });
  if (!s) throw notFound();
  if (s.assessorId !== actor.id) throw forbidden();
  if (s.status !== EvalStatus.DRAFT || s.entries.length) throw invalid("Phiếu đã nhập số liệu hoặc đã gửi — không bỏ đề xuất được");
  await prisma.$transaction([
    prisma.bchKpiSheet.delete({ where: { id: sheetId } }),
    prisma.bchKpiAssignment.deleteMany({ where: { periodId: s.periodId, userId: s.userId } }),
  ]);
  await audit({ actorId: actor.id, action: "proposal.bch_withdrawn", entityType: "BchKpiSheet", entityId: sheetId, before: { userId: s.userId } });
}

export async function isRepresentative(actor: Actor) {
  return (await prisma.unitRep.count({ where: { userId: actor.id } })) > 0;
}
