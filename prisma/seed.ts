/**
 * Dữ liệu MINH HỌA cho máy dev / staging — CBNV mẫu, đại diện đơn vị, đợt xét theo quy trình 3 cấp.
 * KHÔNG chạy trên production. Chạy: SEED_DEMO_PASSWORD=... npm run db:seed
 *   SEED_RESET=true            xóa toàn bộ dữ liệu trước khi tạo
 *   SEED_ALL_USERS_PASSWORD=true  mọi tài khoản dùng mật khẩu demo
 *   SEED_SIMULATE=false         không mô phỏng tiến độ chấm
 */
import { PrismaClient, Role, LocationType, type User, type Prisma } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { computeSeesAllResults, type Actor } from "../src/lib/auth";
import { createPeriod, openPeriod } from "../src/server/services/periods";
import { saveUnitReps } from "../src/server/services/org";
import { saveSiteKpiSetup } from "../src/server/services/site-kpi";
import { parseBchConfig, saveBchSetup } from "../src/server/services/bch-kpi";
import { proposeBch } from "../src/server/services/proposals";
import { saveBchSheet, submitBch, forwardBch } from "../src/server/services/bch-kpi-sheets";
import { proposeEssay, saveEssaySheet, saveEssayTemplate, savePeriodEssay, submitEssay } from "../src/server/services/essay";
import type { EssayConfig } from "../src/server/kpi/essay";

const prisma = new PrismaClient();
const TOTAL = Number(process.env.SEED_TOTAL ?? 300);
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
  const tables = ["AdminGrant", "SiteSetting", "VoteEntry", "VoteBallot", "VoteCampaign", "AuditLog", "ImportBatch", "SiteKpiEntry", "SiteKpiSheet", "SiteKpiAssignment", "BchKpiEntry", "BchKpiSheet", "Period", "LoginThrottle", "PasswordReset", "Session", "UserRole", "EssayEntry", "EssaySheet", "EssayTemplate", "UnitRep", "_UserProjects", "User", "SiteProject", "Site", "Location", "Position", "Grade", "Department", "Block"];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(",")} CASCADE`);
}

const ESSAY: EssayConfig = {
  sections: [
    { title: "Kết quả công việc", questions: [{ id: "1", text: "Kết quả nổi bật trong kỳ", type: "TEXT_SCORE", max: 50 }, { id: "2", text: "Mức độ hoàn thành kế hoạch", type: "SCORE", max: 50 }] },
    { title: "Đề xuất", questions: [{ id: "3", text: "Đề xuất cải tiến cho kỳ tới", type: "TEXT" }] },
  ],
  grading: [{ label: "Xuất sắc", min: 90 }, { label: "Tốt", min: 80 }, { label: "Khá", min: 65 }, { label: "Trung bình", min: 50 }],
  fallback: "Chưa đạt",
};

async function main() {
  if (process.env.APP_ENV === "production") throw new Error("Không chạy dữ liệu minh họa trên production");
  const demoPw = process.env.SEED_DEMO_PASSWORD;
  if (!demoPw || demoPw.length < 10) throw new Error("Cần SEED_DEMO_PASSWORD (≥ 10 ký tự)");
  if (process.env.SEED_RESET === "true") await reset();
  else if (await prisma.user.count()) {
    console.log("CSDL đã có dữ liệu — bỏ qua. Dùng SEED_RESET=true để tạo lại.");
    return;
  }
  const t0 = Date.now();

  // ── Danh mục (mã tiền tố "DM-" để không trùng cơ cấu tổ chức thật do migration nạp sẵn) ──
  const C = (code: string) => `DM-${code}`;
  const blocks = await Promise.all(
    [["KTC", "Khối Thi công"], ["KKH", "Khối Kinh tế – Kế hoạch"], ["KHC", "Khối Hành chính – Nhân sự"], ["KTK", "Khối Tài chính – Kế toán"]]
      .map(([code, name]) => prisma.block.create({ data: { code: C(code), name: `[MH] ${name}` } })),
  );
  const deptDefs: [string, string, number][] = [
    ["TC-KT", "Phòng Kỹ thuật", 0], ["TC-QLTC", "Phòng Quản lý thi công", 0], ["KH-KH", "Phòng Kế hoạch", 1], ["KH-DT", "Phòng Đấu thầu", 1],
    ["HC-NS", "Phòng Nhân sự", 2], ["HC-CNTT", "Phòng Công nghệ thông tin", 2], ["TK-KT", "Phòng Kế toán", 3],
  ];
  const depts = await Promise.all(deptDefs.map(([code, name, b]) => prisma.department.create({ data: { code: C(code), name: `[MH] ${name}`, blockId: blocks[b].id } })));
  const vp = await prisma.location.upsert({ where: { code: "VP" }, create: { code: "VP", name: "Văn phòng công ty", type: LocationType.OFFICE }, update: {} }); // migration có thể đã tạo
  const regions = await Promise.all(
    [["KV-MB", "Khu vực miền Bắc"], ["KV-MT", "Khu vực miền Trung"], ["KV-MN", "Khu vực miền Nam"]].map(([code, name]) => prisma.location.create({ data: { code: C(code), name: `[MH] ${name}`, type: LocationType.CLUSTER } })),
  );
  const siteDefs = [["CUM01", "Cụm Hà Nội", 0], ["CUM02", "Cụm Hải Phòng", 0], ["CUM03", "Cụm Đà Nẵng", 1], ["CUM04", "Cụm Nha Trang", 1], ["CUM05", "Cụm TP.HCM", 2], ["CUM06", "Cụm Bình Dương", 2]] as const;
  const sites = await Promise.all(siteDefs.map(([code, name, r]) => prisma.site.create({ data: { code: C(code), name: `[MH] ${name}`, locationId: regions[r].id } })));
  const P: Record<string, string> = {};
  for (const [code, name] of [["GD", "Giám đốc"], ["KSV", "Kiểm soát viên"], ["TP", "Trưởng phòng"], ["CV", "Chuyên viên"], ["NV", "Nhân viên"]])
    P[code] = (await prisma.position.create({ data: { code: C(code), name } })).id;
  // Chức vụ công trường = chức danh bộ KPI cá nhân (mẫu B4 có sẵn từ migration)
  const bchTpl = await prisma.bchKpiTemplate.findFirst({ where: { code: "B4" } });
  const bchCfg = bchTpl ? parseBchConfig(bchTpl.config) : null;
  const sitePos: string[] = [];
  for (const t of bchCfg?.titles ?? []) sitePos.push((await prisma.position.create({ data: { code: C(`CD${String(t.no).padStart(2, "0")}`), name: `${t.name} [MH]`, bchTitleNo: t.no } })).id);
  if (!sitePos.length) sitePos.push((await prisma.position.create({ data: { code: C("KS"), name: "Kỹ sư công trường [MH]" } })).id);
  const G: Record<string, string> = {};
  for (const [i, code] of ["A1", "A2", "B1", "B2", "C1"].entries()) G[code] = (await prisma.grade.create({ data: { code: C(code), name: `Bậc ${code} [MH]`, level: 5 - i } })).id;

  // ── Tài khoản đánh giá (đăng nhập được) ──
  const demoHash = await hashPassword(demoPw);
  const allSame = process.env.SEED_ALL_USERS_PASSWORD === "true";
  const mk = (code: string, d: { name?: string; pos: string; grade: string; dept: number; loc?: string; site?: string | null; title?: string }, roles: Role[] = []) => prisma.user.create({
    data: {
      code, evaluator: true, email: `${code.toLowerCase()}@demo.vn`, fullName: d.name ?? fullName(), titleText: d.title ?? null,
      positionId: d.pos, gradeId: G[d.grade], departmentId: depts[d.dept].id, locationId: d.loc ?? vp.id, siteId: d.site ?? null,
      passwordHash: demoHash, isTempPassword: false, passwordChangedAt: new Date(),
      roles: roles.length ? { createMany: { data: roles.map((role) => ({ role })) } } : undefined,
    },
  });
  const admin = await mk("QT0001", { name: "Chủ quản trị (demo)", pos: P.CV, grade: "B1", dept: 5 }, [Role.ADMIN]);
  await prisma.user.update({ where: { id: admin.id }, data: { isOwner: true } });
  await mk("GD0001", { name: "Giám đốc – Ban Lãnh đạo (demo)", pos: P.GD, grade: "A1", dept: 4, title: "Giám đốc" }, [Role.FINALIZER]);
  const bks = await mk("BKS01", { name: "Trưởng Ban Kiểm soát (demo)", pos: P.KSV, grade: "A2", dept: 6, title: "Trưởng BKS" }, [Role.INSPECTOR]);
  await mk("HDQT01", { name: "Chủ tịch HĐQT (demo)", pos: P.GD, grade: "A1", dept: 4, title: "Chủ tịch HĐQT" }, [Role.BOARD]);
  // TP01: đại diện Cụm Hà Nội + Khối Thi công (để thử cả 2 phần); các đơn vị khác có đại diện riêng
  const tp01 = await mk("TP01", { name: "Đại diện Cụm Hà Nội & Khối Thi công (demo)", pos: sitePos[0], grade: "A2", dept: 1, loc: sites[0].locationId, site: sites[0].id, title: "Giám đốc dự án" });
  const siteRep: User[] = [tp01];
  for (let s = 1; s < sites.length; s++) siteRep.push(await mk(`CT${String(s + 1).padStart(2, "0")}`, { pos: sitePos[0], grade: "A2", dept: 1, loc: sites[s].locationId, site: sites[s].id, title: "Giám đốc dự án" }));
  const blockRep: User[] = [tp01];
  for (let b = 1; b < blocks.length; b++) blockRep.push(await mk(`VP${String(b + 1).padStart(2, "0")}`, { pos: P.TP, grade: "A2", dept: deptDefs.findIndex((d) => d[2] === b), title: "Trưởng phòng" }));

  // ── CBNV (danh sách được đánh giá — không đăng nhập) ──
  const n0 = await prisma.user.count();
  const batch: Prisma.UserCreateManyInput[] = [];
  for (let i = 1; i <= Math.max(0, TOTAL - n0); i++) {
    const code = `NV${String(i).padStart(4, "0")}`;
    const site = rnd() < 0.6 ? sites[i % sites.length] : null;
    batch.push({
      code, email: `${code.toLowerCase()}@demo.vn`, fullName: fullName(), evaluator: allSame,
      positionId: site ? pick(sitePos.length > 1 ? sitePos.slice(1) : sitePos) : pick([P.TP, P.CV, P.CV, P.NV]),
      gradeId: G[pick(["B1", "B2", "B2", "C1", "C1"])], departmentId: depts[site ? int(0, 1) : int(0, depts.length - 1)].id,
      locationId: site ? site.locationId : vp.id, siteId: site?.id ?? null,
      passwordHash: allSame ? demoHash : null, isTempPassword: false, passwordChangedAt: allSame ? new Date() : null,
    });
  }
  await prisma.user.createMany({ data: batch });
  const adminActor: Actor = { id: admin.id, code: admin.code, email: admin.email, fullName: admin.fullName, roles: new Set([Role.EMPLOYEE, Role.ADMIN]), sessionId: "seed", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: true, adminModules: new Set<string>(), seesAllResults: true };
  for (const [s, u] of siteRep.entries()) await saveUnitReps(adminActor, "SITE", sites[s].id, [u.id]);
  for (const [b, u] of blockRep.entries()) await saveUnitReps(adminActor, "BLOCK", blocks[b].id, [u.id]);
  const all = await prisma.user.findMany();
  console.log(`✓ Danh mục + ${all.length} người (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  // ── Đợt xét minh họa: KPI cụm + KPI chức danh + phiếu tự luận ──
  const now = new Date();
  const dates = { startDate: new Date(now.getTime() - 20 * 86400_000), endDate: new Date(now.getTime() + 40 * 86400_000), submitDeadline: new Date(now.getTime() + 15 * 86400_000) };
  const ind = await saveEssayTemplate(adminActor, null, { code: "DEMO-TLCN", name: "[MINH HỌA] Phiếu tự luận cá nhân văn phòng", kind: "INDIVIDUAL", config: ESSAY });
  const unit = await saveEssayTemplate(adminActor, null, { code: "DEMO-TLPB", name: "[MINH HỌA] Phiếu tự luận tập thể", kind: "UNIT", config: ESSAY });
  const period = await createPeriod(adminActor, { code: "DEMO-2026", name: "[MINH HỌA] Đợt xét thi đua năm 2026", isDemo: true, ...dates });
  const siteTpl = await prisma.siteKpiTemplate.findFirst({ where: { code: "V8" } });
  if (siteTpl) await saveSiteKpiSetup(adminActor, period.id, { templateId: siteTpl.id });
  if (bchTpl) await saveBchSetup(adminActor, period.id, { templateId: bchTpl.id });
  await savePeriodEssay(adminActor, period.id, { individualId: ind.id, unitId: unit.id });
  const opened = await openPeriod(adminActor, period.id);
  console.log(`✓ Mở đợt minh họa: ${opened.siteKpiSheets} phiếu KPI cụm`);
  await createPeriod(adminActor, { code: "DEMO-Q1-2027", name: "[MINH HỌA] Đợt xét Quý I/2027 (đang cấu hình)", isDemo: true, startDate: new Date(now.getTime() + 60 * 86400_000), endDate: new Date(now.getTime() + 150 * 86400_000), submitDeadline: new Date(now.getTime() + 120 * 86400_000) });

  if (process.env.SEED_SIMULATE === "false") return done(t0);

  // ── Tiến độ mẫu: mỗi đại diện đề xuất vài người, một phần đã gửi BKS / đã chuyển Lãnh đạo ──
  const roleRows = await prisma.userRole.findMany();
  const actorOf = (u: User): Actor => {
    const roles = new Set([Role.EMPLOYEE, ...roleRows.filter((r) => r.userId === u.id).map((r) => r.role)]);
    return { id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles, sessionId: "seed", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: false, adminModules: new Set<string>(), seesAllResults: computeSeesAllResults({ isOwner: false }, roles) };
  };
  let proposed = 0;
  if (bchCfg) {
    for (const [s, site] of sites.entries()) {
      const staff = all.filter((u) => u.siteId === site.id && u.id !== siteRep[s].id && sitePos.includes(u.positionId)).slice(0, 3);
      // Phân công Cấp 1 (bắt buộc trước khi đề xuất): đại diện cụm chấm các CBNV này
      await prisma.evalAssign.createMany({ data: staff.map((u) => ({ evaluatorId: siteRep[s].id, userId: u.id })), skipDuplicates: true });
      for (const [i, u] of staff.entries()) {
        const rep = actorOf(siteRep[s]);
        const { id } = await proposeBch(rep, period.id, u.id);
        proposed++;
        if (i === 0) continue; // để đại diện tự chấm
        const sheet = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } });
        const title = (sheet.config as unknown as { title: (typeof bchCfg.titles)[number] }).title;
        const values = Object.fromEntries(title.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (typeof c.norm === "number" ? c.norm : 1) : 0])) as Record<string, number | "Đạt">;
        const notes = Object.fromEntries(title.criteria.map((c) => [String(c.no), "Theo báo cáo tháng (minh họa)"]));
        const subs = Object.fromEntries(title.criteria.filter((c) => c.sub).map((c) => [String(c.no), 0]));
        let v = (await saveBchSheet(rep, id, sheet.version, { values, notes, subs, projects: title.projects ? 2 : null })).version;
        await submitBch(rep, id, v);
        if (i === 2) { v = (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version; await forwardBch(actorOf(bks), id, v); }
      }
    }
  }
  for (const [b, block] of blocks.entries()) {
    const rep = actorOf(blockRep[b]);
    const { id } = await proposeEssay(rep, period.id, "BLOCK", block.id);
    proposed++;
    const v0 = (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version;
    const v = (await saveEssaySheet(rep, id, v0, { answers: { 1: { text: "Hoàn thành kế hoạch năm (minh họa)", score: 42 }, 2: { score: 40 }, 3: { text: "Số hoá báo cáo" } } })).version;
    if (b % 2 === 0) await submitEssay(rep, id, v);
  }
  console.log(`✓ Tiến độ mẫu: ${proposed} phiếu đề xuất (Lãnh đạo GD0001 chốt các phiếu đã chuyển)`);
  done(t0);
}

function done(t0: number) {
  console.log(`✓ Hoàn tất sau ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log("Tài khoản demo — đăng nhập bằng ID (phần trước @demo.vn), mật khẩu = SEED_DEMO_PASSWORD:");
  console.log("  qt0001 Chủ quản trị | bks01 Cấp 2 – Ban Kiểm soát | gd0001 Cấp 3 – Ban Lãnh đạo | hdqt01 HĐQT (xem báo cáo)");
  console.log("  tp01 Đại diện Cụm Hà Nội & Khối Thi công (Cấp 1) | ct02…ct06, vp02…vp04 đại diện các đơn vị khác");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
