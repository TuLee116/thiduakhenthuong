import { Role, LocationType, type User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeSeesAllResults, resetBksPolicyCache, type Actor } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { createPeriod, openPeriod, publishCriteriaVersion, saveCriteriaVersion, saveDeptAssignments, saveRouteRules } from "@/server/services/periods";

export async function resetDb() {
  const tables = ["AdminGrant", "SiteSetting", "VoteEntry", "VoteBallot", "VoteCampaign", "AccessPolicy", "AuditLog", "ImportBatch", "Evidence", "ItemScore", "EvaluationItem", "EvaluationStep", "Evaluation", "SiteKpiEntry", "SiteKpiSheet", "SiteKpiAssignment", "BchKpiEntry", "BchKpiSheet", "BchKpiAssignment", "DeptAssignment", "RouteRule", "Period", "Criterion", "CriteriaVersion", "CriteriaSet", "LoginThrottle", "PasswordReset", "Session", "UserScope", "UserRole", "EssayEntry", "EssaySheet", "EssayTemplate", "UnitRep", "_UserProjects", "User", "SiteProject", "Site", "Location", "Position", "Grade", "Department", "Block"];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(",")} CASCADE`);
}

export async function actorOf(u: User, sessionId = "test"): Promise<Actor> {
  const [roles, scopes] = await Promise.all([prisma.userRole.findMany({ where: { userId: u.id } }), prisma.userScope.findMany({ where: { userId: u.id } })]);
  const m = new Map<Role, "ALL" | Set<string>>();
  for (const s of scopes) {
    if (s.allDepartments) m.set(s.role, "ALL");
    else if (m.get(s.role) !== "ALL") {
      const set = (m.get(s.role) as Set<string>) ?? new Set<string>();
      set.add(s.departmentId!);
      m.set(s.role, set);
    }
  }
  const roleSet = new Set([Role.EMPLOYEE, ...roles.map((r) => r.role)]);
  resetBksPolicyCache();
  const seesAllResults = await computeSeesAllResults(u, roleSet, scopes);
  return { seesAllResults, id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles: roleSet, scopes: m, sessionId, mustChangePassword: u.isTempPassword, mfaVerified: true, mfaEnabled: false, isOwner: u.isOwner, adminModules: new Set((await prisma.adminGrant.findMany({ where: { userId: u.id } })).map((g) => g.module)) };
}

/**
 * Tổ chức nhỏ:
 *  Khối TC → Phòng KT (A), Phòng QL (B)
 *  VP, Cụm MT → Công trình A
 *  emp: KS Phòng KT làm tại CT-A — tuyến CHT → TP_A → FIN (nối tiếp)
 *  empVP: CV Phòng KT tại VP — tuyến TP_A → FIN
 *  empB: CV Phòng QL tại VP — tuyến TP_B → FIN
 */
export async function buildFixture(opts: { open?: boolean; reviewersForSite?: "seq" | "single" } = {}) {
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
  const bdh = await mk("BDH", dB.id, vp.id, null, [Role.FUNCTIONAL_BOARD]);
  await prisma.userScope.create({ data: { userId: bdh.id, role: Role.FUNCTIONAL_BOARD, departmentId: dA.id } });
  const viewer = await mk("VIEW", dB.id, vp.id, null, [Role.REPORT_VIEWER, Role.INSPECTOR]);
  await prisma.userScope.create({ data: { userId: viewer.id, role: Role.REPORT_VIEWER, allDepartments: true } });
  const gd = await mk("GD", dB.id, vp.id, null, [Role.FINALIZER]);

  const adminA = await actorOf({ ...admin, isOwner: true });
  const setI = await prisma.criteriaSet.create({ data: { code: "CN", name: "Cá nhân", kind: "INDIVIDUAL" } });
  const setD = await prisma.criteriaSet.create({ data: { code: "TT", name: "Tập thể", kind: "DEPARTMENT" } });
  const vI = await saveCriteriaVersion(adminA, {
    setId: setI.id,
    appliesTo: {},
    criteria: [
      { code: "DH", name: "Đúng hạn", maxScore: 20, weight: 1, method: "RATIO", params: { zeroDenominator: "NA" }, decimals: 2, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false },
      { code: "CL", name: "Chất lượng", maxScore: 80, weight: 1, method: "MANUAL", params: {}, decimals: 1, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false },
    ],
  });
  const vD = await saveCriteriaVersion(adminA, {
    setId: setD.id,
    appliesTo: {},
    criteria: [{ code: "KH", name: "Kế hoạch", maxScore: 100, weight: 1, method: "MANUAL", params: {}, decimals: 1, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false }],
  });
  await publishCriteriaVersion(adminA, vI);
  await publishCriteriaVersion(adminA, vD);
  const now = Date.now();
  const period = await createPeriod(adminA, {
    code: "T1",
    name: "Đợt thử",
    startDate: new Date(now - 86400_000),
    endDate: new Date(now + 30 * 86400_000),
    submitDeadline: new Date(now + 10 * 86400_000),
    individualVersionIds: [vI],
    departmentVersionId: vD,
    audience: { departmentIds: [dA.id] },
    gradingRules: [{ label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }, { label: "Khá", minPercent: 0 }],
    awardRules: [{ title: "Lao động tiên tiến", kind: "INDIVIDUAL", minPercent: 80 }, { title: "Tập thể tiên tiến", kind: "DEPARTMENT", minPercent: 80 }],
    deptAggregation: { individualWeight: 0.3 },
    isDemo: false,
  });
  await saveRouteRules(adminA, period.id, [
    { name: "VP KT", priority: 0, departmentId: dA.id, locationId: vp.id, reviewerIds: [tpA.id], finalizerId: fin.id },
    { name: "CT-A", priority: 0, siteId: site.id, reviewerIds: opts.reviewersForSite === "single" ? [cht.id] : [cht.id, tpA.id], finalizerId: fin.id },
    { name: "TP A", priority: 0, employeeId: tpA.id, reviewerIds: [], finalizerId: fin.id },
    { name: "ADMIN", priority: 0, employeeId: admin.id, reviewerIds: [tpA.id], finalizerId: fin.id },
  ]);
  await saveDeptAssignments(adminA, period.id, [{ departmentId: dA.id, evaluatorId: bdh.id, finalizerId: gd.id }]);
  if (opts.open !== false) await openPeriod(adminA, period.id);
  const evalOf = (u: User) => prisma.evaluation.findFirstOrThrow({ where: { periodId: period.id, subjectUserId: u.id } });
  return { block, dA, dB, vp, mt, site, pos, grade, admin, emp, empVP, empB, cht, tpA, tpB, fin, fin2, bdh, viewer, gd, period, vI, vD, evalOf, adminA };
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
