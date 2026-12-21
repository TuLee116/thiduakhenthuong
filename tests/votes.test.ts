import { fallbackHome, hasWork } from "@/server/services/account-scope";
import Decimal from "decimal.js";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  deleteCampaign,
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
  // Cấp BĐH – BTGĐ: bậc 1A cho GD, FIN, FIN2
  g1A = await prisma.grade.create({ data: { code: "1A", name: "Bậc 1A", level: 10 } });
  await prisma.user.updateMany({ where: { id: { in: [f.gd.id, f.fin.id, f.fin2.id] } }, data: { gradeId: g1A.id } });
});

const cfg = (over: Partial<VoteConfig> = {}): VoteConfig => ({
  mode: "SCORE",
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
  voterUserIds: [],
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

describe("Bình chọn phòng/ban/khối (cấp BĐH – BTGĐ)", () => {
  it("Chỉ đối tượng được bầu; bầu một lần; kiểm tra thang điểm; xếp hạng sau khi đóng", async () => {
    const c = await openCampaign();
    const gd = await actorOf(f.gd);
    const fin = await actorOf(f.fin);
    const fin2 = await actorOf(f.fin2);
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
    await expectCode(voteResults(gd, c.id), "FORBIDDEN"); // chưa đóng
    const cur = await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } });
    await expectCode(updateCampaign(f.adminA, c.id, cur.version, cfg()), "VALIDATION");
    await expectCode(campaignAction(f.adminA, c.id, "draft"), "VALIDATION");

    await submitBallot(fin, c.id, { entries: all([7, 8, 9]) });
    await submitBallot(fin2, c.id, { entries: all([8, 8, 9]) });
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
    // Chỉ BKS / Lãnh đạo / HĐQT / Xem báo cáo xem kết quả
    await expectCode(voteResults(emp, c.id), "FORBIDDEN");
    await expectCode(voteResults(await actorOf(f.tpA), c.id), "FORBIDDEN"); // đại diện đơn vị: không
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

  it("Đã đóng vẫn điều chỉnh (về cấu hình, hủy phiếu khi có lý do), mở lại, xóa được", async () => {
    const c = await openCampaign();
    await submitBallot(await actorOf(f.gd), c.id, { entries: all([9, 8, 7]) });
    await campaignAction(f.adminA, c.id, "close");
    // Có phiếu: điều chỉnh bắt buộc lý do; có lý do → về cấu hình, phiếu cũ bị hủy, sửa cấu hình được
    await expectCode(campaignAction(f.adminA, c.id, "draft"), "VALIDATION");
    await campaignAction(f.adminA, c.id, "draft", "Sai danh sách đơn vị");
    let cur = await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } });
    expect(cur.status).toBe("DRAFT");
    expect(await prisma.voteBallot.count({ where: { campaignId: c.id } })).toBe(0);
    await updateCampaign(f.adminA, c.id, cur.version, cfg({ targetTypes: ["DEPARTMENT"] }));
    await campaignAction(f.adminA, c.id, "open");
    await campaignAction(f.adminA, c.id, "close");
    // Chưa có phiếu: điều chỉnh không cần lý do
    await campaignAction(f.adminA, c.id, "draft");
    // Xóa: chỉ quản trị, bắt buộc lý do; xóa xong tạo lại được
    await expectCode(deleteCampaign(await actorOf(f.gd), c.id, "x"), "FORBIDDEN");
    await expectCode(deleteCampaign(f.adminA, c.id, " "), "VALIDATION");
    await deleteCampaign(f.adminA, c.id, "Tạo lại cuộc mới");
    expect(await prisma.voteCampaign.count({ where: { id: c.id } })).toBe(0);
    cur = await createCampaign(f.adminA, f.period.id);
    expect(cur.status).toBe("DRAFT");
    expect((await prisma.auditLog.findFirst({ where: { action: "vote.deleted", entityId: c.id } }))?.reason).toBe("Tạo lại cuộc mới");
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
  it("Xem toàn bộ báo cáo, không chấm", async () => {
    const { Role } = await import("@prisma/client");
    const { viewScope } = await import("@/server/services/access");
    const { getEssayView, proposeEssay } = await import("@/server/services/essay");
    await prisma.userRole.create({ data: { userId: f.empB.id, role: Role.BOARD } });
    const board = await actorOf(f.empB);
    expect(board.seesAllResults).toBe(true);
    expect(await viewScope(board)).toEqual({ all: true });
    const { id } = await proposeEssay(await actorOf(f.tpA), f.period.id, "USER", f.emp.id);
    // HĐQT chỉ mở phiếu đã chốt — phiếu Cấp 1 đang chấm thì chưa
    await expectCode(getEssayView(board, id), "FORBIDDEN");
    await expectCode(proposeEssay(board, f.period.id, "USER", f.empVP.id), "FORBIDDEN"); // không phải đại diện
  });
});

describe("Chuyển trang sau đăng nhập", () => {
  it("Chỉ nhận đường dẫn nội bộ", async () => {
    const { safeNext } = await import("@/lib/next-path");
    expect(safeNext("/bao-cao?periodId=1")).toBe("/bao-cao?periodId=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/dang-nhap", "", undefined]) expect(safeNext(bad)).toBe("/");
  });
  it("Chọn đích danh: người được chỉ định (không cần tài khoản đánh giá) được bầu; người cùng cấp bậc không chỉ định thì không", async () => {
    // CBNV được đánh giá (không tài khoản) cùng bậc 1A với người bầu
    const nv = await prisma.user.create({ data: { code: "NV-1A", fullName: "NV 1A", evaluator: false, positionId: f.gd.positionId, gradeId: g1A.id, departmentId: f.gd.departmentId, locationId: f.gd.locationId } });
    const off = await prisma.user.create({ data: { code: "NV-OFF", fullName: "NV nghỉ", active: false, positionId: f.gd.positionId, gradeId: g1A.id, departmentId: f.gd.departmentId, locationId: f.gd.locationId } });
    await expect(updateCampaign(f.adminA, (await createCampaign(f.adminA, f.period.id)).id, 1, cfg({ voterGradeIds: [], voterUserIds: [off.id] }))).rejects.toThrow(/đang hoạt động/);
    const c = await prisma.voteCampaign.findUniqueOrThrow({ where: { periodId: f.period.id } });
    await updateCampaign(f.adminA, c.id, c.version, cfg({ voterGradeIds: [], voterUserIds: [f.gd.id, nv.id] }));
    await campaignAction(f.adminA, c.id, "open");
    const p = await participation(c.id);
    expect(p.rows.map((r) => r.id).sort()).toEqual([f.gd.id, nv.id].sort());
    expect((await myVotes(await actorOf(f.gd))).length).toBe(1);
    expect((await myVotes(await actorOf(nv))).length).toBe(1); // Ban Điều hành công trình không cần tài khoản đánh giá
    expect(await myVotes(await actorOf(f.fin))).toEqual([]); // cùng bậc 1A nhưng không được chỉ định
    await expectCode(ballotForm(await actorOf(f.fin), c.id), "FORBIDDEN");
    // Cấu hình cũ theo cấp bậc: CBNV không tài khoản vẫn KHÔNG được tính
    const nv2 = await prisma.user.create({ data: { code: "NV-1A2", fullName: "NV 1A 2", evaluator: false, positionId: f.gd.positionId, gradeId: g1A.id, departmentId: f.gd.departmentId, locationId: f.gd.locationId } });
    await prisma.voteCampaign.update({ where: { id: c.id }, data: { voterGradeIds: [g1A.id] } });
    expect((await participation(c.id)).rows.some((r) => r.id === nv2.id)).toBe(false);
    // Chỉ bình chọn → vào thẳng Bình chọn, không tính năng khác; không được giao gì → không có tính năng
    expect([await hasWork(await actorOf(nv)), await fallbackHome(await actorOf(nv))]).toEqual([false, "/binh-chon"]);
    expect(await fallbackHome(await actorOf(nv2))).toBe("/khong-co-tinh-nang");
  });
});
