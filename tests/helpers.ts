import { Role, LocationType, type User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeSeesAllResults, type Actor } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { createPeriod, openPeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveEssayTemplate, savePeriodEssay } from "@/server/services/essay";
import type { EssayConfig } from "@/server/kpi/essay";

export async function resetDb() {
  const tables = ["AdminGrant", "SiteSetting", "VoteEntry", "VoteBallot", "VoteCampaign", "AuditLog", "ImportBatch", "SiteKpiEntry", "SiteKpiSheet", "SiteKpiAssignment", "BchKpiEntry", "BchKpiSheet", "Period", "LoginThrottle", "PasswordReset", "Session", "UserRole", "EssayEntry", "EssaySheet", "EssayTemplate", "UnitRep", "_UserProjects", "User", "SiteProject", "Site", "Location", "Position", "Grade", "Department", "Block"];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(",")} CASCADE`);
}

export async function actorOf(u: User, sessionId = "test"): Promise<Actor> {
  const roles = await prisma.userRole.findMany({ where: { userId: u.id } });
  const roleSet = new Set([Role.EMPLOYEE, ...roles.map((r) => r.role)]);
  return {
    seesAllResults: computeSeesAllResults(u, roleSet), id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles: roleSet, sessionId,
    mustChangePassword: u.isTempPassword, mfaVerified: true, mfaEnabled: false, isOwner: u.isOwner,
    adminModules: new Set((await prisma.adminGrant.findMany({ where: { userId: u.id } })).map((g) => g.module)),
  };
}

export const ESSAY_CFG: EssayConfig = {
  sections: [{ title: "Kết quả", questions: [{ id: "1", text: "Kết quả nổi bật", type: "TEXT_SCORE", max: 60 }, { id: "2", text: "Hoàn thành kế hoạch", type: "SCORE", max: 40 }] }],
  grading: [{ label: "Xuất sắc", min: 90 }, { label: "Tốt", min: 80 }, { label: "Khá", min: 0 }],
  fallback: "",
};

/**
 * Tổ chức nhỏ (quy trình đại diện đơn vị – 3 cấp):
 *  Khối TC → Phòng KT (A), Phòng QL (B) · VP · Cụm MT → Công trình A
 *  cht = đại diện cụm CT-A · tpA = đại diện Khối TC (phiếu tập thể)
 *  Phân công chấm cá nhân (Cấp 1): cht → emp · tpA → emp (kiêm nhiệm), empVP · tpB → empB
 *  viewer = Cấp 2 – BKS (+ Xem báo cáo) · fin, fin2, gd = Cấp 3 – Ban Lãnh đạo
 *  emp: CBNV tại CT-A · empVP, empB: CBNV văn phòng
 *  Đợt T1: phiếu tự luận cá nhân + tập thể (mở đợt khi open ≠ false)
 */
export async function buildFixture(opts: { open?: boolean } = {}) {
  await resetDb();
  const block = await prisma.block.create({ data: { code: "TC", name: "Khối Thi công" } });
  const dA = await prisma.department.create({ data: { code: "KT", name: "Phòng Kỹ thuật", blockId: block.id } });
  const dB = await prisma.department.create({ data: { code: "QL", name: "Phòng Quản lý", blockId: block.id } });
  const vp = await prisma.location.create({ data: { code: "VP", name: "Văn phòng", type: LocationType.OFFICE } });
  const mt = await prisma.location.create({ data: { code: "MT", name: "Cụm miền Trung", type: LocationType.CLUSTER } });
  const site = await prisma.site.create({ data: { code: "CT-A", name: "Công trình A", locationId: mt.id } });
  const pos = await prisma.position.create({ data: { code: "KS", name: "Kỹ sư" } });
  const grade = await prisma.grade.create({ data: { code: "B1", name: "B1" } });
  const pw = await hashPassword("Matkhau12345");
  const mk = (code: string, dept: string, loc: string, siteId: string | null, roles: Role[] = []) =>
    prisma.user.create({
      data: { code, fullName: code, positionId: pos.id, gradeId: grade.id, departmentId: dept, locationId: loc, siteId, passwordHash: pw, isTempPassword: false, evaluator: true, roles: { createMany: { data: roles.map((role) => ({ role })) } } },
    });
  const admin = await mk("ADMIN", dA.id, vp.id, null, [Role.ADMIN]);
  await prisma.user.update({ where: { id: admin.id }, data: { isOwner: true } });
  const emp = await mk("EMP", dA.id, mt.id, site.id);
  const empVP = await mk("EMPVP", dA.id, vp.id, null);
  const empB = await mk("EMPB", dB.id, vp.id, null);
  const cht = await mk("CHT", dB.id, mt.id, site.id, [Role.MANAGER]);
  const tpA = await mk("TPA", dA.id, vp.id, null, [Role.MANAGER]);
  const tpB = await mk("TPB", dB.id, vp.id, null, [Role.MANAGER]);
  const fin = await mk("FIN", dB.id, vp.id, null, [Role.FINALIZER]);
  const fin2 = await mk("FIN2", dB.id, vp.id, null, [Role.FINALIZER]);
  const viewer = await mk("VIEW", dB.id, vp.id, null, [Role.REPORT_VIEWER, Role.INSPECTOR]);
  const gd = await mk("GD", dB.id, vp.id, null, [Role.FINALIZER]);

  const adminA = await actorOf({ ...admin, isOwner: true });
  await saveUnitReps(adminA, "SITE", site.id, [cht.id]);
  await saveUnitReps(adminA, "BLOCK", block.id, [tpA.id]);
  // Phân công chấm cá nhân: CHT chấm EMP (công trình) · TPA chấm EMP (kiêm nhiệm: 2 người chấm chung) + EMPVP · TPB chấm EMPB
  await prisma.evalAssign.createMany({ data: [[cht.id, emp.id], [tpA.id, emp.id], [tpA.id, empVP.id], [tpB.id, empB.id]].map(([evaluatorId, userId]) => ({ evaluatorId, userId })) });
  const essayInd = await saveEssayTemplate(adminA, null, { code: "TL-CN", name: "Tự luận cá nhân", kind: "INDIVIDUAL", config: ESSAY_CFG });
  const essayUnit = await saveEssayTemplate(adminA, null, { code: "TL-TT", name: "Tự luận tập thể", kind: "UNIT", config: ESSAY_CFG });
  const now = Date.now();
  const period = await createPeriod(adminA, {
    code: "T1", name: "Đợt thử", isDemo: false,
    startDate: new Date(now - 86400_000), endDate: new Date(now + 30 * 86400_000), submitDeadline: new Date(now + 10 * 86400_000),
  });
  await savePeriodEssay(adminA, period.id, { individualId: essayInd.id, unitId: essayUnit.id });
  if (opts.open !== false) await openPeriod(adminA, period.id);
  return { block, dA, dB, vp, mt, site, pos, grade, admin, emp, empVP, empB, cht, tpA, tpB, fin, fin2, viewer, gd, period, essayInd, essayUnit, adminA };
}

export async function expectCode(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    const c = (e as { code?: string }).code;
    if (c !== code) throw new Error(`Mong đợi lỗi ${code}, nhận ${c}: ${(e as Error).message}`);
    return e;
  }
  throw new Error(`Mong đợi lỗi ${code} nhưng thao tác thành công`);
}

/** PDF tối thiểu hợp lệ để thử đính kèm */
export const pdfBuf = (text = "ban in") => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% ${text}\ntrailer<</Root 1 0 R>>\n%%EOF\n`);
/** Đính kèm sẵn bản in (điều kiện trước khi gửi BKS) — ghi thẳng CSDL */
export async function withPdf(kind: "SITE_KPI" | "BTH_SITE", refId: string, periodId: string) {
  if (await prisma.attachment.count({ where: { kind, refId, replacedAt: null } })) return;
  const b = pdfBuf();
  await prisma.attachment.create({ data: { kind, refId, periodId, fileName: "ban-in.pdf", size: b.length, sha256: "x", data: new Uint8Array(b), uploadedById: "t", uploadedByName: "Test" } });
}
