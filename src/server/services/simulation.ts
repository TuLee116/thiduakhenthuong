/**
 * MÔ PHỎNG ĐỢT XÉT trên chính hệ thống đang chạy (kể cả production), cách ly hoàn toàn với dữ liệu thật:
 *  - mọi khối/phòng/nơi làm việc/cụm/chức vụ/tài khoản tạo ra đều có isDemo = true, mã bắt đầu "MP-";
 *  - email dạng mp.<mã>@<đuôi công ty> — không bao giờ trùng người thật;
 *  - đợt xét isDemo: người dùng thật không thấy, tài khoản mô phỏng chỉ thấy đợt này;
 *  - chạy bằng CHÍNH các hàm nghiệp vụ theo quy trình mới: đại diện đơn vị (Cấp 1) đề xuất & chấm →
 *    Ban Kiểm soát (Cấp 2) giữ nguyên / điều chỉnh → Ban Lãnh đạo (Cấp 3) xác nhận & chốt; KPI cụm, phiếu tự luận, bình chọn;
 *  - "Xóa dữ liệu mô phỏng" dọn sạch, không đụng dữ liệu thật.
 * Chạy nền (không giữ request), tiến độ lưu ở SiteSetting "simulation". Chỉ chủ hệ thống.
 */
import { LocationType, Prisma, Role, VoteTargetType, type User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { SIM_PREFIX } from "@/lib/demo";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid } from "@/lib/errors";
import { hashPassword, validateNewPassword } from "@/lib/password";
import { computeSeesAllResults, type Actor } from "@/lib/auth";
import { closePeriod, createPeriod, openPeriod, publishPeriod } from "./periods";
import { saveUnitReps } from "./org";
import { saveSiteKpiSetup } from "./site-kpi";
import { approveSheet, finalizeSheet, returnSheet, saveSheet, submitSheet } from "./site-kpi-sheets";
import { campaignAction, campaignTargets, createCampaign, submitBallot, updateCampaign } from "./votes";
import type { SiteKpiConfig, SiteKpiInput } from "@/server/kpi/site-kpi";
import type { BchConfig } from "@/server/kpi/bch-kpi";
import type { EssayConfig } from "@/server/kpi/essay";
import { saveBchSetup, parseBchConfig } from "./bch-kpi";
import { finalizeBch, forwardBch, returnBch, saveBchSheet, submitBch } from "./bch-kpi-sheets";
import { proposeBch } from "./proposals";
import { finalizeEssay, forwardEssay, proposeEssay, returnEssay, saveEssaySheet, savePeriodEssay, saveEssayTemplate, submitEssay } from "./essay";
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

const essayCfg = (unit: boolean): EssayConfig => ({
  sections: [
    { title: unit ? "Kết quả hoạt động của phòng ban" : "Kết quả công việc", questions: [
      { id: "1", text: unit ? "Mức độ hoàn thành kế hoạch năm" : "Kết quả nổi bật trong kỳ", type: "TEXT_SCORE", max: 40 },
      { id: "2", text: unit ? "Chất lượng phối hợp liên phòng" : "Mức độ hoàn thành kế hoạch được giao", type: "SCORE", max: 30 },
    ] },
    { title: unit ? "Tuân thủ & cải tiến" : "Thái độ & phát triển", questions: [
      { id: "3", text: unit ? "Tuân thủ quy chế, chế độ báo cáo" : "Tinh thần phối hợp, kỷ luật", type: "TEXT_SCORE", max: 30 },
      { id: "4", text: "Đề xuất cải tiến cho kỳ tới", type: "TEXT" },
    ] },
  ],
  grading: [{ label: "Xuất sắc", min: 90 }, { label: "Tốt", min: 80 }, { label: "Khá", min: 65 }, { label: "Trung bình", min: 50 }],
  fallback: "Chưa đạt",
});

async function run(admin: Actor, TOTAL: number, password: string, startedAt: string, LIVE = false) {
  const rnd = prng(20261212);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const name = () => `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`;
  const t0 = Date.now();
  const progress = (step: string, pct: number) => setStatus({ state: "running", step, pct: Math.round(pct), startedAt, live: LIVE });
  // Chế độ đang chạy dở: mỗi phiếu dừng ở 1 bước để tự đăng nhập thao tác
  type Target = "draft" | "saved" | "submitted" | "returned" | "forwarded" | "final";
  const targetOf = (i: number): Target => (LIVE ? (["draft", "saved", "submitted", "returned", "forwarded", "final", "submitted", "final"] as Target[])[i % 8] : "final");
  const returnOnce = (i: number) => (LIVE ? targetOf(i) === "returned" : i % 9 === 4); // ~11% phiếu bị BKS trả lại 1 lần

  // ── 1. Cơ cấu tổ chức mô phỏng ──
  await progress("Tạo cơ cấu tổ chức mô phỏng", 2);
  const D = { isDemo: true };
  const blockDefs = [["KTC", "Khối Thi công"], ["KKH", "Khối Kinh tế – Kế hoạch"], ["KHC", "Khối Hành chính – Nhân sự"], ["KTK", "Khối Tài chính – Kế toán"]];
  const blocks: Prisma.BlockGetPayload<object>[] = [];
  for (const [code, n] of blockDefs) blocks.push(await prisma.block.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}` } }));
  const deptDefs: [string, string, number][] = [
    ["TC-KT", "Phòng Kỹ thuật", 0], ["TC-QLTC", "Phòng Quản lý thi công", 0], ["TC-AT", "Phòng An toàn – Môi trường", 0],
    ["KH-KH", "Phòng Kế hoạch", 1], ["KH-DT", "Phòng Đấu thầu", 1],
    ["HC-NS", "Phòng Nhân sự", 2], ["HC-HC", "Phòng Hành chính", 2],
    ["TK-KT", "Phòng Kế toán", 3], ["TK-TC", "Phòng Tài chính", 3],
  ];
  const depts: Prisma.DepartmentGetPayload<object>[] = [];
  for (const [code, n, b] of deptDefs) depts.push(await prisma.department.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, blockId: blocks[b].id } }));
  const vp = await prisma.location.create({ data: { ...D, code: `${SIM_CODE}VP`, name: "[MP] Văn phòng công ty", type: LocationType.OFFICE } });
  const regions: Prisma.LocationGetPayload<object>[] = [];
  for (const [code, n] of [["KV-MB", "Khu vực miền Bắc"], ["KV-MT", "Khu vực miền Trung"], ["KV-MN", "Khu vực miền Nam"]])
    regions.push(await prisma.location.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, type: LocationType.CLUSTER } }));
  const siteDefs: [string, string, number][] = [
    ["CUM01", "Cụm Hà Nội", 0], ["CUM02", "Cụm Hải Phòng – Quảng Ninh", 0], ["CUM03", "Cụm Bắc Ninh", 0],
    ["CUM04", "Cụm Đà Nẵng", 1], ["CUM05", "Cụm Huế – Quảng Ngãi", 1], ["CUM06", "Cụm Nha Trang", 1],
    ["CUM07", "Cụm TP.HCM", 2], ["CUM08", "Cụm Bình Dương", 2], ["CUM09", "Cụm Long An – Cần Thơ", 2],
  ];
  const sites: Prisma.SiteGetPayload<object>[] = [];
  for (const [code, n, r] of siteDefs) sites.push(await prisma.site.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}`, locationId: regions[r].id } }));
  const P: Record<string, string> = {};
  for (const [code, n] of [["HDQT", "Chủ tịch HĐQT"], ["GD", "Giám đốc"], ["KSV", "Kiểm soát viên"], ["TP", "Trưởng phòng"], ["CV", "Chuyên viên"], ["NV", "Nhân viên"]])
    P[code] = (await prisma.position.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] ${n}` } })).id;
  // Chức vụ công trường = đúng các chức danh của bộ KPI cá nhân (mẫu B4), gắn sẵn chức danh
  const bchTpl = await prisma.bchKpiTemplate.findFirst({ where: { code: "B4", active: true } }) ?? await prisma.bchKpiTemplate.findFirst({ where: { active: true } });
  const bchCfg: BchConfig | null = bchTpl ? parseBchConfig(bchTpl.config) : null;
  const sitePos: string[] = [];
  for (const t of bchCfg?.titles ?? []) sitePos.push((await prisma.position.create({ data: { ...D, code: `${SIM_CODE}CD${String(t.no).padStart(2, "0")}`, name: `[MP] ${t.name}`, bchTitleNo: t.no } })).id);
  if (!sitePos.length) sitePos.push((await prisma.position.create({ data: { ...D, code: `${SIM_CODE}KS`, name: "[MP] Kỹ sư công trường" } })).id);
  // Cấp bậc: dùng danh mục cấp bậc thật; thiếu thì tạo cấp mô phỏng
  let grades = await prisma.grade.findMany({ where: { active: true, isDemo: false }, orderBy: [{ level: "desc" }, { code: "asc" }] });
  if (grades.length < 3) {
    grades = [];
    for (const [i, code] of ["A1", "A2", "B1", "B2", "C1"].entries()) grades.push(await prisma.grade.create({ data: { ...D, code: `${SIM_CODE}${code}`, name: `[MP] Bậc ${code}`, level: 5 - i } }));
  }
  const G = (i: number) => grades[Math.min(grades.length - 1, Math.max(0, i))];
  const nG = grades.length;
  const lowGrade = () => G(int(Math.floor(nG / 3), nG - 1));

  // ── 2. Tài khoản: chỉ người đánh giá đăng nhập; CBNV là danh sách ──
  await progress("Tạo tài khoản mô phỏng", 5);
  const hash = await hashPassword(password);
  const now = new Date();
  const login = { isDemo: true, evaluator: true, passwordHash: hash, isTempPassword: false, passwordChangedAt: now };
  const email = (code: string) => `mp.${code.toLowerCase()}@${env.companyDomain}`;
  const note = "Tài khoản MÔ PHỎNG — xóa bằng Quản trị → Mô phỏng đợt xét";
  const mk = (code: string, d: { name: string; pos: string; grade: string; dept: number; loc?: string; site?: string | null; title?: string }, roles: Role[] = []) => prisma.user.create({
    data: {
      ...login, code: `${SIM_CODE}${code}`, email: email(code), fullName: d.name, positionId: d.pos, gradeId: d.grade, titleText: d.title ?? null,
      departmentId: depts[d.dept].id, locationId: d.loc ?? vp.id, siteId: d.site ?? null, note,
      roles: roles.length ? { createMany: { data: roles.map((role) => ({ role })) } } : undefined,
    },
  });
  const hdqt = await mk("HDQT01", { name: "Chủ tịch HĐQT (mô phỏng)", pos: P.HDQT, grade: G(0).id, dept: 5 }, [Role.BOARD]);
  const gd = await mk("LD01", { name: "Giám đốc – Ban Lãnh đạo (mô phỏng)", pos: P.GD, grade: G(1).id, dept: 5, title: "Giám đốc" }, [Role.FINALIZER]);
  const bks = await mk("BKS01", { name: "Trưởng Ban Kiểm soát (mô phỏng)", pos: P.KSV, grade: G(2).id, dept: 7, title: "Trưởng BKS" }, [Role.INSPECTOR]);
  const bks2 = await mk("BKS02", { name: "Kiểm soát viên (mô phỏng)", pos: P.KSV, grade: G(3).id, dept: 7, title: "Kiểm soát viên" }, [Role.INSPECTOR]);
  const viewer = await mk("XEM01", { name: "Xem báo cáo (mô phỏng)", pos: P.CV, grade: G(3).id, dept: 6 }, [Role.REPORT_VIEWER]);
  // Đại diện Khối/Ban (văn phòng) và đại diện cụm (công trình) — Cấp 1
  const blockRep: User[] = [];
  for (let b = 0; b < blocks.length; b++) {
    const u = await mk(`VP${String(b + 1).padStart(2, "0")}`, { name: name(), pos: P.TP, grade: G(int(2, Math.max(2, Math.floor(nG / 2)))).id, dept: deptDefs.findIndex((x) => x[2] === b), title: "Trưởng phòng" });
    await saveUnitReps(admin, "BLOCK", blocks[b].id, [u.id]);
    blockRep.push(u);
  }
  const siteRep: User[] = [];
  for (let s = 0; s < sites.length; s++) {
    const u = await mk(`CT${String(s + 1).padStart(2, "0")}`, { name: name(), pos: sitePos[0], grade: G(int(2, Math.max(2, Math.floor(nG / 2)))).id, dept: 1, loc: sites[s].locationId, site: sites[s].id, title: "Giám đốc dự án" });
    await saveUnitReps(admin, "SITE", sites[s].id, [u.id]);
    siteRep.push(u);
  }
  // CBNV: ~60% công trường (chức vụ theo chức danh KPI), còn lại văn phòng — chỉ là danh sách, không đăng nhập
  const rest = Math.max(0, TOTAL - 5 - blocks.length - sites.length);
  const batch: Prisma.UserCreateManyInput[] = [];
  for (let i = 1; i <= rest; i++) {
    const code = `NV${String(i).padStart(4, "0")}`;
    const site = rnd() < 0.6 ? sites[i % sites.length] : null;
    batch.push({
      isDemo: true, evaluator: false, code: `${SIM_CODE}${code}`, email: email(code), fullName: name(), note: "Tài khoản MÔ PHỎNG (CBNV – danh sách)",
      positionId: site ? pick(sitePos.slice(1).length ? sitePos.slice(1) : sitePos) : pick([P.TP, P.CV, P.CV, P.CV, P.NV, P.NV]),
      gradeId: (i <= nG ? G(i - 1) : lowGrade()).id, departmentId: depts[site ? int(0, 2) : int(0, depts.length - 1)].id,
      locationId: site ? site.locationId : vp.id, siteId: site?.id ?? null,
    });
  }
  await prisma.user.createMany({ data: batch });
  // Công trình mỗi cụm; ~1/4 CBNV công trường đầu danh sách kiêm nhiệm thêm 1 công trình ở cụm kế bên (trọng số 70/30 hoặc chưa có → chia đều)
  const projs = [];
  for (const st of sites) projs.push(await prisma.siteProject.create({ data: { code: `${st.code}-01`, name: `${st.name.replace("[MP] ", "[MP] CT ")}`, siteId: st.id } }));
  const siteStaff = await prisma.user.findMany({ where: { isDemo: true, siteId: { not: null }, evaluator: false }, orderBy: { code: "asc" } });
  let concurrentCount = 0;
  for (const [i, u] of siteStaff.entries()) {
    const k = sites.findIndex((x) => x.id === u.siteId);
    const own = projs[k], other = projs[(k + 1) % projs.length];
    const multi = i % 4 === 0;
    if (multi) concurrentCount++;
    await prisma.user.update({ where: { id: u.id }, data: { projects: { set: multi ? [{ id: own.id }, { id: other.id }] : [{ id: own.id }] }, projectWeights: multi && i % 8 === 0 ? { [own.id]: 70, [other.id]: 30 } : {} } });
  }
  const all = await prisma.user.findMany({ where: { isDemo: true }, include: { roles: true } });
  const userById = new Map(all.map((u) => [u.id, u]));
  const actorCache = new Map<string, Actor>();
  const actorOf = (id: string): Actor => {
    if (!actorCache.has(id)) {
      const u = userById.get(id)!;
      const roles = new Set([Role.EMPLOYEE, ...u.roles.map((r) => r.role)]);
      actorCache.set(id, { id: u.id, code: u.code, email: u.email, fullName: u.fullName, roles, sessionId: "sim", mustChangePassword: false, mfaVerified: true, mfaEnabled: false, isOwner: false, adminModules: new Set(), isDemo: true, seesAllResults: computeSeesAllResults({ isOwner: false }, roles) });
    }
    return actorCache.get(id)!;
  };
  const L2 = () => actorOf(rnd() < 0.5 ? bks.id : bks2.id), L3 = () => actorOf(gd.id);

  // ── 3. Mẫu phiếu tự luận mô phỏng + đợt xét ──
  await progress("Cấu hình đợt xét", 8);
  const essayInd = await saveEssayTemplate(admin, null, { code: `${SIM_CODE}TLCN`, name: "[MP] Phiếu tự luận cá nhân văn phòng", kind: "INDIVIDUAL", config: essayCfg(false) });
  const essayUnit = await saveEssayTemplate(admin, null, { code: `${SIM_CODE}TLPB`, name: "[MP] Phiếu tự luận tập thể Khối/Ban", kind: "UNIT", config: essayCfg(true) });
  const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const period = await createPeriod(admin, {
    code: `${SIM_CODE}${stamp}`, name: `[MÔ PHỎNG] Đợt xét thi đua năm ${now.getFullYear()}`, isDemo: true,
    startDate: new Date(now.getTime() - 30 * 86400_000), endDate: new Date(now.getTime() + 30 * 86400_000), submitDeadline: new Date(now.getTime() + 7 * 86400_000),
  }, { simulation: true });
  const siteTpl = await prisma.siteKpiTemplate.findFirst({ where: { code: "V8" } }) ?? await prisma.siteKpiTemplate.findFirst();
  if (siteTpl) await saveSiteKpiSetup(admin, period.id, { templateId: siteTpl.id });
  if (bchTpl) await saveBchSetup(admin, period.id, { templateId: bchTpl.id });
  await savePeriodEssay(admin, period.id, { individualId: essayInd.id, unitId: essayUnit.id });
  const camp = await createCampaign(admin, period.id, "[MP] Bình chọn phòng/ban/khối");
  await updateCampaign(admin, camp.id, camp.version, {
    name: "[MP] Bình chọn phòng/ban/khối", rules: "Chấm 0–100 cho từng đơn vị; không chấm đơn vị của chính mình.", scoreMin: 0, scoreMax: 100, decimals: 0,
    targetTypes: [VoteTargetType.DEPARTMENT, VoteTargetType.BLOCK], departmentIds: [], blockIds: [], requireAll: true, minTargets: 1, excludeOwnUnit: true,
    voterGradeIds: [], voterPositionIds: [],
    voterUserIds: (await prisma.user.findMany({ where: { isDemo: true, evaluator: true, active: true, positionId: { in: [P.GD, P.TP] } }, select: { id: true } })).map((u) => u.id),
  });
  await progress("Mở đợt xét", 10);
  await openPeriod(admin, period.id);
  await campaignAction(admin, camp.id, "open");

  // ── 4. KPI cụm: đại diện cụm lập → BKS kiểm tra (sửa vài ô) → Lãnh đạo chốt ──
  await progress("KPI cụm công trình", 15);
  const siteSheets = await prisma.siteKpiSheet.findMany({ where: { periodId: period.id }, orderBy: { createdAt: "asc" } });
  const siteVer = async (id: string) => (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id } })).version;
  for (const [ki, sh] of siteSheets.entries()) {
    const target = targetOf(ki);
    if (target === "draft") continue;
    const cfg = sh.config as unknown as SiteKpiConfig;
    const cc = int(3, 8), plan = int(300, 1500);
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
    const rep = actorOf(sh.preparerId);
    await saveSheet(rep, sh.id, sh.version, input);
    if (target === "saved") continue;
    await submitSheet(rep, sh.id, await siteVer(sh.id));
    if (returnOnce(ki)) {
      await returnSheet(L2(), sh.id, await siteVer(sh.id), "Bổ sung số liệu sản lượng lũy kế (mô phỏng)");
      if (target === "returned") continue;
      await submitSheet(rep, sh.id, await siteVer(sh.id));
    }
    if (target === "submitted") continue;
    const bk = L2();
    if (rnd() < 0.5) { // BKS điều chỉnh 1 ô
      const c = cfg.criteria.find((x) => x.method === "HM");
      if (c) await saveSheet(bk, sh.id, await siteVer(sh.id), { ...input, values: { ...values, [c.code]: Number(values[c.code] ?? 0) + 1 } });
    }
    await approveSheet(bk, sh.id, await siteVer(sh.id), "BKS đã kiểm tra (mô phỏng)");
    if (target === "forwarded") continue;
    await finalizeSheet(L3(), sh.id, await siteVer(sh.id), "Lãnh đạo xác nhận (mô phỏng)");
  }

  // ── 5. KPI cá nhân theo chức danh: đại diện cụm đề xuất người trong cụm → chấm → BKS → Lãnh đạo ──
  await progress("Đề xuất & chấm KPI cá nhân theo chức danh", 25);
  let bchCount = 0;
  if (bchCfg) {
    const titleNoOf = new Map((await prisma.position.findMany({ where: { isDemo: true, bchTitleNo: { not: null } }, select: { id: true, bchTitleNo: true } })).map((x) => [x.id, x.bchTitleNo!]));
    const bchVer = async (id: string) => (await prisma.bchKpiSheet.findUniqueOrThrow({ where: { id } })).version;
    let idx = 0;
    for (const [si, s] of sites.entries()) {
      await progress(`KPI cá nhân theo chức danh – ${s.name}`, 25 + (si / sites.length) * 35);
      const staff = all.filter((u) => u.siteId === s.id && u.id !== siteRep[si].id && titleNoOf.has(u.positionId)).slice(0, 6);
      // Phân công chấm (mô phỏng): đại diện cụm chấm người trong cụm
      // Kiêm nhiệm: đại diện cụm của công trình kiêm nhiệm cũng chấm (mỗi người 1 phiếu riêng)
      const extra = await prisma.user.findMany({ where: { id: { in: staff.map((u) => u.id) } }, select: { id: true, projects: { select: { siteId: true } } } });
      await prisma.evalAssign.createMany({
        data: staff.flatMap((u) => [siteRep[si].id, ...(extra.find((x) => x.id === u.id)?.projects ?? []).map((p) => siteRep[sites.findIndex((y) => y.id === p.siteId)]?.id).filter((x): x is string => !!x)]
          .filter((e, k, arr) => arr.indexOf(e) === k).map((evaluatorId) => ({ evaluatorId, userId: u.id }))),
        skipDuplicates: true,
      });
      for (const u of staff) {
        const i = idx++;
        const rep = actorOf(siteRep[si].id);
        if (await prisma.bchKpiSheet.count({ where: { periodId: period.id, userId: u.id } })) continue; // đã đề xuất ở cụm khác (kiêm nhiệm)
        await proposeBch(rep, period.id, u.id);
        // Kiêm nhiệm: mỗi người chấm điền & gửi phần Cấp 1 của mình → đủ phần thì gộp, BKS / Lãnh đạo duyệt phiếu gộp (phiếu chính)
        const partsAll = await prisma.bchKpiSheet.findMany({ where: { periodId: period.id, userId: u.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
        bchCount += partsAll.length;
        const target = targetOf(i);
        if (target === "draft") continue;
        const t = bchCfg.titles.find((x) => x.no === titleNoOf.get(u.positionId))!;
        for (const part of partsAll) {
          const values: Record<string, number | "Đạt" | "Không đạt" | "N/A" | null> = {}, notes: Record<string, string> = {};
          for (const c of t.criteria) {
            const k = String(c.no);
            values[k] = c.method === "PASS" || c.method === "DAT" ? (rnd() < 0.9 ? "Đạt" : "Không đạt")
              : c.method === "RATIO" || c.method === "DOWN" ? Math.round((typeof c.norm === "number" ? c.norm : 1) * (0.85 + rnd() * 0.2) * 1000) / 1000
              : rnd() < 0.7 ? 0 : int(1, 2);
            if (rnd() < 0.9) notes[k] = "Theo báo cáo tháng (mô phỏng)";
          }
          const subs = Object.fromEntries(t.criteria.filter((c) => c.sub).map((c) => [String(c.no), 0]));
          await saveBchSheet(actorOf(part.assessorId), part.id, await bchVer(part.id), { values, notes, subs, projects: t.projects ? int(1, 3) : null });
        }
        if (target === "saved") continue;
        const submitAll = async () => { for (const part of partsAll) await submitBch(actorOf(part.assessorId), part.id, await bchVer(part.id)); };
        await submitAll();
        const id = partsAll[0].id; // phiếu chính (gộp)
        if (returnOnce(i)) {
          await returnBch(L2(), id, await bchVer(id), "Bổ sung diễn giải tiêu chí (mô phỏng)");
          if (target === "returned") continue;
          await submitAll();
        }
        if (target === "submitted") continue;
        await forwardBch(L2(), id, await bchVer(id), rnd() < 0.3 ? "Thống nhất kết quả cấp 1" : undefined);
        if (target === "forwarded") continue;
        await finalizeBch(L3(), id, await bchVer(id), "Đồng ý");
      }
    }
  }

  // ── 6. Văn phòng: đại diện Khối/Ban lập phiếu tập thể + đề xuất cá nhân (phiếu tự luận) ──
  await progress("Phiếu tự luận văn phòng", 62);
  const essayVer = async (id: string) => (await prisma.essaySheet.findUniqueOrThrow({ where: { id } })).version;
  const answers = (cfg: EssayConfig, q: number) => Object.fromEntries(cfg.sections.flatMap((s) => s.questions).map((x) => [x.id, {
    ...(x.type !== "SCORE" ? { text: "Nội dung tự luận (mô phỏng): kết quả, số liệu, minh chứng." } : {}),
    ...(x.type !== "TEXT" ? { score: Math.max(0, Math.min(x.max ?? 0, Math.round((x.max ?? 0) * q))) } : {}),
  }]));
  let essayCount = 0, eIdx = 0;
  for (const [bi, b] of blocks.entries()) {
    const rep = actorOf(blockRep[bi].id);
    const deptIds = new Set(depts.filter((d) => d.blockId === b.id).map((d) => d.id));
    const people = all.filter((u) => !u.siteId && deptIds.has(u.departmentId) && u.id !== blockRep[bi].id && !u.roles.length).slice(0, 4);
    await prisma.evalAssign.createMany({ data: people.map((u) => ({ evaluatorId: blockRep[bi].id, userId: u.id })), skipDuplicates: true });
    const subjects: ["USER" | "BLOCK", string, boolean][] = [["BLOCK", b.id, true], ...people.map((u) => ["USER", u.id, false] as ["USER", string, boolean])];
    for (const [type, subjectId, unit] of subjects) {
      const i = eIdx++;
      const { id } = await proposeEssay(rep, period.id, type, subjectId);
      essayCount++;
      const target = targetOf(i);
      if (target === "draft") continue;
      const cfg = essayCfg(unit);
      await saveEssaySheet(rep, id, await essayVer(id), { answers: answers(cfg, 0.55 + rnd() * 0.45) });
      if (target === "saved") continue;
      await submitEssay(rep, id, await essayVer(id));
      if (returnOnce(i)) {
        await returnEssay(L2(), id, await essayVer(id), "Bổ sung minh chứng (mô phỏng)");
        if (target === "returned") continue;
        await submitEssay(rep, id, await essayVer(id));
      }
      if (target === "submitted") continue;
      const bk = L2();
      if (rnd() < 0.4) await saveEssaySheet(bk, id, await essayVer(id), { answers: answers(cfg, 0.5 + rnd() * 0.45) }); // BKS điều chỉnh
      await forwardEssay(bk, id, await essayVer(id));
      if (target === "forwarded") continue;
      await finalizeEssay(L3(), id, await essayVer(id), "Đồng ý");
    }
  }

  // ── 7. Bình chọn phòng/ban/khối ──
  await progress("Bình chọn phòng/ban/khối", 80);
  const voters = all.filter((u) => u.active && u.evaluator && [P.GD, P.TP].includes(u.positionId));
  const targets = await campaignTargets({ ...camp, periodId: period.id });
  const own = (t: (typeof targets)[number], u: User) => t.targetId === u.departmentId || t.targetId === depts.find((d) => d.id === u.departmentId)?.blockId;
  let ballots = 0;
  for (const [vi, u] of voters.entries()) {
    if (LIVE && vi % 2 === 0) continue; // để một nửa người bình chọn tự làm
    await submitBallot(actorOf(u.id), camp.id, { entries: targets.filter((t) => !own(t, u)).map((t) => ({ targetType: t.targetType, targetId: t.targetId, score: int(60, 98) })) });
    ballots++;
  }
  if (!LIVE) await campaignAction(admin, camp.id, "close");

  // ── 8. Đóng & công bố (chế độ đang chạy dở: giữ đợt mở để tự thao tác) ──
  if (!LIVE) {
    await progress("Đóng và công bố đợt", 92);
    await closePeriod(admin, period.id);
    await publishPeriod(admin, period.id);
  }

  const count = async (m: "siteKpiSheet" | "bchKpiSheet" | "essaySheet") => {
    const rows = await (prisma[m] as unknown as { groupBy: (a: object) => Promise<{ status: string; _count: number }[]> }).groupBy({ by: ["status"], where: { periodId: period.id }, _count: true });
    return rows.map((r) => `${r.status}: ${r._count}`).join(" · ") || "0";
  };
  const loginId = (u: User) => u.email!.split("@")[0];
  await setStatus({
    state: "done", step: "Hoàn tất", pct: 100, startedAt, finishedAt: new Date().toISOString(), periodId: period.id, live: LIVE,
    summary: {
      "Tài khoản đánh giá": all.filter((u) => u.evaluator).length, "CBNV (danh sách)": all.filter((u) => !u.evaluator).length,
      "Phiếu KPI cụm": siteSheets.length, "Phiếu KPI chức danh (đề xuất)": bchCount, "CBNV kiêm nhiệm 2 cụm": concurrentCount, "Phiếu tự luận": essayCount, "Phiếu bình chọn": ballots,
      "KPI cụm theo trạng thái": await count("siteKpiSheet"), "KPI chức danh theo trạng thái": await count("bchKpiSheet"), "Tự luận theo trạng thái": await count("essaySheet"),
      "Thời gian (giây)": Math.round((Date.now() - t0) / 1000),
    },
    accounts: [
      { role: "HĐQT — xem báo cáo tổng thể", loginId: loginId(hdqt), fullName: hdqt.fullName },
      { role: "Cấp 3 – Ban Lãnh đạo — xác nhận & chốt mọi khu vực", loginId: loginId(gd), fullName: gd.fullName },
      { role: "Cấp 2 – Ban Kiểm soát — rà soát, điều chỉnh mọi khu vực", loginId: loginId(bks), fullName: bks.fullName },
      { role: "Xem báo cáo (toàn bộ)", loginId: loginId(viewer), fullName: viewer.fullName },
      { role: `Cấp 1 – Đại diện ${sites[0].name.replace("[MP] ", "")} — KPI cụm, đề xuất KPI cá nhân`, loginId: loginId(siteRep[0]), fullName: siteRep[0].fullName },
      { role: `Cấp 1 – Đại diện ${sites[1].name.replace("[MP] ", "")}`, loginId: loginId(siteRep[1]), fullName: siteRep[1].fullName },
      { role: `Cấp 1 – Đại diện ${blocks[0].name.replace("[MP] ", "")} — phiếu tự luận văn phòng`, loginId: loginId(blockRep[0]), fullName: blockRep[0].fullName },
    ],
  });
  await audit({ actorId: admin.id, action: "simulation.finished", entityType: "Period", entityId: period.id, after: { users: all.length, siteKpi: siteSheets.length, bch: bchCount, essay: essayCount } });
}

/** Xóa toàn bộ dữ liệu mô phỏng (chỉ bản ghi isDemo / mã "MP-"; không đụng dữ liệu thật). */
export async function cleanSimulation(admin: Actor) {
  assertOwner(admin);
  const st = await simStatus();
  if ((st.state === "running" || st.state === "cleaning") && !st.stale) throw conflict("Mô phỏng đang chạy — chờ xong rồi xóa");
  await setStatus({ state: "cleaning", step: "Đang xóa dữ liệu mô phỏng", pct: 50 });
  const periods = (await prisma.period.findMany({ where: { isDemo: true, code: { startsWith: SIM_CODE } }, select: { id: true } })).map((p) => p.id);
  const users = (await prisma.user.findMany({ where: { isDemo: true }, select: { id: true } })).map((u) => u.id);
  const siteIds = (await prisma.site.findMany({ where: { isDemo: true }, select: { id: true } })).map((s) => s.id);
  const blockIds = (await prisma.block.findMany({ where: { isDemo: true }, select: { id: true } })).map((b) => b.id);
  const counts: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    counts.campaigns = (await tx.voteCampaign.deleteMany({ where: { periodId: { in: periods } } })).count;
    await tx.voteBallot.deleteMany({ where: { voterId: { in: users } } });
    counts.siteKpiSheets = (await tx.siteKpiSheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.bchKpiSheets = (await tx.bchKpiSheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.essaySheets = (await tx.essaySheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.blockKpiSheets = (await tx.blockKpiSheet.deleteMany({ where: { periodId: { in: periods } } })).count;
    counts.periods = (await tx.period.deleteMany({ where: { id: { in: periods } } })).count;
    await tx.essayTemplate.deleteMany({ where: { code: { startsWith: SIM_CODE } } });
    await tx.unitRep.deleteMany({ where: { OR: [{ userId: { in: users } }, { unit: "SITE", unitId: { in: siteIds } }, { unit: "BLOCK", unitId: { in: blockIds } }] } });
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
