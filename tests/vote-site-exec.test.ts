import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { SITE_EXEC } from "@/server/services/votes";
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
});
