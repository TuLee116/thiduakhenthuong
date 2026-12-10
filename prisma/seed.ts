/**
 * Dữ liệu MÔ PHỎNG cho staging — 1.000 CBNV, bộ tiêu chí và đợt xét có nhãn [MINH HỌA].
 * KHÔNG chạy trên production. Chạy: SEED_DEMO_PASSWORD=... npm run db:seed
 *   SEED_RESET=true            xóa toàn bộ dữ liệu trước khi tạo
 *   SEED_ALL_USERS_PASSWORD=true  mọi tài khoản dùng mật khẩu demo (phục vụ kiểm thử tải)
 *   SEED_SIMULATE=false         không mô phỏng tiến độ chấm
 */
import { PrismaClient, Role, LocationType, type User, type Prisma } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import type { Actor } from "../src/lib/auth";
import { openPeriod, saveCriteriaVersion, publishCriteriaVersion, saveRouteRules, saveDeptAssignments, createPeriod } from "../src/server/services/periods";
import { saveScores, submit, approve, finalize, returnForRevision } from "../src/server/services/evaluations";

const prisma = new PrismaClient();
const TOTAL = Number(process.env.SEED_TOTAL ?? 1000);

// PRNG cố định để dữ liệu lặp lại được
let seed = 20261203;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const DEM = ["Văn", "Thị", "Hữu", "Đức", "Minh", "Thanh", "Ngọc", "Quang", "Hoài", "Anh", "Xuân", "Thu", "Gia", "Bảo"];
const TEN = ["An", "Bình", "Cường", "Dũng", "Hà", "Hải", "Hạnh", "Hiếu", "Hòa", "Hùng", "Khánh", "Lan", "Linh", "Long", "Mai", "Nam", "Ngân", "Phong", "Phúc", "Quân", "Sơn", "Tâm", "Thảo", "Thắng", "Trang", "Trung", "Tuấn", "Vân", "Việt", "Yến"];
const fullName = () => `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`;

async function reset() {
  const tables = ["AdminGrant", "SiteSetting", "VoteEntry", "VoteBallot", "VoteCampaign", "AccessPolicy", "AuditLog", "ImportBatch", "Evidence", "ItemScore", "EvaluationItem", "EvaluationStep", "Evaluation", "SiteKpiEntry", "SiteKpiSheet", "SiteKpiAssignment", "BchKpiEntry", "BchKpiSheet", "BchKpiAssignment", "DeptAssignment", "RouteRule", "Period", "Criterion", "CriteriaVersion", "CriteriaSet", "LoginThrottle", "PasswordReset", "Session", "UserScope", "UserRole", "EssayEntry", "EssaySheet", "EssayTemplate", "UnitRep", "_UserProjects", "User", "SiteProject", "Site", "Location", "Position", "Grade", "Department", "Block"];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(",")} CASCADE`);
}

async function main() {
  if (process.env.APP_ENV === "production") throw new Error("Không chạy dữ liệu mô phỏng trên production");
  const demoPw = process.env.SEED_DEMO_PASSWORD;
  if (!demoPw || demoPw.length < 10) throw new Error("Cần SEED_DEMO_PASSWORD (≥ 10 ký tự)");
  if (process.env.SEED_RESET === "true") await reset();
  else if (await prisma.user.count()) {
    console.log("CSDL đã có dữ liệu — bỏ qua. Dùng SEED_RESET=true để tạo lại.");
    return;
  }
  const t0 = Date.now();

  // ── Danh mục ──
  const blocks = await Promise.all(
    [
      ["KTC", "Khối Thi công"],
      ["KKH", "Khối Kinh tế – Kế hoạch"],
      ["KHC", "Khối Hành chính – Nhân sự"],
      ["KTK", "Khối Tài chính – Kế toán"],
    ].map(([code, name]) => prisma.block.create({ data: { code, name } })),
  );
  const deptDefs: [string, string, number][] = [
    ["TC-KT", "Phòng Kỹ thuật", 0], ["TC-QLTC", "Phòng Quản lý thi công", 0], ["TC-AT", "Phòng An toàn – Môi trường", 0], ["TC-TB", "Phòng Thiết bị – Vật tư", 0],
    ["KH-KH", "Phòng Kế hoạch", 1], ["KH-DT", "Phòng Đấu thầu", 1], ["KH-HD", "Phòng Hợp đồng", 1],
    ["HC-NS", "Phòng Nhân sự", 2], ["HC-HC", "Phòng Hành chính", 2], ["HC-CNTT", "Phòng Công nghệ thông tin", 2],
    ["TK-KT", "Phòng Kế toán", 3], ["TK-TC", "Phòng Tài chính", 3],
  ];
  const depts = await Promise.all(deptDefs.map(([code, name, b]) => prisma.department.create({ data: { code, name, blockId: blocks[b].id } })));
  const vp = await prisma.location.create({ data: { code: "VP", name: "Văn phòng công ty", type: LocationType.OFFICE } });
  const clusters = await Promise.all(
    [["CUM-MB", "Cụm miền Bắc"], ["CUM-MT", "Cụm miền Trung"], ["CUM-MN", "Cụm miền Nam"]].map(([code, name]) => prisma.location.create({ data: { code, name, type: LocationType.CLUSTER } })),
  );
  const siteDefs = [
    ["CT-HN1", "Công trình Tòa nhà Hà Nội 1", 0], ["CT-HP", "Công trình Cảng Hải Phòng", 0], ["CT-BN", "Công trình KCN Bắc Ninh", 0], ["CT-QN", "Công trình Cầu Quảng Ninh", 0],
    ["CT-A", "Công trình A (Đà Nẵng)", 1], ["CT-HUE", "Công trình Bệnh viện Huế", 1], ["CT-QNG", "Công trình Nhà máy Quảng Ngãi", 1], ["CT-NT", "Công trình Resort Nha Trang", 1],
    ["CT-Q7", "Công trình Chung cư Quận 7", 2], ["CT-BD", "Công trình KCN Bình Dương", 2], ["CT-LA", "Công trình Kho Long An", 2], ["CT-CT", "Công trình Cầu Cần Thơ", 2],
  ] as const;
  const sites = await Promise.all(siteDefs.map(([code, name, c]) => prisma.site.create({ data: { code, name, locationId: clusters[c].id } })));
  const P: Record<string, string> = {};
  for (const [code, name] of [["GD", "Giám đốc"], ["PGD", "Phó Giám đốc (BĐH)"], ["TP", "Trưởng phòng"], ["PP", "Phó phòng"], ["CHT", "Chỉ huy trưởng công trình"], ["KS", "Kỹ sư"], ["KTV", "Kỹ thuật viên"], ["CV", "Chuyên viên"], ["NV", "Nhân viên"]])
    P[code] = (await prisma.position.create({ data: { code, name } })).id;
  const G: Record<string, string> = {};
  for (const [i, code] of ["A1", "A2", "B1", "B2", "C1"].entries()) G[code] = (await prisma.grade.create({ data: { code, name: `Bậc ${code}`, level: 5 - i } })).id;

  // ── Người dùng ──
  const demoHash = await hashPassword(demoPw);
  const allSame = process.env.SEED_ALL_USERS_PASSWORD === "true";
  const DEMO_CODES = new Set(["QT0001", "GD0001", "BDH01", "BDH02", "TP01", "TP08", "CHT05", "CHT01", "NV0001", "NV0002", "NV0003"]);
  let n = 0;
  const users: User[] = [];
  const mk = async (code: string, data: { name?: string; pos: string; grade: string; dept: number; loc: string; site?: string | null }, roles: Role[] = []) => {
    const pw = allSame || DEMO_CODES.has(code);
    const u = await prisma.user.create({
      data: {
        code,
        evaluator: pw, // tài khoản demo đăng nhập được = tài khoản đánh giá
        email: `${code.toLowerCase()}@demo.vn`,
        fullName: data.name ?? fullName(),
        positionId: P[data.pos],
        gradeId: G[data.grade],
        departmentId: depts[data.dept].id,
        locationId: data.loc,
        siteId: data.site ?? null,
        passwordHash: pw ? demoHash : null,
        isTempPassword: !pw,
        passwordChangedAt: pw ? new Date() : null,
        roles: roles.length ? { createMany: { data: roles.map((role) => ({ role })) } } : undefined,
      },
    });
    users.push(u);
    n++;
    return u;
  };

  const admin = await mk("QT0001", { name: "Chủ quản trị (demo)", pos: "CV", grade: "B1", dept: 9, loc: vp.id }, [Role.ADMIN]);
  await prisma.user.update({ where: { id: admin.id }, data: { isOwner: true } });
  const gd = await mk("GD0001", { name: "Giám đốc (demo)", pos: "GD", grade: "A1", dept: 7, loc: vp.id }, [Role.FINALIZER, Role.REPORT_VIEWER]);
  await prisma.userScope.create({ data: { userId: gd.id, role: Role.REPORT_VIEWER, allDepartments: true } });
  const bdh: User[] = [];
  for (let b = 0; b < 4; b++) {
    const u = await mk(`BDH0${b + 1}`, { name: `BĐH ${blocks[b].name.replace("Khối ", "")} (demo)`, pos: "PGD", grade: "A1", dept: deptDefs.findIndex((d) => d[2] === b), loc: vp.id }, [Role.FUNCTIONAL_BOARD, Role.FINALIZER]);
    for (const [i, d] of deptDefs.entries()) if (d[2] === b) await prisma.userScope.create({ data: { userId: u.id, role: Role.FUNCTIONAL_BOARD, departmentId: depts[i].id } });
    bdh.push(u);
  }
  const tp: User[] = [];
  for (let d = 0; d < depts.length; d++) tp.push(await mk(`TP${String(d + 1).padStart(2, "0")}`, { pos: "TP", grade: "A2", dept: d, loc: vp.id }, [Role.MANAGER]));
  // Trưởng phòng Nhân sự = Thường trực HĐ TĐKT, xem báo cáo toàn công ty
  await prisma.userRole.create({ data: { userId: tp[7].id, role: Role.REPORT_VIEWER } });
  await prisma.userScope.create({ data: { userId: tp[7].id, role: Role.REPORT_VIEWER, allDepartments: true } });
  const cht: User[] = [];
  for (let s = 0; s < sites.length; s++) cht.push(await mk(`CHT${String(s + 1).padStart(2, "0")}`, { pos: "CHT", grade: "A2", dept: 1, loc: sites[s].locationId, site: sites[s].id }, [Role.MANAGER]));

  // CBNV còn lại: ~55% công trường (chủ yếu Khối Thi công), còn lại văn phòng
  const rest = TOTAL - n;
  const batch: Prisma.UserCreateManyInput[] = [];
  for (let i = 1; i <= rest; i++) {
    const code = `NV${String(i).padStart(4, "0")}`;
    const atSite = rnd() < 0.55;
    const site = atSite ? pick(sites) : null;
    const dept = atSite ? (rnd() < 0.85 ? int(0, 3) : int(4, 6)) : int(0, depts.length - 1);
    const pos = atSite ? pick(["KS", "KS", "KTV", "KTV", "NV"]) : pick(["PP", "CV", "CV", "CV", "NV", "NV"]);
    const pw = allSame || DEMO_CODES.has(code);
    batch.push({
      code,
      email: `${code.toLowerCase()}@demo.vn`,
      fullName: fullName(),
      positionId: P[pos],
      gradeId: G[pick(["B1", "B2", "B2", "C1", "C1"])],
      departmentId: depts[dept].id,
      locationId: site ? site.locationId : vp.id,
      siteId: site?.id ?? null,
      passwordHash: pw ? demoHash : null,
      isTempPassword: !pw,
      passwordChangedAt: pw ? new Date() : null,
    });
  }
  // Ví dụ trong đặc tả: NV0001 kỹ sư Phòng Kỹ thuật, làm tại Cụm miền Trung → Công trình A
  Object.assign(batch[0], { positionId: P.KS, departmentId: depts[0].id, locationId: clusters[1].id, siteId: sites[4].id, fullName: "Kỹ sư mẫu Công trình A (demo)" });
  Object.assign(batch[1], { positionId: P.CV, departmentId: depts[0].id, locationId: vp.id, siteId: null, fullName: "Chuyên viên mẫu Văn phòng (demo)" });
  Object.assign(batch[2], { positionId: P.KS, departmentId: depts[0].id, locationId: clusters[0].id, siteId: sites[0].id, fullName: "Kỹ sư kiêm nhiệm 2 công trình (demo)" });
  await prisma.user.createMany({ data: batch });
  const all = await prisma.user.findMany();
  const byCode = new Map(all.map((u) => [u.code, u]));
  console.log(`✓ Danh mục + ${all.length} tài khoản (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // ── Bộ tiêu chí [MINH HỌA] ──
  const adminActor: Actor = { id: admin.id, code: admin.code, email: admin.email, fullName: admin.fullName, roles: new Set([Role.EMPLOYEE, Role.ADMIN]), scopes: new Map(), sessionId: "seed", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: true, adminModules: new Set<string>() };
  const setA = await prisma.criteriaSet.create({ data: { code: "CN-CT", name: "[MINH HỌA] Tiêu chí CBNV công trường", kind: "INDIVIDUAL", isDemo: true } });
  const setB = await prisma.criteriaSet.create({ data: { code: "CN-VP", name: "[MINH HỌA] Tiêu chí CBNV văn phòng", kind: "INDIVIDUAL", isDemo: true } });
  const setD = await prisma.criteriaSet.create({ data: { code: "TT-PB", name: "[MINH HỌA] Tiêu chí tập thể phòng ban", kind: "DEPARTMENT", isDemo: true } });
  const dh = (max: number) => ({
    code: "DH", name: "Hoàn thành công việc đúng hạn", description: `${max} × số việc đúng hạn / số việc đến hạn. Ví dụ 18/20 việc → ${(max * 18) / 20} điểm.`,
    evidenceSource: "Báo cáo tiến độ tuần / phần mềm giao việc", maxScore: max, weight: 1, method: "RATIO" as const,
    params: { numeratorLabel: "Số việc đúng hạn", denominatorLabel: "Số việc đến hạn", zeroDenominator: "NA" }, decimals: 2, naPolicy: "EXCLUDE" as const, allowNa: false, requireEvidence: false,
  });
  const man = (code: string, name: string, max: number, extra: object = {}) => ({ code, name, maxScore: max, weight: 1, method: "MANUAL" as const, params: {}, decimals: 1, naPolicy: "EXCLUDE" as const, allowNa: false, requireEvidence: false, ...extra });
  const vA = await saveCriteriaVersion(adminActor, {
    setId: setA.id, appliesTo: { positionIds: [P.CHT, P.KS, P.KTV] }, note: "Dữ liệu minh họa — chờ xác nhận quy chế",
    criteria: [
      dh(20),
      { code: "CL", name: "Chất lượng công việc", description: "Tỷ lệ % hạng mục nghiệm thu đạt ngay lần đầu", evidenceSource: "Biên bản nghiệm thu", maxScore: 20, weight: 1, method: "TIERS", params: { valueLabel: "% nghiệm thu đạt lần đầu", tiers: [{ min: 95, score: 20 }, { min: 85, score: 16 }, { min: 70, score: 12 }, { min: 50, score: 6 }] }, decimals: 0, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false },
      man("AT", "Tuân thủ an toàn lao động", 20, { evidenceSource: "Sổ nhật ký an toàn" }),
      man("KL", "Ý thức kỷ luật, nội quy", 15),
      man("SK", "Sáng kiến, cải tiến", 10, { allowNa: true, description: "Chọn 'Không áp dụng' nếu kỳ này không có sáng kiến — loại khỏi mẫu và quy đổi thang điểm" }),
      man("PH", "Phối hợp, tinh thần đồng đội", 15),
    ],
  });
  const vB = await saveCriteriaVersion(adminActor, {
    setId: setB.id, appliesTo: { positionIds: [P.TP, P.PP, P.CV, P.NV] }, note: "Dữ liệu minh họa — chờ xác nhận quy chế",
    criteria: [
      dh(25),
      man("CL", "Chất lượng công việc", 25),
      man("KL", "Ý thức kỷ luật, nội quy", 15),
      man("PH", "Phối hợp, tinh thần đồng đội", 15),
      { code: "DT", name: "Đào tạo, tự học", description: "Số giờ học tập, đào tạo trong kỳ", evidenceSource: "Chứng chỉ / xác nhận khóa học", maxScore: 10, weight: 1, method: "TIERS", params: { valueLabel: "Số giờ học", tiers: [{ min: 40, score: 10 }, { min: 20, score: 7 }, { min: 8, score: 4 }] }, decimals: 0, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false },
      man("SK", "Sáng kiến, cải tiến", 10, { allowNa: true }),
    ],
  });
  const vD = await saveCriteriaVersion(adminActor, {
    setId: setD.id, appliesTo: {}, note: "Dữ liệu minh họa — chờ xác nhận quy chế",
    criteria: [
      { code: "KH", name: "Hoàn thành kế hoạch năm", description: "40 × chỉ tiêu đạt / tổng chỉ tiêu", evidenceSource: "Báo cáo tổng kết", maxScore: 40, weight: 1, method: "RATIO", params: { numeratorLabel: "Chỉ tiêu đạt", denominatorLabel: "Tổng chỉ tiêu", zeroDenominator: "NA" }, decimals: 2, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false },
      man("PH", "Phối hợp liên phòng", 20),
      man("TT", "Tuân thủ quy chế, chế độ báo cáo", 20),
      man("CT", "Cải tiến quy trình", 20, { allowNa: true }),
    ],
  });
  for (const v of [vA, vB, vD]) await publishCriteriaVersion(adminActor, v);

  // ── Đợt xét [MINH HỌA] ──
  const now = new Date();
  const periodCfg = {
    startDate: new Date(now.getTime() - 20 * 86400_000),
    endDate: new Date(now.getTime() + 40 * 86400_000),
    submitDeadline: new Date(now.getTime() + 15 * 86400_000),
    individualVersionIds: [vA, vB],
    departmentVersionId: vD,
    audience: { positionIds: Object.entries(P).filter(([k]) => !["GD", "PGD"].includes(k)).map(([, v]) => v) },
    gradingRules: [
      { label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }, { label: "Khá", minPercent: 65 }, { label: "Trung bình", minPercent: 50 }, { label: "Chưa đạt", minPercent: 0 },
    ],
    awardRules: [
      { title: "Chiến sĩ thi đua cơ sở", kind: "INDIVIDUAL" as const, minPercent: 92, classifications: ["Xuất sắc"] },
      { title: "Lao động tiên tiến", kind: "INDIVIDUAL" as const, minPercent: 80 },
      { title: "Tập thể lao động xuất sắc", kind: "DEPARTMENT" as const, minPercent: 90 },
      { title: "Tập thể lao động tiên tiến", kind: "DEPARTMENT" as const, minPercent: 80 },
    ],
    deptAggregation: { individualWeight: 0.3 },
    deptFinalizerId: gd.id,
    isDemo: true,
  };
  const period = await createPeriod(adminActor, { code: "DEMO-2026", name: "[MINH HỌA] Đợt xét thi đua năm 2026", ...periodCfg });

  // Tuyến duyệt: văn phòng → Trưởng phòng → BĐH khối chốt
  //   Cụm miền Trung: BCH (CHT) → Trưởng phòng → chốt  (tuyến nối tiếp)
  //   Cụm miền Bắc/Nam: BCH duyệt chính → chốt         (một người duyệt chính)
  const blockOfDept = (di: number) => deptDefs[di][2];
  type RR = Parameters<typeof saveRouteRules>[2][number];
  const rules: RR[] = [];
  depts.forEach((d, di) => rules.push({ name: `VP – ${d.name}`, priority: 0, departmentId: d.id, locationId: vp.id, reviewerIds: [tp[di].id], finalizerId: bdh[blockOfDept(di)].id }));
  sites.forEach((s, si) => {
    const mt = s.locationId === clusters[1].id;
    depts.forEach((d, di) =>
      rules.push({
        name: `${s.code} – ${d.code} (${mt ? "BCH → TP nối tiếp" : "BCH duyệt chính"})`,
        priority: 0,
        siteId: s.id,
        departmentId: d.id,
        reviewerIds: mt ? [cht[si].id, tp[di].id] : [cht[si].id],
        finalizerId: bdh[blockOfDept(di)].id,
      }),
    );
  });
  // Đầu mối cá nhân: Trưởng phòng, Chỉ huy trưởng, CBNV kiêm nhiệm
  tp.forEach((u, di) => rules.push({ name: `Đầu mối – ${u.code}`, priority: 0, employeeId: u.id, reviewerIds: [], finalizerId: bdh[blockOfDept(di)].id }));
  cht.forEach((u) => rules.push({ name: `Đầu mối – ${u.code}`, priority: 0, employeeId: u.id, reviewerIds: [tp[1].id], finalizerId: bdh[0].id }));
  const multi = byCode.get("NV0003")!;
  rules.push({ name: "Kiêm nhiệm CT-HN1 & CT-HP – đầu mối BCH CT-HN1", priority: 0, employeeId: multi.id, reviewerIds: [cht[0].id, tp[0].id], finalizerId: bdh[0].id });
  // Admin (CBNV Phòng CNTT) đi tuyến văn phòng bình thường; bảo đảm không tự duyệt
  await saveRouteRules(adminActor, period.id, rules);
  await saveDeptAssignments(adminActor, period.id, depts.map((d, di) => ({ departmentId: d.id, evaluatorId: bdh[blockOfDept(di)].id, finalizerId: gd.id })));
  const opened = await openPeriod(adminActor, period.id);
  console.log(`✓ Mở đợt minh họa: ${opened.evaluations} hồ sơ/phiếu (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // Đợt nháp để thử cấu hình/kiểm tra tuyến
  const draft = await createPeriod(adminActor, { code: "DEMO-Q1-2027", name: "[MINH HỌA] Đợt xét Quý I/2027 (đang cấu hình)", ...periodCfg, startDate: new Date(now.getTime() + 60 * 86400_000), endDate: new Date(now.getTime() + 150 * 86400_000), submitDeadline: new Date(now.getTime() + 120 * 86400_000), individualVersionIds: [], departmentVersionId: null });
  await saveRouteRules(adminActor, draft.id, rules.slice(0, 12));

  if (process.env.SEED_SIMULATE === "false") return done(t0);

  // ── Mô phỏng tiến độ ──
  const actorOf = async (u: User): Promise<Actor> => {
    const roles = await prisma.userRole.findMany({ where: { userId: u.id } });
    return { id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles: new Set([Role.EMPLOYEE, ...roles.map((r) => r.role)]), scopes: new Map(), sessionId: "seed", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: false, adminModules: new Set<string>() };
  };
  const evals = await prisma.evaluation.findMany({ where: { periodId: period.id, kind: "INDIVIDUAL" }, include: { items: { include: { criterion: true } } } });
  const userById = new Map(all.map((u) => [u.id, u]));
  const inputFor = (c: { method: string; maxScore: unknown; allowNa: boolean; code: string }, quality: number) => {
    const max = Number(c.maxScore);
    if (c.allowNa && rnd() < 0.3) return { na: true };
    if (c.method === "RATIO") {
      const den = int(8, 30);
      return { numerator: Math.min(den, Math.round(den * (0.6 + 0.4 * quality) + int(-1, 1))), denominator: den };
    }
    if (c.method === "TIERS") return { value: c.code === "DT" ? int(0, 50) : Math.round(50 + 50 * quality) };
    return { value: Math.round(max * (0.55 + 0.45 * quality) * 2) / 2 };
  };
  let saved = 0, submitted = 0, approved = 0, finalized = 0, returned = 0;
  const KEEP_DRAFT = new Set(["NV0001", "NV0002"]); // để người xem demo tự thao tác
  for (const ev of evals) {
    const u = userById.get(ev.subjectUserId!)!;
    if (KEEP_DRAFT.has(u.code)) continue;
    const r = rnd();
    if (r < 0.08) continue; // chưa làm gì
    const quality = Math.min(1, Math.max(0, 0.75 + (rnd() - 0.5) * 0.6));
    const actor = await actorOf(u);
    let version = ev.version;
    version = (await saveScores(actor, ev.id, version, 0, ev.items.map((i) => ({ criterionId: i.criterionId, input: inputFor(i.criterion, quality) })))).version;
    saved++;
    if (r < 0.2) continue; // lưu nháp
    await submit(actor, ev.id, version);
    submitted++;
    // Các cấp duyệt
    for (;;) {
      const cur = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id }, include: { steps: true } });
      const step = cur.steps.find((s) => s.level === cur.currentLevel)!;
      const ap = await actorOf(userById.get(step.approverId)!);
      const p = rnd();
      if (cur.status === "IN_REVIEW") {
        if (p < 0.25) break; // đang chờ duyệt
        if (p < 0.28) {
          await returnForRevision(ap, ev.id, cur.version, "Bổ sung minh chứng số liệu đúng hạn");
          returned++;
          break;
        }
        await approve(ap, ev.id, cur.version, "Thống nhất");
        approved++;
        continue;
      }
      if (cur.status === "PENDING_FINAL") {
        if (p < 0.35) break; // chờ chốt
        await finalize(ap, ev.id, cur.version);
        finalized++;
      }
      break;
    }
  }
  console.log(`✓ Mô phỏng: lưu ${saved}, gửi ${submitted}, duyệt ${approved}, chốt ${finalized}, trả ${returned}`);

  // Phiếu phòng ban: BĐH chấm một số phòng, chốt một phần
  const deptEvals = await prisma.evaluation.findMany({ where: { periodId: period.id, kind: "DEPARTMENT" }, include: { items: { include: { criterion: true } }, steps: true } });
  for (const [i, ev] of deptEvals.entries()) {
    if (i % 3 === 2) continue;
    const ev0 = ev.steps.find((s) => s.level === 0)!;
    const a = await actorOf(userById.get(ev0.approverId)!);
    const v = (await saveScores(a, ev.id, ev.version, 0, ev.items.map((it) => ({ criterionId: it.criterionId, input: inputFor(it.criterion, 0.8) })))).version;
    if (i % 3 === 1) continue;
    await submit(a, ev.id, v);
    if (i % 2 === 0) {
      const cur = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
      await finalize(await actorOf(gd), ev.id, cur.version);
    }
  }
  done(t0);
}

function done(t0: number) {
  console.log(`✓ Hoàn tất sau ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log("Tài khoản demo — đăng nhập bằng email <mã chữ thường>@demo.vn, vd qt0001@demo.vn (mật khẩu = SEED_DEMO_PASSWORD):");
  console.log("  QT0001 Chủ quản trị | GD0001 Giám đốc – chốt phiếu tập thể, xem báo cáo toàn công ty");
  console.log("  BDH01 BĐH Khối Thi công – chấm phòng ban, chốt cá nhân | TP01 Trưởng phòng Kỹ thuật | TP08 TP Nhân sự (xem báo cáo)");
  console.log("  CHT05 BCH Công trình A | NV0001 Kỹ sư Công trình A | NV0002 Chuyên viên VP | NV0003 Kỹ sư kiêm nhiệm");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
