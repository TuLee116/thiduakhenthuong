import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { homeFor, homeForUser } from "@/lib/home";
import { buildFixture } from "./helpers";

describe("Màn hình sau đăng nhập", () => {
  it("HĐQT, Ban Kiểm soát, chủ hệ thống → Tổng quan; vai trò khác theo trang đã chọn", () => {
    expect(homeFor({ roles: [Role.EMPLOYEE, Role.BOARD] })).toBe("/tong-quan");
    expect(homeFor({ roles: [Role.EMPLOYEE], blockCode: "BKS" })).toBe("/tong-quan");
    expect(homeFor({ roles: [Role.EMPLOYEE], isOwner: true })).toBe("/tong-quan");
    expect(homeFor({ roles: [Role.EMPLOYEE, Role.MANAGER, Role.FINALIZER], blockCode: "TC" })).toBeNull();
    expect(homeFor({ roles: [] })).toBeNull();
  });

  it("tra cứu theo tài khoản: người thuộc Khối/Ban BKS vào Tổng quan", async () => {
    const f = await buildFixture();
    expect(await homeForUser(f.emp.id)).toBeNull();
    const bks = await prisma.block.create({ data: { code: "BKS", name: "Ban Kiểm soát" } });
    const d = await prisma.department.create({ data: { code: "BKS-TT", name: "Ban Kiểm soát", blockId: bks.id, isDirect: true } });
    await prisma.user.update({ where: { id: f.emp.id }, data: { departmentId: d.id } });
    expect(await homeForUser(f.emp.id)).toBe("/tong-quan");
    expect(await homeForUser(f.admin.id)).toBe("/tong-quan"); // chủ hệ thống
  });
});
