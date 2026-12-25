import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { addVoter, campaignAction, createCampaign, participation, SITE_EXEC, updateCampaign } from "@/server/services/votes";
import { buildFixture } from "./helpers";

describe("Người bình chọn: Ban Điều hành thuộc công trình", () => {
  it("nhận theo mã cấp bậc 2A–2D (kể cả tên không có chữ “Ban Điều hành”) hoặc tên nhóm; chỉ người gắn công trường", async () => {
    const f = await buildFixture({ open: false });
    const mk = async (code: string, gcode: string, gname: string, siteId: string | null, locationId: string) => {
      const g = (await prisma.grade.findUnique({ where: { code: gcode } })) ?? (await prisma.grade.create({ data: { code: gcode, name: gname } }));
      return prisma.user.create({ data: { code, fullName: code, positionId: f.pos.id, gradeId: g.id, departmentId: f.dA.id, locationId, siteId, passwordHash: null } });
    };
    const a = await mk("GDDH", "2A", "Ban Giám đốc điều hành", f.site.id, f.mt.id); // tên không có “Ban Điều hành”
    const b = await mk("CHT2", "2D", "Ban Điều hành", null, f.mt.id); // nơi làm việc là cụm
    const c = await mk("TPVP", "2C", "Trưởng phòng", null, f.vp.id); // văn phòng — không thuộc công trường
    const d = await mk("NV3", "3A", "Chỉ huy phó", f.site.id, f.mt.id); // không phải BĐH
    const ids = (await prisma.user.findMany({ where: SITE_EXEC(false), select: { id: true } })).map((x) => x.id);
    expect([ids.includes(a.id), ids.includes(b.id), ids.includes(c.id), ids.includes(d.id)]).toEqual([true, true, false, false]);
  });

  it("phát sinh: thêm đích danh CBNV bất kỳ khi đang bình chọn — phiếu giữ nguyên, người khác không được thêm theo", async () => {
    const f = await buildFixture({ open: false });
    const g = (await prisma.grade.findUnique({ where: { code: "2D" } })) ?? (await prisma.grade.create({ data: { code: "2D", name: "Ban Điều hành" } }));
    const mk = (code: string, gradeId: string, siteId: string | null) => prisma.user.create({ data: { code, fullName: code, positionId: f.pos.id, gradeId, departmentId: f.dA.id, locationId: siteId ? f.mt.id : f.vp.id, siteId } });
    const [site, vp, vp2, nv] = [await mk("CT-CHT", g.id, f.site.id), await mk("VP-CHT", g.id, null), await mk("VP-CHT2", g.id, null), await mk("VP-NV", f.emp.gradeId, null)];
    const c = await createCampaign(f.adminA, f.period.id);
    await updateCampaign(f.adminA, c.id, c.version, { name: "BC", rules: null, scoreMin: 0, scoreMax: 10, decimals: 0, targetTypes: ["DEPARTMENT"], departmentIds: [], blockIds: [], requireAll: true, minTargets: 1, excludeOwnUnit: false, voterGradeIds: [], voterPositionIds: [], voterUserIds: [site.id] });
    await campaignAction(f.adminA, c.id, "open");
    await addVoter(f.adminA, c.id, vp.id);
    expect((await participation(c.id)).rows.map((r) => r.id).sort()).toEqual([site.id, vp.id].sort());
    expect((await prisma.voteCampaign.findUniqueOrThrow({ where: { id: c.id } })).status).toBe("OPEN");
    await expect(addVoter(f.adminA, c.id, vp.id)).rejects.toThrow(/đã có/);
    expect((await participation(c.id)).rows.some((r) => r.id === vp2.id)).toBe(false);
    await addVoter(f.adminA, c.id, nv.id); // không cần cấp Ban Điều hành
    expect((await participation(c.id)).eligible).toBe(3);
    await prisma.user.update({ where: { id: vp2.id }, data: { active: false } });
    await expect(addVoter(f.adminA, c.id, vp2.id)).rejects.toThrow(/đang hoạt động/);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: vp.id }, select: { siteId: true, evaluator: true } })).toEqual({ siteId: null, evaluator: false });
  });
});
