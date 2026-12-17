import { noteWithNdg, noteWithoutNdg } from "@/lib/note";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { updateProfile } from "@/server/services/accounts";
import { setUserEvaluators } from "@/server/services/assignments";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Sửa thông tin tài khoản", () => {
  it("thêm email (tự thêm đuôi công ty), đổi họ tên; mã nội bộ giữ nguyên; chặn trùng email; chỉ quản trị", async () => {
    const f = await buildFixture({ open: false });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } });
    const base = { fullName: "Cao Hoàng Luân", email: "luanch", positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, note: null };
    await updateProfile(f.adminA, u.id, base);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect([after.fullName, after.email?.startsWith("luanch@") && after.email.endsWith("@tanminhnhan.com.vn"), after.code]).toEqual(["Cao Hoàng Luân", true, u.code]);
    await expectCode(updateProfile(f.adminA, f.cht.id, base), "VALIDATION"); // trùng email
    await expectCode(updateProfile(f.adminA, u.id, { ...base, email: "sai email@" }), "VALIDATION");
    await updateProfile(f.adminA, u.id, { ...base, email: "" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBeNull();
    await expect(updateProfile(await actorOf(f.cht), u.id, base)).rejects.toThrow();
  });

  it("tick chọn người đánh giá: thay phân công, giữ thứ tự, tối đa 3, chỉ tài khoản đánh giá", async () => {
    const f = await buildFixture({ open: false });
    await prisma.user.updateMany({ where: { id: { in: [f.cht.id, f.tpB.id] } }, data: { evaluator: true, active: true } });
    await setUserEvaluators(f.adminA, f.emp.id, [f.tpB.id, f.cht.id]);
    const rows = await prisma.evalAssign.findMany({ where: { userId: f.emp.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => r.evaluatorId)).toEqual([f.tpB.id, f.cht.id]);
    const plain = await prisma.user.create({ data: { code: "NV-P", fullName: "NV P", evaluator: false, positionId: f.gd.positionId, gradeId: (await prisma.user.findUniqueOrThrow({ where: { id: f.gd.id } })).gradeId, departmentId: f.gd.departmentId, locationId: f.gd.locationId } });
    await expectCode(setUserEvaluators(f.adminA, f.emp.id, [plain.id]), "VALIDATION");
    await expectCode(setUserEvaluators(f.adminA, f.emp.id, [f.cht.id, f.tpB.id, f.gd.id, f.viewer.id]), "VALIDATION");
    await setUserEvaluators(f.adminA, f.emp.id, [f.cht.id]);
    expect((await prisma.evalAssign.findMany({ where: { userId: f.emp.id } })).map((r) => r.evaluatorId)).toEqual([f.cht.id]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: f.emp.id } })).note).toBe(`NĐG: ${f.cht.fullName}`); // ghi chú khớp phân công
    await expect(setUserEvaluators(await actorOf(f.cht), f.emp.id, [])).rejects.toThrow();
  });
});

describe("Ghi chú NĐG", () => {
  it("bỏ / ghi lại đoạn NĐG, giữ phần còn lại", () => {
    expect(noteWithoutNdg("NĐG: Phan Thanh Đức; CV gốc: Chuyên viên Ban Kiểm soát")).toBe("CV gốc: Chuyên viên Ban Kiểm soát");
    expect(noteWithoutNdg("NĐG: Đặng Truyền, Đinh Thành Luân")).toBe("");
    expect(noteWithNdg("NĐG: A; CV gốc: X", ["B", "C"])).toBe("NĐG: B, C; CV gốc: X");
    expect(noteWithNdg("NĐG: A", [])).toBeNull();
    expect(noteWithNdg(null, ["B"])).toBe("NĐG: B");
  });
});
