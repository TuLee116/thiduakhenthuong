/**
 * ĐỀ XUẤT & ĐÁNH GIÁ:
 *  - CÁ NHÂN: người chấm chỉ thấy & chấm CBNV được PHÂN CÔNG cho mình (Quản trị → Nhập Excel → Phân công chấm).
 *    CBNV công trường (có cụm) → phiếu KPI cá nhân theo chức danh; CBNV văn phòng → phiếu tự luận cá nhân.
 *    Kiêm nhiệm trong 1 cụm: 2–3 người chấm cùng chấm CHUNG 1 phiếu (ai lập phiếu trước, người kia vẫn thấy và chấm tiếp).
 *    Kiêm nhiệm NHIỀU CỤM: mỗi cụm 1 phần phiếu có trọng số theo thời gian làm việc (lib/work-parts); người chấm từng phần =
 *    người được phân công làm / đại diện ở cụm đó → không ai khớp: đại diện cụm → vẫn không: mọi người được phân công.
 *  - TẬP THỂ: đại diện Cụm (phiếu KPI cụm) / đại diện Khối-Ban (phiếu tập thể phòng ban) như cũ.
 *  - Cấp 2 = Ban Kiểm soát, Cấp 3 = Ban Lãnh đạo (theo vai trò).
 */
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { isSimPeriod, periodScope } from "@/lib/demo";
import { createBchSheets, parseBchConfig, syncBchWeights, type BchPart } from "./bch-kpi";
import { isAssessor } from "@/lib/levels";
import { assignedUserIds, isAssigned, planBchParts } from "./assignments";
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
  // CBNV được phân công cho mình: công trường (có cụm) → nhóm theo cụm; văn phòng → nhóm theo Khối/Ban
  const mineIds = await assignedUserIds(actor.id); // gồm cả chính mình nếu file phân công ghi tự chấm
  const assigned = await prisma.user.findMany({ where: { id: { in: mineIds }, active: true, deletedAt: null }, select: { id: true, isDemo: true, siteId: true, department: { select: { blockId: true } } } });
  const siteIdsAll = [...new Set([...units.sites.map((s) => s.id), ...assigned.filter((u) => u.siteId).map((u) => u.siteId!)])];
  const blockIdsAll = [...new Set([...units.blocks.map((b) => b.id), ...assigned.map((u) => u.department.blockId)])];
  const [sitesAll, blocksAll] = await Promise.all([
    prisma.site.findMany({ where: { id: { in: siteIdsAll } }, include: { location: true }, orderBy: { code: "asc" } }),
    prisma.block.findMany({ where: { id: { in: blockIdsAll } }, orderBy: { code: "asc" } }),
  ]);
  const repSite = new Set(units.sites.map((s) => s.id)), repBlock = new Set(units.blocks.map((b) => b.id));
  const out = [];
  for (const p of periods) {
    // CBNV công trường chấm bằng KPI chức danh khi đợt có; đợt không có → chấm bằng phiếu tự luận cá nhân như văn phòng
    const bySite = (u: (typeof assigned)[number]) => !!u.siteId && !!p.bchKpiTemplateId;
    const tpl = p.bchKpiTemplateId ? await prisma.bchKpiTemplate.findUnique({ where: { id: p.bchKpiTemplateId } }) : null;
    const cfg = tpl ? parseBchConfig(tpl.config) : null;
    const titleName = (no: number | null) => (no ? cfg?.titles.find((t) => t.no === no)?.name ?? null : null);
    const siteRows = [];
    for (const s of p.bchKpiTemplateId || p.siteKpiTemplateId ? sitesAll : []) {
      const ids = assigned.filter((u) => bySite(u) && u.siteId === s.id && u.isDemo === isSimPeriod(p)).map((u) => u.id);
      if (!ids.length && !repSite.has(s.id)) continue;
      const members = await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, fullName: true, code: true, email: true, titleText: true, siteId: true, projectWeights: true, position: { select: { name: true, bchTitleNo: true } }, projects: { select: { id: true, code: true, name: true, siteId: true, site: { select: { code: true } } }, orderBy: { order: "asc" } } },
        orderBy: [{ position: { bchTitleNo: "asc" } }, { fullName: "asc" }],
      });
      const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId: p.id, userId: { in: members.map((m) => m.id) } }, select: { id: true, userId: true, siteId: true, status: true, assessorId: true, assessorIds: true, entries: { select: { stage: true } } } });
      const siteSheet = repSite.has(s.id) ? await prisma.siteKpiSheet.findFirst({ where: { periodId: p.id, siteId: s.id }, select: { id: true, status: true } }) : null;
      siteRows.push({
        site: { id: s.id, code: s.code, name: s.name, location: s.location.name }, siteSheet,
        members: members.map((m) => {
          const all = sheets.filter((x) => x.userId === m.id);
          const sh = all.find((x) => isAssessor(actor, x)) ?? all.find((x) => x.siteId === s.id) ?? all[0];
          const parts = workParts(m);
          const code = (siteId: string) => m.projects.find((x) => x.siteId === siteId)?.site.code ?? "";
          return {
            id: m.id, name: m.fullName, position: m.titleText || m.position.name, projects: m.projects.map((x) => x.code),
            titleNo: m.position.bchTitleNo, title: titleName(m.position.bchTitleNo),
            // Kiêm nhiệm nhiều cụm: các phần (cụm · trọng số · trạng thái); "mine" = phần mình chấm
            parts: parts.length > 1 ? parts.map((x) => { const y = all.find((z) => z.siteId === x.siteId); return { site: code(x.siteId), weight: x.weight, status: y?.status ?? null, mine: !!y && isAssessor(actor, y) }; }) : [],
            sheet: sh ? { id: sh.id, status: sh.status, mine: isAssessor(actor, sh), canWithdraw: isAssessor(actor, sh) && all.every((x) => x.status === EvalStatus.DRAFT && !x.entries.length) } : null,
          };
        }),
      });
    }
    // Văn phòng: Khối/Ban — phiếu tập thể + phiếu tự luận cá nhân
    const blockRows = [];
    for (const b of blocksAll) {
      const ids = assigned.filter((u) => !bySite(u) && u.department.blockId === b.id && u.isDemo === isSimPeriod(p)).map((u) => u.id);
      if (!ids.length && !repBlock.has(b.id)) continue;
      const members = (p.essayIndividualTemplateId ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true, isDirect: true } } },
        orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }],
      }) : []);
      const sheets = await prisma.essaySheet.findMany({ where: { periodId: p.id, OR: [{ subjectType: "USER", subjectId: { in: ids } }, { subjectType: "BLOCK", subjectId: b.id }] }, select: { id: true, subjectType: true, subjectId: true, status: true, assessorId: true, assessorIds: true, entries: { select: { stage: true } } } });
      const sh = (type: string, id: string) => { const x = sheets.find((y) => y.subjectType === type && y.subjectId === id); return x ? { id: x.id, status: x.status, mine: isAssessor(actor, x), canWithdraw: isAssessor(actor, x) && x.status === EvalStatus.DRAFT && !x.entries.length } : null; };
      blockRows.push({
        block: { id: b.id, code: b.code, name: b.name }, unitSheet: p.essayUnitTemplateId && repBlock.has(b.id) ? { enabled: true, sheet: sh("BLOCK", b.id) } : { enabled: false, sheet: null },
        individual: !!p.essayIndividualTemplateId,
        members: members.map((m) => ({ id: m.id, name: m.fullName, position: m.titleText || m.position.name, department: m.department.isDirect ? "Trực thuộc" : m.department.name, sheet: sh("USER", m.id) })),
      });
    }
    out.push({ period: { id: p.id, code: p.code, name: p.name, status: p.status, paused: p.paused, ready: true, bch: !!p.bchKpiTemplateId }, sites: siteRows, blocks: blockRows });
  }
  return { units: { sites: sitesAll.map((s) => ({ id: s.id, code: s.code, name: s.name })), blocks: blocksAll.map((b) => ({ id: b.id, code: b.code, name: b.name })) }, assignedCount: mineIds.length, periods: out };
}

async function assertAssignedTo(actor: Actor, userId: string) {
  if (!(await isAssigned(actor.id, userId))) throw forbidden("Bạn không được phân công chấm người này");
}

export async function proposeBch(actor: Actor, periodId: string, userId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  if (!p.bchKpiTemplateId) throw invalid("Đợt chưa cấu hình KPI cá nhân theo chức danh — liên hệ quản trị");
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { position: true, projects: { select: { id: true, code: true, name: true, siteId: true }, orderBy: { order: "asc" } } } });
  if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
  await assertAssignedTo(actor, userId);
  if (!u.siteId && !u.projects.length) throw invalid("Người này làm ở văn phòng — chấm bằng phiếu tự luận cá nhân");
  if (await prisma.essaySheet.findFirst({ where: { periodId, subjectType: "USER", subjectId: userId } })) throw conflict("Người này đã có phiếu tự luận trong đợt");
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const no = u.position.bchTitleNo;
  if (!no || !parseBchConfig(tpl.config).titles.some((t) => t.no === no)) throw invalid(`Chức vụ “${u.position.name}” chưa gắn chức danh KPI — quản trị gắn ở Hệ quy chiếu → KPI cá nhân theo chức danh`);
  const ids = await prisma.$transaction(async (tx) => {
    const plan = await planBchParts(tx, u);
    if (!plan.length) throw invalid("Người này chưa có cụm / công trình làm việc");
    const have = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, siteId: true, titleNo: true } }); // phần đã đề xuất
    const todo = plan.filter((x) => !have.some((h) => h.siteId === x.siteId));
    if (!todo.length) throw conflict("Người này đã có phiếu trong đợt");
    const created = await createBchSheets(tx, p, userId, have[0]?.titleNo ?? no, todo.map((x): BchPart => {
      const ids = x.assessorIds.length ? x.assessorIds : [actor.id];
      return { siteId: x.siteId, weight: x.weight, assessorId: ids.includes(actor.id) ? actor.id : ids[0], assessorIds: ids };
    }));
    if (have.length) {
      await syncBchWeights(tx, [userId]); // trước đây 1 phần (100%) → nay chia theo trọng số
      // Phần đã có (chưa chốt): người chấm theo cụm của phần
      for (const h of await tx.bchKpiSheet.findMany({ where: { id: { in: have.map((x) => x.id) }, status: { not: EvalStatus.FINALIZED } } })) {
        const ids = plan.find((x) => x.siteId === h.siteId)?.assessorIds;
        if (ids?.length && ids.join() !== h.assessorIds.join()) await tx.bchKpiSheet.update({ where: { id: h.id }, data: { assessorIds: ids, assessorId: ids.includes(h.assessorId) ? h.assessorId : ids[0] } });
      }
    }
    const all = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, assessorId: true, assessorIds: true, siteId: true, weight: true } });
    await audit({ actorId: actor.id, action: "proposal.bch_created", entityType: "BchKpiSheet", entityId: created[0], after: { userId, titleNo: no, parts: all.map((x) => ({ siteId: x.siteId, weight: x.weight === null ? null : Number(x.weight) })) } }, tx);
    return all;
  });
  return { id: (ids.find((x) => isAssessor(actor, x)) ?? ids[0]).id, parts: ids.length };
}

/** Bỏ đề xuất: người đề xuất bỏ cả các phần kiêm nhiệm — chỉ khi mọi phần còn nháp, chưa nhập gì */
export async function withdrawBch(actor: Actor, sheetId: string) {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id: sheetId } });
  if (!s) throw notFound();
  if (!isAssessor(actor, s)) throw forbidden();
  const all = await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, include: { entries: { select: { id: true } } } });
  if (all.some((x) => x.status !== EvalStatus.DRAFT || x.entries.length)) throw invalid("Phiếu (hoặc phần kiêm nhiệm ở cụm khác) đã nhập số liệu hoặc đã gửi — không bỏ đề xuất được");
  await prisma.bchKpiSheet.deleteMany({ where: { id: { in: all.map((x) => x.id) } } });
  await audit({ actorId: actor.id, action: "proposal.bch_withdrawn", entityType: "BchKpiSheet", entityId: sheetId, before: { userId: s.userId, parts: all.length } });
}

export async function isRepresentative(actor: Actor) {
  return (await prisma.unitRep.count({ where: { userId: actor.id } })) > 0 || (await prisma.evalAssign.count({ where: { evaluatorId: actor.id } })) > 0;
}
