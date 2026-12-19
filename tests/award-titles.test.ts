import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { nominationBoard, saveNomination, toggleNomination } from "@/server/services/nominations";
import { limitsOf, saveLimit } from "@/server/services/nomination-limits";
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
const S = (items: { code?: string; name: string; short?: string; needsText?: boolean; active?: boolean }[], moves: Record<string, string> = {}) => ({ items, moves });

describe("Danh hiệu đề xuất khen thưởng do BKS / quản trị tự đặt", () => {
  it("mọi danh hiệu sửa / xóa được; lưu xong đọc lại còn; trần suất theo từng danh hiệu; xóa đang dùng phải chuyển", async () => {
    const { f, rep, bks } = await setup();
    expect((await awardTitles()).map((x) => x.code)).toEqual(["XS", "TOT", "KHAC"]); // danh sách khởi tạo
    await expectCode(saveAwardTitles(rep, S([{ name: "X" }])), "FORBIDDEN");

    // Xóa cả 3 danh hiệu khởi tạo (chưa ai dùng), tạo 2 danh hiệu mới → mã D1, D2; đọc lại vẫn còn
    const t = await saveAwardTitles(bks, S([{ name: "Chiến sĩ thi đua cơ sở", short: "CSTĐ" }, { name: "Lao động tiên tiến", short: "LĐTT", needsText: true }]));
    expect(t.map((x) => [x.code, x.short])).toEqual([["D1", "CSTĐ"], ["D2", "LĐTT"]]);
    expect((await awardTitles()).map((x) => x.name)).toEqual(["Chiến sĩ thi đua cơ sở", "Lao động tiên tiến"]);

    // Trần suất theo danh hiệu mới: CSTĐ tối đa 0 → chọn người (chưa có danh hiệu, Cấp 1 tự chọn); chọn CSTĐ bị chặn, LĐTT được
    const key = { periodId: f.period.id, unitType: "SITE" as const, unitId: f.site.id, userId: f.emp.id };
    await saveLimit(bks, { periodId: f.period.id, unitType: "SITE", unitId: "", maxPeople: 5, awards: { D1: 0, XS: 3 } });
    expect((await limitsOf(f.period.id, "SITE")).def.awards).toEqual({ D1: 0 }); // mã không còn trong danh sách bị bỏ
    await toggleNomination(rep, { ...key, on: true });
    const it = await item(rep, f.period.id, f.site.id, f.emp.id);
    expect(it.award).toBe("");
    await expectCode(saveNomination(rep, it.id, { award: "D1" }), "VALIDATION");
    await saveNomination(rep, it.id, { award: "D2" });
    await expectCode(saveNomination(rep, it.id, { award: "XS" }), "VALIDATION"); // đã xóa

    // Xóa D2 đang có 1 người: thiếu chỗ chuyển → chặn; chuyển sang danh hiệu ẩn → chặn; chuyển sang D3 mới tạo cùng lúc → chặn (chưa có mã)
    await expectCode(saveAwardTitles(bks, S([{ code: "D1", name: "Chiến sĩ thi đua cơ sở" }])), "VALIDATION");
    await expectCode(saveAwardTitles(bks, S([{ code: "D1", name: "Chiến sĩ thi đua cơ sở", active: false }, { name: "Khác" }], { D2: "D1" })), "VALIDATION");
    // Chuyển sang D1 → đề xuất đổi sang D1, trần của D2 (nếu có) bỏ theo
    await saveLimit(bks, { periodId: f.period.id, unitType: "SITE", unitId: "", maxPeople: 5, awards: { D1: 4, D2: 2 } });
    await saveAwardTitles(bks, S([{ code: "D1", name: "Chiến sĩ thi đua cơ sở" }], { D2: "D1" }));
    expect((await item(rep, f.period.id, f.site.id, f.emp.id)).award).toBe("D1");
    expect((await limitsOf(f.period.id, "SITE")).def.awards).toEqual({ D1: 4 });

    // Trùng tên, không còn danh hiệu đang dùng → chặn; mã mới không trùng mã đã dùng
    await expectCode(saveAwardTitles(bks, S([{ code: "D1", name: "A" }, { name: "a" }])), "VALIDATION");
    await expectCode(saveAwardTitles(bks, S([{ code: "D1", name: "A", active: false }])), "VALIDATION");
    expect((await saveAwardTitles(bks, S([{ code: "D1", name: "CSTĐ cơ sở" }, { name: "Bằng khen" }]))).map((x) => x.code)).toEqual(["D1", "D3"]);
    expect(await prisma.auditLog.count({ where: { action: "nomination.awards_saved" } })).toBe(3);
  });
});
