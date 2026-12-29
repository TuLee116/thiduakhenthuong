import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { nominationBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { dataCheck, dataCheckExcel } from "@/server/services/data-check";
import { previewImport } from "@/server/services/importExcel";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng", defaultGradeId: f.grade.id } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  return { f, rep: await actorOf(f.cht) };
}

describe("Kiểm tra dữ liệu", () => {
  it("bắt đúng người chỉ ghi Khu vực; Excel trang 1 sửa cụm rồi nhập lại được; người thường bị chặn", async () => {
    const { f, rep } = await setup();
    const g = async (k: string) => (await dataCheck(f.adminA)).groups.find((x) => x.key === k)!.rows;
    expect(await g("khu-vuc")).toEqual([]);
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: null } });
    expect((await g("khu-vuc")).map((r) => [r.userId, r.detail])).toEqual([[f.emp.id, `Đang tạm xếp: ${f.site.name}`]]);
    await expectCode(dataCheck(rep), "FORBIDDEN");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await dataCheckExcel(f.adminA)) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.rowCount).toBe(2);
    expect(ws.getCell(2, 2).value).toBe("EMP");
    const col = (ws.getRow(1).values as string[]).findIndex((v) => String(v ?? "").startsWith("Nơi làm việc"));
    // chưa sửa: nhập lại không đổi gì · sửa cụm: báo Cập nhật nơi làm việc
    const pv = async () => previewImport(f.adminA, "a.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
    expect((await pv()).summary).toMatchObject({ create: 0, update: 0, same: 1 });
    ws.getCell(2, col).value = f.site.name;
    const p = await pv();
    expect([p.errorCount, p.rows[0].changes]).toEqual([0, ["Nơi làm việc"]]);
  });

  it("đổi cụm sau khi đề xuất: dòng BTH tự sang cụm mới, giữ giải và phiếu; cụm cũ đã gửi → giữ nguyên, chặn đề xuất lần 2, trang kiểm tra báo", async () => {
    const { f, rep } = await setup();
    const s2 = await prisma.site.create({ data: { code: "CT-Z", name: "Cụm Z", locationId: f.mt.id } });
    const r = await toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, userId: f.emp.id, on: true });
    await saveNomination(rep, r.id!, { award: "TOT" });
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: s2.id } });
    const where = async () => (await nominationBoard(rep)).flatMap((x) => x.units).flatMap((u) => u.members.filter((m) => m.item).map((m) => [u.id, m.item!.award, m.item!.sheetId]));
    expect(await where()).toEqual([[s2.id, "TOT", r.sheetId]]);
    expect(await prisma.nomination.count()).toBe(1);
    // đã gửi rồi mới đổi cụm
    await prisma.nominationList.updateMany({ where: { unitId: s2.id }, data: { status: "SUBMITTED" } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { siteId: f.site.id } });
    expect(await where()).toEqual([]);
    await expectCode(toggleNomination(rep, { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, userId: f.emp.id, on: true }), "VALIDATION");
    expect((await dataCheck(f.adminA)).groups.find((x) => x.key === "bth")!.rows[0].detail).toContain(`nay thuộc ${f.site.name}`);
  });
});

describe("BKS xoá đề xuất cá nhân Công trình ngay trên bảng duyệt", () => {
  it("chưa đủ 6 tháng (không có phiếu KPI) → xoá được; có phiếu KPI → xoá cùng phiếu; Cấp 1 chọn lại được", async () => {
    const { purgeNominations } = await import("@/server/services/nominations");
    const { f, rep } = await setup();
    const bks = await actorOf(f.viewer);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const n = await prisma.user.create({ data: { code: "MOI", fullName: "Người mới", tenureShort: true, positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, locationId: u.locationId, siteId: u.siteId } });
    await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: n.id } });
    const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId, on: true });
    const a = await toggleNomination(rep, key(n.id)), b = await toggleNomination(rep, key(f.emp.id));
    expect([a.sheetId, !!b.sheetId]).toEqual([null, true]);
    await expectCode(purgeNominations(rep, [a.id!], "x"), "FORBIDDEN");
    await purgeNominations(bks, [a.id!], "chọn nhầm");
    expect(await prisma.nomination.count()).toBe(1);
    await toggleNomination(rep, key(n.id));
    await prisma.nominationList.updateMany({ data: { status: "SUBMITTED" } });
    expect((await purgeNominations(bks, (await prisma.nomination.findMany()).map((x) => x.id), "làm lại")).items).toBe(2);
    expect([await prisma.nomination.count(), await prisma.bchKpiSheet.count()]).toEqual([0, 0]);
    expect((await toggleNomination(rep, key(f.emp.id))).id).toBeTruthy();
  });
});

it("Trang Xoá đề xuất: đủ mọi người (cả giải khác, chưa đủ 6 tháng, phiếu KPI sót); xoá xong biến mất ở mọi bảng; Cấp 1 không vào được", async () => {
  const { purgeNominations, purgeRows } = await import("@/server/services/nominations");
  const { purgeBchSheets } = await import("@/server/services/proposals");
  const { otherAwardBoard } = await import("@/server/services/other-awards");
  const { f, rep } = await setup();
  const bks = await actorOf(f.viewer);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
  const n = await prisma.user.create({ data: { code: "MOI", fullName: "Người mới", tenureShort: true, positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, locationId: u.locationId, siteId: u.siteId } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: n.id } });
  const key = (userId: string) => ({ periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId, on: true });
  const a = await toggleNomination(rep, key(n.id)), b = await toggleNomination(rep, key(f.emp.id));
  await saveNomination(rep, a.id!, { award: "KHAC", awardOther: "x" });
  await prisma.nomination.delete({ where: { id: b.id! } }); // phiếu KPI còn sót, không còn dòng đề xuất
  await expectCode(purgeRows(rep), "FORBIDDEN");
  const rows = await purgeRows(bks);
  expect(rows.map((r) => [r.name, r.status, r.hasKpi]).sort()).toEqual([["EMP", "SHEET", true], ["Người mới", "DRAFT", false]]);
  const g = (await otherAwardBoard(bks, f.period.id)).groups.flatMap((x) => x.rows);
  expect(g.map((r) => r.ids)).toEqual([[a.id]]);
  await purgeNominations(bks, g[0].ids, "nhầm");
  expect((await otherAwardBoard(bks, f.period.id)).total).toBe(0);
  const s = (await purgeRows(bks))[0].sheet!;
  await purgeBchSheets(bks, s.periodId, [s.userId], "nhầm");
  expect(await purgeRows(bks)).toEqual([]);
});
