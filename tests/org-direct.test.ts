import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deleteOrgItem, deptLabel, saveBlock } from "@/server/services/org";
import { buildFixture, expectCode } from "./helpers";

describe("Khối/Ban và đơn vị trực thuộc", () => {
  it("tạo Khối/Ban tự có đơn vị trực thuộc; sửa tên/ngừng dùng đồng bộ; xoá Khối/Ban xoá luôn đơn vị trực thuộc", async () => {
    const f = await buildFixture();
    const b = await saveBlock(undefined, { code: "HDQT", name: "Hội đồng Quản trị", active: true });
    const direct = await prisma.department.findFirstOrThrow({ where: { blockId: b.id, isDirect: true } });
    expect(direct).toMatchObject({ code: "HDQT", name: "Hội đồng Quản trị", active: true });
    expect(deptLabel({ ...direct, block: b })).toBe("Trực thuộc Hội đồng Quản trị");
    expect(await prisma.department.count({ where: { blockId: b.id } })).toBe(1); // không sinh trùng khi lưu lại
    await saveBlock(b.id, { code: "HDQT", name: "HĐQT", active: false });
    await saveBlock(b.id, { code: "HDQT", name: "HĐQT", active: false });
    expect(await prisma.department.findMany({ where: { blockId: b.id } })).toMatchObject([{ name: "HĐQT", active: false, isDirect: true }]);
    await deleteOrgItem(f.adminA, "block", b.id);
    expect(await prisma.department.count({ where: { blockId: b.id } })).toBe(0);
  });

  it("Khối/Ban còn người trực thuộc: xoá = ẩn, giữ lịch sử; mã trùng phòng ban khác thì thêm -TT", async () => {
    const f = await buildFixture();
    const b = await saveBlock(undefined, { code: "KT", name: "Ban Kỹ thuật", active: true }); // KT đã là mã Phòng Kỹ thuật
    const direct = await prisma.department.findFirstOrThrow({ where: { blockId: b.id, isDirect: true } });
    expect(direct.code).toBe("KT-TT");
    await prisma.user.update({ where: { id: f.empB.id }, data: { departmentId: direct.id } });
    await saveBlock(b.id, { code: "KT", name: "Ban Kỹ thuật", active: false });
    expect((await deleteOrgItem(f.adminA, "block", b.id)).kept).toBe(true); // còn người trực thuộc → ẩn, giữ lịch sử
  });
});
