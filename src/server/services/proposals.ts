/**
 * ĐỀ XUẤT & ĐÁNH GIÁ:
 *  - CÁ NHÂN: người chấm chỉ thấy & chấm CBNV được PHÂN CÔNG cho mình (Quản trị → Nhập Excel → Phân công chấm).
 *    CBNV công trường (có cụm) → phiếu KPI cá nhân theo chức danh; CBNV văn phòng → phiếu tự luận cá nhân.
 *    KIÊM NHIỆM (2–3 người chấm): MỖI NGƯỜI CHẤM 1 PHIẾU RIÊNG; đề xuất 1 lần tạo đủ phần cho mọi người chấm;
 *    điểm chung = Σ trọng số × điểm từng phần (bch-parts.ts). Phiếu tự luận văn phòng: chấm chung 1 phiếu.
 *  - TẬP THỂ: đại diện Cụm (phiếu KPI cụm) / đại diện Khối-Ban (phiếu tập thể phòng ban) như cũ.
 *  - Cấp 2 = Ban Kiểm soát, Cấp 3 = Ban Lãnh đạo (theo vai trò).
 */
import { cache } from "react";
import { EvalStatus, PeriodStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { AppError, conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { isSimPeriod, periodScope } from "@/lib/demo";
import { createBchSheets, parseBchConfig, type BchPart } from "./bch-kpi";
import { planBchParts, syncBchParts } from "./bch-parts";
import { isAssessor, isLevel2 } from "@/lib/levels";
import { assignedUserIds, evaluatorsOf, isAssigned } from "./assignments";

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
  // CBNV được phân công cho mình: công trường (có cụm) → nhóm theo cụm; văn phòng → nhóm theo Khối/Ban
  const [units, periods, mineIds] = await Promise.all([myRepUnits(actor), activePeriods(actor), assignedUserIds(actor.id)]); // gồm cả chính mình nếu file phân công ghi tự chấm
  const assigned = await prisma.user.findMany({ where: { id: { in: mineIds }, active: true, deletedAt: null }, select: { id: true, isDemo: true, siteId: true, department: { select: { blockId: true } }, projects: { select: { siteId: true }, orderBy: { order: "asc" } }, location: { select: { type: true, sites: { select: { id: true }, orderBy: { code: "asc" }, take: 1 } } } } });
  // CBNV CÔNG TRƯỜNG: có cụm chính, hoặc công trình làm việc, hoặc nơi làm việc là Khu vực/Cụm.
  // Cụm hiển thị: cụm chính → cụm của công trình đầu tiên → cụm mình làm đại diện → cụm đầu tiên của khu vực
  const homeSite = (u: (typeof assigned)[number]) => u.siteId ?? u.projects[0]?.siteId ?? (u.location.type === "CLUSTER" ? units.sites[0]?.id ?? u.location.sites[0]?.id ?? null : null);
  const siteIdsAll = [...new Set([...units.sites.map((s) => s.id), ...assigned.flatMap((u) => (homeSite(u) ? [homeSite(u)!] : []))])];
  const blockIdsAll = [...new Set([...units.blocks.map((b) => b.id), ...assigned.map((u) => u.department.blockId)])];
  const [sitesAll, blocksAll] = await Promise.all([
    prisma.site.findMany({ where: { id: { in: siteIdsAll } }, include: { location: true }, orderBy: { code: "asc" } }),
    prisma.block.findMany({ where: { id: { in: blockIdsAll } }, orderBy: { code: "asc" } }),
  ]);
  const repSite = new Set(units.sites.map((s) => s.id)), repBlock = new Set(units.blocks.map((b) => b.id));
  const out = [];
  for (const p of periods) {
    // CBNV công trường chấm bằng KPI chức danh khi đợt có; đợt không có → chấm bằng phiếu tự luận cá nhân như văn phòng
    const bySite = (u: (typeof assigned)[number]) => !!homeSite(u) && !!p.bchKpiTemplateId;
    const tpl = p.bchKpiTemplateId ? await prisma.bchKpiTemplate.findUnique({ where: { id: p.bchKpiTemplateId } }) : null;
    const cfg = tpl ? parseBchConfig(tpl.config) : null;
    const titleName = (no: number | null) => (no ? cfg?.titles.find((t) => t.no === no)?.name ?? null : null);
    // Các cụm / Khối đọc song song (trước đây nối tiếp từng đơn vị)
    const siteRows = (await Promise.all((p.bchKpiTemplateId || p.siteKpiTemplateId ? sitesAll : []).map(async (s) => {
      const ids = assigned.filter((u) => bySite(u) && homeSite(u) === s.id && u.isDemo === isSimPeriod(p)).map((u) => u.id);
      if (!ids.length && !repSite.has(s.id)) return null;
      const members = await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, fullName: true, code: true, email: true, titleText: true, siteId: true, projectWeights: true, position: { select: { name: true, bchTitleNo: true } }, projects: { select: { id: true, code: true, name: true, siteId: true, site: { select: { code: true } } }, orderBy: { order: "asc" } } },
        orderBy: [{ position: { bchTitleNo: "asc" } }, { fullName: "asc" }],
      });
      // Kiêm nhiệm: người chấm được phân công của từng CBNV (mỗi người 1 phiếu riêng)
      const [sheets, evMap, siteSheet] = await Promise.all([
        prisma.bchKpiSheet.findMany({ where: { periodId: p.id, userId: { in: members.map((m) => m.id) } }, select: { id: true, userId: true, siteId: true, weight: true, status: true, assessorId: true, assessorIds: true, entries: { select: { stage: true } } } }),
        evaluatorsOf(members.map((m) => m.id)),
        repSite.has(s.id) ? prisma.siteKpiSheet.findFirst({ where: { periodId: p.id, siteId: s.id }, select: { id: true, status: true } }) : Promise.resolve(null),
      ]);
      const evNames = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set([...evMap.values()].flat())] } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
      return {
        site: { id: s.id, code: s.code, name: s.name, location: s.location.name }, siteSheet,
        members: members.map((m) => {
          const all = sheets.filter((x) => x.userId === m.id);
          // Phiếu của chính mình; chưa có (người chấm thêm sau) → nút đề xuất tạo phần riêng
          const sh = all.find((x) => isAssessor(actor, x)) ?? (all.length && !(evMap.get(m.id) ?? []).includes(actor.id) ? all[0] : undefined);
          const evs = evMap.get(m.id) ?? [];
          return {
            id: m.id, name: m.fullName, position: m.titleText || m.position.name, projects: m.projects.map((x) => x.code),
            titleNo: m.position.bchTitleNo, title: titleName(m.position.bchTitleNo),
            // Kiêm nhiệm: mỗi người chấm 1 phần (người chấm · trọng số · trạng thái); "mine" = phần mình chấm
            parts: evs.length > 1 || all.length > 1 ? [...new Set([...evs, ...all.map((x) => x.assessorId)])].map((id) => { const y = all.find((z) => z.assessorIds.includes(id)); return { site: evNames.get(id) ?? "Người chấm", weight: y?.weight === null || y?.weight === undefined ? null : Number(y.weight), status: y?.status ?? null, mine: id === actor.id }; }) : [],
            sheet: sh ? { id: sh.id, status: sh.status, mine: isAssessor(actor, sh), canWithdraw: isAssessor(actor, sh) && all.every((x) => x.status === EvalStatus.DRAFT && !x.entries.length) } : null,
          };
        }),
      };
    }))).filter((x) => x !== null);
    // Văn phòng: Khối/Ban — phiếu tập thể + phiếu tự luận cá nhân
    const blockRows = (await Promise.all(blocksAll.map(async (b) => {
      const ids = assigned.filter((u) => !bySite(u) && u.department.blockId === b.id && u.isDemo === isSimPeriod(p)).map((u) => u.id);
      if (!ids.length && !repBlock.has(b.id)) return null;
      // Cá nhân văn phòng: chọn vào BTH + phiếu đề xuất (không phiếu tự luận / KPI) — không phụ thuộc mẫu tự luận cá nhân của đợt
      const [members, sheets, evE] = await Promise.all([
        prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true, isDirect: true } } },
          orderBy: [{ department: { name: "asc" } }, { fullName: "asc" }],
        }),
        prisma.essaySheet.findMany({ where: { periodId: p.id, OR: [{ subjectType: "USER", subjectId: { in: ids } }, { subjectType: "BLOCK", subjectId: b.id }] }, select: { id: true, subjectType: true, subjectId: true, status: true, weight: true, assessorId: true, assessorIds: true, entries: { select: { stage: true } } }, orderBy: { createdAt: "asc" } }),
        evaluatorsOf(ids),
      ]);
      const evName = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set([...evE.values()].flat())] } }, select: { id: true, fullName: true } })).map((x) => [x.id, x.fullName]));
      const sh = (type: string, id: string) => {
        const all = sheets.filter((y) => y.subjectType === type && y.subjectId === id);
        const x = all.find((y) => isAssessor(actor, y)) ?? all[0];
        return x ? { id: x.id, status: x.status, mine: isAssessor(actor, x), canWithdraw: isAssessor(actor, x) && all.every((y) => y.status === EvalStatus.DRAFT && !y.entries.length) } : null;
      };
      /** Kiêm nhiệm tự luận: mỗi người chấm 1 phiếu riêng — trạng thái từng phiếu */
      const partsE = (id: string) => {
        const evs = evE.get(id) ?? [];
        if (evs.length < 2) return [];
        const all = sheets.filter((y) => y.subjectType === "USER" && y.subjectId === id);
        return evs.map((e) => { const x = all.find((y) => y.assessorIds.includes(e)); return { site: evName.get(e) ?? "—", weight: x?.weight != null ? Number(x.weight) : null, status: x?.status ?? null, mine: e === actor.id }; });
      };
      return {
        block: { id: b.id, code: b.code, name: b.name }, unitSheet: p.essayUnitTemplateId && repBlock.has(b.id) ? { enabled: true, sheet: sh("BLOCK", b.id) } : { enabled: false, sheet: null },
        individual: true,
        members: members.map((m) => ({ id: m.id, name: m.fullName, position: m.titleText || m.position.name, department: m.department.isDirect ? "Trực thuộc" : m.department.name, sheet: sh("USER", m.id), parts: partsE(m.id) })),
      };
    }))).filter((x) => x !== null);
    out.push({ period: { id: p.id, code: p.code, name: p.name, status: p.status, paused: p.paused, ready: true, bch: !!p.bchKpiTemplateId }, sites: siteRows, blocks: blockRows });
  }
  return { units: { sites: sitesAll.map((s) => ({ id: s.id, code: s.code, name: s.name })), blocks: blocksAll.map((b) => ({ id: b.id, code: b.code, name: b.name })) }, assignedCount: mineIds.length, periods: out };
}

/**
 * Kiểm tra nhanh 1 CBNV có nằm trong khung chọn của mình ở đơn vị này không (cùng quy tắc với proposalBoard),
 * không dựng lại cả bảng — dùng khi bấm chọn / bỏ chọn từng người.
 */
export async function boardMember(actor: Actor, periodId: string, unitType: "SITE" | "BLOCK", unitId: string, userId: string) {
  const [assigned, p, u, units] = await Promise.all([
    isAssigned(actor.id, userId),
    prisma.period.findFirst({ where: { id: periodId, status: { in: [PeriodStatus.OPEN, PeriodStatus.CLOSED] }, OR: [{ bchKpiTemplateId: { not: null } }, { essayIndividualTemplateId: { not: null } }, { essayUnitTemplateId: { not: null } }, { siteKpiTemplateId: { not: null } }], ...periodScope(actor) } }),
    prisma.user.findFirst({ where: { id: userId, active: true, deletedAt: null }, select: { isDemo: true, siteId: true, tenureShort: true, position: { select: { bchTitleNo: true } }, department: { select: { blockId: true } }, projects: { select: { siteId: true }, orderBy: { order: "asc" }, take: 1 }, location: { select: { type: true, sites: { select: { id: true }, orderBy: { code: "asc" }, take: 1 } } } } }),
    myRepUnits(actor),
  ]);
  if (!assigned || !p || !u || u.isDemo !== isSimPeriod(p)) return null;
  const home = u.siteId ?? u.projects[0]?.siteId ?? (u.location.type === "CLUSTER" ? units.sites[0]?.id ?? u.location.sites[0]?.id ?? null : null);
  const bySite = !!home && !!p.bchKpiTemplateId;
  if (unitType === "SITE" ? !(p.bchKpiTemplateId || p.siteKpiTemplateId) || !bySite || home !== unitId : bySite || u.department.blockId !== unitId) return null;
  const unit = unitType === "SITE" ? await prisma.site.findUnique({ where: { id: unitId }, select: { name: true } }) : await prisma.block.findUnique({ where: { id: unitId }, select: { name: true } });
  if (!unit) return null;
  return { unitName: unit.name, short: u.tenureShort, selectable: unitType === "BLOCK" || (!!u.position.bchTitleNo && !!p.bchKpiTemplateId) || u.tenureShort };
}

async function assertAssignedTo(actor: Actor, userId: string) {
  if (!(await isAssigned(actor.id, userId))) throw forbidden("Bạn không được phân công chấm người này");
}

/** homeSiteId: cụm mà khung chọn đang xếp người này vào (đã kiểm bằng boardMember) — dùng khi hồ sơ chỉ ghi Khu vực, chưa gắn cụm / công trình */
export async function proposeBch(actor: Actor, periodId: string, userId: string, homeSiteId?: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId } });
  if (!p) throw notFound();
  if (p.status !== PeriodStatus.OPEN || p.paused) throw invalid("Đợt không mở để đề xuất");
  if (!p.bchKpiTemplateId) throw invalid("Đợt chưa cấu hình KPI cá nhân theo chức danh — liên hệ quản trị");
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { position: true, location: { select: { type: true } }, projects: { select: { id: true, code: true, name: true, siteId: true }, orderBy: { order: "asc" } } } });
  if (!u || !u.active || u.isDemo !== isSimPeriod(p)) throw notFound();
  await assertAssignedTo(actor, userId);
  if (!u.siteId && !u.projects.length && homeSiteId && u.location.type === "CLUSTER") u.siteId = homeSiteId; // chỉ dùng cho phiếu này, không đổi hồ sơ
  if (!u.siteId && !u.projects.length) throw invalid(u.location.type === "CLUSTER" ? "Người này chưa gắn cụm / công trình làm việc — quản trị cập nhật ở Quản trị → Tài khoản" : "Người này làm ở văn phòng — chấm bằng phiếu tự luận cá nhân");
  if (await prisma.essaySheet.findFirst({ where: { periodId, subjectType: "USER", subjectId: userId } })) throw conflict("Người này đã có phiếu tự luận trong đợt");
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { id: p.bchKpiTemplateId } });
  const no = u.position.bchTitleNo;
  if (!no || !parseBchConfig(tpl.config).titles.some((t) => t.no === no)) throw invalid(`Chức vụ “${u.position.name}” chưa gắn chức danh KPI — quản trị gắn ở Hệ quy chiếu → KPI cá nhân theo chức danh`);
  const ids = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`bch:${periodId}:${userId}`}))`; // chống đề xuất trùng cùng lúc
    const plan = await planBchParts(tx, u);
    if (!plan.length) throw invalid("Người này chưa có cụm / công trình làm việc");
    // Phiếu đã có: tách phiếu chấm chung (mỗi người chấm 1 phiếu), cập nhật trọng số — rồi mới xét phần còn thiếu
    await syncBchParts(tx, [userId], { assessors: true });
    const have = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, siteId: true, titleNo: true, assessorId: true, assessorIds: true } });
    const todo = plan.filter((x) => (x.evaluatorId ? !have.some((h) => h.assessorIds.includes(x.evaluatorId!)) : !have.some((h) => h.siteId === x.siteId)));
    if (!todo.length) throw conflict("Người này đã có phiếu trong đợt");
    const created = await createBchSheets(tx, p, userId, have[0]?.titleNo ?? no, todo.map((x): BchPart => {
      const ids = x.assessorIds.length ? x.assessorIds : [actor.id];
      return { siteId: x.siteId, weight: plan.length > 1 ? x.weight : null, assessorId: ids.includes(actor.id) ? actor.id : ids[0], assessorIds: ids };
    }));
    if (have.length) await syncBchParts(tx, [userId]); // trước đây 1 phiếu (100%) → nay chia theo trọng số
    const all = await tx.bchKpiSheet.findMany({ where: { periodId, userId }, select: { id: true, assessorId: true, assessorIds: true, siteId: true, weight: true } });
    await audit({ actorId: actor.id, action: "proposal.bch_created", entityType: "BchKpiSheet", entityId: created[0], after: { userId, titleNo: no, parts: all.map((x) => ({ siteId: x.siteId, weight: x.weight === null ? null : Number(x.weight) })) } }, tx);
    return all;
  });
  return { id: (ids.find((x) => isAssessor(actor, x)) ?? ids[0]).id, parts: ids.length };
}

/** Bỏ đề xuất: người đề xuất bỏ cả các phần kiêm nhiệm — khi mọi phần còn ở Cấp 1; đã nhập số liệu thì hỏi xác nhận */
export async function withdrawBch(actor: Actor, sheetId: string, force = false) {
  const s = await prisma.bchKpiSheet.findUnique({ where: { id: sheetId } });
  if (!s) throw notFound();
  if (!isAssessor(actor, s)) throw forbidden();
  const all = await prisma.bchKpiSheet.findMany({ where: { periodId: s.periodId, userId: s.userId }, include: { entries: { select: { id: true } } } });
  if (all.some((x) => !isAssessor(actor, x))) await assertProposer(actor, s.periodId, s.userId); // kiêm nhiệm: chỉ người đề xuất bỏ được
  checkWithdraw(actor, all, force);
  await prisma.bchKpiSheet.deleteMany({ where: { id: { in: all.map((x) => x.id) } } });
  await audit({ actorId: actor.id, action: "proposal.bch_withdrawn", entityType: "BchKpiSheet", entityId: sheetId, before: { userId: s.userId, parts: all.length, hadData: all.some((x) => x.entries.length > 0) } });
}

/**
 * BKS / quản trị đợt XOÁ phiếu KPI cá nhân của CBNV để làm lại từ đầu (mọi phần kiêm nhiệm + dòng BTH đề xuất của người đó trong đợt).
 * Dùng khi phiếu bị "kẹt" (không hiện trong BTH của người đề xuất, đã trả lại…). Lưu đủ số liệu cũ vào nhật ký để đối chiếu.
 */
export async function purgeBchSheets(actor: Actor, periodId: string, userIds: string[], reason: string) {
  if (!isLevel2(actor) && !canAdmin(actor, "dot-xet")) throw forbidden("Chỉ Ban Kiểm soát (Cấp 2) hoặc quản trị đợt xoá phiếu");
  if (!reason.trim()) throw invalid("Cần nhập lý do xoá");
  const p = await prisma.period.findFirst({ where: { id: periodId, ...periodScope(actor) }, select: { status: true } });
  if (!p) throw notFound("Không tìm thấy đợt");
  if (p.status === PeriodStatus.PUBLISHED) throw invalid("Đợt đã công bố — không xoá phiếu được");
  const sheets = await prisma.bchKpiSheet.findMany({ where: { periodId, userId: { in: userIds } }, include: { entries: { select: { stage: true, input: true } } } });
  if (!sheets.length) throw notFound("Không còn phiếu nào để xoá");
  const users = [...new Set(sheets.map((s) => s.userId))];
  const noms = await prisma.nomination.findMany({ where: { userId: { in: users }, sheetType: "BCH", list: { periodId } }, select: { id: true, userId: true, listId: true, award: true } });
  await prisma.$transaction(async (tx) => {
    await tx.nomination.deleteMany({ where: { id: { in: noms.map((n) => n.id) } } });
    await tx.bchKpiSheet.deleteMany({ where: { id: { in: sheets.map((s) => s.id) } } });
    // Mở lại BTH chứa người vừa xoá để Cấp 1 đề xuất lại (cùng quy tắc với xoá đề xuất Phòng/Ban) — không để cụm kẹt ở "đã gửi BKS"
    for (const lid of new Set(noms.map((n) => n.listId))) {
      const gone = noms.filter((n) => n.listId === lid).length, left = await tx.nomination.count({ where: { listId: lid } });
      await tx.nominationList.updateMany({ where: { id: lid, status: { not: "DRAFT" } }, data: { status: "DRAFT", submittedAt: null, forwardedAt: null, finalizedAt: null, returnReason: left ? `BKS xoá ${gone} người khỏi BTH: ${reason.trim()}` : null } });
    }
    for (const u of users) {
      const mine = sheets.filter((s) => s.userId === u);
      await audit({ actorId: actor.id, action: "proposal.bch_purged", entityType: "BchKpiSheet", entityId: mine[0].id, reason: reason.trim(),
        before: { userId: u, sheets: mine.map((s) => ({ id: s.id, status: s.status, assessorId: s.assessorId, siteId: s.siteId, entries: s.entries })), nominations: noms.filter((n) => n.userId === u) } }, tx);
    }
  });
  return { users: users.length, sheets: sheets.length, nominations: noms.length };
}

/** Kiêm nhiệm: người đề xuất = người chọn đầu tiên trong BTH (dòng BTH sớm nhất); người chấm kiêm nhiệm khác không bỏ được */
export async function assertProposer(actor: Actor, periodId: string, userId: string) {
  const first = await prisma.nomination.findFirst({ where: { userId, list: { periodId } }, orderBy: { createdAt: "asc" }, select: { list: { select: { proposerId: true } } } });
  if (!first || first.list.proposerId === actor.id) return;
  throw forbidden("Người này do Cấp 1 khác đề xuất (kiêm nhiệm) — chỉ người đề xuất bỏ chọn được."); // không nêu tên (Cấp 1 không thấy ai đề xuất)
}

/**
 * Bỏ đề xuất khi phiếu còn ở Cấp 1 (Nháp / BKS trả lại). Đã nhập số liệu → hỏi xác nhận (force) rồi xoá cùng phiếu.
 * Đã gửi BKS → phải nhờ BKS "Trả lại" trước. Phần kiêm nhiệm người chấm khác đã nhập → người đề xuất vẫn bỏ được (hỏi xác nhận).
 */
export function checkWithdraw(actor: Actor, all: { status: EvalStatus; assessorId: string; assessorIds: string[]; entries: { id: string }[] }[], force: boolean) {
  if (all.some((x) => x.status !== EvalStatus.DRAFT && x.status !== EvalStatus.RETURNED))
    throw invalid("Phiếu đánh giá đã gửi Ban Kiểm soát — chưa bỏ đề xuất được. Đề nghị BKS mở phiếu, bấm “Trả lại” để phiếu về Cấp 1, sau đó bỏ đề xuất.");
  // Người đề xuất bỏ được cả phần kiêm nhiệm người chấm khác đã nhập — hỏi xác nhận, nói rõ sẽ xoá cả phần đó
  if (!force && all.some((x) => x.entries.length > 0)) {
    const other = all.some((x) => x.entries.length > 0 && !isAssessor(actor, x));
    throw new AppError("CONFLICT", other
      ? "Phần kiêm nhiệm của người chấm khác đã nhập số liệu. Bỏ đề xuất sẽ XOÁ toàn bộ phiếu của người này (cả phần của người chấm kiêm nhiệm). Tiếp tục?"
      : "Phiếu đánh giá của người này đã nhập số liệu. Bỏ đề xuất sẽ XOÁ phiếu cùng số liệu đã nhập. Tiếp tục?", { confirmWithdraw: true });
  }
}

/** Loại CBNV người chấm được giao: công trường (cụm) → Cá nhân Công trình · văn phòng → Cá nhân Khối Phòng/Ban */
/** Đại diện / người đánh giá Cấp 1: có phải không, phụ trách Công trình và/hoặc Phòng/Ban — 1 lần tính / request */
const repInfo = cache(async (userId: string) => {
  const [reps, ids] = await Promise.all([prisma.unitRep.findMany({ where: { userId }, select: { unit: true } }), assignedUserIds(userId)]);
  const us = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { siteId: true, location: { select: { type: true } }, _count: { select: { projects: true } } } }) : [];
  const site = (u: (typeof us)[number]) => !!u.siteId || u._count.projects > 0 || u.location.type === "CLUSTER"; // công trường: có cụm, công trình làm việc hoặc nơi làm việc là Khu vực/Cụm
  return { rep: reps.length > 0 || ids.length > 0, site: reps.some((r) => r.unit === "SITE") || us.some(site), block: reps.some((r) => r.unit === "BLOCK") || us.some((u) => !site(u)) };
});
export async function repKinds(actor: Actor) {
  const { site, block } = await repInfo(actor.id);
  return { site, block };
}
export async function isRepresentative(actor: Actor) {
  return (await repInfo(actor.id)).rep;
}
