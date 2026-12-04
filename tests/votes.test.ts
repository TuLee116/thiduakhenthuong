import Decimal from "decimal.js";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { canOpen, savePolicy } from "@/server/services/access";
import { bksOverview } from "@/server/services/overview";
import { myEvaluations, queue, saveScores, submit } from "@/server/services/evaluations";
import {
  ballotForm,
  campaignAction,
  createCampaign,
  myVotes,
  participation,
  rankTargets,
  submitBallot,
  updateCampaign,
  voteResults,
  type VoteConfig,
} from "@/server/services/votes";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
let g1A: { id: string };

beforeEach(async () => {
  f = await buildFixture();
  // Cấp BĐH – BTGĐ: bậc 1A cho GD, FIN, BDH
  g1A = await prisma.grade.create({ data: { code: "1A", name: "Bậc 1A", level: 10 } });
  await prisma.user.updateMany({ where: { id: { in: [f.gd.id, f.fin.id, f.bdh.id] } }, data: { gradeId: g1A.id } });
});

const cfg = (over: Partial<VoteConfig> = {}): VoteConfig => ({
  name: "Bình chọn thử",
  rules: "Chấm theo hiệu quả phối hợp",
  scoreMin: 0,
  scoreMax: 10,
  decimals: 1,
  targetTypes: ["DEPARTMENT", "BLOCK"],
  departmentIds: [],
  blockIds: [],
  requireAll: true,
  minTargets: 1,
  excludeOwnUnit: false,
  voterGradeIds: [g1A.id],
  voterPositionIds: [],
  ...over,
});

async function openCampaign(over: Partial<VoteConfig> = {}) {
  const c = await createCampaign(f.adminA, f.period.id);
  await updateCampaign(f.adminA, c.id, c.version, cfg(over));
  await campaignAction(f.adminA, c.id, "open");
  return c;
}

const all = (s: (string | number)[]) => [
  { targetType: "BLOCK" as const, targetId: f.block.id, score: s[0] },
  { targetType: "DEPARTMENT" as const, targetId: f.dA.id, score: s[1] },
  { targetType: "DEPARTMENT" as const, targetId: f.dB.id, score: s[2] },
];

describe("Phân quyền màn hình tổng /bks theo cấp bậc / chức vụ", () => {
  it("Chưa cấu hình = không ai mở; mở theo cấp bậc hoặc chức vụ; quản trị không tự động có quyền", async () => {
    const gd = await actorOf(f.gd);
    const emp = await actorOf(f.emp);
    expect(await canOpen(gd, "BKS")).toBe(false);
    expect(await canOpen(f.adminA, "BKS")).toBe(false);

    await savePolicy(f.adminA, "BKS", { gradeIds: [g1A.id], positionIds: [] });
    expect(await canOpen(gd, "BKS")).toBe(true);
    expect(await canOpen(emp, "BKS")).toBe(false);
    expect(await canOpen(f.adminA, "BKS")).toBe(false);
    await expectCode(bksOverview(emp), "FORBIDDEN");

    // Theo chức vụ
    const tp = await prisma.position.create({ data: { code: "TBKS", name: "Trưởng BKS" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: tp.id } });
    await savePolicy(f.adminA, "BKS", { gradeIds: [], positionIds: [tp.id] });
    expect(await canOpen(emp, "BKS")).toBe(true);
    expect(await canOpen(gd, "BKS")).toBe(false);

    // Khóa tài khoản → mất quyền
    await prisma.user.update({ where: { id: f.emp.id }, data: { active: false } });
    expect(await canOpen(emp, "BKS")).toBe(false);

    // Chỉ quản trị được đổi phân quyền; id không tồn tại bị chặn
    await expectCode(savePolicy(gd, "BKS", { gradeIds: [g1A.id], positionIds: [] }), "FORBIDDEN");
    await expectCode(savePolicy(f.adminA, "BKS", { gradeIds: ["khong-ton-tai"], positionIds: [] }), "VALIDATION");
  });

  it("Số liệu tổng: tách Văn phòng / Công trình, theo khối", async () => {
    await savePolicy(f.adminA, "BKS", { gradeIds: [g1A.id], positionIds: [] });
    const d = await bksOverview(await actorOf(f.gd));
    if (!d.period) throw new Error("thiếu đợt");
    // Đối tượng: Phòng KT → ADMIN, EMP (công trình), EMPVP, TPA
    expect(d.individual.total).toBe(4);
    expect(d.cluster.total).toBe(1);
    expect(d.office.total).toBe(3);
    expect(d.department.total).toBe(1);
    expect(d.blocks[0].individual.total).toBe(4);
    expect(d.vote).toBeNull();
  });
});

describe("Màn hình đánh giá theo nơi làm việc (/danhgia/bch, /danhgia/vp)", () => {
  it("Hồ sơ công trình chỉ ở BCH; hồ sơ văn phòng & phiếu phòng ban ở VP", async () => {
    const emp = await actorOf(f.emp);
    const empVP = await actorOf(f.empVP);
    expect((await myEvaluations(emp, "CLUSTER")).length).toBe(1);
    expect((await myEvaluations(emp, "OFFICE")).length).toBe(0);
    expect((await myEvaluations(empVP, "OFFICE")).length).toBe(1);

    for (const [a, u] of [[emp, f.emp], [empVP, f.empVP]] as const) {
      const ev = await f.evalOf(u);
      const its = await prisma.evaluationItem.findMany({ where: { evaluationId: ev.id }, include: { criterion: true } });
      const v = (await saveScores(a, ev.id, ev.version, 0, its.map((i) => ({ criterionId: i.criterionId, input: i.criterion.code === "DH" ? { numerator: 18, denominator: 20 } : { value: 70 } })))).version;
      await submit(a, ev.id, v);
    }
    const cht = await actorOf(f.cht);
    const tpA = await actorOf(f.tpA);
    expect((await queue(cht, "review", { place: "CLUSTER" })).map((r) => r.snapshot.code)).toEqual(["EMP"]);
    expect((await queue(cht, "review", { place: "OFFICE" })).length).toBe(0);
    expect((await queue(tpA, "review", { place: "OFFICE" })).map((r) => r.snapshot.code)).toEqual(["EMPVP"]);
    expect((await queue(tpA, "review", { place: "CLUSTER" })).length).toBe(0);
    // Tuyến của tôi (tất cả) — TPA là cấp 2 của hồ sơ công trình
    expect((await queue(tpA, "review", { place: "CLUSTER", all: true })).map((r) => r.snapshot.code)).toEqual(["EMP"]);

    const bdh = await actorOf(f.bdh);
    expect((await queue(bdh, "dept", { all: true, place: "OFFICE" })).length).toBe(1);
    expect((await queue(bdh, "dept", { all: true, place: "CLUSTER" })).length).toBe(0);
  });
});

describe("Bình chọn phòng/ban/khối (cấp BĐH – BTGĐ)", () => {
  it("Chỉ đối tượng được bầu; bầu một lần; kiểm tra thang điểm; xếp hạng sau khi đóng", async () => {
    const c = await openCampaign();
    const gd = await actorOf(f.gd);
    const fin = await actorOf(f.fin);
    const bdh = await actorOf(f.bdh);
    const emp = await actorOf(f.emp);

    expect((await myVotes(gd)).map((v) => v.id)).toEqual([c.id]);
    expect(await myVotes(emp)).toEqual([]);
    await expectCode(ballotForm(emp, c.id), "FORBIDDEN");
    await expectCode(submitBallot(emp, c.id, { entries: all([5, 5, 5]) }), "FORBIDDEN");

    const form = await ballotForm(gd, c.id);
    expect(form.targets.length).toBe(3);
    expect(form.ballot).toBeNull();

    // Ngoài thang, sai số thập phân, thiếu đơn vị → từ chối, không lưu gì
    await expectCode(submitBallot(gd, c.id, { entries: all([11, 5, 5]) }), "VALIDATION");
    await expectCode(submitBallot(gd, c.id, { entries: all([9.55, 5, 5]) }), "VALIDATION");
    await expectCode(submitBallot(gd, c.id, { entries: all([9, 5, 5]).slice(0, 2) }), "VALIDATION");
    await expectCode(submitBallot(gd, c.id, { entries: [...all([9, 5, 5]), { targetType: "DEPARTMENT", targetId: f.dA.id, score: 1 }] }), "VALIDATION");
    expect(await prisma.voteBallot.count()).toBe(0);

    await submitBallot(gd, c.id, { entries: all([9, 8, "7,5"]) });
    await expectCode(submitBallot(gd, c.id, { entries: all([1, 1, 1]) }), "CONFLICT");
    expect((await ballotForm(gd, c.id)).ballot?.entries.find((e) => e.targetId === f.dB.id)?.score).toBe("7.5");
    expect((await myVotes(gd))[0].submittedAt).not.toBeNull();

    // Kết quả chưa công bố khi đang mở; cấu hình bị khóa; không quay lại cấu hình khi đã có phiếu
    await savePolicy(f.adminA, "BKS", { gradeIds: [g1A.id], positionIds: [] });
    await expectCode(voteResults(gd, c.id), "FORBIDDEN");
    const cur = await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } });
    await expectCode(updateCampaign(f.adminA, c.id, cur.version, cfg()), "VALIDATION");
    await expectCode(campaignAction(f.adminA, c.id, "draft"), "VALIDATION");

    await submitBallot(fin, c.id, { entries: all([7, 8, 9]) });
    await submitBallot(bdh, c.id, { entries: all([8, 8, 9]) });
    const part = await participation(c.id);
    expect(part).toMatchObject({ eligible: 3, voted: 3 });

    await campaignAction(f.adminA, c.id, "close");
    await expectCode(submitBallot(emp, c.id, { entries: all([1, 1, 1]) }), "VALIDATION");
    const r = await voteResults(gd, c.id);
    expect(r.ballots).toBe(3);
    const dept = r.rows.filter((x) => x.targetType === "DEPARTMENT");
    // KT: 8,8,8 = 8.00 ; QL: 7.5,9,9 = 8.50 → QL hạng 1
    expect(dept.map((x) => [x.name, x.avg, x.rank])).toEqual([["Phòng Quản lý", "8.50", 1], ["Phòng Kỹ thuật", "8.00", 2]]);
    expect(r.rows.find((x) => x.targetType === "BLOCK")).toMatchObject({ avg: "8.00", votes: 3, rank: 1, min: "7.00", max: "9.00" });
    // Người không có quyền /bks không xem được kết quả
    await expectCode(voteResults(emp, c.id), "FORBIDDEN");

    const d = await bksOverview(gd);
    expect(d.vote?.results?.rows.length).toBe(3);
  });

  it("Không chấm đơn vị của mình; chấm tối thiểu N; mở cần có người bầu", async () => {
    const c0 = await createCampaign(f.adminA, f.period.id);
    await updateCampaign(f.adminA, c0.id, c0.version, cfg({ voterGradeIds: [] }));
    await expectCode(campaignAction(f.adminA, c0.id, "open"), "VALIDATION");
    await updateCampaign(f.adminA, c0.id, c0.version + 1, cfg({ excludeOwnUnit: true, requireAll: false, minTargets: 2, targetTypes: ["DEPARTMENT"] }));
    await campaignAction(f.adminA, c0.id, "open");

    const gd = await actorOf(f.gd); // thuộc Phòng QL
    const form = await ballotForm(gd, c0.id);
    expect(form.targets.map((t) => t.targetId)).toEqual([f.dA.id]);
    await expectCode(submitBallot(gd, c0.id, { entries: [{ targetType: "DEPARTMENT", targetId: f.dB.id, score: 9 }] }), "VALIDATION");
    // Chỉ còn 1 đơn vị hợp lệ < tối thiểu 2
    await expectCode(submitBallot(gd, c0.id, { entries: [{ targetType: "DEPARTMENT", targetId: f.dA.id, score: 9 }] }), "VALIDATION");
    await expectCode(submitBallot(gd, c0.id, { entries: [{ targetType: "BLOCK", targetId: f.block.id, score: 9 }] }), "VALIDATION");
  });

  it("Chỉ quản trị cấu hình; trạng thái chuyển đúng thứ tự; mở lại cần lý do", async () => {
    const gd = await actorOf(f.gd);
    await expectCode(createCampaign(gd, f.period.id), "FORBIDDEN");
    const c = await openCampaign();
    await expectCode(createCampaign(f.adminA, f.period.id), "CONFLICT");
    await expectCode(campaignAction(f.adminA, c.id, "open"), "VALIDATION");
    await expectCode(campaignAction(gd, c.id, "close"), "FORBIDDEN");
    await campaignAction(f.adminA, c.id, "close");
    await expectCode(campaignAction(f.adminA, c.id, "reopen"), "VALIDATION");
    await campaignAction(f.adminA, c.id, "reopen", "Bổ sung người bầu vắng");
    const log = await prisma.auditLog.findMany({ where: { entityType: "VoteCampaign", entityId: c.id }, orderBy: { at: "asc" } });
    expect(log.map((l) => l.action)).toEqual(["vote.created", "vote.config_saved", "vote.open", "vote.close", "vote.reopen"]);
  });
});

describe("Xếp hạng", () => {
  it("Đồng điểm trung bình thì đồng hạng (1, 2, 2, 4); chưa có phiếu không xếp hạng", () => {
    const t = (id: string) => ({ targetType: "DEPARTMENT" as const, targetId: id, name: id, group: null });
    const s = new Map<string, Decimal[]>([
      ["DEPARTMENT:a", [new Decimal(9), new Decimal(8)]],
      ["DEPARTMENT:b", [new Decimal(8)]],
      ["DEPARTMENT:c", [new Decimal(8), new Decimal(8)]],
      ["DEPARTMENT:d", [new Decimal(7)]],
    ]);
    const r = rankTargets([t("e"), t("d"), t("c"), t("b"), t("a")], s);
    expect(r.map((x) => [x.targetId, x.avg, x.rank])).toEqual([
      ["a", "8.50", 1],
      ["c", "8.00", 2],
      ["b", "8.00", 2],
      ["d", "7.00", 4],
      ["e", null, null],
    ]);
  });
});

describe("Vai trò HĐQT (cao nhất)", () => {
  it("Xem toàn công ty: hồ sơ mọi phòng ban, báo cáo có điểm, /bks không cần cấu hình cấp bậc", async () => {
    const { Role } = await import("@prisma/client");
    const { deptScope } = await import("@/lib/auth");
    const { reportScope } = await import("@/server/services/reports");
    const { getEvaluationView } = await import("@/server/services/evaluations");
    await prisma.userRole.create({ data: { userId: f.empB.id, role: Role.BOARD } });
    const board = await actorOf(f.empB);
    expect(deptScope(board, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER)).toBe("ALL");
    expect(reportScope(board).where).toEqual({});
    expect(await canOpen(board, "BKS")).toBe(true); // chưa cấu hình quyền /bks
    const ev = await f.evalOf(f.emp); // hồ sơ phòng KT — không thuộc tuyến của HĐQT
    expect((await getEvaluationView(board, ev.id)).access.canView).toBe(true);
    expect((await getEvaluationView(board, ev.id)).access.editStage).toBeNull(); // chỉ xem, không chấm
    expect(await canOpen(await actorOf(f.emp), "BKS")).toBe(false);
  });
});

describe("Chuyển trang sau đăng nhập", () => {
  it("Chỉ nhận đường dẫn nội bộ", async () => {
    const { safeNext } = await import("@/lib/next-path");
    expect(safeNext("/danhgia/ct?tat_ca=1")).toBe("/danhgia/ct?tat_ca=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/dang-nhap", "", undefined]) expect(safeNext(bad)).toBe("/");
  });
});

describe("Quyền vào màn hình theo khối (Văn phòng / Công trình)", () => {
  it("CBNV chỉ vào khối của mình; người được phân công hồ sơ khối kia vào được; HĐQT vào cả hai", async () => {
    const { placeAccess } = await import("@/server/services/evaluations");
    const { Role } = await import("@prisma/client");
    const chk = async (u: typeof f.emp) => {
      const a = await actorOf(u);
      const [vp, ct] = [await placeAccess(a, "OFFICE"), await placeAccess(a, "CLUSTER")];
      return `${vp.allowed ? "VP:" + vp.reason : "VP:chặn"} ${ct.allowed ? "CT:" + ct.reason : "CT:chặn"}`;
    };
    expect(await chk(f.emp)).toBe("VP:chặn CT:own");        // CBNV công trình
    expect(await chk(f.empVP)).toBe("VP:own CT:chặn");      // CBNV văn phòng
    expect(await chk(f.cht)).toBe("VP:chặn CT:own");        // BCH tại công trình
    expect(await chk(f.tpA)).toBe("VP:own CT:assigned");    // TP ở VP, duyệt cấp 2 hồ sơ công trình
    expect(await chk(f.fin)).toBe("VP:own CT:assigned");    // người chốt hồ sơ công trình
    expect(await chk(f.gd)).toBe("VP:own CT:chặn");         // không có hồ sơ công trình nào
    await prisma.userRole.create({ data: { userId: f.gd.id, role: Role.BOARD } });
    expect(await chk(f.gd)).toBe("VP:board CT:board");      // HĐQT
  });
});

