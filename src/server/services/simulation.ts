/**
 * MÔ PHỎNG ĐỢT XÉT trên chính hệ thống đang chạy (kể cả production), cách ly hoàn toàn với dữ liệu thật:
 *  - mọi khối/phòng/nơi làm việc/cụm/chức vụ/tài khoản tạo ra đều có isDemo = true, mã bắt đầu "MP-";
 *  - email dạng mp.<mã>@<đuôi công ty> — không bao giờ trùng người thật;
 *  - đợt xét isDemo: người dùng thật không thấy, tài khoản mô phỏng chỉ thấy đợt này;
 *  - chạy bằng CHÍNH các hàm nghiệp vụ (chấm, gửi, duyệt, trả, chốt, KPI cụm, bình chọn, đóng, công bố);
 *  - "Xóa dữ liệu mô phỏng" dọn sạch, không đụng dữ liệu thật.
 * Chạy nền (không giữ request), tiến độ lưu ở SiteSetting "simulation". Chỉ chủ hệ thống.
 */
import { EvalKind, LocationType, Prisma, Role, VoteTargetType, type User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { SIM_PREFIX } from "@/lib/demo";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid } from "@/lib/errors";
import { hashPassword, validateNewPassword } from "@/lib/password";
import type { Actor } from "@/lib/auth";
import { closePeriod, createPeriod, openPeriod, publishCriteriaVersion, publishPeriod, saveCriteriaVersion, saveDeptAssignments, saveRouteRules } from "./periods";
import { approve, finalize, returnForRevision, saveScores, submit } from "./evaluations";
import { saveSiteKpiSetup } from "./site-kpi";
import { approveSheet, finalizeSheet, saveSheet, submitSheet } from "./site-kpi-sheets";
import { campaignAction, campaignTargets, createCampaign, submitBallot, updateCampaign } from "./votes";
import type { SiteKpiConfig, SiteKpiInput } from "@/server/kpi/site-kpi";
import { saveBchSetup, savePositionTitles, parseBchConfig } from "./bch-kpi";
import { finalizeBch, forwardBch, saveBchSheet, submitBch } from "./bch-kpi-sheets";

const KEY = "simulation";
export const SIM_CODE = SIM_PREFIX;
const STALE_MS = 20 * 60_000;

export type SimAccount = { role: string; loginId: string; fullName: string };
export type SimStatus = {
  state: "idle" | "running" | "done" | "error" | "cleaning";
  step: string;
  pct: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  periodId?: string;
  summary?: Record<string, number | string>;
  /** Chế độ "đợt đang chạy dở": dừng ở nhiều bước để đăng nhập từng vai trò tự thao tác */
  live?: boolean;
  accounts?: SimAccount[];
};

export async function simStatus(): Promise<SimStatus & { stale: boolean; updatedAt: string | null }> {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  const v = (row?.value as SimStatus | undefined) ?? { state: "idle", step: "", pct: 0 };
  const stale = (v.state === "running" || v.state === "cleaning") && !!row && Date.now() - row.updatedAt.getTime() > STALE_MS;
  return { ...v, stale, updatedAt: row?.updatedAt.toISOString() ?? null };
}
async function setStatus(v: SimStatus) {
  const value = v as unknown as Prisma.InputJsonValue;
  await prisma.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}
const assertOwner = (a: Actor) => { if (!a.isOwner) throw forbidden("Chỉ chủ hệ thống chạy được mô phỏng"); };

// PRNG cố định → kết quả lặp lại được
function prng(seed: number) {
  let s = seed;
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const DEM = ["Văn", "Thị", "Hữu", "Đức", "Minh", "Thanh", "Ngọc", "Quang", "Hoài", "Anh", "Xuân", "Thu", "Gia", "Bảo"];
const TEN = ["An", "Bình", "Cường", "Dũng", "Hà", "Hải", "Hạnh", "Hiếu", "Hòa", "Hùng", "Khánh", "Lan", "Linh", "Long", "Mai", "Nam", "Ngân", "Phong", "Phúc", "Quân", "Sơn", "Tâm", "Thảo", "Thắng", "Trang", "Trung", "Tuấn", "Vân", "Việt", "Yến"];

/** Bắt đầu mô phỏng (chạy nền). Trả ngay trạng thái. */
export async function startSimulation(admin: Actor, input: { total: number; password: string; live?: boolean }) {
  assertOwner(admin);
  const total = Math.round(input.total);
  if (!(total >= 60 && total <= 1500)) throw invalid("Số CBNV mô phỏng từ 60 đến 1.500");
  validateNewPassword(input.password, "mp");
  const st = await simStatus();
  if ((st.state === "running" || st.state === "cleaning") && !st.stale) throw conflict("Đang chạy — chờ xong hoặc tải lại trang để xem tiến độ");
  if ((await prisma.period.count({ where: { isDemo: true, code: { startsWith: SIM_CODE } } })) || (await prisma.user.count({ where: { isDemo: true } })))
    throw invalid("Đã có dữ liệu mô phỏng — bấm “Xóa dữ liệu mô phỏng” trước khi chạy lại");
  const startedAt = new Date().toISOString();
  await setStatus({ state: "running", step: "Chuẩn bị", pct: 0, startedAt, live: !!input.live });
  await audit({ actorId: admin.id, action: "simulation.started", entityType: "System", entityId: null, after: { total } });
  void run(admin, total, input.password, startedAt, !!input.live).catch(async (e) => {
    await setStatus({ state: "error", step: "Lỗi", pct: 0, startedAt, finishedAt: new Date().toISOString(), error: errText(e) });
  });
  return simStatus();
}

/** Thông báo lỗi kèm chi tiết (vd danh sách lỗi cấu hình khi mở đợt) */
function errText(e: unknown) {
  if (!(e instanceof Error)) return String(e).slice(0, 1500);
  const d = (e as Error & { details?: unknown }).details;
  const det = Array.isArray(d) ? d.slice(0, 8).map((x) => (typeof x === "object" && x && "message" in x ? `${(x as { message: string }).message}${"ref" in x && (x as { ref?: string }).ref ? ` (${(x as { ref?: string }).ref})` : ""}` : String(x))).join("; ") : "";
  return `${e.message}${det ? ` — ${det}` : ""}`.slice(0, 1500);
}

async function run(admin: Actor, TOTAL: number, password: string, startedAt: string, LIVE = false) {
  const rnd = prng(20261212);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const name = () => `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`;
  const t0 = Date.now();
  const progress = (step: string, pct: number) => setStatus({ state: "running", step, pct: Math.round(pct), startedAt, live: LIVE });

  // ── 1. Danh mục mô phỏng ──
  await progress("Tạo cơ cấu tổ chức mô phỏng", 2);
  const D = { isDemo: true };
  const blockDefs = [["KTC", "Khối Thi công"], ["KKH", "Khối Kinh tế – Kế hoạch"], ["KHC", "Khối Hành chính – Nhân sự"], ["KTK", "Khối Tài chính – Kế toán"]];
  const blocks: Prisma.BlockGetPayload<object>[] = [];
  for (const [code, n] of blockDefs) blocks.push(await prisma.block.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}` } }));
  const deptDefs: [string, string, number][] = [
    ["TC-KT", "Phòng Kỹ thuật", 0], ["TC-QLTC", "Phòng Quản lý thi công", 0], ["TC-AT", "Phòng An toàn – Môi trường", 0], ["TC-TB", "Phòng Thiết bị – Vật tư", 0],
    ["KH-KH", "Phòng Kế hoạch", 1], ["KH-DT", "Phòng Đấu thầu", 1], ["KH-HD", "Phòng Hợp đồng", 1],
    ["HC-NS", "Phòng Nhân sự", 2], ["HC-HC", "Phòng Hành chính", 2], ["HC-CNTT", "Phòng Công nghệ thông tin", 2],
    ["TK-KT", "Phòng Kế toán", 3], ["TK-TC", "Phòng Tài chính", 3],
  ];
  const depts: Prisma.DepartmentGetPayload<object>[] = [];
  for (const [code, n, b] of deptDefs) depts.push(await prisma.department.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, blockId: blocks[b].id } }));
  const vp = await prisma.location.create({ data: { ...D, code: `${SIM_CODE}VP`, name: "[MP] Văn phòng công ty", type: LocationType.OFFICE } });
  const clusters: Prisma.LocationGetPayload<object>[] = [];
  for (const [code, n] of [["CUM-MB", "Cụm miền Bắc"], ["CUM-MT", "Cụm miền Trung"], ["CUM-MN", "Cụm miền Nam"]])
    clusters.push(await prisma.location.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, type: LocationType.CLUSTER } }));
  const siteDefs: [string, string, number][] = [
    ["CT-HN1", "Tòa nhà Hà Nội 1", 0], ["CT-HP", "Cảng Hải Phòng", 0], ["CT-BN", "KCN Bắc Ninh", 0], ["CT-QN", "Cầu Quảng Ninh", 0],
    ["CT-DN", "Công trình Đà Nẵng", 1], ["CT-HUE", "Bệnh viện Huế", 1], ["CT-QNG", "Nhà máy Quảng Ngãi", 1], ["CT-NT", "Resort Nha Trang", 1],
    ["CT-Q7", "Chung cư Quận 7", 2], ["CT-BD", "KCN Bình Dương", 2], ["CT-LA", "Kho Long An", 2], ["CT-CT", "Cầu Cần Thơ", 2],
  ];
  const sites: Prisma.SiteGetPayload<object>[] = [];
  for (const [code, n, c] of siteDefs) sites.push(await prisma.site.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, locationId: clusters[c].id } }));
  const P: Record<string, string> = {};
  for (const [code, n] of [["GD", "Giám đốc"], ["PGD", "Phó Giám đốc (BĐH)"], ["TP", "Trưởng phòng"], ["PP", "Phó phòng"], ["CHT", "Chỉ huy trưởng công trình"], ["KS", "Kỹ sư"], ["KTV", "Kỹ thuật viên"], ["CV", "Chuyên viên"], ["NV", "Nhân viên"], ["KSV", "Kiểm soát viên"], ["HDQT", "Chủ tịch HĐQT"]])
    P[code] = (await prisma.position.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}` } })).id;
  // Cấp bậc: dùng ĐÚNG danh mục cấp bậc thật (để thấy đủ mọi cấp); thiếu thì tạo cấp mô phỏng
  let grades = await prisma.grade.findMany({ where: { active: true, isDemo: false }, orderBy: [{ level: "desc" }, { code: "asc" }] });
  if (grades.length < 3) {
    grades = [];
    for (const [i, code] of ["A1", "A2", "B1", "B2", "C1"].entries()) grades.push(await prisma.grade.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] Bậc ${code}`, level: 5 - i } }));
  }
  const G = (i: number) => grades[Math.min(grades.length - 1, Math.max(0, i))];
  const tier = (from: number, to: number) => G(from + Math.floor(rnd() * Math.max(1, to - from + 1)));
  const nG = grades.length;

  // ── 2. Tài khoản mô phỏng ──
  await progress("Tạo tài khoản mô phỏng", 5);
  const hash = await hashPassword(password);
  const now = new Date();
  const base = { isDemo: true, evaluator: true, passwordHash: hash, isTempPassword: false, passwordChangedAt: now };
  const email = (code: string) => `mp.${code.toLowerCase()}@${env.companyDomain}`;
  const users: User[] = [];
  const mk = async (code: string, d: { name: string; pos: string; grade: string; dept: number; loc: string; site?: string | null }, roles: Role[] = []) => {
    const u = await prisma.user.create({
      data: {
        ...base, code: `${SIM_CODE}${code}`, email: email(code), fullName: d.name, positionId: P[d.pos], gradeId: d.grade,
        departmentId: depts[d.dept].id, locationId: d.loc, siteId: d.site ?? null, note: "Tài khoản MÔ PHỎNG — xóa bằng Quản trị → Mô phỏng đợt xét",
        roles: roles.length ? { createMany: { data: roles.map((role) => ({ role })) } } : undefined,
      },
    });
    users.push(u);
    return u;
  };
  const hdqt = await mk("HDQT01", { name: "Chủ tịch HĐQT (mô phỏng)", pos: "HDQT", grade: G(0).id, dept: 7, loc: vp.id }, [Role.BOARD]);
  const gd = await mk("GD01", { name: "Giám đốc (mô phỏng)", pos: "GD", grade: G(Math.min(1, nG - 1)).id, dept: 7, loc: vp.id }, [Role.FINALIZER, Role.REPORT_VIEWER]);
  await prisma.userScope.create({ data: { userId: gd.id, role: Role.REPORT_VIEWER, allDepartments: true } });
  const bks = await mk("BKS01", { name: "Kiểm soát viên BKS (mô phỏng)", pos: "KSV", grade: tier(1, Math.floor(nG / 3)).id, dept: 10, loc: vp.id }, [Role.REPORT_VIEWER, Role.INSPECTOR]);
  await prisma.userScope.create({ data: { userId: bks.id, role: Role.REPORT_VIEWER, allDepartments: true } });
  const bdh: User[] = [];
  for (let b = 0; b < 4; b++) {
    const u = await mk(`BDH0${b + 1}`, { name: `BĐH ${blockDefs[b][1].replace("Khối ", "")} (mô phỏng)`, pos: "PGD", grade: tier(1, Math.max(1, Math.floor(nG / 3))).id, dept: deptDefs.findIndex((x) => x[2] === b), loc: vp.id }, [Role.FUNCTIONAL_BOARD, Role.FINALIZER]);
    for (const [i, x] of deptDefs.entries()) if (x[2] === b) await prisma.userScope.create({ data: { userId: u.id, role: Role.FUNCTIONAL_BOARD, departmentId: depts[i].id } });
    bdh.push(u);
  }
  const mid = [Math.floor(nG / 4), Math.floor(nG / 2)] as const;
  const tp: User[] = [];
  for (let d = 0; d < depts.length; d++) tp.push(await mk(`TP${String(d + 1).padStart(2, "0")}`, { name: name(), pos: "TP", grade: tier(mid[0], mid[1]).id, dept: d, loc: vp.id }, [Role.MANAGER]));
  const cht: User[] = [];
  for (let s = 0; s < sites.length; s++) cht.push(await mk(`CHT${String(s + 1).padStart(2, "0")}`, { name: name(), pos: "CHT", grade: tier(mid[0], mid[1]).id, dept: 1, loc: sites[s].locationId, site: sites[s].id }, [Role.MANAGER]));
  // CBNV: ~55% công trường; cấp bậc trải đều từ giữa đến thấp nhất, bảo đảm đủ MỌI cấp bậc có người
  const rest = TOTAL - users.length;
  const batch: Prisma.UserCreateManyInput[] = [];
  for (let i = 1; i <= rest; i++) {
    const code = `NV${String(i).padStart(4, "0")}`;
    const atSite = rnd() < 0.55;
    const site = atSite ? pick(sites) : null;
    const dept = atSite ? (rnd() < 0.85 ? int(0, 3) : int(4, 6)) : int(0, depts.length - 1);
    const pos = atSite ? pick(["KS", "KS", "KTV", "KTV", "NV"]) : pick(["PP", "CV", "CV", "CV", "NV", "NV"]);
    const grade = i <= nG ? G(i - 1) : tier(Math.floor(nG / 3), nG - 1);
    batch.push({
      ...base, code: `${SIM_CODE}${code}`, email: email(code), fullName: name(), positionId: P[pos], gradeId: grade.id,
      departmentId: depts[dept].id, locationId: site ? site.locationId : vp.id, siteId: site?.id ?? null, note: "Tài khoản MÔ PHỎNG",
    });
  }
  await prisma.user.createMany({ data: batch });
  const all = await prisma.user.findMany({ where: { isDemo: true }, include: { roles: true } });
  const userById = new Map(all.map((u) => [u.id, u]));
  const actorCache = new Map<string, Actor>();
  const actorOf = (id: string): Actor => {
    if (!actorCache.has(id)) {
      const u = userById.get(id)!;
      actorCache.set(id, { id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles: new Set([Role.EMPLOYEE, ...u.roles.map((r) => r.role)]), scopes: new Map(), sessionId: "sim", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: false, adminModules: new Set(), isDemo: true });
    }
    return actorCache.get(id)!;
  };

  // ── 3. Bộ tiêu chí mô phỏng ──
  await progress("Tạo bộ tiêu chí", 8);
  const setA = await prisma.criteriaSet.create({ data: { code: `${SIM_CODE}CN-CT`, name: "[MP] Tiêu chí CBNV công trường", kind: "INDIVIDUAL", isDemo: true } });
  const setB = await prisma.criteriaSet.create({ data: { code: `${SIM_CODE}CN-VP`, name: "[MP] Tiêu chí CBNV văn phòng", kind: "INDIVIDUAL", isDemo: true } });
  const setD = await prisma.criteriaSet.create({ data: { code: `${SIM_CODE}TT-PB`, name: "[MP] Tiêu chí tập thể phòng ban", kind: "DEPARTMENT", isDemo: true } });
  const dh = (max: number) => ({ code: "DH", name: "Hoàn thành công việc đúng hạn", description: `${max} × số việc đúng hạn / số việc đến hạn`, evidenceSource: "Báo cáo tiến độ", maxScore: max, weight: 1, method: "RATIO" as const, params: { numeratorLabel: "Số việc đúng hạn", denominatorLabel: "Số việc đến hạn", zeroDenominator: "NA" }, decimals: 2, naPolicy: "EXCLUDE" as const, allowNa: false, requireEvidence: false });
  const man = (code: string, n: string, max: number, extra: object = {}) => ({ code, name: n, maxScore: max, weight: 1, method: "MANUAL" as const, params: {}, decimals: 1, naPolicy: "EXCLUDE" as const, allowNa: false, requireEvidence: false, ...extra });
  const tiers = (code: string, n: string, max: number, label: string, ts: [number, number][]) => ({ code, name: n, maxScore: max, weight: 1, method: "TIERS" as const, params: { valueLabel: label, tiers: ts.map(([min, score]) => ({ min, score })) }, decimals: 0, naPolicy: "EXCLUDE" as const, allowNa: false, requireEvidence: false });
  const vA = await saveCriteriaVersion(admin, { setId: setA.id, appliesTo: { positionIds: [P.CHT, P.KS, P.KTV] }, note: "Mô phỏng", criteria: [dh(20), tiers("CL", "Chất lượng công việc (% nghiệm thu đạt lần đầu)", 20, "% đạt lần đầu", [[95, 20], [85, 16], [70, 12], [50, 6]]), man("AT", "Tuân thủ an toàn lao động", 20), man("KL", "Ý thức kỷ luật, nội quy", 15), man("SK", "Sáng kiến, cải tiến", 10, { allowNa: true }), man("PH", "Phối hợp, tinh thần đồng đội", 15)] });
  const vB = await saveCriteriaVersion(admin, { setId: setB.id, appliesTo: { positionIds: [P.TP, P.PP, P.CV, P.NV, P.KSV] }, note: "Mô phỏng", criteria: [dh(25), man("CL", "Chất lượng công việc", 25), man("KL", "Ý thức kỷ luật, nội quy", 15), man("PH", "Phối hợp, tinh thần đồng đội", 15), tiers("DT", "Đào tạo, tự học (giờ)", 10, "Số giờ học", [[40, 10], [20, 7], [8, 4]]), man("SK", "Sáng kiến, cải tiến", 10, { allowNa: true })] });
  const vD = await saveCriteriaVersion(admin, { setId: setD.id, appliesTo: {}, note: "Mô phỏng", criteria: [{ code: "KH", name: "Hoàn thành kế hoạch năm", maxScore: 40, weight: 1, method: "RATIO", params: { numeratorLabel: "Chỉ tiêu đạt", denominatorLabel: "Tổng chỉ tiêu", zeroDenominator: "NA" }, decimals: 2, naPolicy: "EXCLUDE", allowNa: false, requireEvidence: false }, man("PH", "Phối hợp liên phòng", 20), man("TT", "Tuân thủ quy chế, báo cáo", 20), man("CT", "Cải tiến quy trình", 20, { allowNa: true })] });
  for (const v of [vA, vB, vD]) await publishCriteriaVersion(admin, v);

  // ── 4. Đợt xét mô phỏng: tuyến duyệt, phiếu phòng ban, KPI cụm, bình chọn ──
  await progress("Cấu hình đợt xét", 10);
  const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const period = await createPeriod(admin, {
    code: `${SIM_CODE}${stamp}`, name: `[MÔ PHỎNG] Đợt xét thi đua năm ${now.getFullYear()}`,
    startDate: new Date(now.getTime() - 30 * 86400_000), endDate: new Date(now.getTime() + 30 * 86400_000), submitDeadline: new Date(now.getTime() + 2 * 86400_000),
    individualVersionIds: [vA, vB], departmentVersionId: vD,
    audience: { positionIds: [P.TP, P.PP, P.CHT, P.KS, P.KTV, P.CV, P.NV, P.KSV] },
    gradingRules: [{ label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }, { label: "Khá", minPercent: 65 }, { label: "Trung bình", minPercent: 50 }, { label: "Chưa đạt", minPercent: 0 }],
    awardRules: [
      { title: "Chiến sĩ thi đua cơ sở", kind: "INDIVIDUAL", minPercent: 92, classifications: ["Xuất sắc"] },
      { title: "Lao động tiên tiến", kind: "INDIVIDUAL", minPercent: 80 },
      { title: "Tập thể lao động xuất sắc", kind: "DEPARTMENT", minPercent: 90 },
      { title: "Tập thể lao động tiên tiến", kind: "DEPARTMENT", minPercent: 80 },
    ],
    deptAggregation: { individualWeight: 0.3 }, deptFinalizerId: gd.id, isDemo: true,
  }, { simulation: true });
  const blockOf = (di: number) => deptDefs[di][2];
  type RR = Parameters<typeof saveRouteRules>[2][number];
  const rules: RR[] = [];
  depts.forEach((d, di) => rules.push({ name: `VP – ${d.name}`, priority: 0, departmentId: d.id, locationId: vp.id, reviewerIds: [tp[di].id], finalizerId: bdh[blockOf(di)].id }));
  sites.forEach((s, si) => {
    const seq = s.locationId === clusters[1].id; // Cụm miền Trung: BCH → TP nối tiếp (2 cấp duyệt)
    depts.forEach((d, di) => rules.push({ name: `${s.code} – ${d.code}${seq ? " (2 cấp)" : ""}`, priority: 0, siteId: s.id, departmentId: d.id, reviewerIds: seq ? [cht[si].id, tp[di].id] : [cht[si].id], finalizerId: bdh[blockOf(di)].id }));
  });
  tp.forEach((u, di) => rules.push({ name: `Đầu mối – ${u.code}`, priority: 0, employeeId: u.id, reviewerIds: [], finalizerId: bdh[blockOf(di)].id }));
  cht.forEach((u) => rules.push({ name: `Đầu mối – ${u.code}`, priority: 0, employeeId: u.id, reviewerIds: [tp[1].id], finalizerId: bdh[0].id }));
  rules.push({ name: `Đầu mối – ${bks.code}`, priority: 0, employeeId: bks.id, reviewerIds: [], finalizerId: gd.id });
  await saveRouteRules(admin, period.id, rules);
  await saveDeptAssignments(admin, period.id, depts.map((d, di) => ({ departmentId: d.id, evaluatorId: bdh[blockOf(di)].id, finalizerId: gd.id })));
  const tpl = await prisma.siteKpiTemplate.findFirst({ where: { code: "V8" } }) ?? await prisma.siteKpiTemplate.findFirst();
  if (tpl) await saveSiteKpiSetup(admin, period.id, { templateId: tpl.id, assignments: sites.map((s, si) => ({ siteId: s.id, preparerId: cht[si].id, checkerId: bks.id, finalizerId: gd.id })) });
  const camp = await createCampaign(admin, period.id, "[MP] Bình chọn phòng/ban/khối");
  await updateCampaign(admin, camp.id, camp.version, {
    name: "[MP] Bình chọn phòng/ban/khối", rules: "Chấm 0–100 cho từng đơn vị; không chấm đơn vị của chính mình.", scoreMin: 0, scoreMax: 100, decimals: 0,
    targetTypes: [VoteTargetType.DEPARTMENT, VoteTargetType.BLOCK], departmentIds: [], blockIds: [], requireAll: true, minTargets: 1, excludeOwnUnit: true,
    voterGradeIds: [], voterPositionIds: [P.GD, P.PGD, P.TP],
  });
  await campaignAction(admin, camp.id, "open");
  // KPI cá nhân theo chức danh: Chỉ huy trưởng chấm theo phiếu B4 (chức danh 4) — TP Quản lý thi công đánh giá cấp 1, BKS duyệt
  const bchTpl = await prisma.bchKpiTemplate.findFirst({ where: { code: "B4" } });
  const bchCfg = bchTpl ? parseBchConfig(bchTpl.config) : null;
  const bchTitle = bchCfg?.titles.find((t) => t.no === 4) ?? null;
  if (bchTpl && bchTitle) {
    await savePositionTitles(admin, [{ positionId: P.CHT, titleNo: bchTitle.no }]);
    await saveBchSetup(admin, period.id, { templateId: bchTpl.id, assignments: cht.map((u, si) => ({ userId: u.id, titleNo: bchTitle.no, siteId: sites[si].id, assessorId: tp[1].id, reviewerId: bks.id })) });
  }
  await progress("Mở đợt xét", 12);
  const opened = await openPeriod(admin, period.id);

  // ── 5. Hồ sơ cá nhân: tự chấm → gửi → (trả bổ sung → gửi lại) → duyệt các cấp → chốt ──
  const evals = await prisma.evaluation.findMany({ where: { periodId: period.id, kind: EvalKind.INDIVIDUAL }, include: { items: { include: { criterion: true } } } });
  const inputFor = (c: { method: string; maxScore: unknown; allowNa: boolean; code: string }, q: number) => {
    const max = Number(c.maxScore);
    if (c.allowNa && rnd() < 0.3) return { na: true };
    if (c.method === "RATIO") { const den = int(8, 30); return { numerator: Math.max(0, Math.min(den, Math.round(den * q + int(-1, 1)))), denominator: den }; }
    if (c.method === "TIERS") return { value: c.code === "DT" ? Math.round(50 * q) : Math.round(40 + 60 * q) };
    return { value: Math.max(0, Math.min(max, Math.round(max * q * 2) / 2)) };
  };
  let returned = 0, finalized = 0, approvals = 0;
  // Chế độ đang chạy dở: mỗi hồ sơ dừng ở 1 bước (nháp / chờ duyệt / đã qua cấp 1 / đã chốt); 2 CBNV mẫu luôn để nháp
  type Target = "draft" | "saved" | "submitted" | "reviewed" | "final";
  const keepDraft = new Set<string>();
  if (LIVE) {
    const nvs = all.filter((u) => u.code.startsWith(`${SIM_CODE}NV`)).sort((a, b) => a.code.localeCompare(b.code));
    const s1 = nvs.find((u) => u.siteId), o1 = nvs.find((u) => !u.siteId);
    if (s1) keepDraft.add(s1.id); if (o1) keepDraft.add(o1.id);
  }
  const targetOf = (i: number, uid: string): Target => {
    if (!LIVE) return "final";
    if (keepDraft.has(uid)) return "draft";
    return (["draft", "saved", "submitted", "submitted", "reviewed", "final", "final", "final", "submitted", "reviewed"] as Target[])[i % 10];
  };
  for (const [i, ev] of evals.entries()) {
    if (i % 25 === 0) await progress(`Hồ sơ cá nhân ${i}/${evals.length}`, 12 + (i / evals.length) * 63);
    const me = actorOf(ev.subjectUserId!);
    const target = targetOf(i, ev.subjectUserId!);
    if (target === "draft") continue;
    // Chất lượng trải rộng → đủ các mức xếp loại
    const q = Math.max(0.35, Math.min(0.97, 0.5 + rnd() * 0.47 + (rnd() < 0.05 ? 0.03 : 0)));
    let v = (await saveScores(me, ev.id, ev.version, 0, ev.items.map((it) => ({ criterionId: it.criterionId, input: inputFor(it.criterion, q) })))).version;
    if (target === "saved") continue;
    await submit(me, ev.id, v);
    if (target === "submitted") continue;
    let returnedOnce = i % 16 !== 5; // ~6% hồ sơ bị trả bổ sung 1 lần (cố định, luôn có)
    let reviewedOnce = false;
    for (;;) {
      const cur = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id }, include: { steps: true } });
      if (cur.status === "FINALIZED") { finalized++; break; }
      const step = cur.steps.find((s) => s.level === cur.currentLevel)!;
      const ap = actorOf(step.approverId);
      if (cur.status === "IN_REVIEW") {
        if (!returnedOnce) {
          returnedOnce = true;
          await returnForRevision(ap, ev.id, cur.version, "Bổ sung minh chứng số liệu đúng hạn (mô phỏng)");
          returned++;
          const r = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
          v = (await saveScores(me, ev.id, r.version, 0, ev.items.map((it) => ({ criterionId: it.criterionId, input: inputFor(it.criterion, q) })))).version;
          await submit(me, ev.id, v);
          continue;
        }
        await approve(ap, ev.id, cur.version, rnd() < 0.3 ? "Thống nhất" : undefined);
        approvals++;
        if (target === "reviewed" && !reviewedOnce) break; // dừng sau cấp duyệt đầu tiên
        reviewedOnce = true;
        continue;
      }
      if (cur.status === "PENDING_FINAL") { await finalize(ap, ev.id, cur.version, "Đồng ý"); continue; }
      throw new Error(`Hồ sơ ${ev.id} ở trạng thái không mong đợi: ${cur.status}`);
    }
  }

  // ── 6. Phiếu phòng ban: BĐH chấm → Giám đốc chốt ──
  await progress("Phiếu phòng ban", 76);
  const deptEvals = await prisma.evaluation.findMany({ where: { periodId: period.id, kind: EvalKind.DEPARTMENT }, include: { items: { include: { criterion: true } }, steps: true } });
  for (const [di, ev] of deptEvals.entries()) {
    if (LIVE && di % 2 === 1) continue; // để BĐH tự chấm
    const a = actorOf(ev.steps.find((s) => s.level === 0)!.approverId);
    const v = (await saveScores(a, ev.id, ev.version, 0, ev.items.map((it) => ({ criterionId: it.criterionId, input: inputFor(it.criterion, 0.65 + rnd() * 0.35) })))).version;
    await submit(a, ev.id, v);
    if (LIVE) continue; // chờ Giám đốc chốt
    const cur = await prisma.evaluation.findUniqueOrThrow({ where: { id: ev.id } });
    await finalize(actorOf(gd.id), ev.id, cur.version, "Đồng ý");
  }

  // ── 7. Bình chọn phòng/ban/khối ──
  await progress("Bình chọn phòng/ban/khối", 80);
  const voters = all.filter((u) => [P.GD, P.PGD, P.TP].includes(u.positionId));
  const targets = await campaignTargets({ ...camp, periodId: period.id });
  const own = (t: (typeof targets)[number], u: User) => t.targetId === u.departmentId || t.targetId === depts.find((d) => d.id === u.departmentId)?.blockId;
  for (const [vi, u] of voters.entries()) {
    if (LIVE && vi % 2 === 0) continue; // để một nửa người bình chọn tự làm
    await submitBallot(actorOf(u.id), camp.id, { entries: targets.filter((t) => !own(t, u)).map((t) => ({ targetType: t.targetType, targetId: t.targetId, score: int(60, 98) })) });
  }
  if (!LIVE) await campaignAction(admin, camp.id, "close");

  // ── 8. KPI cụm công trình: BCH lập → BKS kiểm tra (sửa vài ô) → BLĐ chốt ──
  await progress("KPI cụm công trình", 85);
  const sheets = await prisma.siteKpiSheet.findMany({ where: { periodId: period.id } });
  for (const [ki, sh] of sheets.entries()) {
    if (LIVE && ki % 3 === 0) continue; // để BCH tự lập phiếu
    const cfg = sh.config as unknown as SiteKpiConfig;
    const cc = int(3, 8);
    const plan = int(300, 1500);
    const actual = Math.round(plan * (0.75 + rnd() * 0.35));
    const penalty = rnd() < 0.3 ? 0 : int(20, 300);
    const values: SiteKpiInput["values"] = {};
    for (const c of cfg.criteria) {
      if (c.allowNa && rnd() < 0.1) { values[c.code] = "NA"; continue; }
      values[c.code] = c.method === "TL" ? Math.round((0.7 + rnd() * 0.3) * 1000) / 1000
        : c.method === "HM" ? int(0, Math.max(1, Math.ceil(c.target) + (rnd() < 0.15 ? 2 : 0)))
        : c.method === "CL" ? (rnd() < 0.05 ? 1 : 0)
        : Math.round((0.93 + rnd() * 0.13) * 1000) / 1000;
    }
    const input: SiteKpiInput = { contractCount: cc, contractValue: int(800, 4200), plan, actualSL: actual, slCum: Math.round(actual * (1.5 + rnd() * 1.5)), penalty, unresolved: Math.round(penalty * rnd() * 0.5), iv1a: rnd() < 0.9 ? cc : cc - 1, values };
    let v = (await saveSheet(actorOf(sh.preparerId), sh.id, sh.version, input)).version;
    await submitSheet(actorOf(sh.preparerId), sh.id, v);
    if (LIVE && ki % 3 === 1) continue; // chờ BKS kiểm tra
    let cur = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sh.id } });
    if (rnd() < 0.5) { // BKS điều chỉnh 1 ô
      const c = cfg.criteria.find((x) => x.method === "HM")!;
      v = (await saveSheet(actorOf(sh.checkerId), sh.id, cur.version, { ...input, values: { ...values, [c.code]: Number(values[c.code] ?? 0) + 1 } })).version;
      cur = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sh.id } });
    }
    await approveSheet(actorOf(sh.checkerId), sh.id, cur.version, "BKS đã kiểm tra (mô phỏng)");
    cur = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sh.id } });
    await finalizeSheet(actorOf(sh.finalizerId), sh.id, cur.version, "BLĐ chốt (mô phỏng)");
  }

  // ── 9. KPI cá nhân theo chức danh: cấp 1 chấm → BKS duyệt ──
  await progress("KPI cá nhân theo chức danh", 92);
  const bchSheets = await prisma.bchKpiSheet.findMany({ where: { periodId: period.id }, orderBy: { createdAt: "asc" } });
  if (bchTitle) for (const [bi, sh] of bchSheets.entries()) {
    if (LIVE && bi % 3 === 0) continue; // để người đánh giá cấp 1 tự chấm
    const values: Record<string, number | "Đạt" | "Không đạt" | "N/A" | null> = {}, notes: Record<string, string> = {};
    for (const c of bchTitle.criteria) {
      const k = String(c.no);
      values[k] = c.method === "PASS" ? (rnd() < 0.9 ? "Đạt" : "Không đạt")
        : c.method === "RATIO" || c.method === "DOWN" ? Math.round((typeof c.norm === "number" ? c.norm : 1) * (0.85 + rnd() * 0.2) * 1000) / 1000
        : rnd() < 0.7 ? 0 : int(1, 2);
      if (rnd() < 0.9) notes[k] = "Theo báo cáo tháng (mô phỏng)";
    }
    const subs = Object.fromEntries(bchTitle.criteria.filter((c) => c.sub).map((c) => [String(c.no), 0]));
    const input = { values, notes, subs, projects: bchTitle.projects ? int(1, 3) : null };
    const v = (await saveBchSheet(actorOf(sh.assessorId), sh.id, sh.version, input)).version;
    await submitBch(actorOf(sh.assessorId), sh.id, v);
    if (LIVE && bi % 3 === 1) continue; // chờ BKS (cấp 2)
    const cur = await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id: sh.id } });
    await forwardBch(actorOf(sh.reviewerId), sh.id, cur.version);
    if (LIVE && bi % 3 === 2) continue; // chờ Ban Lãnh đạo (cấp 3) xác nhận
    await finalizeBch(actorOf(gd.id), sh.id, cur.version + 1);
  }

  // ── 10. Đóng & công bố (chế độ đang chạy dở: giữ đợt mở để tự thao tác) ──
  if (!LIVE) {
    await progress("Đóng và công bố đợt", 95);
    await closePeriod(admin, period.id);
    await publishPeriod(admin, period.id);
  }

  const byClass = await prisma.evaluation.groupBy({ by: ["classification"], where: { periodId: period.id, kind: EvalKind.INDIVIDUAL }, _count: true });
  const usedGrades = await prisma.user.groupBy({ by: ["gradeId"], where: { isDemo: true }, _count: true });
  const loginId = (u: User) => u.email!.split("@")[0];
  const nv = all.filter((u) => u.code.startsWith(`${SIM_CODE}NV`)).sort((a, b) => a.code.localeCompare(b.code));
  const siteStaff = nv.find((u) => u.siteId);
  const officeStaff = nv.find((u) => !u.siteId);
  await setStatus({
    state: "done", step: "Hoàn tất", pct: 100, startedAt, finishedAt: new Date().toISOString(), periodId: period.id, live: LIVE,
    summary: {
      "Tài khoản": all.length, "Cấp bậc có người": `${usedGrades.length}/${grades.length}`, "Hồ sơ cá nhân": evals.length, "Phiếu phòng ban": deptEvals.length,
      "Lượt duyệt": approvals, "Lượt trả bổ sung": returned, "Hồ sơ đã chốt": finalized, "Phiếu bình chọn": voters.length, "Phiếu KPI cụm": sheets.length, "Phiếu KPI chức danh": bchSheets.length,
      ...Object.fromEntries(byClass.map((c) => [`Xếp loại: ${c.classification ?? "—"}`, c._count])),
      "Hồ sơ/phiếu khi mở đợt": opened.evaluations, "Thời gian (giây)": Math.round((Date.now() - t0) / 1000),
    },
    accounts: [
      { role: "HĐQT (xem toàn bộ kết quả)", loginId: loginId(hdqt), fullName: hdqt.fullName },
      { role: "Giám đốc — chốt phiếu phòng ban, KPI cụm, xem báo cáo", loginId: loginId(gd), fullName: gd.fullName },
      { role: "BKS — kiểm tra KPI cụm, xem báo cáo", loginId: loginId(bks), fullName: bks.fullName },
      { role: "BĐH Khối Thi công — chấm phòng ban, chốt hồ sơ", loginId: loginId(bdh[0]), fullName: bdh[0].fullName },
      { role: "Trưởng phòng Kỹ thuật — duyệt", loginId: loginId(tp[0]), fullName: tp[0].fullName },
      { role: "TP Quản lý thi công — duyệt, chấm KPI cá nhân theo chức danh cấp 1", loginId: loginId(tp[1]), fullName: tp[1].fullName },
      { role: "Chỉ huy trưởng — duyệt, lập KPI cụm", loginId: loginId(cht[4]), fullName: cht[4].fullName },
      ...(siteStaff ? [{ role: "CBNV công trường", loginId: loginId(siteStaff), fullName: siteStaff.fullName }] : []),
      ...(officeStaff ? [{ role: "CBNV văn phòng", loginId: loginId(officeStaff), fullName: officeStaff.fullName }] : []),
    ],
  });
  await audit({ actorId: admin.id, action: "simulation.finished", entityType: "Period", entityId: period.id, after: { users: all.length, evaluations: opened.evaluations } });
}

/** Xóa toàn bộ dữ liệu mô phỏng (chỉ bản ghi isDemo; không đụng dữ liệu thật). */
export async function cleanSimulation(admin: Actor) {
  assertOwner(admin);
  const st = await simStatus();
  if ((st.state === "running" || st.state === "cleaning") && !st.stale) throw conflict("Mô phỏng đang chạy — chờ xong rồi xóa");
  await setStatus({ state: "cleaning", step: "Đang xóa dữ liệu mô phỏng", pct: 50 });
  const periods = (await prisma.period.findMany({ where: { isDemo: true, code: { startsWith: SIM_CODE } }, select: { id: true } })).map((p) => p.id);
  const users = (await prisma.user.findMany({ where: { isDemo: true }, select: { id: true } })).map((u) => u.id);
  const counts: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    counts.campaigns = (await tx.voteCampaign.deleteMany({ where: { periodId: { in: periods } } })).count;
    await tx.voteBallot.deleteMany({ where: { voterId: { in: users } } });
    counts.siteKpiSheets = (await tx.siteKpiSheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.bchKpiSheets = (await tx.bchKpiSheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.evaluations = (await tx.evaluation.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.periods = (await tx.period.deleteMany({ where: { id: { in: periods } } })).count;
    const sets = (await tx.criteriaSet.findMany({ where: { isDemo: true, code: { startsWith: SIM_CODE } }, select: { id: true } })).map((s) => s.id);
    await tx.criteriaVersion.deleteMany({ where: { setId: { in: sets } } });
    await tx.criteriaSet.deleteMany({ where: { id: { in: sets } } });
    await tx.loginThrottle.deleteMany({ where: { key: { startsWith: "acc:mp." } } });
    counts.users = (await tx.user.deleteMany({ where: { id: { in: users } } })).count;
    await tx.site.deleteMany({ where: { isDemo: true } });
    await tx.location.deleteMany({ where: { isDemo: true } });
    await tx.department.deleteMany({ where: { isDemo: true } });
    await tx.block.deleteMany({ where: { isDemo: true } });
    await tx.position.deleteMany({ where: { isDemo: true } });
    await tx.grade.deleteMany({ where: { isDemo: true } });
  }, { timeout: 180_000 });
  await setStatus({ state: "idle", step: "Đã xóa dữ liệu mô phỏng", pct: 0, finishedAt: new Date().toISOString() });
  await audit({ actorId: admin.id, action: "simulation.cleaned", entityType: "System", entityId: null, after: counts });
  return counts;
}
