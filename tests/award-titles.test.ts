import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { nominationBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { saveLimit } from "@/server/services/nomination-limits";
import { awardTitles, saveAwardTitles } from "@/server/services/award-titles";
import { actorOf, buildFixture, expectCode } from "./helpers";

async function setup() {
  const f = await buildFixture({ open: false });
  const pos = await prisma.position.create({ data: { code: "CHT4", name: "Chỉ huy trưởng (hiện trường)" } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await prisma.user.update({ where: { id: f.emp.id }, data: { positionId: pos.id, siteId: f.site.id } });
  await prisma.evalAssign.deleteMany({ where: { userId: f.emp.id } });
  await prisma.evalAssign.create({ data: { evaluatorId: f.cht.id, userId: f.emp.id } });
  await saveBchSetup(f.adminA, f.period.id, { templateId: (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } })).id });
  await openPeriod(f.adminA, f.period.id);
  return { f, rep: await actorOf(f.cht), bks: await actorOf(f.viewer) };
}
const item = async (rep: Awaited<ReturnType<typeof actorOf>>, periodId: string, siteId: string, userId: string) =>
  (await nominationBoard(rep)).find((x) => x.period.id === periodId)!.units.find((x) => x.id === siteId)!.members.find((m) => m.userId === userId)!.item!;

describe("Danh hiệu đề xuất khen thưởng do BKS / quản trị sửa", () => {
  it("mặc định 3 danh hiệu gốc; đổi tên, thêm mới, ẩn; chặn xóa gốc / đang dùng; Cấp 1 không sửa được", async () => {
    const { f, rep, bks } = await setup();
    expect((await awardTitles()).map((x) => x.code)).toEqual(["XS", "TOT", "KHAC"]);
    await expectCode(saveAwardTitles(rep, [{ name: "X" }]), "FORBIDDEN");

    // Đổi tên XS, thêm "Chiến sĩ thi đua cơ sở" lên đầu (mã tự cấp D1), cần ghi rõ cho danh hiệu mới
    const t = await saveAwardTitles(bks, [
      { name: "Chiến sĩ thi đua cơ sở", short: "CSTĐ", needsText: true },
      { code: "XS", name: "Hoàn thành xuất sắc nhiệm vụ năm 2026", short: "Xuất sắc" },
      { code: "TOT", name: "Hoàn thành tốt nhiệm vụ" },
      { code: "KHAC", name: "Khác", needsText: true },
    ]);
    expect(t.map((x) => [x.code, x.short])).toEqual([["D1", "CSTĐ"], ["XS", "Xuất sắc"], ["TOT", "Hoàn thành tốt nhiệm vụ"], ["KHAC", "Khác"]]);

    // Chọn người: danh hiệu đầu tiên còn suất = D1 (không có trần suất riêng, chỉ trần người)
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    await saveLimit(bks, { periodId: f.period.id, unitType: "SITE", unitId: "", maxPeople: 5, maxXs: 0, maxTot: null, maxKhac: null });
    await toggleNomination(rep, { ...key, on: true });
    const it = await item(rep, f.period.id, f.site.id, f.emp.id);
    expect(it.award).toBe("D1");
    await expectCode(saveNomination(rep, it.id, { award: "XS" }), "VALIDATION"); // trần XS = 0 vẫn áp dụng
    await expectCode(saveNomination(rep, it.id, { award: "ZZ" }), "VALIDATION"); // mã không tồn tại
    await saveNomination(rep, it.id, { award: "TOT" });
    await saveNomination(rep, it.id, { award: "D1" });

    // Không xóa được danh hiệu gốc / danh hiệu đang có người; trùng tên; phải còn 1 danh hiệu dùng
    await expectCode(saveAwardTitles(bks, [{ code: "D1", name: "Chiến sĩ thi đua cơ sở" }, { code: "XS", name: "XS" }, { code: "TOT", name: "Tốt" }]), "VALIDATION");
    await expectCode(saveAwardTitles(bks, [{ code: "XS", name: "XS" }, { code: "TOT", name: "Tốt" }, { code: "KHAC", name: "Khác" }]), "VALIDATION");
    await expectCode(saveAwardTitles(bks, [{ code: "D1", name: "A" }, { code: "XS", name: "a" }, { code: "TOT", name: "T" }, { code: "KHAC", name: "K" }]), "VALIDATION");
    await expectCode(saveAwardTitles(bks, [{ code: "D1", name: "A", active: false }, { code: "XS", name: "B", active: false }, { code: "TOT", name: "T", active: false }, { code: "KHAC", name: "K", active: false }]), "VALIDATION");

    // Ẩn D1: người đang giữ D1 vẫn giữ; không chọn lại D1 được sau khi đổi đi
    await saveAwardTitles(bks, [{ code: "D1", name: "Chiến sĩ thi đua cơ sở", needsText: true, active: false }, { code: "XS", name: "Hoàn thành xuất sắc nhiệm vụ" }, { code: "TOT", name: "Hoàn thành tốt nhiệm vụ" }, { code: "KHAC", name: "Khác", needsText: true }]);
    expect((await item(rep, f.period.id, f.site.id, f.emp.id)).award).toBe("D1");
    await saveNomination(rep, it.id, { award: "TOT" });
    await expectCode(saveNomination(rep, it.id, { award: "D1" }), "VALIDATION");
    expect(await prisma.auditLog.count({ where: { action: "nomination.awards_saved" } })).toBe(2);
  });
});
