import { beforeEach, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canAdmin } from "@/lib/auth";
import { moduleForPath } from "@/config/admin-modules";
import { setAdminGrants, listAdminGrants } from "@/server/services/admin-perms";
import { setRoles } from "@/server/services/accounts";
import { deleteOrgItem } from "@/server/services/org";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture({ open: false }); });

describe("Phân quyền quản trị theo mục", () => {
  it("Đường dẫn → mục; không nhận diện được → chỉ chủ hệ thống", () => {
    expect(moduleForPath("/quan-tri")).toBe("tong-quan");
    expect(moduleForPath("/quan-tri/tai-khoan")).toBe("tai-khoan");
    expect(moduleForPath("/api/admin/accounts/abc/temp")).toBe("tai-khoan");
    expect(moduleForPath("/quan-tri/dot-xet/xyz")).toBe("dot-xet");
    expect(moduleForPath("/api/admin/evaluations/1/reassign")).toBe("dot-xet");
    expect(moduleForPath("/api/admin/criteria-sets")).toBe("tieu-chi");
    expect(moduleForPath("/api/admin/users")).toBe("any");
    expect(moduleForPath("/quan-tri/phan-quyen")).toBe("owner");
    expect(moduleForPath("/api/admin/permissions")).toBe("owner");
    expect(moduleForPath("/api/admin/khong-ro")).toBe("owner");
    expect(moduleForPath(null)).toBe("owner");
  });

  it("Chủ hệ thống cấp mục cho người khác; người được cấp chỉ mở đúng mục; thu hồi → mất quyền", async () => {
    const owner = f.adminA;
    expect(canAdmin(owner, "tong-quan") && canAdmin(owner, "owner")).toBe(true);

    await setAdminGrants(owner, { userId: f.tpA.id, modules: ["tai-khoan", "dot-xet"], reason: "Phụ trách đợt xét" });
    let tp = await actorOf(f.tpA);
    expect(tp.roles.has(Role.ADMIN)).toBe(true);
    expect(["tong-quan", "tai-khoan", "dot-xet", "giao-dien", "any", "owner"].map((m) => canAdmin(tp, m as never))).toEqual([false, true, true, false, true, false]);
    expect((await listAdminGrants(owner)).map((r) => [r.loginId, r.isOwner, r.modules.sort().join(",")])).toEqual([["ADMIN", true, ""], ["TPA", false, "dot-xet,tai-khoan"]]);

    // Người được cấp không phân quyền được; chủ hệ thống không bị chỉnh
    await expectCode(setAdminGrants(tp, { userId: f.tpB.id, modules: ["tai-khoan"] }), "FORBIDDEN");
    await expectCode(setAdminGrants(owner, { userId: f.admin.id, modules: [] }), "VALIDATION");

    await setAdminGrants(owner, { userId: f.tpA.id, modules: [] });
    tp = await actorOf(f.tpA);
    expect(tp.roles.has(Role.ADMIN)).toBe(false);
    expect(canAdmin(tp, "any")).toBe(false);
    const log = await prisma.auditLog.findMany({ where: { action: "admin.grants_changed" } });
    expect(log.length).toBe(2);
  });

  it("Hộp Vai trò không cấp/gỡ quyền quản trị", async () => {
    await setRoles(f.adminA, f.emp.id, { roles: [Role.ADMIN, Role.MANAGER], scopes: [] }, "thử");
    expect((await prisma.userRole.findMany({ where: { userId: f.emp.id } })).map((r) => r.role)).toEqual([Role.MANAGER]);
    await setRoles(f.adminA, f.admin.id, { roles: [], scopes: [] }, "thử");
    expect((await prisma.userRole.findMany({ where: { userId: f.admin.id } })).map((r) => r.role)).toEqual([Role.ADMIN]);
  });
});

describe("Xoá danh mục tổ chức", () => {
  it("chưa dùng → xoá hẳn; đã dùng → ẩn (ngừng dùng) giữ lịch sử; ghi nhật ký", async () => {
    const owner = f.adminA;
    const b = await prisma.block.create({ data: { code: "TAM", name: "Khối tạm" } });
    const d = await prisma.department.create({ data: { code: "TAM", name: "Phòng tạm", blockId: b.id } });
    // Mục chưa từng dùng: xoá được ngay, không cần chuyển "Ngừng dùng" trước
    const d0 = await prisma.department.create({ data: { code: "TAM0", name: "Phòng tạm 0", blockId: b.id } });
    await deleteOrgItem(owner, "department", d0.id);
    await deleteOrgItem(owner, "department", d.id);
    expect(await deleteOrgItem(owner, "block", b.id)).toMatchObject({ kept: false });
    expect(await prisma.block.count({ where: { code: "TAM" } })).toBe(0);
    // Phòng ban có người → xoá khỏi danh mục (ngừng dùng), giữ bản ghi cho lịch sử
    const r = await deleteOrgItem(owner, "department", f.dB.id);
    expect(r.kept).toBe(true);
    expect(r.used.join(" ")).toMatch(/tài khoản/);
    expect((await prisma.department.findUniqueOrThrow({ where: { id: f.dB.id } })).active).toBe(false);
    await expectCode(deleteOrgItem(await actorOf(f.tpA), "department", f.dB.id), "FORBIDDEN");
    expect(await prisma.auditLog.count({ where: { action: "org.deleted" } })).toBe(4);
  });
});
