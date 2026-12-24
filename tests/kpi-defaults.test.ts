import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createPeriod } from "@/server/services/periods";
import { defaultTemplateIds, saveBchTemplateDirect, setTemplateDefault } from "@/server/services/kpi-defaults";
import { saveTemplateDirect } from "@/server/services/kpi-template-excel";
import { bchConfigSchema } from "@/server/kpi/bch-kpi";
import { siteKpiConfigSchema } from "@/server/kpi/site-kpi";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** Mẫu KPI không bị xoá khi làm sạch CSDL test → tự đưa về trạng thái gốc (mặc định V21 / B5 / PB7-V08) */
async function restore() {
  await prisma.period.updateMany({ data: { siteKpiTemplateId: null, bchKpiTemplateId: null, blockKpiTemplateId: null } });
  await prisma.bchKpiTemplate.deleteMany({ where: { code: { startsWith: "B5-R" } } });
  await prisma.siteKpiTemplate.deleteMany({ where: { OR: [{ code: { startsWith: "V21-R" } }, { code: { startsWith: "V20-R" } }] } });
  await prisma.bchKpiTemplate.updateMany({ where: { code: "B5" }, data: { active: true } });
  await prisma.siteKpiTemplate.updateMany({ where: { code: { in: ["V20", "V21"] } }, data: { active: true } });
  for (const [m, code] of [[prisma.siteKpiTemplate, "V21"], [prisma.bchKpiTemplate, "B5"], [prisma.blockKpiTemplate, "PB7-V08"]] as const) {
    await (m as typeof prisma.siteKpiTemplate).updateMany({ data: { isDefault: false } });
    await (m as typeof prisma.siteKpiTemplate).updateMany({ where: { code }, data: { isDefault: true } });
  }
}
beforeEach(restore);
afterAll(restore);

/** Cấp quyền quản trị 1 mục cho tài khoản (BKS chỉ sửa được khi được cấp quyền) */
const grant = async (userId: string, module: string) => { await prisma.userRole.create({ data: { userId, role: "ADMIN" } }); await prisma.adminGrant.create({ data: { userId, module } }); };

describe("Mẫu KPI mặc định + Ban Kiểm soát sửa mẫu", () => {
  it("mặc định V21 / B5 / PB7-V08; đợt tạo trên giao diện tự chọn; BKS đặt mặc định, sửa trọng số B5 và định mức V21 thành bản mới; người khác bị chặn", async () => {
    const f = await buildFixture({ open: false });
    const codes = async () => {
      const d = await defaultTemplateIds();
      return [(await prisma.siteKpiTemplate.findUnique({ where: { id: d.siteKpiTemplateId! } }))?.code, (await prisma.bchKpiTemplate.findUnique({ where: { id: d.bchKpiTemplateId! } }))?.code, (await prisma.blockKpiTemplate.findUnique({ where: { id: d.blockKpiTemplateId! } }))?.code];
    };
    expect(await codes()).toEqual(["V21", "B5", "PB7-V08"]);
    const p = await createPeriod(f.adminA, { code: "D9", name: "Đợt 9", startDate: new Date("2027-01-01"), endDate: new Date("2027-12-31"), submitDeadline: new Date("2027-12-01"), isDemo: false }, { defaults: true });
    const d = await defaultTemplateIds();
    expect([p.siteKpiTemplateId, p.bchKpiTemplateId, p.blockKpiTemplateId]).toEqual([d.siteKpiTemplateId, d.bchKpiTemplateId, d.blockKpiTemplateId]);

    await expectCode(setTemplateDefault(await actorOf(f.viewer), "bch", (await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B5" } })).id), "FORBIDDEN"); // BKS chưa được cấp quyền Hệ quy chiếu
    await grant(f.viewer.id, "tieu-chi");
    const bks = await actorOf(f.viewer), other = await actorOf(f.cht);
    const b5 = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B5" } });
    await expectCode(setTemplateDefault(other, "bch", b5.id), "FORBIDDEN");
    // BKS sửa trọng số 2 tiêu chí của chức danh 1 (vẫn tổng 100) → bản mới B5-R2, thay bản gốc, giữ mặc định
    const cfg = bchConfigSchema.parse(b5.config);
    const t1 = cfg.titles.find((t) => t.no === 1)!;
    const big = t1.criteria.findIndex((c, k) => k > 0 && c.weight > 5);
    t1.criteria[0].weight += 5; t1.criteria[big].weight -= 5;
    const bad = structuredClone(cfg); bad.titles[0].criteria[0].weight += 1;
    expect((await saveBchTemplateDirect(bks, b5.id, bad, { name: "x", replace: true, dryRun: true })).ok).toBe(false); // tổng ≠ 100
    await expectCode(saveBchTemplateDirect(other, b5.id, cfg, { name: "x", replace: true, dryRun: true }), "FORBIDDEN");
    const r = (await saveBchTemplateDirect(bks, b5.id, cfg, { name: "B5 – BKS chỉnh trọng số", replace: true, dryRun: false })) as { id: string; code: string };
    expect(r.code).toBe("B5-R2");
    expect(await codes()).toEqual(["V21", "B5-R2", "PB7-V08"]);
    expect((await prisma.period.findUniqueOrThrow({ where: { id: p.id } })).bchKpiTemplateId).toBe(r.id); // đợt soạn thảo chuyển sang bản mới
    // BKS sửa định mức cụm V21
    const v21 = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21" } });
    const sc = siteKpiConfigSchema.parse(v21.config);
    sc.criteria.find((c) => c.code === "I.2")!.target = 2;
    const s2 = (await saveTemplateDirect(bks, "site", v21.id, sc, { name: "V21 – hạn mức I.2 = 2", replace: true, dryRun: false })) as { code: string };
    expect([s2.code, await codes()]).toEqual(["V21-R2", ["V21-R2", "B5-R2", "PB7-V08"]]);
    const s2cfg = siteKpiConfigSchema.parse((await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21-R2" } })).config);
    expect([s2cfg.v18?.penaltyUnit, s2cfg.v18?.tc1Points]).toEqual(["ty", true]); // giữ cách tính V21 (phạt tỷ đồng, TC1 theo mốc điểm)
    // Đặt lại mặc định về bản khác
    await setTemplateDefault(bks, "site", (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V18" } })).id);
    expect((await codes())[0]).toBe("V18");
  });
});
